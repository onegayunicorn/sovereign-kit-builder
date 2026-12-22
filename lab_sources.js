/**
 * Source files shipped inside the downloadable research-lab kit.
 * These are standalone Three.js / engine sources for the generated
 * GLB assets (humanoid researcher + cyberpunk lab diorama). They are
 * exported as text files in the kit ZIP; the app's own preview uses
 * its lightweight canvas renderer instead.
 */

const text = (path, content, group = 'Lab source') => ({ path, content, group, type: path.split('.').pop().toUpperCase() });

export const LAB_SANDBOX_SOURCE = `import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * LabSceneSandbox — interactive Three.js sandbox for the Cyberpunk
 * Research Lab diorama and the Humanoid Researcher.
 * Loads Models/Environment/cyberpunk_research_lab.glb and
 * Models/Characters/humanoid_researcher.glb (relative to web/).
 */
export class LabSceneSandbox {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0d12);
    this.scene.fog = new THREE.FogExp2(0x0a0d12, 0.035);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
    this.camera.position.set(5.5, 3.4, 7.5);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.controls = null;
    this.mixer = null;
    this.actions = {};
    this.clock = new THREE.Clock();
    this.running = true;
    this._raf = 0;
    this._resize = () => this.resize();
    this.init();
  }

  init() {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.container.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 1, 0);
    this.controls.maxPolarAngle = Math.PI * 0.52;
    this.setupLighting();
    this.createLabEnvironment();
    this.loadModels();
    window.addEventListener('resize', this._resize);
    this.resize();
    this.animate();
  }

  setupLighting() {
    this.scene.add(new THREE.HemisphereLight(0xddeeff, 0x14181f, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    this.scene.add(key);
    const holo = new THREE.PointLight(0x00f0ff, 18, 12, 1.6);
    holo.position.set(-2, 2.4, 0.5);
    this.scene.add(holo);
    const rim = new THREE.PointLight(0xff9d62, 8, 10, 1.8);
    rim.position.set(3, 1.6, -3);
    this.scene.add(rim);
  }

  createLabEnvironment() {
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(6, 6.4, 0.35, 48),
      new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.35, metalness: 0.75 })
    );
    floor.position.y = -0.18;
    floor.receiveShadow = true;
    this.scene.add(floor);
    const grid = new THREE.GridHelper(12, 24, 0x2c3644, 0x1c232e);
    grid.position.y = 0.01;
    this.scene.add(grid);
  }

  loadModels() {
    const loader = new GLTFLoader();
    const labUrl = this.options.labUrl || '../Models/Environment/cyberpunk_research_lab.glb';
    const researcherUrl = this.options.researcherUrl || '../Models/Characters/humanoid_researcher.glb';
    loader.load(labUrl, (gltf) => {
      gltf.scene.traverse((node) => { if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; } });
      this.scene.add(gltf.scene);
    }, undefined, (error) => console.error('Lab model failed to load', error));
    loader.load(researcherUrl, (gltf) => {
      gltf.scene.position.set(0, 0.12, 0.6);
      gltf.scene.traverse((node) => { if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; } });
      this.scene.add(gltf.scene);
      this.mixer = new THREE.AnimationMixer(gltf.scene);
      gltf.animations.forEach((clip) => { this.actions[clip.name] = this.mixer.clipAction(clip); });
      this.play('Idle');
    }, undefined, (error) => console.error('Researcher model failed to load', error));
  }

  play(name) {
    Object.values(this.actions).forEach((action) => action.stop());
    this.actions[name]?.reset().play();
  }

  setRunning(running) { this.running = running; }

  resize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  animate() {
    this._raf = requestAnimationFrame(() => this.animate());
    const delta = this.clock.getDelta();
    if (this.mixer && this.running) this.mixer.update(delta);
    this.controls?.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._resize);
    this.controls?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
`;

