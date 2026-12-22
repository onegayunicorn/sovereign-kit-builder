const TAU = Math.PI * 2;

export const LAB_MATERIALS = {
  skin: { color: '#d8b4a6', metallic: 0, roughness: 0.72 },
  hair: { color: '#e6d8b8', metallic: 0.05, roughness: 0.48 },
  burgundy: { color: '#591c2b', metallic: 0.12, roughness: 0.58 },
  coat: { color: '#8eb9e8', metallic: 0.28, roughness: 0.24 },
  dark: { color: '#20252d', metallic: 0.62, roughness: 0.34 },
  brass: { color: '#ff9d62', metallic: 0.78, roughness: 0.28 },
  cyan: { color: '#8eb9e8', metallic: 0.35, roughness: 0.2, emissive: 1.8 },
  lime: { color: '#d5f27c', metallic: 0.2, roughness: 0.3, emissive: 1.2 },
  floor: { color: '#303741', metallic: 0.72, roughness: 0.4 },
  glass: { color: '#d5f27c', metallic: 0.05, roughness: 0.12, emissive: 0.8 },
};

export function createBuilder() {
  const positions = [], normals = [], uvs = [], indices = [];
  const vertex = (p, n, uv = [0, 0]) => {
    const index = positions.length / 3;
    positions.push(...p); normals.push(...n); uvs.push(...uv);
    return index;
  };
  const quad = (a, b, c, d, normal) => {
    const start = positions.length / 3;
    [a, b, c, d].forEach((p, index) => vertex(p, normal, [[0, 0], [1, 0], [1, 1], [0, 1]][index]));
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  return { positions, normals, uvs, indices, vertex, quad };
}

export function addBox(builder, center, size) {
  const [cx, cy, cz] = center;
  const [sx, sy, sz] = size.map((value) => value / 2);
  const x0 = cx - sx, x1 = cx + sx, y0 = cy - sy, y1 = cy + sy, z0 = cz - sz, z1 = cz + sz;
  builder.quad([x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0],[0,-1,0]);
  builder.quad([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],[0,1,0]);
  builder.quad([x0,y0,z1],[x0,y1,z1],[x1,y1,z1],[x1,y0,z1],[0,0,1]);
  builder.quad([x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z0],[0,0,-1]);
  builder.quad([x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1],[-1,0,0]);
  builder.quad([x1,y0,z1],[x1,y1,z1],[x1,y1,z0],[x1,y0,z0],[1,0,0]);
}

export function addCylinder(builder, radius, height, segments = 12, radiusTop = radius, center = [0, 0, 0]) {
  for (let index = 0; index < segments; index += 1) {
    const a = index / segments * TAU, b = (index + 1) / segments * TAU;
    const p0 = [center[0] + Math.cos(a) * radius, center[1], center[2] + Math.sin(a) * radius];
    const p1 = [center[0] + Math.cos(b) * radius, center[1], center[2] + Math.sin(b) * radius];
    const p2 = [center[0] + Math.cos(b) * radiusTop, center[1] + height, center[2] + Math.sin(b) * radiusTop];
    const p3 = [center[0] + Math.cos(a) * radiusTop, center[1] + height, center[2] + Math.sin(a) * radiusTop];
    const slope = (radius - radiusTop) / Math.max(height, 0.0001);
    [p0, p1, p2, p3].forEach((point) => {
      const length = Math.hypot(1, slope);
      builder.vertex(point, [Math.cos((a + b) / 2) / length, slope / length, Math.sin((a + b) / 2) / length], [index / segments, (point[1] - center[1]) / Math.max(height, 0.0001)]);
    });
    const start = builder.positions.length / 3 - 4;
    builder.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    const bottom = builder.vertex(center, [0,-1,0], [.5,.5]);
    const bottomA = builder.vertex(p0, [0,-1,0], [Math.cos(a)*.5+.5,Math.sin(a)*.5+.5]);
    const bottomB = builder.vertex(p1, [0,-1,0], [Math.cos(b)*.5+.5,Math.sin(b)*.5+.5]);
    builder.indices.push(bottom, bottomB, bottomA);
    const top = builder.vertex([center[0],center[1] + height,center[2]],[0,1,0],[.5,.5]);
    const topA = builder.vertex(p3, [0,1,0], [Math.cos(a)*.5+.5,Math.sin(a)*.5+.5]);
    const topB = builder.vertex(p2, [0,1,0], [Math.cos(b)*.5+.5,Math.sin(b)*.5+.5]);
    builder.indices.push(top, topA, topB);
  }
}

export function addSphere(builder, radius, height = radius * 2, segments = 12, rings = 8, center = [0, 0, 0]) {
  for (let y = 0; y < rings; y += 1) for (let x = 0; x < segments; x += 1) {
    const point = (u, v) => {
      const phi = v * Math.PI, theta = u * TAU;
      const p = [center[0] + Math.sin(phi) * Math.cos(theta) * radius, center[1] + height / 2 + Math.cos(phi) * height / 2, center[2] + Math.sin(phi) * Math.sin(theta) * radius];
      const n = [Math.sin(phi) * Math.cos(theta), Math.cos(phi) * 2, Math.sin(phi) * Math.sin(theta)];
      const length = Math.hypot(...n) || 1;
      builder.vertex(p, n.map((value) => value / length), [u, 1 - v]);
    };
    point(x / segments, y / rings); point((x + 1) / segments, y / rings); point((x + 1) / segments, (y + 1) / rings); point(x / segments, (y + 1) / rings);
    const start = builder.positions.length / 3 - 4;
    builder.indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
  }
}

export function addBeam(builder, start, end, radius, segments = 8) {
  const direction = end.map((value, index) => value - start[index]);
  const length = Math.hypot(...direction) || 1;
  const w = direction.map((value) => value / length);
  const helper = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = [helper[1]*w[2]-helper[2]*w[1], helper[2]*w[0]-helper[0]*w[2], helper[0]*w[1]-helper[1]*w[0]];
  const uLength = Math.hypot(...u) || 1;
  const ux = u.map((value) => value / uLength);
  const vx = [w[1]*ux[2]-w[2]*ux[1], w[2]*ux[0]-w[0]*ux[2], w[0]*ux[1]-w[1]*ux[0]];
  for (let index = 0; index < segments; index += 1) {
    const a = index / segments * TAU, b = (index + 1) / segments * TAU;
    const ring = (center, angle) => center.map((value, axis) => value + radius * (Math.cos(angle) * ux[axis] + Math.sin(angle) * vx[axis]));
    const p0 = ring(start, a), p1 = ring(start, b), p2 = ring(end, b), p3 = ring(end, a);
    const normal = [(ux[0]*Math.cos((a+b)/2)+vx[0]*Math.sin((a+b)/2)), (ux[1]*Math.cos((a+b)/2)+vx[1]*Math.sin((a+b)/2)), (ux[2]*Math.cos((a+b)/2)+vx[2]*Math.sin((a+b)/2))];
    [p0,p1,p2,p3].forEach((point) => builder.vertex(point, normal));
    const offset = builder.positions.length / 3 - 4;
    builder.indices.push(offset, offset + 2, offset + 1, offset, offset + 3, offset + 2);
  }
}

export function finishBuilder(builder, material = 'dark') {
  for (let index = 0; index < builder.indices.length; index += 3) {
    const swap = builder.indices[index + 1]; builder.indices[index + 1] = builder.indices[index + 2]; builder.indices[index + 2] = swap;
  }
  return { positions: builder.positions, normals: builder.normals, uvs: builder.uvs, indices: builder.indices, material };
}

export function meshMetrics(mesh) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < mesh.positions.length; index += 3) for (let axis = 0; axis < 3; axis += 1) {
    const value = mesh.positions[index + axis]; min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value);
  }
  return { vertices: mesh.positions.length / 3, triangles: mesh.indices.length / 3, min, max, dimensions: max.map((value, axis) => value - min[axis]) };
}

