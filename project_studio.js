import { createProceduralMesh, meshToGlb, downloadBytes } from './mesh_factory.js';
import { bytesToBase64, cleanImportPath, fileBytes, makeBinaryFile } from './project_files.js';
import { inspectModel, importedAsset, isModelPath } from './model_inspect.js';
import { unityStyleFiles, styleDefaults } from './unity_styler.js';
import { createZipBlob, downloadBlob } from './zip_builder.js';

const INDEX_KEY = 'sovereign-studio-index';
const FILE_PREFIX = 'sovereign-studio-file-';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 30;
const MAX_PERSISTED_BINARY_BYTES = 600 * 1024;
const textExtensions = /\.(txt|md|json|csv|xml|yaml|yml|js|ts|css|html|py|cs|gd|shader|cginc|hlsl|glsl|svg)$/i;
const slug = (value) => String(value || 'sovereign_asset').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'sovereign_asset';

export function createProjectStudio({ t, getAssets, addAsset, removeAsset, selectAsset, rebuild, notify }) {
  const byId = (id) => document.getElementById(id);
  let records = [];
  let current = null;
  let rotation = { x: -.45, y: .7 };
  let dragging = null;
  let storageWarning = false;

  function status(key, state = '', values = {}) {
    const node = byId('studioStatus');
    if (!node) return;
    node.textContent = t(key, values);
    node.dataset.state = state;
  }

  function setBusy(busy) {
    ['studioImportFilesButton', 'studioImportFolderButton', 'studioGenerateButton'].forEach((id) => {
      const node = byId(id); if (node) node.disabled = busy;
    });
  }

  function serializable(record) {
    const { bytes, ...rest } = record;
    if (record.generatorSettings) return { ...rest, binary: false, content: '', restoredAsset: undefined };
    if (record.binary) {
      if (record.size > MAX_PERSISTED_BINARY_BYTES) return null;
      return { ...rest, base64: bytesToBase64(bytes || fileBytes(record)), content: '' };
    }
    return rest;
  }

  async function persist() {
    if (!window.miniappsAI?.storage) return;
    storageWarning = false;
    try {
      const store = window.miniappsAI.storage;
      const previous = await store.getItem(INDEX_KEY);
      const oldIds = previous ? JSON.parse(previous).map((record) => record.id) : [];
      const saved = [];
      for (const record of records) {
        try {
          const savedRecord = serializable(record);
          if (!savedRecord) { storageWarning = true; continue; }
          const value = JSON.stringify(savedRecord);
          if (value.length > 900000) { storageWarning = true; continue; }
          await store.setItem(`${FILE_PREFIX}${record.id}`, value);
          saved.push({ id: record.id });
        } catch (error) { storageWarning = true; }
      }
      try {
        await store.setItem(INDEX_KEY, JSON.stringify(saved));
        const retained = new Set(saved.map((record) => record.id));
        await Promise.all(oldIds.filter((id) => !retained.has(id)).map((id) => store.removeItem(`${FILE_PREFIX}${id}`)));
      } catch (error) { storageWarning = true; }
    } catch (error) {
      storageWarning = true;
    }
    renderRecords();
  }

  async function restore() {
    if (!window.miniappsAI?.storage) return;
    try {
      const store = window.miniappsAI.storage;
      const raw = await store.getItem(INDEX_KEY);
      if (!raw) return;
      const index = JSON.parse(raw);
      if (!Array.isArray(index)) return;
      const restored = [];
      for (const entry of index.slice(0, MAX_FILES)) {
        try {
          const value = await store.getItem(`${FILE_PREFIX}${entry.id}`);
          if (value) restored.push(JSON.parse(value));
        } catch (error) { storageWarning = true; }
      }
      records = restored.filter((record) => record && typeof record.path === 'string').slice(0, MAX_FILES);
      records.forEach((record) => {
        if (!record.binary || record.generatorSettings) return;
        if (!record.base64 || record.size > MAX_PERSISTED_BINARY_BYTES) { storageWarning = true; return; }
        try { record.bytes = fileBytes(record); } catch (error) { record.bytes = new Uint8Array(); storageWarning = true; }
      });
      records.forEach((record) => {
        if (!record.generatorSettings) return;
        const generated = buildGeneratedRecord(record.generatorSettings, record.id, record.assetId);
        Object.assign(record, generated.record, { id: record.id, assetId: record.assetId, generatorSettings: record.generatorSettings, unitySettings: record.unitySettings });
      });
      const existingPaths = new Set(records.map((record) => record.path));
      records.forEach((record) => {
        if (!record.assetId || existingPaths.has(`asset:${record.assetId}`)) return;
        if (record.restoredAsset) {
          addAsset(record.restoredAsset);
          existingPaths.add(`asset:${record.assetId}`);
        }
      });
    } catch (error) {
      records = []; storageWarning = true;
    }
  }

  function recordFile(record) {
    if (record.binary) return { ...record, bytes: fileBytes(record), content: '' };
    return { path: record.path, group: record.group, type: record.type, content: String(record.content ?? ''), size: record.size || 0 };
  }

  function mergeFiles(baseFiles) {
    const merged = [...baseFiles];
    const upsert = (file) => {
      const index = merged.findIndex((item) => item.path === file.path);
      if (index >= 0) merged[index] = file; else merged.push(file);
    };
    records.forEach((record) => {
      upsert(recordFile(record));
      const asset = getAssets().find((item) => item.id === record.assetId);
      if (asset && record.unitySettings) unityStyleFiles(asset, record.unitySettings).forEach(upsert);
    });
    return merged;
  }

  function renderRecords() {
    const list = byId('studioFileList');
    const empty = byId('studioFileEmpty');
    const count = byId('studioFileCount');
    if (!list) return;
    list.replaceChildren();
    if (count) count.textContent = String(records.length);
    if (empty) empty.hidden = records.length > 0;
    records.slice().reverse().forEach((record) => {
      const item = document.createElement('li');
      item.className = 'studio-file-row';
      const copy = document.createElement('span');
      const name = document.createElement('strong'); name.textContent = record.path;
      const meta = document.createElement('small');
      meta.textContent = t(record.assetId ? 'studio.registeredAsset' : 'studio.projectFile', { size: formatSize(record.size || 0), type: record.type });
      copy.append(name, meta);
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'button button-small button-ghost';
      remove.textContent = t('studio.remove'); remove.setAttribute('aria-label', t('studio.removeNamed', { name: record.path }));
      remove.addEventListener('click', () => removeRecord(record.id));
      item.append(copy, remove); list.append(item);
    });
    if (storageWarning) status('studio.sessionOnly', 'warn');
  }

  function formatSize(bytes) {
    return bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  async function removeRecord(id) {
    const record = records.find((item) => item.id === id);
    if (!record || !window.confirm(t('studio.confirmRemove', { name: record.path }))) return;
    records = records.filter((item) => item.id !== id);
    if (record.assetId) removeAsset?.(record.assetId);
    try { await window.miniappsAI?.storage?.removeItem(`${FILE_PREFIX}${id}`); } catch (error) { /* Index is updated below. */ }
    await persist(); rebuild(); renderRecords();
    notify(t('studio.removed'));
  }

  function uniqueAssetId(name) {
    const base = slug(name); let id = base, suffix = 2;
    while (getAssets().some((asset) => asset.id === id) || records.some((record) => record.assetId === id)) id = `${base}_${suffix++}`;
    return id;
  }

  async function importFiles(fileList) {
    const selected = Array.from(fileList || []);
    if (!selected.length) return;
    setBusy(true); status('studio.importing', 'busy', { count: selected.length });
    let added = 0, models = 0, rejected = 0;
    try {
      for (const file of selected.slice(0, MAX_FILES)) {
        if (file.size > MAX_FILE_BYTES || records.length >= MAX_FILES) { rejected += 1; continue; }
        const original = String(file.webkitRelativePath || file.name || 'imported-file');
        if (original.split(/[\\/]/).includes('..')) { rejected += 1; continue; }
        const cleaned = cleanImportPath(original);
        if (!cleaned) { rejected += 1; continue; }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const model = isModelPath(cleaned);
        const inspection = model ? inspectModel(cleaned, bytes) : null;
        if (inspection?.note === 'invalid_model') { rejected += 1; continue; }
        const path = `Imported/${cleaned}`;
        const id = `file_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        let assetId = null, restoredAsset = null;
        if (model) {
          const asset = importedAsset(path, inspection, getAssets());
          asset.modelPath = path; assetId = asset.id; restoredAsset = asset;
          addAsset(asset); models += 1;
        }
        const binary = model || !textExtensions.test(cleaned);
        const record = binary ? makeBinaryFile(path, bytes, model ? 'Imported models' : 'Imported files') : {
          path, group: 'Imported files', type: cleaned.split('.').pop()?.toUpperCase() || 'TXT', content: new TextDecoder().decode(bytes), size: bytes.length, binary: false,
        };
        Object.assign(record, { id, assetId, restoredAsset, sourceName: file.name });
        const existing = records.findIndex((item) => item.path === path);
        if (existing >= 0) {
          const previous = records[existing];
          if (previous.assetId && previous.assetId !== assetId) removeAsset?.(previous.assetId);
          records[existing] = record;
        } else records.push(record);
        added += 1;
      }
      await persist(); rebuild(); renderRecords();
      status(rejected ? 'studio.importPartial' : 'studio.imported', rejected ? 'warn' : 'success', { count: added, models, rejected });
      notify(t(rejected ? 'studio.importPartial' : 'studio.imported', { count: added, models, rejected }));
    } catch (error) {
      status('studio.importError', 'error'); notify(t('studio.importError'));
    } finally {
      setBusy(false);
      byId('studioFileInput').value = ''; byId('studioFolderInput').value = '';
    }
  }

  function readSettings() {
    const settings = {
      name: byId('studioAssetName').value.trim() || t('studio.defaultName'),
      shape: byId('studioShape').value,
      style: byId('studioStyle').value,
      color: byId('studioColor').value,
      metallic: Math.min(1, Math.max(0, Number(byId('studioMetallic').value) || 0)),
      roughness: Math.min(1, Math.max(0, Number(byId('studioRoughness').value) || 0)),
      emissive: Math.min(10, Math.max(0, Number(byId('studioEmissive').value) || 0)),
      dimensions: {
        x: Math.min(100, Math.max(.01, Number(byId('studioSizeX').value) || 1)),
        y: Math.min(100, Math.max(0, Number(byId('studioSizeY').value) || 0)),
        z: Math.min(100, Math.max(.01, Number(byId('studioSizeZ').value) || 1)),
      },
      mass: Math.min(100000, Math.max(0, Number(byId('studioMass').value) || 0)),
      friction: Math.min(1, Math.max(0, Number(byId('studioFriction').value) || 0)),
      restitution: Math.min(1, Math.max(0, Number(byId('studioRestitution').value) || 0)),
      generateScript: byId('studioGenerateScript').checked,
      category: byId('studioCategory').value,
    };
    settings.scale = Math.max(.1, ...Object.values(settings.dimensions));
    return settings;
  }

  function buildGeneratedRecord(settings, id, assetId = id) {
    const dimensions = settings.dimensions || {
      x: Number(settings.scale) || 1, y: Number(settings.scale) || 1, z: Number(settings.scale) || 1,
    };
    settings = {
      friction: .6, restitution: .1, generateScript: true, ...settings,
      dimensions,
      scale: Math.max(.1, ...Object.values(dimensions).map(Number)),
    };
    const mesh = createProceduralMesh(settings.shape, settings.dimensions);
    const glb = meshToGlb(mesh, settings);
    const modelPath = `Models/Generated/${assetId}.glb`;
    const physics = { mass: settings.mass, isStatic: settings.mass === 0, friction: settings.friction, staticFriction: settings.friction, dynamicFriction: settings.friction, restitution: settings.restitution, tags: ['self-builder', settings.style] };
    const contract = {
      schemaVersion: 2, id: assetId, name: settings.name, category: settings.category, type: 'asset', dimensions: mesh.dimensions,
      pivot: { x: 0, y: 0, z: 0 }, coordinateSystem: 'Y-up right-handed metric', engine: 'unity',
      pbr: { albedo: 'embedded_baseColor', orm: 'metallic_roughness_factors', normal: 'geometry_normals' },
      geometry: { triangles: mesh.triangles, vertices: mesh.vertices, triangleBudget: Math.max(2500, mesh.triangles) },
      collider: mesh.collider, physics, lod: { '0': 1, '1': .4, '2': .15 }, placementRules: { snapMeters: settings.scale, groundedPivot: true },
      modelUrl: null, validation: { status: 'pass', issues: [] }, source: 'procedural-browser-builder',
    };
    const restoredAsset = { id: assetId, category: settings.category, labelKey: settings.category === 'Characters' ? 'asset.character' : settings.category === 'Pickups/UI' ? 'asset.pickup' : settings.category === 'Props' ? 'asset.prop' : 'asset.environment', tris: mesh.triangles, verts: mesh.vertices, collider: mesh.collider, mass: settings.mass, shape: settings.shape, lod: .15, dimensions: mesh.dimensions, physics, contract, generated: true, modelPath };
    const record = makeBinaryFile(modelPath, glb, 'Generated models');
    Object.assign(record, { assetId, restoredAsset, unitySettings: { ...settings }, generatorSettings: { ...settings } });
    return { record, mesh, glb, restoredAsset };
  }

  function generate() {
    const settings = readSettings();
    const id = uniqueAssetId(settings.name);
    const generated = buildGeneratedRecord(settings, id);
    current = { settings, id, ...generated };
    byId('studioMeshStats').textContent = t('studio.meshStats', { triangles: current.mesh.triangles.toLocaleString(), vertices: current.mesh.vertices.toLocaleString() });
    byId('studioAddButton').disabled = false; byId('studioDownloadGlbButton').disabled = false; byId('studioDownloadUnityButton').disabled = false;
    drawPreview(); status('studio.generated', 'success');
    return current;
  }

  async function addCurrent() {
    if (!current || records.some((record) => record.assetId === current.id)) {
      if (current) status('studio.alreadyAdded', 'warn');
      return;
    }
    const asset = current.restoredAsset;
    const record = current.record;
    Object.assign(record, { id: `file_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}` });
    records.push(record); addAsset(asset); selectAsset(asset.id);
    current = null;
    byId('studioAddButton').disabled = true;
    byId('studioDownloadGlbButton').disabled = true;
    byId('studioDownloadUnityButton').disabled = true;
    await persist(); rebuild(); renderRecords(); status('studio.added', 'success', { name: asset.id });
    notify(t('studio.added', { name: asset.id }));
  }

  function downloadUnity() {
    if (!current) return;
    try {
      const asset = current.restoredAsset;
      const files = [...unityStyleFiles(asset, current.settings), { ...current.record, path: current.record.path }];
      downloadBlob(createZipBlob(files, `${asset.id}_Unity`), `${asset.id}_unity_asset.zip`);
      notify(t('studio.unityDownloaded'));
    } catch (error) {
      status('studio.exportError', 'error');
      notify(t('studio.exportError'));
    }
  }

  function project(point) {
    const [x, y, z] = point;
    const cosY = Math.cos(rotation.y), sinY = Math.sin(rotation.y);
    const x1 = x * cosY - z * sinY, z1 = x * sinY + z * cosY;
    const cosX = Math.cos(rotation.x), sinX = Math.sin(rotation.x);
    return [x1, y * cosX - z1 * sinX, y * sinX + z1 * cosX];
  }

  function drawPreview() {
    const canvas = byId('studioCanvas');
    if (!canvas || !current) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 640, height = canvas.clientHeight || 340;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0); context.clearRect(0, 0, width, height);
    const gradient = context.createLinearGradient(0, 0, 0, height); gradient.addColorStop(0, '#151b22'); gradient.addColorStop(1, '#0d1116');
    context.fillStyle = gradient; context.fillRect(0, 0, width, height);
    context.strokeStyle = '#272d35'; context.lineWidth = 1;
    for (let i = -5; i <= 5; i += 1) {
      const a = project([i * current.settings.scale, 0, -5 * current.settings.scale]), b = project([i * current.settings.scale, 0, 5 * current.settings.scale]);
      const c = project([-5 * current.settings.scale, 0, i * current.settings.scale]), d = project([5 * current.settings.scale, 0, i * current.settings.scale]);
      const scale = Math.min(width, height) / (12 * current.settings.scale), cx = width / 2, cy = height * .58;
      context.beginPath(); context.moveTo(cx + a[0] * scale, cy + a[1] * scale); context.lineTo(cx + b[0] * scale, cy + b[1] * scale); context.moveTo(cx + c[0] * scale, cy + c[1] * scale); context.lineTo(cx + d[0] * scale, cy + d[1] * scale); context.stroke();
    }
    const scale = Math.min(width, height) / (5.5 * current.settings.scale), cx = width / 2, cy = height * .57;
    const rgb = [1, 3, 5].map((index) => parseInt(current.settings.color.slice(index, index + 2), 16));
    const triangles = [];
    for (let i = 0; i < current.mesh.indices.length; i += 3) {
      const ids = current.mesh.indices.slice(i, i + 3);
      const points = ids.map((id) => project(current.mesh.positions.slice(id * 3, id * 3 + 3)));
      const normal = current.mesh.normals.slice(ids[0] * 3, ids[0] * 3 + 3);
      const light = Math.max(.25, Math.min(1, normal[0] * .35 + normal[1] * .75 + normal[2] * .45 + .45));
      triangles.push({ points, depth: points.reduce((sum, point) => sum + point[2], 0) / 3, color: `rgb(${rgb.map((value) => Math.round(value * light)).join(',')})` });
    }
    triangles.sort((a, b) => a.depth - b.depth).forEach((triangle) => {
      context.beginPath(); triangle.points.forEach((point, index) => { const x = cx + point[0] * scale, y = cy - point[1] * scale; if (index) context.lineTo(x, y); else context.moveTo(x, y); });
      context.closePath(); context.fillStyle = triangle.color; context.fill(); context.strokeStyle = 'rgba(16,19,24,.22)'; context.stroke();
    });
  }

  function bindPreview() {
    const canvas = byId('studioCanvas');
    if (!canvas) return;
    canvas.addEventListener('pointerdown', (event) => { dragging = { x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId); });
    canvas.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      rotation.y += (event.clientX - dragging.x) * .008; rotation.x += (event.clientY - dragging.y) * .008;
      rotation.x = Math.max(-1.4, Math.min(1.4, rotation.x)); dragging = { x: event.clientX, y: event.clientY }; drawPreview();
    });
    canvas.addEventListener('pointerup', () => { dragging = null; });
    canvas.addEventListener('pointercancel', () => { dragging = null; });
    canvas.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault(); if (event.key === 'ArrowLeft') rotation.y -= .12; if (event.key === 'ArrowRight') rotation.y += .12;
      if (event.key === 'ArrowUp') rotation.x -= .12; if (event.key === 'ArrowDown') rotation.x += .12; drawPreview();
    });
    byId('studioResetViewButton')?.addEventListener('click', () => { rotation = { x: -.45, y: .7 }; drawPreview(); });
    window.addEventListener('resize', drawPreview);
  }

  function bind() {
    byId('studioFileInput')?.addEventListener('change', (event) => importFiles(event.target.files));
    byId('studioFolderInput')?.addEventListener('change', (event) => importFiles(event.target.files));
    byId('studioImportFilesButton')?.addEventListener('click', () => byId('studioFileInput')?.click());
    byId('studioImportFolderButton')?.addEventListener('click', () => byId('studioFolderInput')?.click());
    byId('studioBuilderForm')?.addEventListener('submit', (event) => { event.preventDefault(); generate(); });
    byId('studioStyle')?.addEventListener('change', () => {
      const defaults = styleDefaults(byId('studioStyle').value);
      byId('studioMetallic').value = defaults.metallic; byId('studioRoughness').value = defaults.roughness; byId('studioEmissive').value = defaults.emissive;
    });
    byId('studioAddButton')?.addEventListener('click', () => { void addCurrent(); });
    byId('studioDownloadGlbButton')?.addEventListener('click', () => { if (current) { downloadBytes(current.glb, `${current.id}.glb`); notify(t('studio.glbDownloaded')); } });
    byId('studioDownloadUnityButton')?.addEventListener('click', downloadUnity);
    bindPreview();
  }

  async function init() {
    await restore();
    renderRecords(); generate(); status(records.length ? 'studio.restored' : 'studio.ready', records.length ? 'success' : '');
    if (storageWarning) status('studio.sessionOnly', 'warn');
  }

  return { init, bind, mergeFiles, generate, importFiles, getRecords: () => records };
}
