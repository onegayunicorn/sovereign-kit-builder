export function ingestScript(draft, root) {
  return `"""Validate and prepare ${draft.projectName} artifacts for the sovereign engine pipeline."""\nfrom pathlib import Path\nimport json\n\nROOT = Path("${root}")\nFOLDERS = ["Documentation", "Models/Environment", "Models/Characters", "Models/Pickups_UI", "Textures/BaseColor", "Textures/Normal", "Textures/ORM", "Rigging_Animation/Biped_Actions", "Materials", "Prefabs", "Recipes", "Scenes"]\n\ndef initialize_structure() -> None:\n    for folder in FOLDERS:\n        (ROOT / folder).mkdir(parents=True, exist_ok=True)\n\ndef validate_manifest(path: Path) -> dict:\n    payload = json.loads(path.read_text(encoding="utf-8"))\n    assets = payload.get("assets", [])\n    if not assets:\n        raise ValueError("Manifest must contain at least one asset")\n    for asset in assets:\n        for field in ("id", "model_rel_path", "prefab_rel_path", "collider_type"):\n            if not asset.get(field):\n                raise ValueError(f"Missing {field} for {asset.get('id', 'unknown')}")\n    return payload\n\nif __name__ == "__main__":\n    initialize_structure()\n    manifest = validate_manifest(ROOT / "Recipes/build_recipe.json")\n    print(f"Validated {len(manifest['assets'])} recipes for ${draft.runtime}")\n`;
}

export function builderScript(draft, root) {
  return `#if UNITY_EDITOR\nusing UnityEditor;\nusing UnityEngine;\nusing System.IO;\n\npublic static class SovereignAssetBuilder\n{\n    [MenuItem("Sovereign/Build ${draft.projectName} Prefabs")]\n    public static void Build()\n    {\n        var recipePath = Path.Combine(Application.dataPath, "${root}/Recipes/build_recipe.json");\n        if (!File.Exists(recipePath)) { EditorUtility.DisplayDialog("Sovereign Kit", "Recipe manifest not found: " + recipePath, "OK"); return; }\n        Debug.Log("Recipe loaded. Configure materials, colliders, rigs, prefabs, and addressables from the manifest.");\n        AssetDatabase.Refresh();\n    }\n}\n#endif\n`;
}

export function godotScript() {
  return `@tool\nextends EditorScript\n\nconst RECIPE_PATH = "res://Recipes/build_recipe.json"\n\nfunc _run():\n    print("[Sovereign Godot] Ingesting assets from recipe...")\n    if not FileAccess.file_exists(RECIPE_PATH):\n        printerr("Recipe not found at: ", RECIPE_PATH)\n        return\n    var file = FileAccess.open(RECIPE_PATH, FileAccess.READ)\n    var json = JSON.new()\n    if json.parse(file.get_as_text()) != OK:\n        printerr("Recipe JSON could not be parsed")\n        return\n    for asset in json.data.get("assets", []):\n        print("[Sovereign Godot] Validated ", asset.get("id", "unknown"), " with ", asset.get("collider_type", "Box"), " collider")\n`;
}

export function spawnerScript() {
  return `using UnityEngine;\nusing System.Collections.Generic;\n\npublic class AssetRuntimeSpawner : MonoBehaviour\n{\n    [System.Serializable] public struct SpawnableAsset { public string assetId; public GameObject prefab; }\n    public List<SpawnableAsset> registry = new List<SpawnableAsset>();\n    private Dictionary<string, GameObject> lookup;\n\n    private void Awake()\n    {\n        lookup = new Dictionary<string, GameObject>();\n        foreach (var item in registry) if (!lookup.ContainsKey(item.assetId) && item.prefab != null) lookup.Add(item.assetId, item.prefab);\n    }\n\n    public GameObject SpawnAsset(string assetId, Vector3 position, Quaternion rotation)\n    {\n        if (lookup.TryGetValue(assetId, out GameObject prefab)) return Instantiate(prefab, position, rotation);\n        Debug.LogError($"[AssetSpawner] Asset ID '{assetId}' is not registered.");\n        return null;\n    }\n}\n`;
}

