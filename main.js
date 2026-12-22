import { createDashboard } from './dashboard.js';
import { createPhase6, getPhase6Files } from './phase6.js';
import { createPhase7, getPhase7Files } from './phase7.js';
import { ingestScript, builderScript, godotScript, spawnerScript, packerScript, lodOptimizerScript, daemonScript } from './artifact_scripts.js';
import { buildAssetManifest, buildPhysicsRegistry, buildUnifiedLevelRecipe, enrichAssetsWithPhysics, phase9PipelineGuide } from './engine_recipe.js';
import { sceneAssemblerScript, godotSceneAssemblerScript, unityPackageExporterScript } from './engine_exporters.js';
import { createInspectorAnimator } from './inspector.js';
import { createAssetRegistryView } from './asset_registry_view.js';
import { createWorkspaceTools } from './workspace_tools.js';
import { createCreationWorkspace } from './creation_workspace.js';
import { contractToRegistryAsset } from './asset_contract.js';
import { buildProjectContext } from './creation_agent.js';
import { mountWorkspacePages } from './page_loader.js';
import { createExportTargetController, filterExportFiles } from './export_targets.js';
import { assetSeeds, frictionMap } from './asset_seeds.js';
import { createProjectStudio } from './project_studio.js';
import { fileBytes } from './project_files.js';
import { createExecutionController } from './execution_controller.js';
import { requestBridge } from './bridge_client.js';
import { prepareStandaloneRuntime } from './standalone_runtime.js';
import { createPublishController } from './publish_controller.js';
import { createLabStudio } from './lab_studio.js';
import { createImageTo3DController } from './image_to_3d.js';
import { createProductionController } from './production_controller.js';
import { createPortal } from './portal.js';
import { createPortalAnimation } from './portal_animation.js';
import { createPortalCharacter } from './portal_character.js';
import { createPortalNpcLab } from './portal_npc_lab.js';
import { createTripoWorkspace } from './tripo_workspace.js';

await prepareStandaloneRuntime();
const pagesMounted = await mountWorkspacePages();

const t = (key, values) => window.miniappI18n?.t(key, values) ?? key;

const DEFAULT_DRAFT = {
  projectName: 'Sci-Fi Research Outpost',
  theme: 'SciFi_Outpost',
  language: 'Python 3.11',
  runtime: 'Unity 2022.3 LTS',
  platform: 'Desktop / Console',
  requirements: 'Modular environment pieces\nRigged humanoid player and NPC\nPBR textures with engine-ready physics',
  includeDocker: true,
  includeCi: true,
};

let files = [];
let projectStudio;
let selectedFile = '';
let selectedAsset = assetSeeds[0].id;
let jobs = [];
let sceneLayout = [
  { assetId: 'floor_grate_2x2m', x: 0, y: 0, z: 0, rotationY: 0 },
  { assetId: 'floor_grate_2x2m', x: 1, y: 0, z: 0, rotationY: 0 },
  { assetId: 'floor_grate_2x2m', x: 0, y: 0, z: 1, rotationY: 0 },
  { assetId: 'floor_grate_2x2m', x: 1, y: 0, z: 1, rotationY: 0 },
  { assetId: 'wall_panel_solid_4m', x: -1, y: 0, z: 0, rotationY: 90 },
  { assetId: 'airlock_bulkhead_door', x: 2, y: 0, z: 0, rotationY: 270 },
  { assetId: 'crate_cargo_heavy', x: 0, y: 0.1, z: 1, rotationY: 45 },
  { assetId: 'pioneer_avatar_suit', x: 0, y: 0, z: 0, rotationY: 0 },
];
let sceneRotation = 0;
let selectedCell = null;
let toastTimer;
let dashboard;
let phase7;
let registryView;
let workspaceTools;
let creationWorkspace;
let executionController;
let labStudio;
let productionController;

const byId = (id) => document.getElementById(id);
const form = byId('briefForm');
const fileList = byId('fileList');
const previewContent = byId('previewContent');
const previewPath = byId('previewPath');
const previewType = byId('previewType');

function themeLabel(theme) {
  const key = { SciFi_Outpost: 'themes.scifi', Cyberpunk_City: 'themes.cyberpunk', Medieval_Fantasy: 'themes.medieval', Cozy_Village: 'themes.cozy' }[theme];
  return t(key || 'themes.scifi');
}

