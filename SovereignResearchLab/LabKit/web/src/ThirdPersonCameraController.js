import * as THREE from 'three';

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
