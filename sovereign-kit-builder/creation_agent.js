const clean = (value, fallback = '', max = 240) => String(value ?? fallback).trim().slice(0, max);
const clamp = (value, fallback, min, max) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

function titleFromPrompt(prompt) {
  const ignored = new Set(['create', 'generate', 'design', 'make', 'build', 'a', 'an', 'the', 'for', 'with', 'using', 'on', 'in', 'and', 'of', 'to', 'existing', 'clean', 'engine', 'ready']);
  const words = String(prompt || '').toLowerCase().replace(/\b\d+(?:\.\d+)?\s*(?:m|metre|meter|metres|meters)\b/g, '').match(/[a-z0-9-]+/g) || [];
  const selected = words.filter((word) => !ignored.has(word)).slice(0, 5);
  if (!selected.length) return 'Generated Asset';
  return selected.map((word) => word.length < 4 ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)).join(' ');
}

function socketsForPrompt(prompt) {
  const text = String(prompt || '').toLowerCase();
  if (/floor|grate|tile/.test(text)) return { north: 'F', east: 'F', south: 'F', west: 'F' };
  if (/door|airlock|bulkhead/.test(text)) return { north: 'D', east: 'F', south: 'D', west: 'V' };
  if (/wall|panel/.test(text)) return { north: 'W', east: 'F', south: 'W', west: 'V' };
  return null;
}

function categoryFor(prompt, type) {
  const text = String(prompt || '').toLowerCase();
  if (/character|humanoid|npc|avatar|drone/.test(text)) return 'Characters';
  if (/pickup|keycard|battery|collectible|holo sign/.test(text)) return 'Pickups/UI';
  if (type === 'sector' || type === 'kit' || /environment|floor|wall|door|airlock|outpost|terrain/.test(text)) return 'Environment';
  return 'Props';
}

function stateEvent(state, code, now) {
  return { at: now, state, code };
}