function getDraft() {
  return {
    projectName: byId('projectName').value.trim() || DEFAULT_DRAFT.projectName,
    theme: byId('theme').value,
    language: byId('language').value,
    runtime: byId('runtime').value,
    platform: byId('platform').value,
    requirements: byId('requirements').value,
    includeDocker: byId('includeDocker').checked,
    includeCi: byId('includeCi').checked,
  };
}

function applyDraft(draft) {
  byId('projectName').value = draft.projectName || DEFAULT_DRAFT.projectName;
  byId('theme').value = draft.theme || DEFAULT_DRAFT.theme;
  byId('language').value = draft.language || DEFAULT_DRAFT.language;
  byId('runtime').value = draft.runtime || DEFAULT_DRAFT.runtime;
  byId('platform').value = draft.platform || DEFAULT_DRAFT.platform;
  byId('requirements').value = draft.requirements || DEFAULT_DRAFT.requirements;
  byId('includeDocker').checked = draft.includeDocker !== false;
  byId('includeCi').checked = draft.includeCi !== false;
}

async function saveDraft() {
  try {
    if (window.miniappsAI?.storage) await window.miniappsAI.storage.setItem('sovereign-kit-draft', JSON.stringify(getDraft()));
  } catch (error) {
    console.warn('Draft could not be saved.', error);
  }
}

async function loadDraft() {
  try {
    const raw = window.miniappsAI?.storage ? await window.miniappsAI.storage.getItem('sovereign-kit-draft') : null;
    if (raw) applyDraft({ ...DEFAULT_DRAFT, ...JSON.parse(raw) });
  } catch (error) {
    applyDraft(DEFAULT_DRAFT);
  }
}

function readmeContent(draft, root) {
  const requirements = draft.requirements.split('\n').map((item) => item.trim()).filter(Boolean).map((item) => `- ${item}`).join('\n') || '- Modular, engine-ready asset kit';
  return `# 3D Game Asset Kit: ${draft.projectName}\n\n**Generated by Sovereign Kit Builder**  \n**Version:** 1.0.0  |  **Scale:** Metric (1 unit = 1 meter)  |  **Theme:** ${themeLabel(draft.theme)}\n\n## Overview\nThis package is a production handoff for Meshy generation, artist review, and ${draft.runtime} integration. It includes a shared recipe contract for Unity and Godot, validation metrics, PBR conventions, grounded pivots, and explicit physics metadata.\n\n## Creative brief\n${requirements}\n\n## Export standards\n- GLB with embedded PBR, plus FBX where the engine workflow requires it.\n- Y-up, right-handed coordinates; metric scale.\n- Props and architecture pivot from the ground or snap origin. Characters pivot between the feet.\n- Texture sets target 2K for heroes and 1K for props and modular pieces.\n\n## Directory map\n/${root}/\n├── Documentation/\n│   ├── README.md\n│   └── PhysicsSpecs.json\n├── Models/Environment/\n├── Models/Characters/\n├── Models/Pickups_UI/\n├── Textures/{BaseColor,Normal,ORM}/\n├── Rigging_Animation/Biped_Actions/\n├── Recipes/\n├── Materials/\n├── Prefabs/\n├── Scenes/\n└── metadata.json\n\n## Live execution\n1. Start sovereign-daemon.js locally on port 8420.\n2. Use the Live Execution Engine panel to test the bridge and sync this project to disk.\n3. Run the Unity or Godot build command only after the manifest passes validation.\n4. Inspect the generated recipe and physics contract before importing into a production project.\n\n## Generation notes\nUse the same art-style phrase, color palette, and light response in every Meshy prompt. Keep props between 300–1,500 triangles, characters between 3,000–8,000, and modular environment pieces between 500–2,500. Avoid floating parts, hidden geometry, text labels, and baked shadows.\n\n## Phase 5 assembly\n- Use Recipes/LevelAssemblyRecipe.json to reconstruct the sector on a 2 meter grid.\n- Generate LOD1 at 40% and LOD2 at 15% with tools/lod_optimizer.py; Draco compression is enabled in the recipe.\n- In Unity, run Meshy > Assemble Scene From Layout after importing the generated prefabs.\n- The web assembler can hot-reload an open local scene through POST /api/scene/hotreload.\n\n## License\nCC-BY-4.0. Replace this placeholder with any project-specific attribution before redistribution.\n`;
}

function physicsContent() {
  return JSON.stringify(buildPhysicsRegistry(assetSeeds, frictionMap), null, 2);
}