export function part(name, parent, pivot, material, build) {
  const builder = createBuilder(); build?.(builder);
  return { name, parent, pivot, mesh: builder.positions.length ? finishBuilder(builder, material) : null };
}

export function createResearcherAsset(settings = {}) {
  const parts = [];
  const add = (...args) => parts.push(part(...args));
  add('Root', null, [0,0,0], 'dark');
  add('Hips', 'Root', [0,.92,0], 'burgundy', (b) => addBox(b, [0,0,0], [.36,.22,.24]));
  add('Spine', 'Hips', [0,1.08,0], 'burgundy', (b) => { addBox(b,[0,.18,0],[.42,.46,.25]); addBox(b,[0,.18,.135],[.08,.42,.025]); });
  add('Neck', 'Spine', [0,1.5,0], 'skin', (b) => addCylinder(b,.065,.12,10,.065,[0,0,0]));
  add('Head', 'Neck', [0,1.62,0], 'skin', (b) => { addSphere(b,.16,.25,12,8,[0,.12,0]); addSphere(b,.172,.15,12,6,[0,.21,-.015]); addSphere(b,.035,.035,8,4,[.13,.19,.12]); });
  const arms = [['L',-1],['R',1]];
  arms.forEach(([side, sign]) => {
    const shoulder = `UpperArm_${side}`, elbow = `LowerArm_${side}`, hand = `Hand_${side}`;
    add(shoulder, 'Spine', [sign*.25,1.4,0], 'burgundy', (b) => addBeam(b,[0,0,0],[sign*.1,-.28,0],.075));
    add(elbow, shoulder, [sign*.35,1.12,0], 'skin', (b) => addBeam(b,[0,0,0],[sign*.06,-.25,0],.055));
    add(hand, elbow, [sign*.41,.87,0], 'dark', (b) => addSphere(b,.07,.12,8,5,[0,-.04,0]));
  });
  arms.forEach(([side, sign]) => {
    const upper = `UpperLeg_${side}`, lower = `LowerLeg_${side}`, foot = `Foot_${side}`;
    add(upper, 'Hips', [sign*.12,.88,0], 'dark', (b) => addBeam(b,[0,0,0],[0,-.4,0],.09));
    add(lower, upper, [sign*.12,.48,0], 'dark', (b) => addBeam(b,[0,0,0],[0,-.36,0],.07));
    add(foot, lower, [sign*.12,.12,0], 'brass', (b) => addBox(b,[0,-.05,.07],[.16,.12,.3]));
  });
  add('Coat_L', 'Hips', [-.2,1.02,-.08], 'coat', (b) => addBox(b,[-.05,-.28,-.03],[.16,.68,.05]));
  add('Coat_R', 'Hips', [.2,1.02,-.08], 'coat', (b) => addBox(b,[.05,-.28,-.03],[.16,.68,.05]));
  add('SampleVial', 'Hand_R', [.41,.82,.08], 'glass', (b) => addCylinder(b,.035,.16,8,.035,[0,0,0]));
  return finalizeAsset({ id: 'humanoid_researcher', name: settings.name || 'Humanoid Researcher', kind: 'researcher', parts, materials: LAB_MATERIALS, clips: ['Idle','Walk','Inspect'] });
}

