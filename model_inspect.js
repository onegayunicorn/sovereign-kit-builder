import { base64ToBytes } from './project_files.js';

const decoder = new TextDecoder();
const slug = (value) => String(value || 'imported_asset').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 70) || 'imported_asset';

export function isModelPath(path) {
  return /\.(glb|gltf|fbx|obj)$/i.test(path);
}

export function inspectModel(path, bytes) {
  const extension = path.split('.').pop().toLowerCase();
  const result = { triangles: 0, vertices: 0, meshes: 0, animations: 0, dimensions: null, inspected: false, note: 'engine_review' };
  try {
    if (extension === 'glb') {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (bytes.length < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) return { ...result, note: 'invalid_model' };
      const jsonLength = view.getUint32(12, true);
      if (view.getUint32(16, true) !== 0x4e4f534a || 20 + jsonLength > bytes.length) return { ...result, note: 'invalid_model' };
      const gltf = JSON.parse(decoder.decode(bytes.subarray(20, 20 + jsonLength)));
      const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
      const primitives = (gltf.meshes || []).flatMap((mesh) => Array.isArray(mesh.primitives) ? mesh.primitives : []);
      result.meshes = Array.isArray(gltf.meshes) ? gltf.meshes.length : 0;
      result.animations = Array.isArray(gltf.animations) ? gltf.animations.length : 0;
      result.vertices = primitives.reduce((sum, primitive) => sum + (accessors[primitive.attributes?.POSITION]?.count || 0), 0);
      result.triangles = primitives.reduce((sum, primitive) => {
        const count = primitive.indices !== undefined ? accessors[primitive.indices]?.count : accessors[primitive.attributes?.POSITION]?.count;
        return sum + Math.floor((count || 0) / 3);
      }, 0);
      const position = primitives.map((primitive) => accessors[primitive.attributes?.POSITION]).find((accessor) => accessor?.min && accessor?.max);
      if (position) result.dimensions = { x: position.max[0] - position.min[0], y: position.max[1] - position.min[1], z: position.max[2] - position.min[2] };
      result.inspected = true; result.note = 'inspected';
    } else if (extension === 'gltf') {
      const gltf = JSON.parse(decoder.decode(bytes));
      if (gltf.asset?.version !== '2.0') return { ...result, note: 'invalid_model' };
      const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
      const primitives = (gltf.meshes || []).flatMap((mesh) => Array.isArray(mesh.primitives) ? mesh.primitives : []);
      result.meshes = Array.isArray(gltf.meshes) ? gltf.meshes.length : 0;
      result.animations = Array.isArray(gltf.animations) ? gltf.animations.length : 0;
      result.vertices = primitives.reduce((sum, primitive) => sum + (accessors[primitive.attributes?.POSITION]?.count || 0), 0);
      result.triangles = primitives.reduce((sum, primitive) => sum + Math.floor((accessors[primitive.indices]?.count || accessors[primitive.attributes?.POSITION]?.count || 0) / 3), 0);
      result.inspected = true; result.note = 'inspected';
    } else if (extension === 'obj') {
      const source = decoder.decode(bytes);
      if (!/^\s*(v\s|o\s|g\s|#)/m.test(source)) return { ...result, note: 'invalid_model' };
      result.vertices = (source.match(/^\s*v\s+/gm) || []).length;
      result.triangles = (source.match(/^\s*f\s+.*$/gm) || []).reduce((sum, line) => sum + Math.max(1, line.trim().split(/\s+/).length - 3), 0);
      result.inspected = true; result.note = 'inspected';
    } else if (extension === 'fbx') {
      const header = decoder.decode(bytes.subarray(0, 23));
      if (bytes.length < 27 || (!header.startsWith('Kaydara FBX Binary') && !/^\s*;?\s*FBX/i.test(decoder.decode(bytes.subarray(0, 100))))) return { ...result, note: 'invalid_model' };
      result.note = 'engine_review';
    }
  } catch (error) {
    return { ...result, note: 'invalid_model' };
  }
  return result;
}

export function importedAsset(path, inspection, existingAssets) {
  const base = `imported_${slug(path.split('/').pop())}`;
  let id = base, suffix = 2;
  while (existingAssets.some((asset) => asset.id === id && asset.sourcePath !== path)) id = `${base}_${suffix++}`;
  const category = /character|player|npc|avatar/i.test(path) ? 'Characters' : /pickup|ui|icon/i.test(path) ? 'Pickups/UI' : /prop|crate|weapon|vehicle/i.test(path) ? 'Props' : 'Environment';
  const dimensions = inspection.dimensions || { x: 1, y: 1, z: 1 };
  const contract = {
    schemaVersion: 2, id, name: path.split('/').pop().replace(/\.[^.]+$/, '').replaceAll('_', ' '), category, type: 'asset',
    dimensions, pivot: { x: 0, y: 0, z: 0 }, coordinateSystem: 'Y-up right-handed metric', engine: 'unity',
    pbr: { albedo: 'embedded_or_engine_import', orm: 'engine_import', normal: 'embedded_or_engine_import' },
    geometry: { triangles: inspection.triangles, vertices: inspection.vertices, triangleBudget: Math.max(2500, inspection.triangles) },
    collider: 'Box', physics: { mass: 0, isStatic: true, friction: .6, staticFriction: .6, dynamicFriction: .6, restitution: 0, tags: ['imported'] },
    lod: { '0': 1, '1': .4, '2': .15 }, placementRules: { snapMeters: 1, groundedPivot: true }, modelUrl: null,
    validation: { status: inspection.note === 'inspected' ? 'warn' : 'warn', issues: [inspection.note === 'inspected' ? 'import_review' : 'engine_review'] },
  };
  return {
    id, category, labelKey: category === 'Characters' ? 'asset.character' : category === 'Pickups/UI' ? 'asset.pickup' : category === 'Props' ? 'asset.prop' : 'asset.environment',
    tris: inspection.triangles, verts: inspection.vertices, collider: 'Box', mass: 0, shape: 'crate', lod: .15,
    dimensions, physics: contract.physics, contract, imported: true, sourcePath: path, inspection: inspection.note,
    modelPath: path.startsWith('Models/') ? path : `Models/Imported/${path.split('/').pop()}`,
  };
}

export function modelBytesFromRecord(record) {
  return record?.bytes instanceof Uint8Array ? record.bytes : base64ToBytes(record?.base64 || '');
}
