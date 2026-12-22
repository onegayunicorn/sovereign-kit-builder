/**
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