function makeId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch (error) {
    // The timestamp fallback also works in restricted previews.
  }
  return `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function parseCreationPrompt(promptValue, projectContext = {}) {
  const prompt = clean(promptValue, '', 2000);
  const text = prompt.toLowerCase();
  const type = /sector|level|world|dungeon|outpost/.test(text) ? 'sector' : /\bkit\b|set of|modular set/.test(text) ? 'kit' : /\bprop\b|crate|barricade|container/.test(text) ? 'prop' : 'asset';
  const scaleMatch = text.match(/\b(\d+(?:\.\d+)?)\s*(?:m|metre|meter|metres|meters)\b/);
  const scale = clamp(scaleMatch?.[1], clamp(projectContext.gridSizeMeters, 2, 0.25, 20), 0.1, 100);
  const engine = projectContext.targetEngine === 'godot' ? 'godot' : 'unity';
  const collider = /character|humanoid|avatar/.test(text) ? 'Capsule' : /sphere|orb|drone/.test(text) ? 'Sphere' : /convex/.test(text) ? 'Convex Mesh' : 'Box';
  const targetCount = text.match(/\b(\d{3,6})\s*(?:tris?|triangles?|polygons?)\b/);
  const category = categoryFor(prompt, type);
  const physicsDefaults = projectContext.physicsDefaults && typeof projectContext.physicsDefaults === 'object' ? projectContext.physicsDefaults : {};
  const style = /cyberpunk/.test(text) ? 'cyberpunk' : /abandoned|damaged|ruined|worn/.test(text) ? 'abandoned industrial' : /medieval|fantasy/.test(text) ? 'stylized medieval fantasy' : /industrial|factory/.test(text) ? 'industrial' : /sci[ -]?fi|outpost|airlock|space/.test(text) ? 'hard-surface sci-fi' : clean(projectContext.theme, 'industrial sci-fi', 80);
  const materials = /wood|timber/.test(text) ? ['ORM-packed PBR', 'weathered timber', 'painted metal'] : ['ORM-packed PBR', 'brushed alloy', 'edge wear'];
  const brief = {
    type,
    name: titleFromPrompt(prompt),
    category,
    style,
    scale,
    targetEngine: engine,
    materials,
    triangleBudget: clamp(targetCount?.[1], category === 'Characters' ? 5000 : type === 'sector' ? 18000 : 2500, 100, 1000000),
    physics: {
      collider,
      mass: clamp(physicsDefaults.mass, category === 'Environment' ? 0 : 12, 0, 100000),
      friction: clamp(physicsDefaults.friction, 0.6, 0, 1),
      staticFriction: clamp(physicsDefaults.staticFriction, clamp(physicsDefaults.friction, 0.6, 0, 1), 0, 1),
      dynamicFriction: clamp(physicsDefaults.dynamicFriction, clamp(physicsDefaults.friction, 0.6, 0, 1), 0, 1),
      restitution: clamp(physicsDefaults.restitution, 0.1, 0, 1),
      tags: ['generated', category.toLowerCase().replaceAll('/', '-')],
    },
    lod: { '0': 1, '1': 0.4, '2': 0.15 },
    placementRules: { snapMeters: scale, groundedPivot: true, sockets: socketsForPrompt(prompt), notes: 'Align to the active metric grid; verify socket compatibility.' },
  };
  return brief;
}

export function buildProjectContext({ draft = {}, targetEngine = 'unity', gridSizeMeters = 2, assets = [], scene = [], levelRecipe = {}, projectPath = '' } = {}) {
  const known = new Set(assets.map((asset) => asset.id));
  const missingAssetReferences = scene.filter((node) => !known.has(node.assetId)).map((node) => node.assetId);
  return {
    projectName: clean(draft.projectName, 'Sovereign Kit', 120), theme: clean(draft.theme, 'SciFi_Outpost', 80), targetEngine: targetEngine === 'godot' ? 'godot' : 'unity',
    coordinateSystem: 'Y-up right-handed metric', gridSizeMeters: clamp(gridSizeMeters, 2, 0.25, 20),
    assetCatalog: assets.map((asset) => ({ id: asset.id, category: asset.category, triangles: asset.tris, collider: asset.collider, mass: asset.mass, physics: asset.physics || asset.contract?.physics || { mass: asset.mass || 0, friction: 0.6, staticFriction: 0.6, dynamicFriction: 0.6, restitution: 0.1 }, lod: asset.contract?.lod || { '0': 1, '1': 0.4, '2': Number(asset.lod) || 0.15 }, placementRules: asset.contract?.placementRules || null })),
    missingAssetReferences, activeScene: levelRecipe, projectPath: clean(projectPath, '', 240),
    materialConvention: 'Metallic/Roughness ORM packed PBR', triangleBudget: assets.reduce((sum, asset) => sum + (Number(asset.tris) || 0), 0),
    lodPolicy: { '0': 1, '1': 0.4, '2': 0.15, draco: true }, physicsDefaults: { collider: 'Box', mass: 0, friction: 0.6, staticFriction: 0.6, dynamicFriction: 0.6, restitution: 0.1 },
    manifestVersion: '1.9.0', exportTargets: ['Unity 2022.3 LTS', 'Godot 4'],
  };
}

export function createGenerationTask({ prompt, brief, context, provider = 'offline', retryOf = null }) {
  const now = new Date().toISOString();
  return {
    id: makeId(),
    schemaVersion: 1,
    prompt: clean(prompt, '', 2000),
    brief: brief && typeof brief === 'object' ? structuredClone(brief) : {},
    context: context && typeof context === 'object' ? structuredClone(context) : {},
    state: 'draft',
    provider: provider === 'meshy' ? 'meshy' : 'offline',
    providerTaskId: null,
    timestamps: { created: now, started: null, finished: null, updated: now },
    progress: null,
    error: null,
    output: { modelUrl: null, modelPath: null, contract: null, files: [] },
    manifestVersion: clean(context?.manifestVersion, '1.9.0', 24),
    catalogAdded: false,
    retryOf,
    events: [stateEvent('draft', 'task_created', now)],
  };
}
