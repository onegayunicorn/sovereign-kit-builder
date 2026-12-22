import * as THREE from 'three';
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
