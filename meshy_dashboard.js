import { MeshyWorkflowClient } from './meshy_workflows.js';
import { bytesToBase64 } from './project_files.js';

const STORAGE_KEY = 'sovereign-meshy-dashboard-jobs';
const MAX_JOBS = 40;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function cleanJob(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const state = ['queued', 'running', 'complete', 'failed', 'cancelled'].includes(raw.state) ? raw.state : 'failed';
  return {
    id: String(raw.id || `job-${Date.now().toString(36)}`).slice(0, 100),
    providerId: String(raw.providerId || '').slice(0, 160),
    workflow: String(raw.workflow || 'text-to-3d').slice(0, 60),
    prompt: String(raw.prompt || '').slice(0, 1600),
    state,
    progress: Number.isFinite(Number(raw.progress)) ? Math.max(0, Math.min(100, Number(raw.progress))) : null,
    modelUrl: typeof raw.modelUrl === 'string' ? raw.modelUrl.slice(0, 2000) : '',
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl.slice(0, 2000) : '',
    error: errorText(raw.error),
    report: typeof raw.report === 'string' ? raw.report.slice(0, 12000) : '',
    targetHeightMm: Number.isFinite(Number(raw.targetHeightMm)) ? Number(raw.targetHeightMm) : null,
    createdAt: String(raw.createdAt || new Date().toISOString()).slice(0, 40),
  };
}

function errorText(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 300);
  try { return String(value.message || value.code || JSON.stringify(value)).slice(0, 300); }
  catch (error) { return String(value).slice(0, 300); }
}

