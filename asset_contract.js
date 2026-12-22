const CATEGORIES = new Set(['Environment', 'Props', 'Characters', 'Pickups/UI']);
const COLLIDERS = new Set(['Box', 'Sphere', 'Capsule', 'Convex Mesh', 'Convex Hull', 'Mesh', 'Cylinder', 'Trigger']);
const ENGINES = new Set(['unity', 'godot']);

const cleanString = (value, fallback = '', max = 240) => String(value ?? fallback).trim().slice(0, max);
const finite = (value, fallback, min = 0, max = 100000) => {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const invalidNumber = (value, min, max) => value !== undefined && value !== null && value !== '' && (!Number.isFinite(Number(value)) || Number(value) < min || Number(value) > max);
const slug = (value) => cleanString(value, 'generated_asset', 120).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'generated_asset';
const safeUrl = (value) => {
  try {
    const url = new URL(String(value || ''));
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch (error) {
    return null;
  }
};

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

function stableHash(value) {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, '0');
}

function structuredCloneSafe(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error) {
    return {};
  }
}

export function normalizeAssetContract(input = {}) {
  const raw = input && typeof input === 'object' ? input : {};
  const name = cleanString(raw.name, 'Generated asset');
  const category = CATEGORIES.has(raw.category) ? raw.category : 'Props';
  const collider = COLLIDERS.has(raw.collider) ? raw.collider : 'Box';
  const engine = ENGINES.has(raw.engine) ? raw.engine : 'unity';
  const geometry = raw.geometry && typeof raw.geometry === 'object' ? raw.geometry : {};
  const physics = raw.physics && typeof raw.physics === 'object' ? raw.physics : {};
  const dimensions = raw.dimensions && typeof raw.dimensions === 'object' ? raw.dimensions : {};
  const pivot = raw.pivot && typeof raw.pivot === 'object' ? raw.pivot : {};
  const pbr = raw.pbr && typeof raw.pbr === 'object' ? raw.pbr : {};
  const lod = raw.lod && typeof raw.lod === 'object' ? raw.lod : {};
  const issues = Array.isArray(raw.validation?.issues) ? raw.validation.issues.map((issue) => cleanString(issue, '', 80)).filter(Boolean) : [];
  const triangles = Math.round(finite(geometry.triangles, 900, 1, 1000000));
  const vertices = Math.round(finite(geometry.vertices, Math.max(3, Math.round(triangles * 0.65)), 3, 1000000));
  const mass = finite(physics.mass, 0, 0, 100000);
  const legacyFriction = finite(physics.friction, 0.6, 0, 1);
  const staticFriction = finite(physics.staticFriction, legacyFriction, 0, 1);
  const dynamicFriction = finite(physics.dynamicFriction, legacyFriction, 0, 1);
  const isStatic = typeof physics.isStatic === 'boolean' ? physics.isStatic : typeof physics.is_static === 'boolean' ? physics.is_static : mass === 0;
  const normalized = {
    schemaVersion: 2,
    id: slug(raw.id || name),
    name,
    category,
    type: cleanString(raw.type, 'asset', 24),
    dimensions: { x: finite(dimensions.x, 1, 0.01, 100), y: finite(dimensions.y, 1, 0.01, 100), z: finite(dimensions.z, 1, 0.01, 100) },
    pivot: { x: finite(pivot.x, 0, -100, 100), y: finite(pivot.y, 0, -100, 100), z: finite(pivot.z, 0, -100, 100) },
    coordinateSystem: 'Y-up right-handed metric',
    engine,
    pbr: { albedo: cleanString(pbr.albedo, 'pending', 200), orm: cleanString(pbr.orm, 'pending', 200), normal: cleanString(pbr.normal, 'pending', 200) },
    geometry: { triangles, vertices, triangleBudget: Math.round(finite(geometry.triangleBudget, 2500, 100, 1000000)) },
    collider,
    physics: {
      mass,
      isStatic,
      friction: dynamicFriction,
      staticFriction,
      dynamicFriction,
      restitution: finite(physics.restitution, finite(physics.bounciness, 0.1, 0, 1), 0, 1),
      tags: Array.isArray(physics.tags) ? physics.tags.map((tag) => cleanString(tag, '', 48)).filter(Boolean).slice(0, 16) : [],
    },
    lod: { '0': finite(lod['0'], 1, 0.01, 1), '1': finite(lod['1'], 0.4, 0.01, 1), '2': finite(lod['2'], 0.15, 0.01, 1) },
    placementRules: raw.placementRules && typeof raw.placementRules === 'object' ? structuredCloneSafe(raw.placementRules) : { snapMeters: 2 },
    modelUrl: safeUrl(raw.modelUrl),
    validation: { status: ['pass', 'warn', 'fail'].includes(raw.validation?.status) ? raw.validation.status : 'warn', issues: [...new Set(issues)] },
  };
  return normalized;
}