function modelPath(asset) {
  if (asset.category === 'Characters') return `Models/Characters/${asset.id}.glb`;
  if (asset.category === 'Pickups/UI') return `Models/Pickups_UI/${asset.id}.glb`;
  return `Models/Environment/${asset.id}.glb`;
}

function recipeContent(draft, root) {
  return JSON.stringify(buildAssetManifest({ draft, root, assets: assetSeeds, frictionMap }), null, 2);
}

function metadataContent(draft, root) {
  return JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', ...buildAssetManifest({ draft, root, assets: assetSeeds, frictionMap }) }, null, 2);
}

function levelRecipeContent() {
  return JSON.stringify(buildUnifiedLevelRecipe({ scene: sceneLayout, assets: assetSeeds, sceneName: byId('sceneName')?.value.trim() || 'Sector_04_Maintenance_Bay', gridSizeMeters: Number(byId('gridSize')?.value) || 2, frictionMap }), null, 2);
}

function buildFiles(draft) {
  const root = `GameAssets_${draft.theme}`;
  const next = [
    ...getPhase6Files(draft, root),
    ...getPhase7Files(draft, root),
    { path: 'README.md', group: 'Documentation', type: 'MD', content: readmeContent(draft, root).concat('\n\n', phase9PipelineGuide()) },
    { path: 'Documentation/Phase_9_Pipeline.md', group: 'Documentation', type: 'MD', content: phase9PipelineGuide() },
    { path: 'Documentation/PhysicsSpecs.json', group: 'Documentation', type: 'JSON', content: physicsContent() },
    { path: 'Recipes/build_recipe.json', group: 'Recipes & metadata', type: 'JSON', content: recipeContent(draft, root) },
    { path: 'Recipes/LevelAssemblyRecipe.json', group: 'World assembly', type: 'JSON', content: levelRecipeContent() },
    { path: 'metadata.json', group: 'Recipes & metadata', type: 'JSON', content: metadataContent(draft, root) },
    { path: 'tools/pipeline_ingest.py', group: 'Automation', type: 'PY', content: ingestScript(draft, root) },
    { path: 'tools/lod_optimizer.py', group: 'Automation', type: 'PY', content: lodOptimizerScript() },
    { path: 'Assets/Editor/SovereignSceneAssembler.cs', group: 'World assembly', type: 'CS', content: sceneAssemblerScript(root) },
    { path: 'tools/pbr_texture_packer.py', group: 'Automation', type: 'PY', content: packerScript() },
    { path: 'tools/meshy_worker.py', group: 'Automation', type: 'PY', content: `"""Minimal Meshy task worker. Keep API keys in the MESHY_API_KEY environment variable."""\nimport os\nimport time\nfrom pathlib import Path\nimport requests\n\nBASE_URL = "https://api.meshy.ai/openapi/v2"\nHEADERS = {"Authorization": f"Bearer {os.environ['MESHY_API_KEY']}", "Content-Type": "application/json"}\n\ndef create_task(prompt: str, target_polycount: int = 1500) -> str:\n    response = requests.post(f"{BASE_URL}/text-to-3d", headers=HEADERS, json={"prompt": prompt, "art_style": "realistic", "topology": "triangle", "target_polycount": target_polycount, "enable_pbr": True}, timeout=30)\n    response.raise_for_status()\n    data = response.json()
    return data.get("id") or data.get("result")\n\ndef poll_and_download(task_id: str, destination: Path, timeout: int = 600) -> Path:\n    started = time.time()\n    while time.time() - started < timeout:\n        response = requests.get(f"{BASE_URL}/tasks/{task_id}", headers=HEADERS, timeout=30)\n        response.raise_for_status()\n        data = response.json()\n        if data.get("status") == "SUCCEEDED":\n            destination.parent.mkdir(parents=True, exist_ok=True)\n            artifact = requests.get(data["output"]["model_urls"]["glb"], timeout=120)\n            artifact.raise_for_status()\n            destination.write_bytes(artifact.content)\n            return destination\n        if data.get("status") in {"FAILED", "CANCELED"}:\n            raise RuntimeError(f"Meshy task stopped: {data.get('status')}")\n        time.sleep(15)\n    raise TimeoutError(f"Meshy task {task_id} exceeded {timeout} seconds")\n` },
    { path: 'tests/test_manifest.py', group: 'Quality', type: 'PY', content: `import json\nfrom pathlib import Path\n\n\ndef test_recipe_manifest_has_engine_contract():\n    manifest = json.loads(Path("Recipes/build_recipe.json").read_text(encoding="utf-8"))\n    assert manifest["assets"]\n    for asset in manifest["assets"]:\n        assert asset["id"]\n        assert asset["model_rel_path"].lower().endswith((".glb", ".gltf", ".fbx", ".obj"))\n        assert asset["collider_type"] in {"Box", "Sphere", "Capsule", "Convex Hull", "Convex Mesh", "Mesh", "Cylinder", "Trigger", "Box x2", "Box Compound"}\n` },
    { path: 'Assets/Editor/MeshyAssetBuilder.cs', group: 'Automation', type: 'CS', content: builderScript(draft, root) },
    { path: 'Assets/Editor/UnityPackageExporter.cs', group: 'Automation', type: 'CS', content: unityPackageExporterScript(root) },
    { path: 'Assets/Scripts/Runtime/AssetRuntimeSpawner.cs', group: 'Automation', type: 'CS', content: spawnerScript() },
    { path: 'addons/sovereign_builder/builder.gd', group: 'Automation', type: 'GD', content: godotScript() },
    { path: 'addons/sovereign_importer/scene_assembler.gd', group: 'World assembly', type: 'GD', content: godotSceneAssemblerScript() },
    { path: 'package_release.sh', group: 'Deployment', type: 'SH', content: `#!/usr/bin/env bash\nset -euo pipefail\nROOT_DIR="./${root}"\nOUTPUT="${root}_v1.9.0.zip"\nfind "$ROOT_DIR" -name "*.DS_Store" -delete\nzip -r "$OUTPUT" "$ROOT_DIR" -x "*.git*"\necho "Packaged $OUTPUT"\n` },
  ];
  next.push({ path: 'sovereign-daemon.js', group: 'Bridge', type: 'JS', content: daemonScript() });
  if (draft.includeDocker) next.push({ path: 'docker/Dockerfile', group: 'Deployment', type: 'DOCKER', content: `FROM ubuntu:22.04\nENV DEBIAN_FRONTEND=noninteractive\nRUN apt-get update && apt-get install -y python3 python3-pip zip && rm -rf /var/lib/apt/lists/*\nRUN pip3 install requests pillow\nWORKDIR /workspace\nCOPY . /workspace\nRUN python3 tools/pipeline_ingest.py\nRUN python3 -c "import json; json.load(open('Recipes/build_recipe.json'))"\nRUN bash package_release.sh\nCMD ["echo", "Sovereign package compilation complete."]\n` });
  if (draft.includeCi) next.push({ path: '.github/workflows/validate.yml', group: 'Deployment', type: 'YML', content: `name: Validate asset kit\non:\n  push:\n  pull_request:\njobs:\n  validate:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-python@v5\n        with:\n          python-version: '3.11'\n      - run: python tools/pipeline_ingest.py\n      - run: python -c "import json; json.load(open('Recipes/build_recipe.json'))"\n` });
  return filterExportFiles(next);
}