export function createMeshyDashboard({ t, notify, getBridgeUrl, library, onOpenPage }) {
  const byId = (id) => document.getElementById(id);
  const client = new MeshyWorkflowClient(getBridgeUrl);
  let jobs = [];
  let selectedId = '';
  let selectedImage = null;
  let previewUrl = '';
  let busy = false;
  let writeChain = Promise.resolve();
  const pollers = new Map();

  function persist() {
    writeChain = writeChain.catch(() => false).then(async () => {
      if (!window.miniappsAI?.storage) throw new Error('storage_unavailable');
      await window.miniappsAI.storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, jobs }));
      return true;
    });
    return writeChain;
  }
  function status(key, state = '', values = {}) {
    const node = byId('meshyDashboardStatus');
    if (!node) return;
    node.textContent = t(key, values);
    node.dataset.state = state;
    const badge = byId('meshyDashboardConnection');
    if (badge) { badge.dataset.state = state || 'offline'; badge.textContent = t(state === 'success' ? 'meshyDashboard.online' : state === 'error' ? 'meshyDashboard.error' : state === 'busy' ? 'meshyDashboard.working' : 'meshyDashboard.offline'); }
  }
  function safeUrl(value) { return library?.safeWebUrl(value) || ''; }
  function updateJob(id, patch, save = true) {
    const index = jobs.findIndex((job) => job.id === id);
    if (index < 0) return null;
    jobs[index] = { ...jobs[index], ...patch };
    renderJobs();
    if (save) persist().catch(() => status('meshyDashboard.saveError', 'error'));
    return jobs[index];
  }
  function jobStateLabel(job) {
    if (job.state === 'running' && job.progress !== null) return t('meshyDashboard.progress', { progress: Math.round(job.progress) });
    return t(`meshyDashboard.state.${job.state}`);
  }
  function selectJob(id) {
    selectedId = id;
    renderJobs();
    renderSelected();
  }
  function renderSelected() {
    const job = jobs.find((item) => item.id === selectedId);
    const empty = byId('meshyViewerEmpty');
    const result = byId('meshyViewerResult');
    const label = byId('meshySelectedTask');
    if (label) label.textContent = job?.providerId || '—';
    if (!job) { if (empty) empty.hidden = false; if (result) result.hidden = true; return; }
    if (empty) empty.hidden = Boolean(job.modelUrl);
    if (result) result.hidden = !job.modelUrl;
    const modelUrl = safeUrl(job.modelUrl);
    const download = byId('meshyDownloadModel');
    if (download) {
      download.hidden = !modelUrl;
      if (modelUrl) download.href = modelUrl; else download.removeAttribute('href');
    }
    const thumb = byId('meshyResultThumb');
    const thumbUrl = safeUrl(job.thumbnailUrl);
    if (thumb) { thumb.hidden = !thumbUrl; if (thumbUrl) thumb.src = thumbUrl; else thumb.removeAttribute('src'); }
  }
  function renderJobs() {
    const list = byId('meshyJobsList');
    if (!list) return;
    list.replaceChildren();
    jobs.forEach((job) => {
      const item = document.createElement('li');
      item.dataset.state = job.state;
      if (job.id === selectedId) item.classList.add('selected');
      const select = document.createElement('button');
      select.type = 'button'; select.className = 'meshy-job-select';
      const title = document.createElement('strong'); title.textContent = job.prompt || job.workflow;
      const meta = document.createElement('small'); meta.textContent = `${job.providerId || t('meshyDashboard.localJob')} · ${jobStateLabel(job)}`;
      const progress = document.createElement('progress'); progress.max = 100; progress.value = job.progress || (job.state === 'complete' ? 100 : 0);
      progress.setAttribute('aria-label', jobStateLabel(job));
      select.append(title, meta, progress);
      if (job.report) {
        const report = document.createElement('span');
        report.className = 'meshy-report-preview';
        report.textContent = job.report;
        select.append(report);
      }
      select.addEventListener('click', () => selectJob(job.id));
      const actions = document.createElement('div'); actions.className = 'meshy-job-item-actions';
      if (['queued', 'running'].includes(job.state) && job.providerId) {
        const refresh = document.createElement('button'); refresh.type = 'button'; refresh.className = 'button button-small button-ghost'; refresh.textContent = t('meshyDashboard.check');
        refresh.addEventListener('click', () => { void poll(job.id, false); });
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'button button-small button-ghost'; cancel.textContent = t('meshyDashboard.stopTracking');
        cancel.addEventListener('click', () => { pollers.get(job.id)?.abort(); updateJob(job.id, { state: 'cancelled' }); status('meshyDashboard.trackingStopped', 'success'); });
        actions.append(refresh, cancel);
      }
      if (job.state === 'complete' && safeUrl(job.modelUrl)) {
        const save = document.createElement('button'); save.type = 'button'; save.className = 'button button-small button-ghost'; save.textContent = t('meshyDashboard.saveAsset');
        save.addEventListener('click', () => { void saveAsset(job); });
        actions.append(save);
      }
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'button button-small button-ghost'; remove.textContent = t('meshyDashboard.remove');
      remove.addEventListener('click', () => { pollers.get(job.id)?.abort(); jobs = jobs.filter((entry) => entry.id !== job.id); if (selectedId === job.id) selectedId = ''; persist().catch(() => {}); renderJobs(); renderSelected(); });
      actions.append(remove);
      item.append(select, actions);
      list.append(item);
    });
    if (byId('meshyJobsEmpty')) byId('meshyJobsEmpty').hidden = jobs.length > 0;
  }
  async function saveAsset(job) {
    try {
      await library?.add({ kind: 'model', name: job.prompt.slice(0, 80) || job.workflow, prompt: job.prompt, modelUrl: job.modelUrl, thumbnailUrl: job.thumbnailUrl, tag: job.workflow, source: 'meshy' });
      notify(t('meshyDashboard.assetSaved'));
      window.dispatchEvent(new Event('sovereign:library-changed'));
    } catch (error) { notify(t('meshyDashboard.assetSaveError')); }
  }
  async function imagePayload() {
    if (!selectedImage) throw new Error('image_required');
    if (!IMAGE_TYPES.has(selectedImage.type) || selectedImage.size > 20 * 1024 * 1024) throw new Error('image_invalid');
    return `data:${selectedImage.type};base64,${bytesToBase64(new Uint8Array(await selectedImage.arrayBuffer()))}`;
  }
  function sourceUrl() {
    const value = byId('meshyDashboardSource')?.value.trim() || '';
    if (/^https?:\/\//i.test(value)) return value;
    // The daemon accepts provider artifact IDs for rigging through its modelUrl field.
    return value;
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const workflow = byId('meshyDashboardWorkflow')?.value || 'text-to-3d';
    const prompt = byId('meshyDashboardPrompt')?.value.trim() || '';
    const source = sourceUrl();
    if (['text-to-3d'].includes(workflow) && !prompt) { status('meshyDashboard.promptRequired', 'error'); return; }
    if (['rig', 'animate', 'print-basics'].includes(workflow) && !source) { status('meshyDashboard.sourceRequired', 'error'); return; }
    busy = true;
    if (byId('meshyDashboardGenerate')) byId('meshyDashboardGenerate').disabled = true;
    status('meshyDashboard.submitting', 'busy');
    try {
      const quality = document.querySelector('input[name="meshyQuality"]:checked')?.value || 'standard';
      const aiModel = byId('meshyDashboardModel')?.value || 'meshy-7.5';
      const textureModel = byId('meshyDashboardTextureModel')?.value || 'meshy-7';
      const textureResolution = byId('meshyDashboardTextureResolution')?.value || '2k';
      const smartTopology = aiModel === 'meshy-t3-preview' || byId('meshyDashboardTopology')?.checked;
      if (quality !== 'standard' && !['meshy-7.5', 'meshy-7.1'].includes(aiModel)) throw new Error('quality_model_mismatch');
      if (textureResolution !== '2k' && textureModel !== 'meshy-7') throw new Error('texture_model_mismatch');
      if (textureModel === 'meshy-n1' && byId('meshyDashboardPbr')?.checked) throw new Error('pbr_model_mismatch');
      const common = { prompt, aiModel: smartTopology ? 'meshy-t3-preview' : aiModel, textureModel, geometryResolution: quality, textureResolution: textureModel === 'meshy-7' ? textureResolution : '2k', enablePbr: textureModel !== 'meshy-n1' && Boolean(byId('meshyDashboardPbr')?.checked), shouldTexture: true, topology: smartTopology ? 'quad' : undefined, targetPolycount: smartTopology ? 6000 : undefined };
      let dispatched;
      if (workflow === 'text-to-3d') dispatched = await client.textTo3D(common);
      else if (workflow === 'image-to-3d') dispatched = await client.imageTo3D({ ...common, imageUrl: await imagePayload(), imageEnhancement: Boolean(byId('meshyDashboardEnhance')?.checked) });
      else if (workflow === 'rig') dispatched = await client.rig({ modelUrl: source, animationType: 'biped' });
      else if (workflow === 'animate') dispatched = await client.animate({ modelUrl: source, animationType: prompt || 'idle' });
      else if (workflow === 'print-basics') dispatched = await client.printBasics({ modelUrl: source, targetHeightMm: Number(byId('meshyDashboardPrintHeight')?.value) || 150 });
      else throw new Error('workflow_unsupported');
      const job = cleanJob({ id: `job-${Date.now().toString(36)}`, providerId: dispatched.taskId, workflow, prompt, state: 'queued', targetHeightMm: workflow === 'print-basics' ? Number(byId('meshyDashboardPrintHeight')?.value) || 150 : null, report: dispatched.raw?.diagnosis ? JSON.stringify(dispatched.raw.diagnosis, null, 2) : '', createdAt: new Date().toISOString() });
      jobs = [job, ...jobs].slice(0, MAX_JOBS);
      selectedId = job.id;
      await persist();
      renderJobs(); renderSelected();
      status('meshyDashboard.queued', 'success', { id: job.providerId });
      notify(t('meshyDashboard.queued', { id: job.providerId }));
      void poll(job.id, true);
    } catch (error) {
      if (['image_required', 'image_invalid', 'quality_model_mismatch', 'texture_model_mismatch', 'pbr_model_mismatch'].includes(error.message) || error.code === 'BRIDGE_BLOCKED') {
        const key = error.message === 'image_required' ? 'meshyDashboard.imageRequired' : error.message === 'image_invalid' ? 'meshyDashboard.imageInvalid' : error.code === 'BRIDGE_BLOCKED' ? 'meshyDashboard.blocked' : 'meshyDashboard.compatibilityError';
        status(key, 'error', { message: String(error.message || error).slice(0, 180) });
        return;
      }
      const failedJob = cleanJob({ id: `job-${Date.now().toString(36)}`, workflow, prompt, state: 'failed', error: String(error.message || error).slice(0, 300), createdAt: new Date().toISOString() });
      jobs = [failedJob, ...jobs].slice(0, MAX_JOBS);
      selectedId = failedJob.id;
      persist().catch(() => {}); renderJobs(); renderSelected();
      const key = error.message === 'image_required' ? 'meshyDashboard.imageRequired' : error.message === 'image_invalid' ? 'meshyDashboard.imageInvalid' : ['quality_model_mismatch', 'texture_model_mismatch', 'pbr_model_mismatch'].includes(error.message) ? 'meshyDashboard.compatibilityError' : error.code === 'BRIDGE_BLOCKED' ? 'meshyDashboard.blocked' : 'meshyDashboard.submitError';
      status(key, 'error', { message: String(error.message || error).slice(0, 180) });
    } finally {
      busy = false;
      if (byId('meshyDashboardGenerate')) byId('meshyDashboardGenerate').disabled = false;
    }
  }
  async function poll(id, wait) {
    const job = jobs.find((item) => item.id === id);
    if (!job?.providerId || pollers.has(id)) return;
    const controller = new AbortController(); pollers.set(id, controller);
    status('meshyDashboard.checking', 'busy', { id: job.providerId });
    try {
      const apply = (task) => {
        if (controller.signal.aborted) return;
        updateJob(id, { state: task.state, progress: task.progress, modelUrl: task.modelUrl || jobs.find((item) => item.id === id)?.modelUrl || '', thumbnailUrl: task.thumbnailUrl || '', error: errorText(task.taskError) }, false);
        if (id === selectedId) renderSelected();
      };
      const finished = wait ? await client.waitForTask(job.providerId, { signal: controller.signal, maxAttempts: 80, onUpdate: apply }) : await client.getTask(job.providerId);
      apply(finished);
      await persist();
      status(finished.state === 'complete' ? 'meshyDashboard.complete' : finished.state === 'failed' ? 'meshyDashboard.failed' : 'meshyDashboard.stillRunning', finished.state === 'failed' ? 'error' : finished.state === 'complete' ? 'success' : 'busy', { id: job.providerId });
      if (finished.state === 'complete') notify(t('meshyDashboard.complete'));
    } catch (error) {
      if (!controller.signal.aborted) {
        updateJob(id, { state: 'failed', error: String(error.message || error).slice(0, 300) });
        status(error.code === 'BRIDGE_BLOCKED' ? 'meshyDashboard.blocked' : 'meshyDashboard.pollError', 'error', { message: String(error.message || error).slice(0, 180) });
      }
    } finally { pollers.delete(id); }
  }
  async function refresh() {
    const active = jobs.filter((job) => job.providerId && ['queued', 'running'].includes(job.state));
    if (!active.length) { status('meshyDashboard.nothingToRefresh', 'success'); return; }
    await Promise.all(active.map((job) => poll(job.id, false)));
  }
  async function init() {
    try {
      const raw = await window.miniappsAI?.storage?.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.jobs) ? parsed.jobs : [];
        jobs = rows.map(cleanJob).filter(Boolean).slice(0, MAX_JOBS);
      }
    } catch (error) { jobs = []; status('meshyDashboard.historyError', 'error'); }
    selectedId = jobs[0]?.id || '';
    renderJobs(); renderSelected();
  }
  function chooseImage(file) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    selectedImage = file || null; previewUrl = selectedImage ? URL.createObjectURL(selectedImage) : '';
    const preview = byId('meshyDashboardPreview');
    if (preview) { preview.hidden = !previewUrl; if (previewUrl) preview.src = previewUrl; else preview.removeAttribute('src'); }
  }
  function prepare(raw) {
    const { workflow, prompt, source, motion, autoRig, targetHeightMm } = raw;
    if (byId('meshyDashboardWorkflow')) byId('meshyDashboardWorkflow').value = workflow;
    if (byId('meshyDashboardPrompt')) byId('meshyDashboardPrompt').value = prompt || motion || '';
    if (byId('meshyDashboardSource')) byId('meshyDashboardSource').value = source || '';
    if (byId('meshyDashboardPrintHeight') && targetHeightMm) byId('meshyDashboardPrintHeight').value = targetHeightMm;
    if (workflow === 'print-basics' && targetHeightMm) status('meshyDashboard.printPrepared', 'success', { height: targetHeightMm });
    else status('meshyDashboard.prepared', 'success');
    onOpenPage?.('meshy');
    byId('meshyDashboardGenerate')?.focus();
  }
  function bind() {
    byId('meshyDashboardForm')?.addEventListener('submit', (event) => { void submit(event); });
    byId('meshyDashboardImage')?.addEventListener('change', (event) => chooseImage(event.target.files?.[0]));
    byId('meshyDashboardWorkflow')?.addEventListener('change', (event) => {
      const workflow = event.target.value;
      const image = byId('meshyDashboardImage'); if (image) image.disabled = workflow !== 'image-to-3d';
      const source = byId('meshyDashboardSource'); if (source) source.disabled = !['rig', 'animate', 'print-basics'].includes(workflow);
      const prompt = byId('meshyDashboardPrompt'); if (prompt) prompt.disabled = ['rig', 'print-basics'].includes(workflow);
      const height = byId('meshyDashboardPrintHeight'); if (height) height.disabled = workflow !== 'print-basics';
    });
    byId('meshyDashboardWorkflow')?.dispatchEvent(new Event('change'));
    byId('meshyRefreshJobs')?.addEventListener('click', () => { void refresh(); });
    byId('meshyClearJobs')?.addEventListener('click', () => {
      pollers.forEach((controller) => controller.abort()); pollers.clear(); jobs = []; selectedId = '';
      persist().catch(() => {}); renderJobs(); renderSelected(); status('meshyDashboard.historyCleared', 'success');
    });
    byId('meshyCopyModelUrl')?.addEventListener('click', async () => {
      const job = jobs.find((item) => item.id === selectedId); const url = safeUrl(job?.modelUrl);
      if (!url) return;
      try { await navigator.clipboard.writeText(url); notify(t('meshyDashboard.copied')); } catch (error) { notify(t('meshyDashboard.copyError')); }
    });
    renderJobs(); renderSelected();
  }
  return { init, bind, prepare, refresh, getJobs: () => jobs.map((job) => ({ ...job })) };
}
