import { MeshyWorkflowClient } from './meshy_workflows.js';
import { bytesToBase64 } from './project_files.js';
import { resolveBridgeUrl } from './bridge_client.js';
import { createLifeBuilderViewport } from './life_builder_viewport.js';

const STORAGE_KEY = 'sovereign-life-builder-jobs';
const MAX_JOBS = 30;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const SAMPLE_MODEL = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/models/gltf/Soldier.glb';

function errorText(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 300);
  try { return String(value.message || value.code || JSON.stringify(value)).slice(0, 300); }
  catch (error) { return String(value).slice(0, 300); }
}
function optionalNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function cleanJob(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const state = ['queued', 'running', 'complete', 'failed', 'cancelled'].includes(raw.state) ? raw.state : 'failed';
  const progress = optionalNumber(raw.progress);
  return {
    id: String(raw.id || `life-${Date.now().toString(36)}`).slice(0, 100),
    providerId: String(raw.providerId || '').slice(0, 160),
    workflow: String(raw.workflow || 'image-to-3d').slice(0, 60),
    prompt: String(raw.prompt || '').slice(0, 800), state,
    progress: progress === null ? null : Math.max(0, Math.min(100, progress)),
    modelUrl: typeof raw.modelUrl === 'string' ? raw.modelUrl.slice(0, 2000) : '',
    savedPath: typeof raw.savedPath === 'string' ? raw.savedPath.slice(0, 500) : '',
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl.slice(0, 2000) : '',
    error: errorText(raw.error), createdAt: String(raw.createdAt || new Date().toISOString()).slice(0, 40),
    expiresAt: String(raw.expiresAt || '').slice(0, 40), imageNames: Array.isArray(raw.imageNames) ? raw.imageNames.slice(0, 4).map((name) => String(name).slice(0, 160)) : [],
    consumedCredits: optionalNumber(raw.consumedCredits),
    faceCount: optionalNumber(raw.faceCount),
    example: Boolean(raw.example),
  };
}
function safeUrl(value) {
  try { const url = new URL(String(value || '')); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
  catch (error) { return ''; }
}
function saveLink(href, name, revoke = false) {
  const link = document.createElement('a');
  link.href = href; link.download = name; document.body.append(link); link.click(); link.remove();
  if (revoke) setTimeout(() => URL.revokeObjectURL(href), 1500);
}

export function createLifeBuilderDashboard({ t, notify, getBridgeUrl, getProjectPath }) {
  const byId = (id) => document.getElementById(id);
  const client = new MeshyWorkflowClient(getBridgeUrl);
  let photos = [];
  let jobs = [];
  let selectedId = '';
  let viewport = null;
  let busy = false;
  let adding = false;
  let writeChain = Promise.resolve();
  const pollers = new Map();

  function status(key, state = '', values = {}) {
    const node = byId('lifeBuilderStatus');
    if (!node) return;
    node.textContent = t(key, values); node.dataset.state = state;
    const badge = byId('lifeBuilderBridgeBadge');
    if (badge) { badge.dataset.state = state || 'offline'; badge.textContent = t(state === 'success' ? 'lifeBuilder.bridgeOnline' : state === 'error' ? 'lifeBuilder.bridgeError' : state === 'busy' ? 'lifeBuilder.bridgeWorking' : 'lifeBuilder.bridgeOffline'); }
  }
  function viewerError(key, values = {}) {
    const node = byId('lifeBuilderViewerError');
    if (node) { node.textContent = t(key, values); node.hidden = false; }
  }
  function clearViewerError() { const node = byId('lifeBuilderViewerError'); if (node) node.hidden = true; }
  function persist() {
    writeChain = writeChain.catch(() => false).then(async () => {
      try {
        if (!window.miniappsAI?.storage) throw new Error('storage_unavailable');
        await window.miniappsAI.storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, jobs }));
        return true;
      } catch (error) { status('lifeBuilder.saveError', 'error'); return false; }
    });
    return writeChain;
  }
  function syncGenerate() {
    const mode = byId('lifeBuilderMode')?.value || 'auto';
    const enough = photos.length > 0 && (mode !== 'multi' || photos.length >= 2);
    if (byId('lifeBuilderGenerate')) byId('lifeBuilderGenerate').disabled = busy || adding || !enough;
    ['lifeBuilderFileInput', 'lifeBuilderClear', 'lifeBuilderEmptyAdd'].forEach((id) => { const node = byId(id); if (node) node.disabled = busy || adding; });
    if (byId('lifeBuilderImageCount')) byId('lifeBuilderImageCount').textContent = `${photos.length} / 4`;
    if (byId('lifeBuilderImagesEmpty')) byId('lifeBuilderImagesEmpty').hidden = photos.length > 0;
  }
  function syncSettings() {
    const texture = byId('lifeBuilderTextureModel')?.value || 'meshy-7';
    const mode = byId('lifeBuilderMode')?.value || 'auto';
    const multi = mode === 'multi' || (mode === 'auto' && photos.length > 1);
    const n1 = texture === 'meshy-n1';
    const pbr = byId('lifeBuilderPbr');
    if (pbr) {
      pbr.disabled = n1;
      if (n1 && pbr.checked) { pbr.checked = false; pbr.dataset.lifeBuilderAutoDisabled = 'true'; }
      else if (!n1 && pbr.dataset.lifeBuilderAutoDisabled === 'true') { pbr.checked = true; delete pbr.dataset.lifeBuilderAutoDisabled; }
    }
    const prompt = byId('lifeBuilderPrompt');
    if (prompt) prompt.disabled = n1 || multi;
    const hint = byId('lifeBuilderPromptHint');
    if (hint) hint.textContent = t(n1 ? 'lifeBuilder.n1Hint' : multi ? 'lifeBuilder.multiHint' : 'lifeBuilder.promptHint');
    const quality = byId('lifeBuilderQuality');
    const model = byId('lifeBuilderModel')?.value;
    const fourK = quality?.querySelector('option[value="4k"]');
    if (fourK) fourK.disabled = model !== 'meshy-7.5';
    if (quality?.value === '4k' && model !== 'meshy-7.5') quality.value = 'standard';
  }
  function renderPhotos() {
    const list = byId('lifeBuilderImageList');
    if (!list) return;
    list.replaceChildren();
    photos.forEach((photo, index) => {
      const item = document.createElement('li'); item.className = 'life-builder-image-item';
      const image = document.createElement('img'); image.src = photo.url; image.alt = photo.file.name;
      const copy = document.createElement('div'); copy.className = 'life-builder-image-copy';
      const name = document.createElement('strong'); name.textContent = photo.file.name;
      const meta = document.createElement('small'); meta.textContent = t('lifeBuilder.photoMeta', { view: t(`lifeBuilder.view.${index}`), size: Math.ceil(photo.file.size / 1024) });
      copy.append(name, meta);
      const actions = document.createElement('div'); actions.className = 'life-builder-image-actions';
      const move = (direction, label, disabled) => {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = direction; button.disabled = disabled;
        button.setAttribute('aria-label', t(label, { name: photo.file.name }));
        button.addEventListener('click', () => {
          const target = index + (direction === '↑' ? -1 : 1);
          [photos[index], photos[target]] = [photos[target], photos[index]];
          renderPhotos(); syncSettings(); syncGenerate();
        });
        return button;
      };
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×'; remove.setAttribute('aria-label', t('lifeBuilder.removePhoto', { name: photo.file.name }));
      remove.addEventListener('click', () => { URL.revokeObjectURL(photo.url); photos.splice(index, 1); renderPhotos(); syncSettings(); syncGenerate(); });
      actions.append(move('↑', 'lifeBuilder.moveEarlier', index === 0), move('↓', 'lifeBuilder.moveLater', index === photos.length - 1), remove);
      item.append(image, copy, actions); list.append(item);
    });
    syncGenerate(); syncSettings();
  }
  function imageInfo(file, url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error('image_decode'));
      image.src = url;
    });
  }
  async function addFiles(fileList) {
    if (adding || busy) return;
    adding = true; syncGenerate();
    let rejected = '';
    try {
      for (const file of [...fileList].slice(0, 6)) {
        if (photos.length >= 4) { rejected = 'lifeBuilder.tooMany'; break; }
        const extension = file.name.split('.').pop()?.toLowerCase();
        const validType = IMAGE_TYPES.has(file.type) || (!file.type && ['png', 'jpg', 'jpeg', 'webp'].includes(extension));
        if (!validType || file.size > MAX_IMAGE_BYTES || !file.size) { rejected = 'lifeBuilder.invalidImage'; continue; }
        if (photos.some((photo) => photo.file.name === file.name && photo.file.size === file.size && photo.file.lastModified === file.lastModified)) continue;
        const url = URL.createObjectURL(file);
        try {
          const info = await imageInfo(file, url);
          if (info.width < 32 || info.height < 32 || info.width * info.height > 178956970) throw new Error('image_dimensions');
          const mime = file.type || ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' })[extension] || 'image/png';
          photos.push({ file, url, mime });
        } catch (error) { URL.revokeObjectURL(url); rejected = 'lifeBuilder.invalidImage'; }
      }
      renderPhotos();
      status(rejected || (photos.length ? 'lifeBuilder.photosReady' : 'lifeBuilder.idle'), rejected ? 'error' : photos.length ? 'success' : '', { count: photos.length, unit: t(photos.length === 1 ? 'lifeBuilder.photoUnitOne' : 'lifeBuilder.photoUnitMany') });
    } finally { adding = false; syncGenerate(); if (byId('lifeBuilderFileInput')) byId('lifeBuilderFileInput').value = ''; }
  }
  function clearPhotos() {
    photos.forEach((photo) => URL.revokeObjectURL(photo.url)); photos = [];
    renderPhotos(); status('lifeBuilder.idle');
  }
  function updateJob(id, patch, save = true) {
    const index = jobs.findIndex((job) => job.id === id);
    if (index < 0) return null;
    jobs[index] = { ...jobs[index], ...patch }; renderJobs();
    if (save) void persist();
    return jobs[index];
  }
  function artifactUrl(job) {
    const base = resolveBridgeUrl(getBridgeUrl());
    return `${base}/api/meshy/artifact?taskId=${encodeURIComponent(job.providerId)}`;
  }
  function modelUrl(job) {
    if (job?.example) return safeUrl(job.modelUrl);
    return job?.providerId ? artifactUrl(job) : '';
  }
  function stateLabel(job) {
    if (job.state === 'running' && job.progress !== null) return t('lifeBuilder.progressValue', { progress: Math.round(job.progress) });
    return t(`lifeBuilder.state.${job.state}`);
  }
  function actionButton(label, handler, disabled = false) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'button button-small button-ghost'; button.textContent = t(label); button.disabled = disabled;
    button.addEventListener('click', handler); return button;
  }
  function renderJobs() {
    const list = byId('lifeBuilderJobsList');
    if (!list) return;
    list.replaceChildren();
    jobs.forEach((job) => {
      const item = document.createElement('li'); item.className = 'life-builder-job'; item.dataset.state = job.state; if (job.id === selectedId) item.classList.add('selected');
      const main = document.createElement('div'); main.className = 'life-builder-job-main';
      const title = document.createElement('div'); title.className = 'life-builder-job-title';
      const name = document.createElement('strong'); name.textContent = job.example ? t('lifeBuilder.sampleJob') : (job.prompt || job.imageNames[0] || t('lifeBuilder.untitledJob'));
      const state = document.createElement('span'); state.className = 'life-builder-job-state'; state.textContent = stateLabel(job); title.append(name, state);
      const meta = document.createElement('p'); meta.className = 'life-builder-job-meta';
      meta.textContent = job.example ? t('lifeBuilder.exampleMeta') : `${job.providerId || t('lifeBuilder.localJob')} · ${job.imageNames.length} ${t('lifeBuilder.photosUnit')} · ${new Date(job.createdAt).toLocaleString()}${job.consumedCredits !== null ? ` · ${job.consumedCredits} ${t('lifeBuilder.creditsUnit')}` : ''}`;
      main.append(title, meta);
      if (job.error) { const error = document.createElement('p'); error.className = 'life-builder-job-error'; error.textContent = job.error; main.append(error); }
      if (['queued', 'running'].includes(job.state)) { const progress = document.createElement('progress'); progress.max = 100; progress.value = job.progress || 0; progress.setAttribute('aria-label', stateLabel(job)); main.append(progress); }
      const thumbUrl = safeUrl(job.thumbnailUrl);
      if (thumbUrl) { const thumb = document.createElement('img'); thumb.className = 'life-builder-job-thumb'; thumb.src = thumbUrl; thumb.alt = t('lifeBuilder.resultAlt'); main.append(thumb); }
      const actions = document.createElement('div'); actions.className = 'life-builder-job-actions';
      if (job.state === 'complete' && (job.modelUrl || job.providerId)) {
        actions.append(actionButton('lifeBuilder.openModel', () => { void openModel(job.id); }), actionButton('lifeBuilder.download', () => { void downloadModel(job.id); }));
        if (!job.example && job.providerId) actions.append(actionButton('lifeBuilder.saveProject', () => { void saveProject(job.id); }));
      }
      if (['queued', 'running'].includes(job.state) && job.providerId) {
        actions.append(actionButton('lifeBuilder.check', () => { void poll(job.id, false); }), actionButton('lifeBuilder.stopTracking', () => { pollers.get(job.id)?.abort(); updateJob(job.id, { state: 'cancelled' }); status('lifeBuilder.trackingStopped', 'success'); }));
      }
      actions.append(actionButton('lifeBuilder.remove', () => { pollers.get(job.id)?.abort(); jobs = jobs.filter((entry) => entry.id !== job.id); if (selectedId === job.id) { selectedId = ''; viewport?.clear(); modelControls(false); } void persist(); renderJobs(); }));
      item.append(main, actions); list.append(item);
    });
    if (byId('lifeBuilderJobsEmpty')) byId('lifeBuilderJobsEmpty').hidden = jobs.length > 0;
  }
  function modelControls(enabled, name = '') {
    ['lifeBuilderFocus', 'lifeBuilderScreenshot'].forEach((id) => { const button = byId(id); if (button) button.disabled = !enabled; });
    if (byId('lifeBuilderEmpty')) byId('lifeBuilderEmpty').hidden = enabled;
    if (byId('lifeBuilderModelBadge')) byId('lifeBuilderModelBadge').textContent = enabled ? name : t('lifeBuilder.noModel');
  }
  async function openModel(id) {
    const job = jobs.find((item) => item.id === id);
    if (!job) return;
    selectedId = id; renderJobs(); clearViewerError();
    modelControls(false); viewport?.clear();
    status('lifeBuilder.loadingModel', 'busy', { name: job.imageNames[0] || job.providerId || t('lifeBuilder.untitledJob') });
    try {
      let url = modelUrl(job);
      if (!url) throw new Error('model_required');
      if (!job.example) {
        const blob = await modelBlob(job);
        url = URL.createObjectURL(blob);
      }
      const result = await viewport.loadUrl(url, `${job.providerId || 'life-builder-model'}.glb`);
      if (!result) return;
      status('lifeBuilder.modelReady', 'success', { name: job.imageNames[0] || job.providerId });
    } catch (error) {
      viewerError('lifeBuilder.previewError', { message: String(error.message || error).slice(0, 180) });
      status(error.code === 'BRIDGE_BLOCKED' ? 'lifeBuilder.blocked' : 'lifeBuilder.previewFailed', 'error');
    }
  }
  async function modelBlob(job) {
    const response = await fetch(modelUrl(job));
    if (!response.ok) throw new Error(`artifact_http_${response.status}`);
    const blob = await response.blob();
    if (blob.size > 100 * 1024 * 1024) throw new Error('artifact_too_large');
    return blob;
  }
  async function downloadModel(id) {
    const job = jobs.find((item) => item.id === id); if (!job) return;
    status('lifeBuilder.downloading', 'busy');
    try {
      const blob = await modelBlob(job);
      const url = URL.createObjectURL(blob);
      saveLink(url, `${job.providerId || 'life-builder-sample'}.glb`, true);
      status('lifeBuilder.downloaded', 'success'); notify(t('lifeBuilder.downloaded'));
    } catch (error) { status(error.code === 'BRIDGE_BLOCKED' ? 'lifeBuilder.blocked' : 'lifeBuilder.downloadError', 'error', { message: String(error.message || error).slice(0, 160) }); }
  }
  async function saveProject(id) {
    const job = jobs.find((item) => item.id === id); if (!job) return;
    if (job.savedPath) { status('lifeBuilder.alreadySaved', 'success', { path: job.savedPath }); return; }
    if (!job.providerId || job.example) { status('lifeBuilder.saveUnavailable', 'error'); return; }
    status('lifeBuilder.savingProject', 'busy');
    try {
      const result = await client.downloadModel(job.providerId, job.providerId, 'Characters', getProjectPath());
      updateJob(id, { savedPath: result.path || `${job.providerId}.glb` });
      status('lifeBuilder.projectSaved', 'success', { path: result.path || `${job.providerId}.glb` });
      notify(t('lifeBuilder.projectSaved', { path: result.path || `${job.providerId}.glb` }));
    } catch (error) {
      const key = error.code === 'BRIDGE_BLOCKED' ? 'lifeBuilder.blocked' : 'lifeBuilder.projectSaveError';
      status(key, 'error', { message: String(error.message || error).slice(0, 160) });
    }
  }
  async function imagePayloads() {
    const selected = (byId('lifeBuilderMode')?.value === 'single') ? photos.slice(0, 1) : photos;
    return Promise.all(selected.map(async (photo) => `data:${photo.mime};base64,${bytesToBase64(new Uint8Array(await photo.file.arrayBuffer()))}`));
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || adding || !photos.length) return;
    const mode = byId('lifeBuilderMode').value;
    if (mode === 'multi' && photos.length < 2) { status('lifeBuilder.multiRequired', 'error'); return; }
    const aiModel = byId('lifeBuilderModel').value;
    const quality = byId('lifeBuilderQuality').value;
    const textureModel = byId('lifeBuilderTextureModel').value;
    if (quality === '4k' && aiModel !== 'meshy-7.5') { status('lifeBuilder.compatibilityError', 'error'); return; }
    busy = true; syncGenerate(); status('lifeBuilder.preparing', 'busy');
    const multi = mode === 'multi' || (mode === 'auto' && photos.length > 1);
    const selectedMode = multi ? 'multi' : 'single';
    if (byId('lifeBuilderMode')) byId('lifeBuilderMode').value = selectedMode;
    const usedPhotos = selectedMode === 'single' ? photos.slice(0, 1) : photos;
    const prompt = multi || textureModel === 'meshy-n1' ? '' : byId('lifeBuilderPrompt').value.trim();
    const job = cleanJob({ id: `life-${Date.now().toString(36)}`, workflow: multi ? 'multi-image-to-3d' : 'image-to-3d', prompt, state: 'queued', imageNames: usedPhotos.map((photo) => photo.file.name), createdAt: new Date().toISOString() });
    try {
      const imageUrls = await imagePayloads();
      const common = { aiModel, geometryResolution: quality, textureModel, textureResolution: '2k', enablePbr: textureModel !== 'meshy-n1' && byId('lifeBuilderPbr').checked, imageEnhancement: byId('lifeBuilderEnhance').checked };
      const dispatched = multi
        ? await client.multiImageTo3D({ ...common, imageUrls })
        : await client.imageTo3D({ ...common, imageUrl: imageUrls[0], prompt: textureModel === 'meshy-n1' ? '' : prompt });
      job.providerId = dispatched.taskId; jobs = [job, ...jobs].slice(0, MAX_JOBS); selectedId = job.id;
      await persist(); renderJobs(); status('lifeBuilder.queued', 'success', { id: job.providerId }); notify(t('lifeBuilder.queued', { id: job.providerId }));
      void poll(job.id, true);
    } catch (error) {
      job.state = 'failed'; job.error = errorText(error); jobs = [job, ...jobs.filter((item) => item.id !== job.id)].slice(0, MAX_JOBS); selectedId = job.id;
      await persist(); renderJobs();
      status(error.code === 'BRIDGE_BLOCKED' ? 'lifeBuilder.blocked' : 'lifeBuilder.submitError', 'error', { message: String(error.message || error).slice(0, 180) });
    } finally { busy = false; syncGenerate(); if (byId('lifeBuilderMode')) byId('lifeBuilderMode').value = mode; syncSettings(); }
  }
  async function poll(id, wait) {
    const job = jobs.find((item) => item.id === id);
    if (!job?.providerId || pollers.has(id)) return;
    const controller = new AbortController(); pollers.set(id, controller);
    status('lifeBuilder.checking', 'busy', { id: job.providerId });
    const apply = (task) => {
      if (controller.signal.aborted) return;
      updateJob(id, { state: task.state, progress: task.progress, modelUrl: task.modelUrl || jobs.find((item) => item.id === id)?.modelUrl || '', thumbnailUrl: task.thumbnailUrl || '', error: errorText(task.taskError), expiresAt: task.expiresAt || '', consumedCredits: task.consumedCredits, faceCount: task.output?.face_count ?? null }, false);
      const progress = byId('lifeBuilderProgress');
      if (progress && id === selectedId) { progress.hidden = !['queued', 'running'].includes(task.state); progress.value = task.progress || (task.state === 'complete' ? 100 : 0); }
    };
    try {
      const finished = wait ? await client.waitForTask(job.providerId, { signal: controller.signal, maxAttempts: 80, onUpdate: apply }) : await client.getTask(job.providerId);
      apply(finished); await persist();
      status(finished.state === 'complete' ? 'lifeBuilder.complete' : finished.state === 'failed' ? 'lifeBuilder.failed' : 'lifeBuilder.stillRunning', finished.state === 'failed' ? 'error' : finished.state === 'complete' ? 'success' : 'busy', { id: job.providerId });
      if (finished.state === 'complete') { notify(t('lifeBuilder.complete')); if (wait && id === selectedId) void openModel(id); }
    } catch (error) {
      if (!controller.signal.aborted) { updateJob(id, { error: errorText(error) }); status(error.code === 'BRIDGE_BLOCKED' ? 'lifeBuilder.blocked' : 'lifeBuilder.pollError', 'error', { message: String(error.message || error).slice(0, 180) }); }
    } finally { pollers.delete(id); }
  }
  async function init() {
    try {
      const raw = await window.miniappsAI?.storage?.getItem(STORAGE_KEY);
      if (raw === null || raw === undefined) {
        jobs = [cleanJob({ id: 'example-viewer-model', workflow: 'viewer-example', state: 'complete', progress: 100, modelUrl: SAMPLE_MODEL, imageNames: ['Viewer example'], example: true, createdAt: new Date().toISOString() })];
        await persist();
      } else {
        const parsed = JSON.parse(raw); const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.jobs) ? parsed.jobs : [];
        jobs = rows.map(cleanJob).filter(Boolean).slice(0, MAX_JOBS);
      }
    } catch (error) { jobs = []; status('lifeBuilder.historyError', 'error'); }
    selectedId = jobs[0]?.id || ''; renderJobs(); syncSettings(); syncGenerate();
    jobs.filter((job) => job.providerId && ['queued', 'running'].includes(job.state)).forEach((job) => { void poll(job.id, true); });
  }
  function pageVisibility(event) {
    const page = event?.detail?.page;
    const active = page ? page === 'lifeBuilder' : !byId('lifeBuilderPage')?.hidden;
    viewport?.setActive(Boolean(active && !byId('lifeBuilderPage')?.hidden && !document.hidden));
    if (active) requestAnimationFrame(() => viewport?.resize());
  }
  function bind() {
    viewport = createLifeBuilderViewport(byId('lifeBuilderCanvas'), { t, onError: () => viewerError('lifeBuilder.canvasError'), onModel: (model) => { modelControls(true, model.name); clearViewerError(); } });
    modelControls(false); renderPhotos(); renderJobs();
    byId('lifeBuilderForm')?.addEventListener('submit', (event) => { void submit(event); });
    byId('lifeBuilderFileInput')?.addEventListener('change', (event) => { void addFiles(event.target.files || []); });
    byId('lifeBuilderEmptyAdd')?.addEventListener('click', () => byId('lifeBuilderFileInput')?.click());
    byId('lifeBuilderClear')?.addEventListener('click', clearPhotos);
    const dropzone = document.querySelector('.life-builder-dropzone');
    if (dropzone) {
      dropzone.tabIndex = 0;
      dropzone.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); byId('lifeBuilderFileInput')?.click(); } });
      ['dragenter', 'dragover'].forEach((name) => dropzone.addEventListener(name, (event) => { event.preventDefault(); dropzone.classList.add('dragging'); }));
      ['dragleave', 'drop'].forEach((name) => dropzone.addEventListener(name, (event) => { event.preventDefault(); dropzone.classList.remove('dragging'); }));
      dropzone.addEventListener('drop', (event) => { void addFiles(event.dataTransfer?.files || []); });
    }
    ['lifeBuilderMode', 'lifeBuilderModel', 'lifeBuilderQuality', 'lifeBuilderTextureModel'].forEach((id) => byId(id)?.addEventListener('change', syncSettings));
    byId('lifeBuilderMode')?.addEventListener('change', syncGenerate);
    byId('lifeBuilderPbr')?.addEventListener('change', syncSettings);
    byId('lifeBuilderFocus')?.addEventListener('click', () => viewport.focus());
    byId('lifeBuilderTurntable')?.addEventListener('change', (event) => viewport.setTurntable(event.target.checked));
    byId('lifeBuilderScreenshot')?.addEventListener('click', () => {
      const image = viewport.screenshot(); if (!image) { notify(t('lifeBuilder.screenshotError')); return; }
      saveLink(image, 'real-life-builder-preview.png'); notify(t('lifeBuilder.screenshotSaved'));
    });
    byId('lifeBuilderRefresh')?.addEventListener('click', () => {
      const active = jobs.filter((job) => job.providerId && ['queued', 'running'].includes(job.state));
      if (!active.length) { status('lifeBuilder.nothingToRefresh', 'success'); return; }
      active.forEach((job) => { void poll(job.id, false); });
    });
    byId('lifeBuilderClearHistory')?.addEventListener('click', () => { pollers.forEach((controller) => controller.abort()); pollers.clear(); jobs = []; selectedId = ''; viewport?.clear(); modelControls(false); void persist(); renderJobs(); status('lifeBuilder.historyCleared', 'success'); });
    window.addEventListener('sovereign:page-changed', pageVisibility);
    document.addEventListener('visibilitychange', pageVisibility);
    pageVisibility(); status('lifeBuilder.idle');
  }
  return { init, bind, pageVisibility, getJobs: () => jobs.map((job) => ({ ...job })) };
}
