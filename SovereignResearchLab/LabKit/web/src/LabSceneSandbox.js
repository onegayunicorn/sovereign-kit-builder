import * as THREE from 'three';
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