export function createLabAsset(settings = {}) {
  const parts = [];
  const add = (name, material, build) => parts.push(part(name, 'Root', [0,0,0], material, build));
  parts.push(part('Root', null, [0,0,0], 'dark'));
  add('ModularFloor', 'floor', (b) => { addBox(b,[0,.02,0],[6,.12,5]); for (let x=-2;x<=2;x+=1) addBox(b,[x,.09,0],[.035,.025,4.8]); });
  add('BackWall', 'dark', (b) => { addBox(b,[0,1.35,-2.4],[6,2.6,.16]); for (let x=-2.5;x<=2.5;x+=1) addBox(b,[x,1.35,-2.3],[.06,2.5,.08]); });
  add('SideWall_L', 'floor', (b) => addBox(b,[-2.9,1.1,0],[.16,2.2,4.8]));
  add('Workbench', 'dark', (b) => { addBox(b,[0,.78,-1.25],[3.4,.16,1.1]); [-1.45,1.45].forEach((x) => addBox(b,[x,.38,-1.25],[.16,.76,.8])); });
  add('HoloScreen_A', 'cyan', (b) => { addBox(b,[-.85,1.55,-1.5],[1.05,.72,.045]); addBox(b,[-.85,1.12,-1.5],[.08,.3,.08]); });
  add('HoloScreen_B', 'lime', (b) => addBox(b,[.65,1.5,-1.5],[.9,.58,.045]));
  add('RoboticArm_Base', 'brass', (b) => addCylinder(b,.28,.22,12,.24,[1.15,.86,-1.15]));
  add('RoboticArm_Lower', 'dark', (b) => addBeam(b,[1.15,1.08,-1.15],[1.45,1.65,-1.1],.09));
  add('RoboticArm_Upper', 'brass', (b) => addBeam(b,[1.45,1.65,-1.1],[.85,1.95,-.85],.075));
  add('Centrifuge', 'coat', (b) => { addCylinder(b,.38,.5,16,.34,[-1.1,.86,-.9]); addCylinder(b,.28,.08,16,.28,[-1.1,1.36,-.9]); });
  const experiments = Math.max(1, Math.min(6, Number(settings.experiments) || 3));
  for (let index = 0; index < experiments; index += 1) {
    const x = -.45 + index * .32;
    add(`ExperimentVial_${index + 1}`, index % 2 ? 'glass' : 'cyan', (b) => { addCylinder(b,.055,.28,8,.055,[x,.88,-.75]); addCylinder(b,.065,.035,8,.065,[x,1.16,-.75]); });
  }
  add('ContainmentBay', 'dark', (b) => { addBox(b,[2.15,1.05,-1.55],[1.1,2.1,1.2]); addBox(b,[2.15,1.1,-.93],[.82,1.65,.035]); });
  add('ContainmentGlass', 'cyan', (b) => addBox(b,[2.15,1.1,-.9],[.68,1.45,.025]));
  add('SupplyCrate', 'burgundy', (b) => { addBox(b,[-2.1,.38,.9],[.75,.75,.75]); addBox(b,[-2.1,.38,.9],[.8,.1,.8]); });
  add('CeilingLight', 'lime', (b) => { addBox(b,[0,2.55,-.8],[3.6,.06,.12]); addBox(b,[0,2.55,.8],[3.6,.06,.12]); });
  return finalizeAsset({ id: 'cyberpunk_research_lab', name: settings.name || 'Cyberpunk Research Lab', kind: 'lab', parts, materials: LAB_MATERIALS, clips: [] });
}

