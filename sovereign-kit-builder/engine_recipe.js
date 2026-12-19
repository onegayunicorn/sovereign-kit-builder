const finite = (value, fallback, min = 0, max = 100000) => {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

const slug = (value) => String(value || 'sovereign_level').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'sovereign_level';
const categoryFolder = (category) => category === 'Characters' ? 'Characters' : category === 'Pickups/UI' ? 'Pickups_UI' : category === 'Props' ? 'Props' : 'Environment';

export function physicsForAsset(asset, frictionMap = {}) {
  const physics = asset?.contract?.physics && typeof asset.contract.physics === 'object' ? asset.contract.physics : {};
  const legacy = Array.isArray(frictionMap[asset?.id]) ? frictionMap[asset.id] : [];
  const mass = finite(physics.mass, finite(asset?.mass, 0, 0, 100000), 0, 100000);
  const legacyFriction = finite(physics.friction, 0.6, 0, 1);
  const staticFriction = finite(physics.staticFriction, finite(legacy[0], legacyFriction, 0, 1), 0, 1);
  const dynamicFriction = finite(physics.dynamicFriction, finite(legacy[1], legacyFriction, 0, 1), 0, 1);
  return {
    mass: Number(mass.toFixed(3)),
    is_static: Boolean(physics.isStatic ?? physics.is_static ?? mass === 0),
    static_friction: Number(staticFriction.toFixed(3)),
    dynamic_friction: Number(dynamicFriction.toFixed(3)),
    friction: Number(dynamicFriction.toFixed(3)),
    restitution: Number(finite(physics.restitution, finite(physics.bounciness, mass > 0 ? 0.1 : 0, 0, 1), 0, 1).toFixed(3)),
    collider: String(asset?.contract?.collider || asset?.collider || 'Box'),
    tags: Array.isArray(physics.tags) ? physics.tags.map((tag) => String(tag).slice(0, 48)).filter(Boolean).slice(0, 16) : [],
  };
}

export function buildPhysicsRegistry(assets = [], frictionMap = {}) {
  return {
    schemaVersion: 2,
    units: { mass: 'kg', friction: 'unitless', restitution: 'unitless' },
    frictionModel: 'Coulomb',
    assets: assets.map((asset) => ({ id: asset.id, category: asset.category, ...physicsForAsset(asset, frictionMap) })),
  };
}

export function enrichAssetsWithPhysics(assets = [], frictionMap = {}) {
  return assets.map((asset) => ({ ...asset, physics: physicsForAsset(asset, frictionMap) }));
}

export function buildAssetManifest({ draft = {}, root = 'GameAssets', assets = [], frictionMap = {} } = {}) {
  const mappedAssets = assets.map((asset) => {
    const contract = asset.contract && typeof asset.contract === 'object' ? asset.contract : null;
    const folder = categoryFolder(asset.category);
    const lod = contract?.lod || {};
    return {
      id: asset.id,
      category: asset.category,
      model_rel_path: asset.modelPath || `Models/${folder}/${asset.id}.glb`,
      prefab_rel_path: `Prefabs/${asset.id}.prefab`,
      collider_type: contract?.collider || asset.collider || 'Box',
      rig_type: asset.id === 'pioneer_avatar_suit' ? 'Humanoid' : asset.id === 'patrol_drone_sentry' ? 'Generic' : 'None',
      geometry: { triangles: Math.max(0, Math.round(Number(contract?.geometry?.triangles ?? asset.tris) || 0)), vertices: Math.max(0, Math.round(Number(contract?.geometry?.vertices ?? asset.verts) || 0)) },
      dimensions: contract?.dimensions || null,
      pivot: contract?.pivot || { x: 0, y: 0, z: 0 },
      coordinate_system: contract?.coordinateSystem || 'Y-up right-handed metric',
      pbr: contract?.pbr || { albedo: 'pending', orm: 'pending', normal: 'pending' },
      lod: { lod0_ratio: finite(lod['0'], 1, 0.01, 1), lod1_ratio: finite(lod['1'], 0.4, 0.01, 1), lod2_ratio: finite(lod['2'], finite(asset.lod, 0.15, 0.01, 1), 0.01, 1), draco: true },
      physics: physicsForAsset(asset, frictionMap),
      placement_rules: contract?.placementRules || null,
      contract_schema_version: contract?.schemaVersion || null,
    };
  });
  const categories = {};
  mappedAssets.forEach((asset) => { const key = asset.category === 'Pickups/UI' ? 'Pickups_UI' : asset.category; categories[key] = (categories[key] || 0) + 1; });
  return {
    schemaVersion: 2,
    version: '1.9.0',
    theme: draft.theme || '',
    runtime: draft.runtime || 'Unity 2022.3 LTS',
    projectRoot: root,
    project: { name: draft.projectName || 'Sovereign Kit', version: '1.9.0', engine_targets: ['Unity_2022_3_LTS', 'Godot_4'], coordinate_system: 'Y-up right-handed metric', license: 'CC-BY-4.0' },
    pipeline: { generator: 'Sovereign Kit Builder', provider_route: 'secure local bridge or deterministic offline staging', mesh_compression: 'Draco metadata; generated only when the optimizer is run', pbr_workflow: 'Metallic/Roughness ORM packed' },
    assets: mappedAssets,
    asset_catalog: { total_count: mappedAssets.length, categories, total_triangle_budget: mappedAssets.reduce((sum, asset) => sum + asset.geometry.triangles, 0), assets: mappedAssets },
    artifacts: { recipes: 'Recipes/build_recipe.json', level_recipe: 'Recipes/LevelAssemblyRecipe.json', physics_specs: 'Documentation/PhysicsSpecs.json', unity_importer: 'Assets/Editor/SovereignSceneAssembler.cs', unity_exporter: 'Assets/Editor/UnityPackageExporter.cs', godot_importer: 'addons/sovereign_importer/scene_assembler.gd', lod_optimizer: 'tools/lod_optimizer.py', creation_manifest: 'Creation/creation_manifest.json' },
    generated_for: { root, runtime: draft.runtime || 'Unity 2022.3 LTS', platform: draft.platform || 'Desktop / Console' },
  };
}

export function buildUnifiedLevelRecipe({ scene = [], assets = [], sceneName = 'Sector_04_Maintenance_Bay', gridSizeMeters = 2, frictionMap = {} } = {}) {
  const gridSize = finite(gridSizeMeters, 2, 0.25, 20);
  const assetMap = new Map(assets.map((asset) => [asset.id, asset]));
  const layout = scene.filter((node) => node && typeof node.assetId === 'string').map((node) => ({
    asset_id: node.assetId,
    grid_pos: [finite(node.x, 0, -10000, 10000), finite(node.y, 0, -10000, 10000), finite(node.z, 0, -10000, 10000)],
    rotation_y: finite(node.rotationY, 0, -360000, 360000),
  }));
  const nodes = layout.map((node) => {
    const asset = assetMap.get(node.asset_id) || { id: node.asset_id, category: 'Props', collider: 'Box', mass: 0 };
    return {
      ...node,
      position: node.grid_pos.map((value) => Number((value * gridSize).toFixed(4))),
      rotation_deg: node.rotation_y,
      model_rel_path: asset.modelPath || `Models/${categoryFolder(asset.category)}/${asset.id}.glb`,
      prefab_rel_path: `Prefabs/${asset.id}.prefab`,
      dimensions: asset.contract?.dimensions || null,
      collider_type: asset.contract?.collider || asset.collider || 'Box',
      physics: physicsForAsset(asset, frictionMap),
    };
  });
  const displayName = String(sceneName || 'Sovereign Level').trim().slice(0, 120) || 'Sovereign Level';
  return {
    schemaVersion: 2,
    schema_version: '1.0',
    level_id: slug(displayName),
    scene_name: displayName,
    grid_size_meters: gridSize,
    coordinate_system: 'Y-up right-handed metric',
    engine_targets: ['Unity_2022_3_LTS', 'Godot_4'],
    layout,
    nodes,
  };
}

export function phase9PipelineGuide() {
  return `# Phase 9 — Unified production pipeline\n\n## Shared source of truth\n\n\`Recipes/build_recipe.json\` contains catalog geometry, metric dimensions, pivots, PBR channel references, LOD ratios, placement rules, and physics for every registered asset. \`Documentation/PhysicsSpecs.json\` is generated from the same registry. \`Recipes/LevelAssemblyRecipe.json\` preserves the existing grid-based \`layout\` and adds a metric \`nodes\` array for engine importers. Each node includes its model and prefab paths, metric position, rotation, collider, dimensions, and physics contract.\n\n## Asset acceptance\n\nAI Create stores a prompt, edited brief, project-context snapshot, provider, timestamps, progress, events, and normalized contract in the persistent task store. Offline mode produces a deterministic contract proxy only; it does not claim a GLB exists. Review warnings and verify real model files before a production build. Accepted contracts enter the same catalog and recipe source as the original assets.\n\n## Unity\n\nCopy the generated project files and imported models into a Unity project. Import GLB through a supported importer or convert it to FBX, and ensure model/prefab paths in the recipe are present under \`Assets/\`. Run **Sovereign Kit / Assemble Active Scene** from the Editor menu. The assembler applies metric node transforms and supported collider/physics settings, saves a scene under \`Assets/Scenes/\`, and logs missing models instead of silently claiming success. Run the local bridge build only after Unity is installed and the target project is configured.\n\n## Godot 4\n\nOpen the generated files in a Godot 4 project with the GLB assets available under \`res://Models/\`. Run \`addons/sovereign_importer/scene_assembler.gd\` as an EditorScript. It reads the same level recipe, builds physics bodies and collision shapes from the contract, and saves a PackedScene under \`res://Scenes/\`. Missing assets are reported and skipped.\n\n## Local bridge and offline mode\n\nKeep \`MESHY_API_KEY\` in the local daemon environment. The browser sends prompts only to the configured bridge; it never receives the provider credential. Set \`SOVEREIGN_WORKSPACE_ROOT\` to the directory the daemon may write, and set \`SOVEREIGN_ALLOWED_ORIGINS\` to the app origin allowed to call localhost. With no bridge or provider, choose **Offline deterministic contract**; tasks remain \`offline_staged\` with unknown progress and can be dispatched later.\n\n## Verification\n\nThe scene recipe contains both grid-space coordinates for the browser and metric-space positions for engines. The WFC solver uses seeded weighted choices, socket propagation, backtracking, and a compatibility check before returning a layout. Generated LOD ratios and Draco metadata describe requested targets; run the optimizer to create actual LOD meshes. A \`.unitypackage\` or Godot export build requires the corresponding engine installation and a configured project.\n`;
}