export function packerScript() {
  return `"""Pack Metallic, AO, and Roughness channels into a Unity-compatible ORM map."""\nfrom pathlib import Path\nfrom PIL import Image\n\ndef pack(metallic: Path, ao: Path, roughness: Path, output: Path) -> None:\n    base = Image.open(metallic).convert("L") if metallic.exists() else Image.new("L", (1024, 1024), 0)\n    ambient = Image.open(ao).convert("L") if ao.exists() else Image.new("L", base.size, 255)\n    smoothness = Image.eval(Image.open(roughness).convert("L"), lambda value: 255 - value) if roughness.exists() else Image.new("L", base.size, 128)\n    Image.merge("RGBA", (base, ambient, Image.new("L", base.size, 0), smoothness)).save(output, "PNG")\n\nif __name__ == "__main__":\n    print("Pass source maps and an output path to pack a mask texture.")\n`;
}

export function lodOptimizerScript() {
  return `\"\"\"Generate LOD1 and LOD2 GLB variants with gltf-transform.\"\"\"\nimport subprocess\nfrom pathlib import Path\n\nTARGETS = ((\"LOD1\", 0.40), (\"LOD2\", 0.15))\n\ndef generate_lods(source_glb: str, output_dir: str) -> list[Path]:\n    source = Path(source_glb)\n    output = Path(output_dir)\n    output.mkdir(parents=True, exist_ok=True)\n    created = []\n    for tag, ratio in TARGETS:\n        destination = output / f\"{source.stem}_{tag}.glb\"\n        subprocess.run([\"gltf-transform\", \"simplify\", str(source), str(destination), \"--ratio\", str(ratio), \"--error\", \"0.001\"], check=True)\n        created.append(destination)\n    return created\n`;
}

export function sceneAssemblerScript() {
  return `#if UNITY_EDITOR\nusing System.IO;\nusing UnityEditor;\nusing UnityEngine;\n\npublic static class SceneAssembler\n{\n    [System.Serializable] public class GridNode { public string asset_id; public float[] grid_pos; public float rotation_y; }\n    [System.Serializable] public class LevelData { public string scene_name; public float grid_size_meters; public GridNode[] layout; }\n\n    [MenuItem(\"Meshy/Assemble Scene From Layout\")]\n    public static void AssembleScene()\n    {\n        var path = \"Assets/GameAssets_SciFi_Outpost/Recipes/LevelAssemblyRecipe.json\";\n        if (!File.Exists(path)) { Debug.LogError(\"LevelAssemblyRecipe.json not found.\"); return; }\n        var level = JsonUtility.FromJson<LevelData>(File.ReadAllText(path));\n        var root = new GameObject(level.scene_name);\n        foreach (var item in level.layout)\n        {\n            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(\"Assets/GameAssets_SciFi_Outpost/Prefabs/\" + item.asset_id + \".prefab\");\n            if (prefab == null || item.grid_pos == null || item.grid_pos.Length < 3) continue;\n            var instance = (GameObject)PrefabUtility.InstantiatePrefab(prefab, root.transform);\n            instance.transform.position = new Vector3(item.grid_pos[0], item.grid_pos[1], item.grid_pos[2]) * level.grid_size_meters;\n            instance.transform.rotation = Quaternion.Euler(0f, item.rotation_y, 0f);\n        }\n        Undo.RegisterCreatedObjectUndo(root, \"Assemble Procedural Scene\");\n        Selection.activeGameObject = root;\n    }\n}\n#endif\n`;
}