export const HUMANOID_RESEARCHER_SOURCE = `import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * HumanoidResearcher — full-body gothic researcher character.
 * Loads the generated GLB (platinum hair, burgundy corset, split coat,
 * translucent nanofiber lab coat, HUD monocle, utility belt with
 * cryogenic phials) and exposes its rigid-part animation clips.
 * If no GLB is supplied, a procedural lower-body outfit (structured
 * skirt, reinforced boots) and translucent lab-coat overlay are built
 * so the character still reads correctly in isolation.
 */
export class HumanoidResearcher {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.options = options;
    this.loader = new GLTFLoader();
    this.group = new THREE.Group();
    this.group.name = 'HumanoidResearcher';
    this.mixer = null;
    this.actions = {};
    this.scene.add(this.group);
    if (!options.modelUrl) this.buildProceduralOutfit();
  }

  async load(modelUrl) {
    const gltf = await this.loader.loadAsync(modelUrl || this.options.modelUrl);
    gltf.scene.traverse((node) => {
      if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; }
    });
    this.group.add(gltf.scene);
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    gltf.animations.forEach((clip) => { this.actions[clip.name] = this.mixer.clipAction(clip); });
    this.play('Idle');
    return gltf.scene;
  }

  play(name) {
    Object.values(this.actions).forEach((action) => action.stop());
    this.actions[name]?.reset().play();
  }

  update(delta) { this.mixer?.update(delta); }

  buildProceduralOutfit() {
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.5, 1.05, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x2a0a12, roughness: 0.62, metalness: 0.15, side: THREE.DoubleSide })
    );
    skirt.position.y = 0.62;
    skirt.castShadow = true;
    this.group.add(skirt);
    const bootMaterial = new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.32, metalness: 0.55 });
    [-0.16, 0.16].forEach((x) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 1.0, 12), bootMaterial);
      leg.position.set(x, 0.5, 0);
      leg.castShadow = true;
      this.group.add(leg);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.3), bootMaterial);
      boot.position.set(x, 0.05, 0.05);
      this.group.add(boot);
    });
    const coat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.58, 1.35, 20, 1, true, 0.6, Math.PI * 1.75),
      new THREE.MeshPhysicalMaterial({ color: 0xdfeaff, roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    coat.position.set(0, 1.05, -0.04);
    this.group.add(coat);
    const vial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0x66f6ff, emissive: 0x00c8dd, emissiveIntensity: 1.6, roughness: 0.2 })
    );
    vial.position.set(0.52, 1.05, 0.22);
    this.group.add(vial);
  }
}
`;

export const ANIMATION_CONTROLLER_SOURCE = `import * as THREE from 'three';

/**
 * CharacterAnimationController — skeletal state machine with
 * cross-fading between Idle / Walk / Inspect and procedural
 * head look-at tracking. Works with GLB clips exported by the kit
 * (rigid-part hierarchy) or any standard skinned character.
 */
export class CharacterAnimationController {
  constructor(root) {
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = new Map();
    this.active = null;
    this.previous = null;
    this.blendDuration = 0.25;
    this.lookTarget = new THREE.Vector3();
    this.headBone = null;
    root.traverse((node) => {
      if (node.isBone && /head|neck/i.test(node.name)) this.headBone = node;
    });
  }

  registerClip(clip) {
    const action = this.mixer.clipAction(clip);
    this.actions.set(clip.name, action);
    if (!this.active) { this.active = action; action.play(); }
    return action;
  }

  registerClips(clips) { clips.forEach((clip) => this.registerClip(clip)); }

  transitionTo(name, timeScale = 1) {
    const next = this.actions.get(name);
    if (!next || next === this.active) return;
    this.previous = this.active;
    this.active = next;
    this.active.reset();
    this.active.timeScale = timeScale;
    this.active.play();
    if (this.previous) this.active.crossFadeFrom(this.previous, this.blendDuration, true);
  }

  setLookAt(target) { this.lookTarget.copy(target); }

  update(delta) {
    this.mixer.update(delta);
    if (this.headBone) {
      const world = new THREE.Vector3();
      this.headBone.getWorldPosition(world);
      const dir = new THREE.Vector3().subVectors(this.lookTarget, world);
      if (dir.lengthSq() > 0.0001) {
        const yaw = THREE.MathUtils.clamp(Math.atan2(dir.x, dir.z), -0.8, 0.8);
        this.headBone.rotation.y = yaw * 0.5;
      }
    }
  }
}
`;