function populateSceneAssets() {
  const select = byId('sceneAssetSelect');
  if (!select) return;
  select.replaceChildren();
  assetSeeds.forEach((asset) => {
    const option = document.createElement('option');
    option.value = asset.id;
    option.textContent = asset.id.replaceAll('_', ' ');
    select.append(option);
  });
  select.value = selectedAsset;
  select.onchange = () => {
    selectedAsset = select.value;
    byId('inspectorSelect').value = selectedAsset;
    registryView.selectAsset(selectedAsset);
  };
}

function renderScene() {
  const grid = byId('sceneGrid');
  const list = byId('placementList');
  if (!grid || !list) return;
  const sceneStatus = byId('sceneStatus'); if (sceneStatus && !sceneStatus.classList.contains('dirty')) sceneStatus.querySelector('span').textContent = t('phase5.saved');
  grid.replaceChildren();
  const cells = [];
  for (let z = 2; z >= -2; z -= 1) {
    for (let x = -2; x <= 2; x += 1) {
      const cell = document.createElement('button');
      const placements = sceneLayout.filter((node) => node.x === x && node.z === z);
      cell.type = 'button';
      cell.className = `scene-cell${placements.length ? ' occupied' : ''}${selectedCell && selectedCell.x === x && selectedCell.z === z ? ' selected' : ''}`;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `${t('phase5.cell')} ${x}, ${z}`);
      cell.dataset.x = x;
      cell.dataset.z = z;
      const coord = document.createElement('small');
      coord.textContent = `${x},${z}`;
      cell.append(coord);
      placements.slice(0, 2).forEach((node) => {
        const badge = document.createElement('span');
        badge.textContent = getAsset(node.assetId).id.split('_').map((part) => part[0]).join('').slice(0, 3).toUpperCase();
        cell.append(badge);
      });
      cell.addEventListener('click', () => {
        selectedCell = { x, z };
        sceneLayout.push({ assetId: byId('sceneAssetSelect').value, x, y: 0, z, rotationY: sceneRotation });
        saveScene();
        renderScene();
        markSceneDirty();
      });
      cells.push(cell);
    }
  }
  grid.append(...cells);
  list.replaceChildren();
  byId('placementCount').textContent = sceneLayout.length;
  if (!sceneLayout.length) {
    const empty = document.createElement('li');
    empty.className = 'placement-empty';
    empty.textContent = t('phase5.empty');
    list.append(empty);
  } else {
    sceneLayout.slice(-8).reverse().forEach((node, index) => {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `${node.assetId.replaceAll('_', ' ')} · [${node.x}, ${node.z}]`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove-node';
      remove.textContent = '×';
      remove.setAttribute('aria-label', t('phase5.remove'));
      remove.addEventListener('click', () => {
        const targetIndex = sceneLayout.length - 1 - index;
        sceneLayout.splice(targetIndex, 1);
        saveScene();
        renderScene();
        markSceneDirty();
      });
      item.append(label, remove);
      list.append(item);
    });
  }
  dashboard?.refresh(); phase7?.refresh();
}