export function daemonScript() {
  return `const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const PORT = 8420;
const HOST = '127.0.0.1';
const WORKSPACE_ROOT = path.resolve(process.env.SOVEREIGN_WORKSPACE_ROOT || process.cwd());
const ALLOWED_ORIGINS = new Set((process.env.SOVEREIGN_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((origin) => origin.trim()).filter(Boolean));
const resolveWorkspacePath = (candidate) => { const resolved = path.resolve(WORKSPACE_ROOT, String(candidate || '.')); if (resolved !== WORKSPACE_ROOT && !resolved.startsWith(WORKSPACE_ROOT + path.sep)) throw new Error('Project path is outside SOVEREIGN_WORKSPACE_ROOT'); return resolved; };
const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
const readBody = (req) => new Promise((resolve, reject) => { let raw = ''; let size = 0; req.on('data', (chunk) => { size += chunk.length; if (size > 115 * 1024 * 1024) { reject(new Error('Request exceeds the 115 MB bridge limit')); req.destroy(); return; } raw += chunk; }); req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (error) { reject(new Error('Invalid JSON body')); } }); req.on('error', reject); });
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { if (origin && !ALLOWED_ORIGINS.has(origin)) { send(res, 403, { error: 'Origin is not allowed by SOVEREIGN_ALLOWED_ORIGINS' }); return; } res.writeHead(204); res.end(); return; }
  try {
    if (req.url === '/health') { send(res, 200, { status: 'ok' }); return; }
    const input = await readBody(req);
    if (req.url === '/api/project/write' && req.method === 'POST') { const root = resolveWorkspacePath(input.projectRoot || '.'); for (const [name, content] of Object.entries(input.files || {})) { const destination = path.resolve(root, name); if (!destination.startsWith(root + path.sep)) throw new Error('Unsafe path: ' + name); fs.mkdirSync(path.dirname(destination), { recursive: true }); fs.writeFileSync(destination, content && content.encoding === 'base64' ? Buffer.from(String(content.data || ''), 'base64') : String(content), content && content.encoding === 'base64' ? undefined : 'utf8'); } send(res, 200, { status: 'ok', writtenCount: Object.keys(input.files || {}).length }); return; }
    if (req.url === '/api/scene/hotreload' && req.method === 'POST') { if (!input.scene?.layout) throw new Error('Scene layout is required'); const root = resolveWorkspacePath(input.projectPath || '.'); fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(path.join(root, 'LevelAssemblyRecipe.live.json'), JSON.stringify(input.scene, null, 2)); send(res, 200, { status: 'accepted', nodeCount: input.scene.layout.length }); return; }
    if (req.url === '/api/runtime/sync' && req.method === 'POST') { if (!input.scene || !input.player) throw new Error('Scene and player state are required'); send(res, 202, { status: 'accepted', nodeCount: input.scene.layout?.length || 0, player: input.player }); return; }
    const meshyKey = () => process.env.MESHY_API_KEY || '';
    const meshyHeaders = () => ({ Authorization: 'Bearer ' + meshyKey(), 'Content-Type': 'application/json' });
    const meshyFetch = async (path, options = {}) => {
      const upstream = await fetch('https://api.meshy.ai/openapi/v2' + path, { ...options, headers: { ...meshyHeaders(), ...(options.headers || {}) } });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) { const err = new Error(data.message || ('Meshy request failed with HTTP ' + upstream.status)); err.status = upstream.status; err.data = data; throw err; }
      return { data, retryAfter: upstream.headers.get('retry-after'), location: upstream.headers.get('location') };
    };
    const taskIdOf = (data) => data.id || data.result || '';
    const sendTask = (res, code, data, extra = {}) => send(res, code, { taskId: taskIdOf(data), id: taskIdOf(data), type: data.type || extra.type || null, status: data.status || 'PENDING', ...extra });
    if (req.url === '/api/meshy/image-to-3d' && req.method === 'POST') {
      if (!meshyKey()) { send(res, 503, { error: 'MESHY_API_KEY is not configured in the daemon environment' }); return; }
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(input.mimeType) || !/^[a-zA-Z0-9+/=]{1,11000000}$/.test(input.dataBase64 || '')) { send(res, 400, { error: 'A valid PNG, JPEG, or WebP image is required' }); return; }
      const imageBytes = Buffer.from(input.dataBase64, 'base64');
      if (imageBytes.length > 20 * 1024 * 1024) { send(res, 413, { error: 'Image exceeds the 20 MB Meshy limit' }); return; }
      const body = { image_url: input.imageUrl || ('data:' + input.mimeType + ';base64,' + input.dataBase64), ai_model: input.aiModel || 'meshy-7.5', enable_pbr: input.enablePbr !== false, should_texture: input.shouldTexture !== false, texture_model: input.textureModel || 'meshy-7', target_formats: ['glb'] };
      if (input.textureModel) body.texture_model = input.textureModel;
      if (input.geometryResolution && input.geometryResolution !== 'standard') body.geometry_resolution = input.geometryResolution;
      if (input.textureResolution) body.texture_resolution = input.textureResolution;
      if (typeof input.imageEnhancement === 'boolean') body.image_enhancement = input.imageEnhancement;
      if (input.topology) body.topology = input.topology;
      if (input.targetPolycount) body.target_polycount = input.targetPolycount;
      if (input.prompt) body.texture_prompt = String(input.prompt).slice(0, 800);
      const { data } = await meshyFetch('/image-to-3d', { method: 'POST', body: JSON.stringify(body) });
      sendTask(res, 202, data, { assetId: input.taskId, type: 'image-to-3d' });
      return;
    }
    if (req.url === '/api/meshy/workflow' && req.method === 'POST') {
      if (!meshyKey()) { send(res, 503, { error: 'MESHY_API_KEY is not configured in the daemon environment' }); return; }
      const workflow = String(input.workflow || '');
      const clean = (value, max) => String(value || '').slice(0, max || 1200);
      const post = async (path, body) => (await meshyFetch(path, { method: 'POST', body: JSON.stringify(body) })).data;
      let data = null;
      if (workflow === 'text-to-3d') {
        data = await post('/text-to-3d', { prompt: clean(input.prompt, 800), ai_model: input.aiModel || 'meshy-7.5', should_texture: input.shouldTexture !== false, texture_model: input.textureModel || 'meshy-7', ...(input.geometryResolution && input.geometryResolution !== 'standard' ? { geometry_resolution: input.geometryResolution } : {}), ...(input.textureResolution ? { texture_resolution: input.textureResolution } : {}), enable_pbr: input.enablePbr !== false, ...(input.topology ? { topology: input.topology } : {}), ...(input.targetPolycount ? { target_polycount: input.targetPolycount } : {}), target_formats: ['glb'] });
      } else if (workflow === 'image-to-3d') {
        data = await post('/image-to-3d', { image_url: input.imageUrl, ai_model: input.aiModel || 'meshy-7.5', enable_pbr: input.enablePbr !== false, should_texture: input.shouldTexture !== false, texture_model: input.textureModel || 'meshy-7', target_formats: ['glb'], ...(input.geometryResolution && input.geometryResolution !== 'standard' ? { geometry_resolution: input.geometryResolution } : {}), ...(input.textureResolution ? { texture_resolution: input.textureResolution } : {}), ...(typeof input.imageEnhancement === 'boolean' ? { image_enhancement: input.imageEnhancement } : {}), ...(input.topology ? { topology: input.topology } : {}), ...(input.targetPolycount ? { target_polycount: input.targetPolycount } : {}), ...(input.prompt ? { texture_prompt: clean(input.prompt, 800) } : {}) });
      } else if (workflow === 'multi-image-to-3d') {
        const images = Array.isArray(input.imageUrls) ? input.imageUrls.slice(0, 5) : [];
        if (images.length < 1 || images.length > 4) throw new Error('Multi-image reconstruction requires one to four photos');
        images.forEach((value) => {
          const image = String(value || '');
          if (/^https:\/\//i.test(image)) { new URL(image); return; }
          const match = image.match(/^data:(image\/(?:png|jpeg|webp));base64,([a-zA-Z0-9+/=]+)$/);
          if (!match || Buffer.from(match[2], 'base64').length > 20 * 1024 * 1024) throw new Error('Each photo must be a PNG, JPEG, or WebP data URI under 20 MB, or an HTTPS URL');
        });
        const textureModel = input.textureModel || 'meshy-7';
        data = await post('/multi-image-to-3d', { image_urls: images, ai_model: input.aiModel || 'meshy-7.5', should_texture: true, texture_model: textureModel, texture_image_urls: images, enable_pbr: textureModel !== 'meshy-n1' && input.enablePbr !== false, texture_resolution: textureModel === 'meshy-n1' ? '2k' : (input.textureResolution || '2k'), target_formats: ['glb'], ...(input.geometryResolution && input.geometryResolution !== 'standard' ? { geometry_resolution: input.geometryResolution } : {}), ...(typeof input.imageEnhancement === 'boolean' ? { image_enhancement: input.imageEnhancement } : {}), origin_at: 'bottom', multi_view_thumbnails: true });
      } else if (workflow === 'design-gift') {
        const concept = await post('/text-to-image', { prompt: clean(input.prompt || ('A high quality, stylized bespoke gift diorama of ' + clean(input.description, 400) + ', theme ' + clean(input.theme, 200) + '. Intricate detailing, single self-contained base, solid neutral studio background, 3D render style.')), aspect_ratio: input.aspectRatio || '1:1' });
        const imageUrl = concept.output?.image_urls?.[0] || concept.image_urls?.[0] || '';
        data = imageUrl ? await post('/image-to-3d', { image_url: imageUrl, enable_pbr: true, should_texture: true, target_formats: ['glb'] }) : concept;
      } else if (workflow === 'batch-models') {
        const items = Array.isArray(input.items) ? input.items.slice(0, 12) : [];
        if (!items.length) throw new Error('batch-models requires at least one item');
        const theme = clean(input.themePrefix || input.theme, 300);
        const created = [];
        for (const item of items) {
          const prompt = (theme ? theme + ' ' : '') + clean(item, 300) + ', isolated game asset, solid white background, isometric studio lighting, clean silhouette.';
          const img = await post('/text-to-image', { prompt, aspect_ratio: '1:1' });
          const imageUrl = img.output?.image_urls?.[0] || img.image_urls?.[0] || '';
          if (!imageUrl) continue;
          const model = await post('/image-to-3d', { image_url: imageUrl, enable_pbr: true, should_texture: true, target_formats: ['glb'] });
          created.push({ item: String(item), imageTaskId: taskIdOf(img), modelTaskId: taskIdOf(model) });
        }
        send(res, 202, { status: 'queued', workflow, tasks: created, taskId: created[0]?.modelTaskId || '', type: 'image-to-3d' });
        return;
      } else if (workflow === 'sketch-to-toy') {
        const restyled = await post('/image-to-image', { ref_image_urls: [input.imageUrl], prompt: clean(input.prompt || ('Restyle into a premium vinyl collectible art toy of ' + clean(input.description, 300) + '. Smooth surfaces, chunky limbs, rounded bevels, standing flat, semi-matte studio lighting, solid neutral background.')) });
        const imageUrl = restyled.output?.image_urls?.[0] || restyled.image_urls?.[0] || input.imageUrl || '';
        data = await post('/image-to-3d', { image_url: imageUrl, enable_pbr: true, should_texture: true, target_formats: ['glb'], quality: input.quality || 'ultra_2k' });
      } else if (workflow === 'colorways') {
        const styles = Array.isArray(input.stylePrompts) ? input.stylePrompts.slice(0, 6) : [];
        if (!styles.length) throw new Error('colorways requires at least one style prompt');
        const created = [];
        for (const stylePrompt of styles) {
          const task = await post('/retexture', { source_artifact_id: input.modelId || input.sourceArtifactId, style_prompt: clean(stylePrompt, 600), enable_original_uv: true, enable_pbr: true });
          created.push({ stylePrompt: String(stylePrompt), taskId: taskIdOf(task) });
        }
        send(res, 202, { status: 'queued', workflow, tasks: created, taskId: created[0]?.taskId || '', type: 'retexture' });
        return;
      } else if (workflow === 'print-basics') {
        const diagnosis = await post('/print-analyze', { model_url: input.modelUrl, ...(input.targetHeightMm ? { target_height_mm: input.targetHeightMm } : {}) });
        send(res, 202, { status: 'queued', workflow, taskId: taskIdOf(diagnosis), type: 'print-analyze', diagnosis });
        return;
      } else if (workflow === 'rig') {
        data = await post('/rig', { model_url: input.modelUrl, ...(input.animationType ? { animation_type: input.animationType } : {}) });
      } else if (workflow === 'animate') {
        data = await post('/animate', { model_url: input.modelUrl, ...(input.animationType ? { animation_type: input.animationType } : {}) });
      } else if (workflow === 'convert') {
        data = await post('/convert', { model_url: input.modelUrl, target_formats: Array.isArray(input.targetFormats) ? input.targetFormats : ['fbx'] });
      } else if (workflow === 'dispatch') {
        data = await post('/text-to-3d', { prompt: clean(input.prompt), art_style: 'realistic', topology: 'triangle', target_polycount: input.targetPolycount || 1500, enable_pbr: true, target_formats: ['glb'] });
      } else {
        send(res, 400, { error: 'Unknown Meshy workflow: ' + workflow });
        return;
      }
      sendTask(res, 202, data, { assetId: input.assetId || input.taskId || null });
      return;
    }
    if (req.url === '/api/meshy/dispatch' && req.method === 'POST') {
      if (!meshyKey()) { send(res, 503, { error: 'MESHY_API_KEY is not configured in the daemon environment' }); return; }
      const { data } = await meshyFetch('/text-to-3d', { method: 'POST', body: JSON.stringify({ prompt: input.prompt, art_style: 'realistic', topology: 'triangle', target_polycount: input.targetPolycount || 1500, enable_pbr: true, target_formats: ['glb'] }) });
      sendTask(res, 202, data, { assetId: input.assetId, type: 'text-to-3d' });
      return;
    }
    if (req.method === 'GET' && req.url.startsWith('/api/meshy/tasks')) {
      if (!meshyKey()) { send(res, 503, { error: 'MESHY_API_KEY is not configured in the daemon environment' }); return; }
      const query = new URL(req.url, 'http://127.0.0.1:' + PORT).searchParams;
      const params = new URLSearchParams();
      if (query.get('type')) params.set('type', query.get('type'));
      if (query.get('page_num')) params.set('page_num', query.get('page_num'));
      if (query.get('page_size')) params.set('page_size', query.get('page_size'));
      if (query.get('sort_by')) params.set('sort_by', query.get('sort_by'));
      const { data } = await meshyFetch('/tasks?' + params.toString());
      send(res, 200, { data: Array.isArray(data.data) ? data.data : [], has_more: Boolean(data.has_more), hasMore: Boolean(data.has_more) });
      return;
    }
    if (req.method === 'GET' && req.url.startsWith('/api/meshy/artifact')) {
      if (!meshyKey()) { send(res, 503, { error: 'MESHY_API_KEY is not configured in the daemon environment' }); return; }
      const query = new URL(req.url, 'http://127.0.0.1:' + PORT).searchParams;
      const taskId = query.get('taskId');
      if (!taskId || !/^[a-zA-Z0-9_-]{1,160}$/.test(taskId)) { send(res, 400, { error: 'A valid taskId is required' }); return; }
      const { data } = await meshyFetch('/tasks/' + encodeURIComponent(taskId));
      const remoteUrl = data.output?.model_urls?.glb;
      if (data.status !== 'SUCCEEDED' || !remoteUrl) { send(res, 409, { error: 'Meshy task has no completed GLB yet' }); return; }
      const remote = new URL(remoteUrl);
      if (remote.protocol !== 'https:' || !/(^|\.)meshy\.ai$/i.test(remote.hostname)) { send(res, 400, { error: 'Unsupported model artifact host' }); return; }
      const artifact = await fetch(remote.href, { redirect: 'error' });
      if (!artifact.ok) throw new Error('Model artifact download failed with HTTP ' + artifact.status);
      const bytes = Buffer.from(await artifact.arrayBuffer());
      if (bytes.length > 100 * 1024 * 1024) { send(res, 413, { error: 'Model artifact exceeds the 100 MB bridge limit' }); return; }
      res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Content-Length': bytes.length, 'Content-Disposition': 'attachment; filename="' + taskId + '.glb"', 'Cache-Control': 'private, max-age=300' });
      res.end(bytes);
      return;
    }
    if (req.method === 'GET' && req.url.startsWith('/api/meshy/status')) {
      if (!meshyKey()) { send(res, 503, { error: 'MESHY_API_KEY is not configured in the daemon environment' }); return; }
      const query = new URL(req.url, 'http://127.0.0.1:' + PORT).searchParams;
      const taskId = query.get('taskId');
      if (!taskId || !/^[a-zA-Z0-9_-]{1,160}$/.test(taskId)) { send(res, 400, { error: 'A valid taskId is required' }); return; }
      const { data, retryAfter } = await meshyFetch('/tasks/' + encodeURIComponent(taskId));
      const output = data.output || {};
      send(res, 200, { taskId, id: data.id || taskId, type: data.type || null, status: data.status || 'PENDING', progress: data.progress == null ? null : Number(data.progress), preceding_tasks: data.preceding_tasks ?? null, consumed_credits: data.consumed_credits ?? null, expires_at: data.expires_at || null, task_error: data.task_error || null, retryAfter: retryAfter ? Number(retryAfter) : null, modelUrl: output.model_urls?.glb || null, model_urls: output.model_urls || {}, thumbnail_url: output.thumbnail_url || null, texture_urls: Array.isArray(output.texture_urls) ? output.texture_urls : [], output });
      return;
    }
    if (req.method === 'GET' && req.url.startsWith('/api/meshy/stream')) {
      if (!meshyKey()) { send(res, 503, { error: 'MESHY_API_KEY is not configured in the daemon environment' }); return; }
      const query = new URL(req.url, 'http://127.0.0.1:' + PORT).searchParams;
      const taskId = query.get('taskId');
      if (!taskId || !/^[a-zA-Z0-9_-]{1,160}$/.test(taskId)) { send(res, 400, { error: 'A valid taskId is required' }); return; }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      let closed = false;
      req.on('close', () => { closed = true; });
      let last = '';
      for (let attempt = 0; attempt < 180 && !closed; attempt += 1) {
        try {
          const { data, retryAfter } = await meshyFetch('/tasks/' + encodeURIComponent(taskId));
          const payload = JSON.stringify(data);
          if (payload !== last) { const NL = String.fromCharCode(10); res.write('event: message' + NL + 'data: ' + payload + NL + NL); last = payload; }
          if (['SUCCEEDED', 'FAILED', 'CANCELED'].includes(data.status)) break;
          const wait = retryAfter ? Math.min(30000, Math.max(1000, Number(retryAfter) * 1000)) : 5000;
          await new Promise((resolve) => setTimeout(resolve, wait));
        } catch (error) {
          const NL2 = String.fromCharCode(10); res.write('event: error' + NL2 + 'data: ' + JSON.stringify({ type: 'error', code: 'stream_error', message: error.message, status_code: error.status || 502 }) + NL2 + NL2);
          break;
        }
      }
      if (!closed) res.end();
      return;
    }
    if (req.method === 'DELETE' && req.url.startsWith('/api/meshy/tasks/')) {
      if (!meshyKey()) { send(res, 503, { error: 'MESHY_API_KEY is not configured in the daemon environment' }); return; }
      const taskId = decodeURIComponent(req.url.split('/api/meshy/tasks/')[1].split('?')[0]);
      if (!/^[a-zA-Z0-9_-]{1,160}$/.test(taskId)) { send(res, 400, { error: 'A valid taskId is required' }); return; }
      await meshyFetch('/tasks/' + encodeURIComponent(taskId), { method: 'DELETE' });
      send(res, 200, { status: 'deleted', taskId });
      return;
    }
    if (req.url === '/api/meshy/download' && req.method === 'POST') {
      if (!process.env.MESHY_API_KEY) { send(res, 503, { error: 'MESHY_API_KEY is not configured in the daemon environment' }); return; }
      if (!/^[a-zA-Z0-9_-]{1,120}$/.test(input.assetId || '') || !/^[a-zA-Z0-9_-]{1,160}$/.test(input.taskId || '')) throw new Error('Valid taskId and assetId are required');
      const upstream = await fetch('https://api.meshy.ai/openapi/v2/tasks/' + encodeURIComponent(input.taskId), { headers: { Authorization: 'Bearer ' + process.env.MESHY_API_KEY } });
      const result = await upstream.json();
      if (!upstream.ok) throw new Error(result.message || 'Meshy status request failed');
      const modelUrls = result.output?.model_urls || result.model_urls || {};
      if (result.status !== 'SUCCEEDED' || !modelUrls.glb) { send(res, 409, { error: 'Meshy task has no completed GLB yet' }); return; }
      result.model_urls = modelUrls;
      const folders = { Environment: 'Models/Environment', Props: 'Models/Environment', Characters: 'Models/Characters', 'Pickups/UI': 'Models/Pickups_UI' };
      const folder = folders[input.category] || 'Models/Environment';
      const root = resolveWorkspacePath(input.projectPath || '.');
      const destination = path.resolve(root, folder, input.assetId + '.glb');
      if (!destination.startsWith(root + path.sep)) throw new Error('Unsafe output path');
      const remote = new URL(result.model_urls.glb);
      if (remote.protocol !== 'https:') throw new Error('Meshy returned an unsupported model URL');
      const modelResponse = await fetch(remote.href);
      if (!modelResponse.ok) throw new Error('Model download failed with HTTP ' + modelResponse.status);
      const bytes = Buffer.from(await modelResponse.arrayBuffer());
      if (bytes.length > 100 * 1024 * 1024) throw new Error('Model file exceeds the 100 MB bridge limit');
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, bytes);
      send(res, 200, { status: 'downloaded', path: path.relative(root, destination).split(path.sep).join('/'), bytes: bytes.length });
      return;
    }
    if (req.url === '/api/lod/optimize' && req.method === 'POST') { const child = spawn('python3', ['tools/lod_optimizer.py'], { cwd: resolveWorkspacePath(input.projectPath || '.'), shell: false }); child.on('error', () => {}); send(res, 202, { status: 'accepted', ratios: input.ratios || [1, 0.4, 0.15] }); return; }
    if (req.url === '/api/build/execute' && req.method === 'POST') { if (!['unity', 'godot'].includes(input.engine)) throw new Error('Unsupported engine'); const command = input.engine === 'unity' ? 'unity' : 'godot'; const projectPath = resolveWorkspacePath(input.projectPath || '.'); const args = input.engine === 'unity' ? ['-batchmode', '-quit', '-projectPath', projectPath, '-executeMethod', 'UnityPackageExporter.ExportSovereignPackage'] : ['--headless', '--path', projectPath, '--export-pack', 'Release', './Build/assets.pck']; const child = spawn(command, args, { cwd: projectPath, shell: false }); let output = ''; child.stdout.on('data', (chunk) => { output += chunk; }); child.stderr.on('data', (chunk) => { output += chunk; }); child.on('close', (code) => send(res, code === 0 ? 200 : 500, code === 0 ? { status: 'success', output } : { error: output || 'Engine exited with code ' + code })); return; }
    send(res, 404, { error: 'Not found' });
  } catch (error) { send(res, 400, { error: error.message }); }
});
server.listen(PORT, HOST, () => console.log('Sovereign Bridge Daemon active on http://127.0.0.1:' + PORT));
`;
}