export const THIRD_PERSON_SOURCE = `import * as THREE from 'three';

/**
 * ThirdPersonCameraController — smooth orbital follow camera with
 * pointer-lock mouse look, pitch/yaw limits, and distance damping.
 * Pair with a character controller that exposes position/rotation.
 */
export class ThirdPersonCameraController {
  constructor(camera, target, domElement) {
    this.camera = camera;
    this.target = target;
    this.domElement = domElement;
    this.yaw = 0;
    this.pitch = 0.32;
    this.distance = 4.2;
    this.minDistance = 1.2;
    this.maxDistance = 8;
    this.current = new THREE.Vector3();
    this.lookCurrent = new THREE.Vector3();
    this.locked = false;
    this._onClick = () => this.domElement.requestPointerLock?.();
    this._onLock = () => { this.locked = document.pointerLockElement === this.domElement; };
    this._onMove = (event) => {
      if (!this.locked) return;
      this.yaw -= event.movementX * 0.0022;
      this.pitch = THREE.MathUtils.clamp(this.pitch + event.movementY * 0.0022, -0.15, 1.1);
    };
    this._onWheel = (event) => {
      this.distance = THREE.MathUtils.clamp(this.distance + Math.sign(event.deltaY) * 0.4, this.minDistance, this.maxDistance);
    };
    domElement.addEventListener('click', this._onClick);
    document.addEventListener('pointerlockchange', this._onLock);
    document.addEventListener('mousemove', this._onMove);
    domElement.addEventListener('wheel', this._onWheel, { passive: true });
    this.snap();
  }

  snap() {
    const ideal = this.idealPosition();
    this.current.copy(ideal);
    this.lookCurrent.copy(this.target.position).add(new THREE.Vector3(0, 1.3, 0));
    this.camera.position.copy(ideal);
    this.camera.lookAt(this.lookCurrent);
  }

  idealPosition() {
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).multiplyScalar(this.distance);
    return offset.add(this.target.position).add(new THREE.Vector3(0, 1.4, 0));
  }

  update(delta = 1 / 60) {
    const ideal = this.idealPosition();
    const look = this.target.position.clone().add(new THREE.Vector3(0, 1.3, 0));
    const k = 1 - Math.exp(-8 * Math.max(delta, 0.001));
    this.current.lerp(ideal, k);
    this.lookCurrent.lerp(look, k);
    this.camera.position.copy(this.current);
    this.camera.lookAt(this.lookCurrent);
  }

  dispose() {
    this.domElement.removeEventListener('click', this._onClick);
    document.removeEventListener('pointerlockchange', this._onLock);
    document.removeEventListener('mousemove', this._onMove);
    this.domElement.removeEventListener('wheel', this._onWheel);
  }
}
`;