function markSceneDirty() {
  const status = byId('sceneStatus');
  status.classList.add('dirty');
  status.querySelector('span').textContent = t('phase5.dirty');
}

async function saveScene() {
  try {
    if (window.miniappsAI?.storage) await window.miniappsAI.storage.setItem('sovereign-kit-scene', JSON.stringify(sceneLayout));
  } catch (error) {
    console.warn('Scene could not be saved.', error);
  }
}

async function loadScene() {
  try {
    const raw = window.miniappsAI?.storage ? await window.miniappsAI.storage.getItem('sovereign-kit-scene') : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) sceneLayout = parsed.filter((node) => node && typeof node.assetId === 'string');
    }
  } catch (error) {
    sceneLayout = [];
  }
}

async function regenerateScene() {
  const job = addJob(t('jobs.regenerate'), t('jobs.regenerating'));
  const button = byId('regenerateSceneButton');
  button.disabled = true;
  const payload = { scene: JSON.parse(levelRecipeContent()), projectPath: byId('projectPath').value.trim() };
  try {
    const result = await requestBridge(bridgeBase(), '/api/scene/hotreload', payload);
    finishJob(job, 'success', result.status === 'accepted' ? t('jobs.hotReloaded') : t('jobs.recipeSent'));
    byId('sceneStatus').classList.remove('dirty');
    byId('sceneStatus').querySelector('span').textContent = t('phase5.synced');
    showToast(t('toast.sceneSynced'));
  } catch (error) {
    finishJob(job, 'success', t('jobs.recipeStaged'));
    byId('sceneStatus').classList.remove('dirty');
    byId('sceneStatus').querySelector('span').textContent = t('phase5.staged');
    showToast(t('toast.sceneStaged'));
  } finally {
    button.disabled = false;
  }
}

function rotateScene() {
  sceneRotation = (sceneRotation + 90) % 360;
  showToast(t('toast.rotated'));
}

function clearScene() {
  sceneLayout = [];
  saveScene();
  renderScene();
  markSceneDirty();
  showToast(t('toast.sceneCleared'));
}

function autoFillGround() {
  const occupied = new Set(sceneLayout.map((node) => `${node.x}:${node.z}`));
  let added = 0;
  for (let z = -2; z <= 2; z += 1) {
    for (let x = -2; x <= 2; x += 1) {
      if (occupied.has(`${x}:${z}`)) continue;
      sceneLayout.push({ assetId: 'floor_grate_2x2m', x, y: 0, z, rotationY: 0 });
      added += 1;
    }
  }
  saveScene();
  renderScene();
  markSceneDirty();
  showToast(t('toast.groundFilled', { count: added }));
}

