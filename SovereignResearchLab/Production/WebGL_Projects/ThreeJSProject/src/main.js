import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101318);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
camera.position.set(3, 3, 4);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.5, 0);
scene.add(new THREE.HemisphereLight(0xddeeff, 0x20252d, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.position.set(4, 8, 5);
scene.add(sun);
const canvas = document.createElement('canvas');
canvas.width = canvas.height = 128;
const context = canvas.getContext('2d');
for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) {
  context.fillStyle = (x + y) % 2 ? '#d5f27c' : '#141e28';
  context.fillRect(x * 16, y * 16, 16, 16);
}
const texture = new THREE.CanvasTexture(canvas);
texture.colorSpace = THREE.SRGBColorSpace;
const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.55 }));
cube.position.y = 0.5;
scene.add(cube);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial({ color: 0x141a22, roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  cube.rotation.y += clock.getDelta() * THREE.MathUtils.degToRad(35);
  controls.update();
  renderer.render(scene, camera);
}
frame();
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