export const SKELETON_SOURCE = `/**
 * SkeletonRigEngine — procedural biped skeleton hierarchy (FK data)
 * matching the kit's rigid-part humanoid: root, hips, spine, chest,
 * neck, head, arms and legs with local offsets and bind matrices.
 * SkeletalRetargeter samples procedural walk/idle cycles onto it.
 */
export class SkeletonRigEngine {
  constructor(rigType = 'biped') {
    this.rigType = rigType;
    this.bones = [];
    this.boneMap = new Map();
  }

  createBipedHierarchy(totalHeight = 1.8) {
    const s = totalHeight / 1.8;
    const defs = [
      ['Root', null, [0, 0, 0]],
      ['Hips', 'Root', [0, 0.95 * s, 0]],
      ['Spine', 'Hips', [0, 1.15 * s, 0]],
      ['Chest', 'Spine', [0, 1.35 * s, 0]],
      ['Neck', 'Chest', [0, 1.5 * s, 0]],
      ['Head', 'Neck', [0, 1.68 * s, 0]],
      ['Shoulder_L', 'Chest', [0.18 * s, 1.45 * s, 0]],
      ['UpperArm_L', 'Shoulder_L', [0.35 * s, 1.43 * s, 0]],
      ['LowerArm_L', 'UpperArm_L', [0.6 * s, 1.43 * s, 0]],
      ['Hand_L', 'LowerArm_L', [0.85 * s, 1.43 * s, 0]],
      ['Shoulder_R', 'Chest', [-0.18 * s, 1.45 * s, 0]],
      ['UpperArm_R', 'Shoulder_R', [-0.35 * s, 1.43 * s, 0]],
      ['LowerArm_R', 'UpperArm_R', [-0.6 * s, 1.43 * s, 0]],
      ['Hand_R', 'LowerArm_R', [-0.85 * s, 1.43 * s, 0]],
      ['UpperLeg_L', 'Hips', [0.12 * s, 0.9 * s, 0]],
      ['LowerLeg_L', 'UpperLeg_L', [0.12 * s, 0.5 * s, 0]],
      ['Foot_L', 'LowerLeg_L', [0.12 * s, 0.1 * s, 0.05 * s]],
      ['Toes_L', 'Foot_L', [0.12 * s, 0.02 * s, 0.18 * s]],
      ['UpperLeg_R', 'Hips', [-0.12 * s, 0.9 * s, 0]],
      ['LowerLeg_R', 'UpperLeg_R', [-0.12 * s, 0.5 * s, 0]],
      ['Foot_R', 'LowerLeg_R', [-0.12 * s, 0.1 * s, 0.05 * s]],
      ['Toes_R', 'Foot_R', [-0.12 * s, 0.02 * s, 0.18 * s]],
    ];
    this.bones = [];
    this.boneMap.clear();
    defs.forEach(([name, parentName, pos]) => {
      const bone = {
        name, parentName, parent: null, children: [],
        worldPosition: [...pos], localPosition: [...pos],
        rotation: [0, 0, 0, 1],
      };
      this.bones.push(bone);
      this.boneMap.set(name, bone);
    });
    this.bones.forEach((bone) => {
      if (!bone.parentName) return;
      const parent = this.boneMap.get(bone.parentName);
      if (!parent) return;
      bone.parent = parent;
      parent.children.push(bone);
      bone.localPosition = bone.worldPosition.map((v, i) => v - parent.worldPosition[i]);
    });
    return this.bones;
  }
}

export class SkeletalRetargeter {
  constructor(skeleton) { this.skeleton = skeleton; }

  createWalkCycle(durationSeconds = 1) {
    const swing = (phase, amplitude) => Math.sin(phase) * amplitude;
    return {
      name: 'researcher_walk',
      duration: durationSeconds,
      tracks: [
        { bone: 'Hips', sample: (t) => ({ posOffset: [0, Math.abs(Math.sin((t / durationSeconds) * Math.PI * 2)) * 0.03, 0] }) },
        { bone: 'UpperLeg_L', sample: (t) => ({ rotX: swing((t / durationSeconds) * Math.PI * 2, 0.45) }) },
        { bone: 'UpperLeg_R', sample: (t) => ({ rotX: swing((t / durationSeconds) * Math.PI * 2 + Math.PI, 0.45) }) },
        { bone: 'UpperArm_L', sample: (t) => ({ rotX: swing((t / durationSeconds) * Math.PI * 2 + Math.PI, 0.35) }) },
        { bone: 'UpperArm_R', sample: (t) => ({ rotX: swing((t / durationSeconds) * Math.PI * 2, 0.35) }) },
      ],
    };
  }

  update(clip, timeSeconds) {
    const t = timeSeconds % clip.duration;
    clip.tracks.forEach((track) => {
      const bone = this.skeleton.boneMap.get(track.bone);
      if (!bone) return;
      const key = track.sample(t);
      if (key.rotX !== undefined) {
        const half = key.rotX / 2;
        bone.rotation = [Math.sin(half), 0, 0, Math.cos(half)];
      }
      if (key.posOffset) {
        bone.worldPosition = bone.localPosition.map((v, i) => v + (key.posOffset[i] || 0));
      }
    });
  }
}
`;

export function buildLabSourceFiles() {
  return [
    text('web/src/LabSceneSandbox.js', LAB_SANDBOX_SOURCE, 'Web runtime'),
    text('web/src/HumanoidResearcher.js', HUMANOID_RESEARCHER_SOURCE, 'Web runtime'),
    text('web/src/CharacterAnimationController.js', ANIMATION_CONTROLLER_SOURCE, 'Web runtime'),
    text('web/src/ThirdPersonCameraController.js', THIRD_PERSON_SOURCE, 'Web runtime'),
    text('pipeline/animation/SkeletonRigEngine.js', SKELETON_SOURCE, 'Rigging'),
    text('pipeline/animation/SkeletalRetargeter.js', SKELETON_SOURCE.split('export class SkeletalRetargeter')[1] ? `/** SkeletalRetargeter — see SkeletonRigEngine.js for the full module. */\n${SKELETON_SOURCE.slice(SKELETON_SOURCE.indexOf('export class SkeletalRetargeter'))}` : SKELETON_SOURCE, 'Rigging'),
  ];
}