function openLodFile() {
  const lodFile = files.find((file) => file.path === 'tools/lod_optimizer.py');
  if (lodFile) selectFile(lodFile.path);
  document.querySelector('.output-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  showToast(t('toast.lodReady'));
}

function downloadSceneRecipe() {
  downloadFile('LevelAssemblyRecipe.json', levelRecipeContent(), 'application/json');
  showToast(t('toast.sceneDownloaded'));
}

function renderFiles() {
  fileList.replaceChildren();
  const groups = [...new Set(files.map((file) => file.group))];
  groups.forEach((group) => {
    const heading = document.createElement('div');
    heading.className = 'file-group';
    heading.textContent = group;
    fileList.append(heading);
    files.filter((file) => file.group === group).forEach((file) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `file-item${file.path === selectedFile ? ' active' : ''}`;
      const icon = document.createElement('span');
      icon.className = 'file-icon';
      icon.textContent = file.type;
      const label = document.createElement('span');
      label.textContent = file.path.split('/').pop();
      button.append(icon, label);
      button.addEventListener('click', () => selectFile(file.path));
      fileList.append(button);
    });
  });
}

function selectFile(path) {
  const file = files.find((item) => item.path === path) || files[0];
  if (!file) return;
  selectedFile = file.path;
  previewPath.textContent = file.path;
  previewType.textContent = file.type;
  previewContent.textContent = file.binary ? t('studio.binaryPreview', { size: file.size || 0, type: file.type }) : String(file.content ?? '');
  renderFiles();
}

