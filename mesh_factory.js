const TAU = Math.PI * 2;

function meshBuilder() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const vertex = (p, n, uv) => {
    const index = positions.length / 3;
    positions.push(...p); normals.push(...n); uvs.push(...uv);
    return index;
  };
  const quad = (a, b, c, d, normal) => {
    const start = positions.length / 3;
    [a, b, c, d].forEach((p, i) => vertex(p, normal, [[0, 0], [1, 0], [1, 1], [0, 1]][i]));
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  return { positions, normals, uvs, indices, vertex, quad };
}

function box(builder, center, size, skip = new Set()) {
  const [cx, cy, cz] = center;
  const [sx, sy, sz] = size.map((value) => value / 2);
  const x0 = cx - sx, x1 = cx + sx, y0 = cy - sy, y1 = cy + sy, z0 = cz - sz, z1 = cz + sz;
  if (!skip.has('bottom')) builder.quad([x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0],[0,-1,0]);
  if (!skip.has('top')) builder.quad([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],[0,1,0]);
  if (!skip.has('front')) builder.quad([x0,y0,z1],[x0,y1,z1],[x1,y1,z1],[x1,y0,z1],[0,0,1]);
  if (!skip.has('back')) builder.quad([x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z0],[0,0,-1]);
  if (!skip.has('left')) builder.quad([x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1],[-1,0,0]);
  if (!skip.has('right')) builder.quad([x1,y0,z1],[x1,y1,z1],[x1,y1,z0],[x1,y0,z0],[1,0,0]);
}

function cylinder(builder, radius, height, segments = 24, radiusTop = radius, center = [0, 0, 0]) {
  for (let i = 0; i < segments; i += 1) {
    const a = i / segments * TAU, b = (i + 1) / segments * TAU;
    const p0 = [center[0] + Math.cos(a) * radius, center[1], center[2] + Math.sin(a) * radius];
    const p1 = [center[0] + Math.cos(b) * radius, center[1], center[2] + Math.sin(b) * radius];
    const p2 = [center[0] + Math.cos(b) * radiusTop, center[1] + height, center[2] + Math.sin(b) * radiusTop];
    const p3 = [center[0] + Math.cos(a) * radiusTop, center[1] + height, center[2] + Math.sin(a) * radiusTop];
    const slope = (radius - radiusTop) / height;
    [p0, p1, p2, p3].forEach((p) => {
      const length = Math.hypot(1, slope);
      builder.vertex(p, [Math.cos((a + b) / 2) / length, slope / length, Math.sin((a + b) / 2) / length], [i / segments, (p[1] - center[1]) / height]);
    });
    const start = builder.positions.length / 3 - 4;
    builder.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    const centerBottom = builder.vertex(center,[0,-1,0],[.5,.5]);
    const bottomA = builder.vertex(p0,[0,-1,0],[Math.cos(a)*.5+.5,Math.sin(a)*.5+.5]);
    const bottomB = builder.vertex(p1,[0,-1,0],[Math.cos(b)*.5+.5,Math.sin(b)*.5+.5]);
    builder.indices.push(centerBottom, bottomB, bottomA);
    const centerTop = builder.vertex([center[0],center[1] + height,center[2]],[0,1,0],[.5,.5]);
    const topA = builder.vertex(p3,[0,1,0],[Math.cos(a)*.5+.5,Math.sin(a)*.5+.5]);
    const topB = builder.vertex(p2,[0,1,0],[Math.cos(b)*.5+.5,Math.sin(b)*.5+.5]);
    builder.indices.push(centerTop, topA, topB);
  }
}

function uvSphere(builder, radius, height, segments = 24, rings = 12) {
  for (let y = 0; y < rings; y += 1) {
    for (let x = 0; x < segments; x += 1) {
      const point = (u, v) => {
        const phi = v * Math.PI, theta = u * TAU;
        const p = [Math.sin(phi) * Math.cos(theta) * radius, height / 2 + Math.cos(phi) * height / 2, Math.sin(phi) * Math.sin(theta) * radius];
        const n = [Math.sin(phi) * Math.cos(theta), Math.cos(phi) * 2, Math.sin(phi) * Math.sin(theta)];
        const length = Math.hypot(...n) || 1;
        builder.vertex(p, n.map((value) => value / length), [u, 1 - v]);
      };
      point(x / segments, y / rings); point((x + 1) / segments, y / rings); point((x + 1) / segments, (y + 1) / rings); point(x / segments, (y + 1) / rings);
      const start = builder.positions.length / 3 - 4;
      builder.indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
    }
  }
}