export function finalizeAsset(asset) {
  const merged = mergeAssetGeometry(asset);
  return { ...asset, metrics: meshMetrics(merged), merged };
}

export function localBindOffset(asset, node) {
  if (!node.parent) return [...node.pivot];
  const parent = asset.parts.find((item) => item.name === node.parent);
  return node.pivot.map((value, axis) => value - (parent?.pivot[axis] || 0));
}

export function mergeAssetGeometry(asset, transforms = null, rootOffset = [0,0,0]) {
  const positions = [], normals = [], uvs = [], indices = [], groups = [];
  asset.parts.forEach((node) => {
    if (!node.mesh) return;
    const transform = transforms?.get(node.name);
    const pivot = transform?.position || node.pivot;
    const rotation = transform?.rotation || [0,0,0];
    const offset = positions.length / 3;
    const vertexStart = offset;
    const rotate = (point) => rotateEuler(point, rotation);
    for (let index = 0; index < node.mesh.positions.length; index += 3) {
      const point = rotate(node.mesh.positions.slice(index, index + 3));
      const normal = rotate(node.mesh.normals.slice(index, index + 3));
      positions.push(point[0] + pivot[0] + rootOffset[0], point[1] + pivot[1] + rootOffset[1], point[2] + pivot[2] + rootOffset[2]);
      normals.push(...normal); uvs.push(...node.mesh.uvs.slice(index / 3 * 2, index / 3 * 2 + 2));
    }
    const start = indices.length;
    indices.push(...node.mesh.indices.map((value) => value + offset));
    groups.push({ name: node.name, material: node.mesh.material, start, count: node.mesh.indices.length, vertexStart, vertexCount: node.mesh.positions.length / 3 });
  });
  return { positions, normals, uvs, indices, groups };
}

export function rotateEuler(point, rotation) {
  let [x,y,z] = point; const [rx,ry,rz] = rotation;
  let cos = Math.cos(rx), sin = Math.sin(rx); [y,z] = [y*cos-z*sin,y*sin+z*cos];
  cos = Math.cos(ry); sin = Math.sin(ry); [x,z] = [x*cos+z*sin,-x*sin+z*cos];
  cos = Math.cos(rz); sin = Math.sin(rz); [x,y] = [x*cos-y*sin,x*sin+y*cos];
  return [x,y,z];
}

export function hexToRgb(hex) {
  const value = String(hex || '#808080').replace('#','');
  return [0,2,4].map((offset) => parseInt(value.slice(offset,offset+2),16) / 255);
}