function updateStats() {
  byId('assetCount').textContent = assetSeeds.length;
  byId('fileCount').textContent = files.length;
  const folders = new Set(files.flatMap((file) => file.path.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'))));
  byId('folderCount').textContent = folders.size + 4;
}

function showToast(message) {
  const toast = byId('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

function downloadFile(name, content, mime = 'text/plain') {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content instanceof Uint8Array ? content : String(content ?? '')], { type: mime }));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function getAsset(id) {
  return assetSeeds.find((asset) => asset.id === id) || assetSeeds[0];
}

function renderJobs() {
  const timeline = byId('jobTimeline');
  timeline.replaceChildren();
  byId('jobCount').textContent = jobs.length;
  if (!jobs.length) {
    const empty = document.createElement('li');
    empty.className = 'job-empty';
    empty.textContent = t('execution.noJobs');
    timeline.append(empty);
    return;
  }
  jobs.slice(-6).reverse().forEach((job) => {
    const item = document.createElement('li');
    item.className = `job-item ${job.state}`;
    const dot = document.createElement('span');
    dot.className = 'job-dot';
    const copy = document.createElement('span');
    copy.className = 'job-copy';
    const title = document.createElement('strong');
    title.textContent = job.title;
    const detail = document.createElement('small');
    detail.textContent = job.detail;
    copy.append(title, detail);
    item.append(dot, copy);
    timeline.append(item);
  });
}

function addJob(title, detail, state = 'running') {
  const job = { id: `${Date.now()}-${Math.random()}`, title, detail, state };
  jobs.push(job);
  renderJobs();
  return job;
}

function finishJob(job, state, detail) {
  job.state = state;
  job.detail = detail;
  renderJobs();
}

function bridgeBase() {
  return byId('bridgeUrl').value.trim().replace(/\/$/, '');
}

function setBridgeStatus(state, key) {
  const status = byId('bridgeStatus');
  status.className = `bridge-status ${state}`;
  status.querySelector('span').textContent = t(key);
  dashboard?.refresh(state === 'online' ? 'online' : state === 'error' ? 'error' : 'offline');
}

function buildWorkspace() {
  const draft = getDraft();
  const baseFiles = creationWorkspace ? creationWorkspace.mergeProjectFiles(buildFiles(draft)) : buildFiles(draft);
  const studioFiles = projectStudio ? projectStudio.mergeFiles(baseFiles) : baseFiles;
  const labFiles = (labStudio?.getFiles() || []).map((file) => ({ ...file, path: `LabKit/${file.path}`, group: `Lab · ${file.group}` }));
  const productionFiles = (productionController?.getFiles() || []).map((file) => ({ ...file, group: `Production · ${file.group}` }));
  files = [...studioFiles, ...labFiles, ...productionFiles];
  selectedFile = files.some((file) => file.path === selectedFile) ? selectedFile : files[0]?.path || '';
  updateStats();
  renderFiles();
  selectFile(selectedFile);
  registryView.renderCatalog();
  registryView.populateInspector();
  const status = byId('buildStatus');
  status.classList.remove('busy');
  status.classList.add('complete');
  status.querySelector('span').textContent = t('output.complete');
  byId('projectPath').value = `./GameAssets_${draft.theme}`;
  dashboard?.refresh();
  saveDraft();
  showToast(t('toast.built', { count: files.length }));
}

function resetWorkspace() {
  applyDraft(DEFAULT_DRAFT);
  buildWorkspace();
  showToast(t('toast.reset'));
}

async function copySelected() {
  if (!previewContent.textContent) return;
  try {
    await navigator.clipboard.writeText(previewContent.textContent);
    showToast(t('toast.copied'));
  } catch (error) {
    showToast(t('toast.copyError'));
  }
}

function downloadManifest() {
  const recipe = files.find((file) => file.path === 'Recipes/build_recipe.json');
  if (!recipe) return;
  downloadFile('build_recipe.json', recipe.content, 'application/json');
  showToast(t('toast.manifest'));
}

async function init() {
  await loadDraft();
  await loadScene();
  executionController = createExecutionController({
    t,
    getFiles: () => files,
    getBridgeUrl: bridgeBase,
    getProjectPath: () => byId('projectPath').value.trim(),
    addJob,
    finishJob,
    setBridgeStatus,
    notify: showToast,
  });
  dashboard = createDashboard({
    t,
    getAssets: () => assetSeeds,
    getAsset,
    getScene: () => sceneLayout,
    getDraft,
    actions: {
      notify: showToast,
      getBridgeState: () => byId('bridgeStatus').classList.contains('online') ? 'online' : 'offline',
      clearScene,
      rotateScene,
      autoFillGround,
      downloadSceneRecipe,
      syncProject: () => executionController.syncProject(),
      testBridge: () => executionController.testBridge(),
      executeBuild: (engine) => executionController.executeBuild(engine),
      openLodFile,
      syncTargets: () => createExportTargetController({ t, getTargetEngine: () => dashboard?.getTargetEngine(), buildWorkspace, notify: showToast }).syncTargets(),
      syncFormats: buildWorkspace,
    },
  });
  const phase6 = createPhase6({
    t,
    getAssets: () => assetSeeds,
    getScene: () => sceneLayout,
    getBridgeUrl: bridgeBase,
    getProjectPath: () => byId('projectPath').value.trim(),
    setScene: (nextScene) => { sceneLayout = nextScene; },
    saveScene,
    renderScene,
    markSceneDirty,
    downloadFile,
    notify: showToast,
  });
  phase7 = createPhase7({
    t,
    getAssets: () => assetSeeds,
    getScene: () => sceneLayout,
    getGridSize: () => Number(byId('gridSize')?.value) || 2,
    getBridgeUrl: bridgeBase,
    getLevelRecipe: () => JSON.parse(levelRecipeContent()),
    downloadFile,
    notify: showToast,
  });
  registryView = createAssetRegistryView({
    assets: assetSeeds,
    getAsset,
    getSelected: () => selectedAsset,
    setSelected: (id) => { selectedAsset = id; },
    t,
  });
  creationWorkspace = createCreationWorkspace({
    t,
    getProjectContext: () => buildProjectContext({ draft: getDraft(), targetEngine: dashboard?.getTargetEngine(), gridSizeMeters: Number(byId('gridSize')?.value) || 2, assets: enrichAssetsWithPhysics(assetSeeds, frictionMap), scene: sceneLayout, levelRecipe: JSON.parse(levelRecipeContent()), projectPath: byId('projectPath').value.trim() }),
    getAssets: () => assetSeeds,
    getLevelRecipe: () => JSON.parse(levelRecipeContent()),
    getScene: () => sceneLayout,
    commitScene: async () => { await saveScene(); renderScene(); markSceneDirty(); },
    getBridgeUrl: bridgeBase,
    getProjectPath: () => byId('projectPath').value.trim(),
    onAddAsset: (contract) => {
      const asset = contractToRegistryAsset(contract);
      if (assetSeeds.some((item) => item.id === asset.id)) return;
      assetSeeds.push(asset);
      frictionMap[asset.id] = [contract.physics.staticFriction, contract.physics.dynamicFriction];
      populateSceneAssets();
    },
    onRebuild: buildWorkspace,
    downloadFile,
    notify: showToast,
  });
  await creationWorkspace.init();
  creationWorkspace.bind();
  createImageTo3DController({ t, getBridgeUrl: bridgeBase, notify: showToast }).bind();
  projectStudio = createProjectStudio({
    t,
    getAssets: () => assetSeeds,
    addAsset: (asset) => {
      const index = assetSeeds.findIndex((item) => item.id === asset.id);
      if (index >= 0) assetSeeds[index] = { ...assetSeeds[index], ...asset }; else assetSeeds.push(asset);
      frictionMap[asset.id] = [asset.physics?.staticFriction ?? .6, asset.physics?.dynamicFriction ?? .6];
      populateSceneAssets(); registryView.renderCatalog(); registryView.populateInspector();
    },
    removeAsset: (id) => {
      const index = assetSeeds.findIndex((asset) => asset.id === id && (asset.imported || asset.generated));
      if (index >= 0) assetSeeds.splice(index, 1);
      delete frictionMap[id];
      sceneLayout = sceneLayout.filter((node) => node.assetId !== id);
      if (selectedAsset === id) selectedAsset = assetSeeds[0]?.id || '';
      populateSceneAssets(); registryView.renderCatalog(); registryView.populateInspector(); renderScene(); saveScene();
    },
    selectAsset: (id) => { selectedAsset = id; registryView.selectAsset(id); },
    rebuild: buildWorkspace,
    notify: showToast,
  });
  await projectStudio.init();
  projectStudio.bind();
  dashboard.bind();
  phase6.bind();
  phase7.bind();
  populateSceneAssets();
  renderScene();
  setBridgeStatus('offline', 'execution.offline');
  byId('unityState').textContent = t('distribution.ready');
  byId('godotState').textContent = t('distribution.ready');
  renderJobs();
  buildWorkspace();
  workspaceTools = createWorkspaceTools({ t, getFiles: () => files, getDraft, notify: showToast });
  workspaceTools.bind();
  createPublishController({ t, notify: showToast, getFiles: () => files }).bind();
  labStudio = createLabStudio({ t, notify: showToast, getFiles: () => files, mergeFiles: buildWorkspace });
  labStudio.init();
  productionController = createProductionController({
    t,
    notify: showToast,
    getAssets: () => labStudio.getAssets(),
    getLabFiles: () => labStudio.getFiles(),
  });
  productionController.bind();
  createPortal({ t, notify: showToast }).bind();
  createPortalAnimation({ t, notify: showToast }).bind();
  createPortalCharacter({ t, notify: showToast }).bind();
  createPortalNpcLab({ t, notify: showToast }).bind();
  createTripoWorkspace({ t, notify: showToast }).bind();
  buildWorkspace();
  const inspectorAnimator = createInspectorAnimator({ getAsset, getSelectedAsset: () => selectedAsset });
  inspectorAnimator.start();
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const status = byId('buildStatus');
    status.classList.remove('complete');
    status.classList.add('busy');
    status.querySelector('span').textContent = t('output.building');
    setTimeout(buildWorkspace, 220);
  });
  byId('resetButton').addEventListener('click', resetWorkspace);
  byId('copyButton').addEventListener('click', copySelected);
  byId('downloadButton').addEventListener('click', () => {
    const file = files.find((item) => item.path === selectedFile);
    if (file) { downloadFile(file.path.split('/').pop(), fileBytes(file), file.mime || 'application/octet-stream'); showToast(t('toast.downloaded')); }
  });
  byId('bundleButton').addEventListener('click', () => {
    workspaceTools.downloadBundle();
  });
  byId('connectButton').addEventListener('click', () => executionController.testBridge());
  byId('syncButton').addEventListener('click', () => executionController.syncProject());
  byId('unityButton').addEventListener('click', () => executionController.executeBuild('unity'));
  byId('godotButton').addEventListener('click', () => executionController.executeBuild('godot'));
  byId('manifestButton').addEventListener('click', downloadManifest);
  byId('rotateSceneButton').addEventListener('click', rotateScene);
  byId('clearSceneButton').addEventListener('click', clearScene);
  byId('regenerateSceneButton').addEventListener('click', regenerateScene);
  byId('downloadSceneButton').addEventListener('click', downloadSceneRecipe);
}

if (pagesMounted) void init().then(() => { document.documentElement.dataset.sovereignReady = 'true'; }).catch((error) => { document.documentElement.dataset.sovereignReady = 'false'; console.error('Sovereign Kit Builder failed to initialize.', error); const box = byId('pageLoadError'); if (box) { const detail = byId('pageLoadErrorDetail'); const retry = byId('retryPagesButton'); if (detail) { detail.textContent = t('sourceBundle.bootError'); detail.hidden = false; } if (retry) retry.hidden = false; box.hidden = false; } });
