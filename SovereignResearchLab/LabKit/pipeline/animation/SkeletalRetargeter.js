/** SkeletalRetargeter — see SkeletonRigEngine.js for the full module. */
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
