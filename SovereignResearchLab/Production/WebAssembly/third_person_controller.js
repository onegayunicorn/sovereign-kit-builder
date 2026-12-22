class ThirdPersonController {
  constructor({ object, camera, domElement, collide = () => false, animations = null, THREE }) {
    if (!object || !camera || !domElement || !THREE) throw new Error('Object, camera, canvas, and THREE are required.');
    this.object = object;
    this.camera = camera;
    this.domElement = domElement;
    this.collide = collide;
    this.THREE = THREE;
    this.keys = new Set();
    this.yaw = 0;
    this.pitch = .28;
    this.distance = 4;
    this.velocity = new THREE.Vector3();
    this.mixer = animations?.mixer || null;
    this.actions = animations?.actions || {};
    this.activeAction = null;
    this.dragging = false;
    this.lastPointer = null;
    this.bind();
  }
  bind() {
    this.onKeyDown = (event) => {
      if (event.target.closest('input,textarea,select,button')) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
        this.keys.add(event.code);
        if (this.running) event.preventDefault();
      }
    };
    this.onKeyUp = (event) => this.keys.delete(event.code);
    this.onPointerDown = (event) => { this.dragging = true; this.lastPointer = [event.clientX, event.clientY]; this.domElement.setPointerCapture?.(event.pointerId); };
    this.onPointerMove = (event) => {
      if (!this.dragging) return;
      this.yaw -= (event.clientX - this.lastPointer[0]) * .006;
      this.pitch = Math.max(-.1, Math.min(.9, this.pitch + (event.clientY - this.lastPointer[1]) * .004));
      this.lastPointer = [event.clientX, event.clientY];
    };
    this.onPointerUp = () => { this.dragging = false; };
    addEventListener('keydown', this.onKeyDown);
    addEventListener('keyup', this.onKeyUp);
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('pointercancel', this.onPointerUp);
  }
  play(name, fade = .2) {
    const next = this.actions[name];
    if (!next || next === this.activeAction) return;
    next.reset().play();
    if (this.activeAction) next.crossFadeFrom(this.activeAction, fade, false);
    this.activeAction = next;
  }
  update(delta) {
    const step = Math.max(0, Math.min(.05, delta));
    const forward = Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS'));
    const strafe = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'));
    const moving = forward !== 0 || strafe !== 0;
    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 6 : 3.2;
    const direction = new this.THREE.Vector3(strafe, 0, -forward);
    if (moving) direction.normalize().applyAxisAngle(new this.THREE.Vector3(0, 1, 0), this.yaw).multiplyScalar(speed);
    this.velocity.lerp(direction, 1 - Math.exp(-12 * step));
    const next = this.object.position.clone().addScaledVector(this.velocity, step);
    if (!this.collide(next)) this.object.position.copy(next);
    else this.velocity.set(0, 0, 0);
    if (moving) this.object.rotation.y = Math.atan2(this.velocity.x, this.velocity.z);
    const target = this.object.position.clone().add(new this.THREE.Vector3(0, 1.1, 0));
    const offset = new this.THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch) + .35, Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(this.distance);
    this.camera.position.lerp(target.clone().add(offset), 1 - Math.exp(-10 * step));
    this.camera.lookAt(target);
    const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this.play(moving ? running ? 'Run' : 'Walk' : 'Idle');
    this.mixer?.update(step);
  }
  dispose() {
    removeEventListener('keydown', this.onKeyDown);
    removeEventListener('keyup', this.onKeyUp);
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('pointercancel', this.onPointerUp);
  }
}
export { ThirdPersonController };