function groundAndCenter(builder) {
  const count = builder.positions.length / 3;
  if (!count) return { x: 0, y: 0, z: 0 };
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < count; index += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = builder.positions[index * 3 + axis];
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  }
  const offset = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
  for (let index = 0; index < builder.positions.length; index += 3) {
    for (let axis = 0; axis < 3; axis += 1) builder.positions[index + axis] -= offset[axis];
  }
  return { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] };
}

export function createProceduralMesh(shape = 'crate', requestedDimensions = null) {
  const builder = meshBuilder();
  let dimensions = { x: 1, y: 1, z: 1 };
  let collider = 'Box';
  if (shape === 'cube') {
    box(builder, [0, .5, 0], [1, 1, 1]);
  } else if (shape === 'sphere') {
    uvSphere(builder, .5, 1, 24, 12); collider = 'Sphere';
  } else if (shape === 'cylinder') {
    cylinder(builder, .5, 1, 24); collider = 'Cylinder';
  } else if (shape === 'plane') {
    builder.quad([-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5], [0, 1, 0]); collider = 'Mesh';
  } else if (shape === 'crate') {
    box(builder, [0,.5,0], [1,1,1]);
    const brace = meshBuilder();
    box(brace, [0,.5,0], [1.04,.1,1.04]);
    const offset = builder.positions.length / 3;
    builder.positions.push(...brace.positions); builder.normals.push(...brace.normals); builder.uvs.push(...brace.uvs);
    builder.indices.push(...brace.indices.map((index) => index + offset));
    dimensions = { x: 1.04, y: 1, z: 1.04 };
  } else if (shape === 'pillar') {
    cylinder(builder, .42, 2.4, 20, .32); dimensions = { x: .84, y: 2.4, z: .84 }; collider = 'Cylinder';
  } else if (shape === 'platform') {
    box(builder, [0,.1,0], [2,.2,2]); box(builder, [0,-.15,0], [1.5,.3,1.5]); dimensions = { x: 2, y: .5, z: 2 };
  } else if (shape === 'drone') {
    uvSphere(builder, .55, .42, 20, 10);
    box(builder, [0,.18,0], [1.8,.08,.16]); box(builder, [0,.18,0], [.16,.08,1.8]);
    [[-.82,.18,-.82],[.82,.18,-.82],[-.82,.18,.82],[.82,.18,.82]].forEach(([x,y,z]) => cylinder(builder, .28, .035, 16, .28, [x,y,z]));
    dimensions = { x: 2.2, y: .65, z: 2.2 }; collider = 'Sphere';
  } else if (shape === 'arch') {
    box(builder, [-.7,1,0], [.35,2,.45]); box(builder, [.7,1,0], [.35,2,.45]); box(builder, [0,2,0], [1.75,.35,.45]);
    dimensions = { x: 1.75, y: 2.175, z: .45 };
  } else {
    cylinder(builder, .12, 1.5, 12, .09);
    const foliageStart = builder.positions.length / 3;
    uvSphere(builder, .85, 1.25, 20, 10);
    const count = builder.positions.length / 3;
    for (let i = foliageStart; i < count; i += 1) builder.positions[i * 3 + 1] += 1.35;
    dimensions = { x: 1.7, y: 2.975, z: 1.7 }; collider = 'Capsule';
  }
  for (let index = 0; index < builder.indices.length; index += 3) {
    const swap = builder.indices[index + 1];
    builder.indices[index + 1] = builder.indices[index + 2];
    builder.indices[index + 2] = swap;
  }
  dimensions = groundAndCenter(builder);
  const target = requestedDimensions && ['x', 'y', 'z'].every((axis) => Number.isFinite(Number(requestedDimensions[axis])) && Number(requestedDimensions[axis]) >= 0)
    ? Object.fromEntries(['x', 'y', 'z'].map((axis) => [axis, Math.min(100, Number(requestedDimensions[axis]))])) : null;
  if (target) {
    const axes = ['x', 'y', 'z'];
    const factors = axes.map((axis) => dimensions[axis] > 0.000001 ? target[axis] / dimensions[axis] : 1);
    for (let index = 0; index < builder.positions.length; index += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        builder.positions[index + axis] *= factors[axis];
        builder.normals[index + axis] /= factors[axis] || 1;
      }
      const length = Math.hypot(...builder.normals.slice(index, index + 3)) || 1;
      for (let axis = 0; axis < 3; axis += 1) builder.normals[index + axis] /= length;
    }
    if (shape === 'plane') builder.positions = builder.positions.map((value, index) => index % 3 === 1 ? 0 : value);
    dimensions = groundAndCenter(builder);
    dimensions = { ...dimensions, ...Object.fromEntries(axes.map((axis, index) => [axis, shape === 'plane' && index === 1 ? 0 : target[axis]])) };
  }
  const vertexCount = builder.positions.length / 3;
  return { ...builder, dimensions, collider, triangles: builder.indices.length / 3, vertices: vertexCount };
}