export function validateAssetContract(input, triangleBudget) {
  const raw = input && typeof input === 'object' ? input : {};
  const contract = normalizeAssetContract(raw);
  const issues = new Set(contract.validation.issues);
  const budget = Math.round(finite(triangleBudget, contract.geometry.triangleBudget, 100, 1000000));
  if (!cleanString(raw.name) || (!raw.id && !cleanString(raw.name))) issues.add('missing_identity');
  if (['x', 'y', 'z'].some((axis) => invalidNumber(raw.dimensions?.[axis], 0.01, 100))) issues.add('invalid_dimensions');
  if (invalidNumber(raw.geometry?.triangles, 1, 1000000) || invalidNumber(raw.geometry?.vertices, 3, 1000000)) issues.add('invalid_geometry');
  if (contract.geometry.triangles > budget) issues.add('triangle_budget_exceeded');
  if (!COLLIDERS.has(raw.collider || contract.collider)) issues.add('unsupported_collider');
  if (invalidNumber(raw.physics?.mass, 0, 100000) || invalidNumber(raw.physics?.friction, 0, 1) || invalidNumber(raw.physics?.staticFriction, 0, 1) || invalidNumber(raw.physics?.dynamicFriction, 0, 1) || invalidNumber(raw.physics?.restitution, 0, 1)) issues.add('invalid_physics');
  if (['0', '1', '2'].some((level) => invalidNumber(raw.lod?.[level], 0.01, 1)) || contract.lod['1'] > contract.lod['0'] || contract.lod['2'] > contract.lod['1']) issues.add('invalid_lod');
  if (['albedo', 'orm', 'normal'].some((channel) => !contract.pbr[channel] || contract.pbr[channel] === 'pending')) issues.add('pbr_maps_pending');
  if (!contract.modelUrl) issues.add('model_file_pending');
  const uniqueIssues = [...issues];
  const hardFailures = ['missing_identity', 'invalid_dimensions', 'invalid_geometry', 'unsupported_collider', 'invalid_physics', 'invalid_lod'];
  const status = raw.validation?.status === 'fail' || uniqueIssues.some((issue) => hardFailures.includes(issue)) ? 'fail' : uniqueIssues.length ? 'warn' : 'pass';
  return { ...contract, geometry: { ...contract.geometry, triangleBudget: budget }, validation: { status, issues: uniqueIssues } };
}

