import * as THREE from 'three';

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