function jsonChunk(value) {
  const source = new TextEncoder().encode(JSON.stringify(value));
  const bytes = new Uint8Array(Math.ceil(source.length / 4) * 4);
  bytes.set(source); bytes.fill(0x20, source.length);
  return bytes;
}

function binaryChunk(bytes) {
  const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
  padded.set(bytes); return padded;
}

function chunk(view, offset, bytes, type) {
  view.setUint32(offset, bytes.length, true); view.setUint32(offset + 4, type, true);
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);
}

export function meshToGlb(mesh, options = {}) {
  const positions = new Float32Array(mesh.positions);
  const normals = new Float32Array(mesh.normals);
  const uvs = new Float32Array(mesh.uvs);
  const indices = new Uint16Array(mesh.indices);
  const binary = binaryChunk(new Uint8Array(positions.byteLength + normals.byteLength + uvs.byteLength + indices.byteLength));
  const view = new DataView(binary.buffer);
  let offset = 0;
  const write = (array) => { binary.set(new Uint8Array(array.buffer), offset); const at = offset; offset += array.byteLength; return at; };
  const positionOffset = write(positions), normalOffset = write(normals), uvOffset = write(uvs), indexOffset = write(indices);
  const color = options.color || '#d5f27c';
  const rgb = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16) / 255);
  const metallic = Number(options.metallic ?? .25), roughness = Number(options.roughness ?? .55);
  const emissive = Number(options.emissive ?? 0);
  const gltf = {
    asset: { version: '2.0', generator: 'Sovereign Self Builder' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: options.name || 'Sovereign_Asset', mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ name: options.style || 'Sovereign PBR', pbrMetallicRoughness: { baseColorFactor: [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness }, emissiveFactor: rgb.map((value) => Math.min(1, value * emissive)), doubleSided: options.shape === 'plane', ...(emissive > 1 ? { extensions: { KHR_materials_emissive_strength: { emissiveStrength: emissive } } } : {}) }],
    ...(emissive > 1 ? { extensionsUsed: ['KHR_materials_emissive_strength'] } : {}),
    buffers: [{ byteLength: binary.length }],
    bufferViews: [
      { buffer: 0, byteOffset: positionOffset, byteLength: positions.byteLength, target: 34962 }, { buffer: 0, byteOffset: normalOffset, byteLength: normals.byteLength, target: 34962 },
      { buffer: 0, byteOffset: uvOffset, byteLength: uvs.byteLength, target: 34962 }, { buffer: 0, byteOffset: indexOffset, byteLength: indices.byteLength, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', min: [0,1,2].map((axis) => Math.min(...mesh.positions.filter((_, i) => i % 3 === axis))), max: [0,1,2].map((axis) => Math.max(...mesh.positions.filter((_, i) => i % 3 === axis))) },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5126, count: uvs.length / 2, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: indices.length, type: 'SCALAR' },
    ],
  };
  const json = jsonChunk(gltf);
  const total = 12 + 8 + json.length + 8 + binary.length;
  const output = new Uint8Array(total);
  const outputView = new DataView(output.buffer);
  outputView.setUint32(0, 0x46546c67, true); outputView.setUint32(4, 2, true); outputView.setUint32(8, total, true);
  output.set(chunk(outputView, 12, json, 0x4e4f534a), 20);
  output.set(chunk(outputView, 20 + json.length, binary, 0x004e4942), 28 + json.length);
  return output;
}

export function downloadBytes(bytes, name, type = 'model/gltf-binary') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