export function createOfflineAssetContract(brief, prompt, context = {}) {
  const type = cleanString(brief?.type, 'asset', 24);
  const name = cleanString(brief?.name, 'Generated asset');
  const category = CATEGORIES.has(brief?.category) ? brief.category : type === 'sector' || type === 'kit' ? 'Environment' : 'Props';
  const scale = finite(brief?.scale, finite(context?.gridSizeMeters, 2, 0.25, 20), 0.1, 100);
  let dimensions = { x: scale, y: scale, z: scale };
  if (/door|airlock/i.test(name)) dimensions = { x: scale, y: scale * 1.1, z: Math.max(0.12, scale * 0.14) };
  else if (/floor|grate|tile/i.test(name)) dimensions = { x: scale, y: Math.max(0.08, scale * 0.05), z: scale };
  else if (/character|humanoid|drone/i.test(name)) dimensions = { x: scale * 0.35, y: scale, z: scale * 0.35 };
  else if (type === 'sector') dimensions = { x: scale * 6, y: Math.max(0.1, scale * 0.06), z: scale * 6 };
  const triangleBudget = Math.round(finite(brief?.triangleBudget, type === 'sector' ? 18000 : 2500, 100, 1000000));
  const physicsBrief = brief?.physics && typeof brief.physics === 'object' ? brief.physics : {};
  const mass = finite(physicsBrief.mass, 0, 0, 100000);
  const legacyFriction = finite(physicsBrief.friction, 0.6, 0, 1);
  const lod = brief?.lod && typeof brief.lod === 'object' ? brief.lod : { '0': 1, '1': 0.4, '2': 0.15 };
  const placementRules = brief?.placementRules && typeof brief.placementRules === 'object' ? brief.placementRules : {};
  const identityInput = {
    prompt: String(prompt || ''),
    project: { name: context?.projectName || '', theme: context?.theme || '' },
    brief: { name, type, category, style: brief?.style || '', scale, targetEngine: brief?.targetEngine || 'unity', materials: brief?.materials || [], triangleBudget, physics: physicsBrief, lod, placementRules },
  };
  const promptHash = stableHash(stableStringify(identityInput));
  const identity = `${slug(name)}_${promptHash}`;
  const estimate = Math.min(triangleBudget, Math.max(300, Math.round(360 + String(prompt || '').length * 13 + scale * 170)));
  const sockets = placementRules.sockets;
  const contract = {
    id: `created_${identity}`,
    name,
    category,
    type,
    dimensions,
    pivot: { x: 0, y: 0, z: 0 },
    coordinateSystem: 'Y-up right-handed metric',
    engine: brief?.targetEngine,
    pbr: { albedo: 'pending', orm: 'pending', normal: 'pending' },
    geometry: { triangles: estimate, vertices: Math.round(estimate * 0.64), triangleBudget },
    collider: physicsBrief.collider || 'Box',
    physics: {
      mass,
      isStatic: typeof physicsBrief.isStatic === 'boolean' ? physicsBrief.isStatic : mass === 0,
      friction: finite(physicsBrief.dynamicFriction, legacyFriction, 0, 1),
      staticFriction: finite(physicsBrief.staticFriction, legacyFriction, 0, 1),
      dynamicFriction: finite(physicsBrief.dynamicFriction, legacyFriction, 0, 1),
      restitution: finite(physicsBrief.restitution, 0.1, 0, 1),
      tags: Array.isArray(physicsBrief.tags) ? physicsBrief.tags : ['generated', 'review-required'],
    },
    lod,
    placementRules: { snapMeters: finite(placementRules.snapMeters, scale, 0.25, 20), groundedPivot: true, ...(sockets ? { sockets, wfcWeight: finite(placementRules.wfcWeight, 1, 0.1, 10) } : {}), notes: cleanString(placementRules.notes, 'Grid-aligned; verify before production use.', 180) },
    modelUrl: null,
    validation: { status: 'warn', issues: ['offline_preview_only', 'pbr_maps_pending', 'model_file_pending'] },
  };
  return validateAssetContract(contract, triangleBudget);
}

export function contractToRegistryAsset(input) {
  const contract = normalizeAssetContract(input);
  const labelKey = contract.category === 'Environment' ? 'asset.environment' : contract.category === 'Characters' ? 'asset.character' : contract.category === 'Pickups/UI' ? 'asset.pickup' : 'asset.prop';
  const lower = `${contract.name} ${contract.id}`.toLowerCase();
  const shape = /door|airlock/.test(lower) ? 'door' : /floor|grate|tile/.test(lower) ? 'tile' : /wall|panel/.test(lower) ? 'wall' : /drum|barrel/.test(lower) ? 'drum' : /character|humanoid/.test(lower) ? 'character' : /drone|sphere/.test(lower) ? 'drone' : /battery/.test(lower) ? 'battery' : /card|keycard/.test(lower) ? 'card' : 'crate';
  return { id: contract.id, category: contract.category, labelKey, tris: contract.geometry.triangles, verts: contract.geometry.vertices, collider: contract.collider, mass: contract.physics.mass, shape, lod: contract.lod['2'], dimensions: contract.dimensions, physics: contract.physics, contract };
}
