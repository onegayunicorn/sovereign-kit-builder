import { validateAssetContract, createOfflineAssetContract } from './asset_contract.js';
import { parseCreationPrompt, createGenerationTask } from './creation_agent.js';
import { GenerationTaskStore, TASK_STATES, transitionTask } from './generation_tasks.js';
import { MeshyBridgeAdapter } from './meshy_adapter.js';
import { createProviderAdapter } from './provider_adapter.js';
import { DEFAULT_WFC_RULES } from './wfc_solver.js';
import { createContractPreview } from './creation_preview.js';
import { requestBridge } from './bridge_client.js';

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const clone = (value) => {
  try { return JSON.parse(JSON.stringify(value)); } catch (error) { return {}; }
};

export function createCreationWorkspace(options) {
  const { t, getProjectContext, getAssets, getLevelRecipe, getScene, commitScene, getBridgeUrl, getProjectPath, onAddAsset, onRebuild, downloadFile, notify } = options;
  const byId = (id) => document.getElementById(id);
  const store = new GenerationTaskStore();
  const provider = createProviderAdapter(new MeshyBridgeAdapter(getBridgeUrl));
  let tasks = [];
  let currentId = null;
  let savedContext = null;
  const preview = createContractPreview(t);
  const pollers = new Set();
  const cancelledPolls = new Set();
  const statusKeys = {
    draft: 'creation.status.draft', staged: 'creation.status.staged', queued: 'creation.status.queued', running: 'creation.status.running',
    processing: 'creation.status.processing', complete: 'creation.status.complete', needs_review: 'creation.status.review', failed: 'creation.status.failed',
    cancelled: 'creation.status.cancelled', offline_staged: 'creation.status.offline',
  };

  function setStatus(key, state = '') {
    const node = byId('creationStatus');
    if (!node) return;
    node.dataset.state = state;
    node.textContent = t(key);
  }

  function setActivity(key, values = {}) {
    const node = byId('creationActivityStatus');
    if (node) node.textContent = t(key, values);
  }

  function currentTask() { return store.find(currentId); }

  function freshContext() {
    return { ...getProjectContext(), wfcRules: buildWfcRules() };
  }

  function parseContextEditor() {
    const editor = byId('creationContext');
    try {
      const context = JSON.parse(editor?.value || '{}');
      if (!context || typeof context !== 'object' || Array.isArray(context)) throw new Error('context_not_object');
      savedContext = context;
      return context;
    } catch (error) {
      setStatus('creation.contextInvalid', 'error');
      return null;
    }
  }

  async function persistContext(context) {
    try {
      if (!window.miniappsAI?.storage) return false;
      await window.miniappsAI.storage.setItem('sovereign-creation-context', JSON.stringify(context));
      return true;
    } catch (error) {
      return false;
    }
  }

  async function commitTask(task) {
    try {
      await store.update(task.id, task);
    } catch (error) {
      setStatus('creation.storageUnavailable', 'error');
    }
    tasks = store.all();
    render();
    if (store.warning) setActivity('creation.activity.storageWarning');
    return store.find(task.id);
  }

  async function changeState(task, nextState, patch = {}) {
    const next = transitionTask(task, nextState, patch);
    return next ? commitTask(next) : task;
  }

  function readBrief(base = {}) {
    const materials = String(byId('creationBriefMaterials')?.value || '').split(',').map((item) => item.trim()).filter(Boolean).slice(0, 12);
    const tags = Array.isArray(base.physics?.tags) ? base.physics.tags : ['generated'];
    let sockets = base.placementRules?.sockets || null;
    const socketText = byId('creationBriefSockets')?.value.trim();
    if (socketText) {
      try {
        const parsed = JSON.parse(socketText);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) sockets = parsed;
      } catch (error) {
        setStatus('creation.socketsInvalid', 'error');
        return null;
      }
    }
    const boundedNumber = (value, fallback, min, max) => { const parsed = value === '' || value === null || value === undefined ? Number(fallback) : Number(value); return Math.min(max, Math.max(min, Number.isFinite(parsed) ? parsed : min)); }; const scale = boundedNumber(byId('creationBriefScale')?.value, base.scale ?? 2, 0.1, 100); const friction = boundedNumber(byId('creationBriefFriction')?.value, base.physics?.friction ?? 0.6, 0, 1); return {
      ...base,
      name: String(byId('creationBriefName')?.value || '').trim().slice(0, 120) || base.name || 'Generated Asset',
      type: byId('creationBriefType')?.value || base.type || 'asset',
      category: byId('creationBriefCategory')?.value || base.category || 'Props',
      style: String(byId('creationBriefStyle')?.value || base.style || '').trim().slice(0, 100),
      scale,
      targetEngine: byId('creationBriefEngine')?.value === 'godot' ? 'godot' : 'unity',
      materials: materials.length ? materials : ['ORM-packed PBR'],
      triangleBudget: boundedNumber(byId('creationBriefTriangles')?.value, base.triangleBudget ?? 2500, 100, 1000000),
      physics: {
        ...(base.physics || {}),
        collider: byId('creationBriefCollider')?.value || base.physics?.collider || 'Box',
        mass: boundedNumber(byId('creationBriefMass')?.value, base.physics?.mass ?? 0, 0, 100000),
        friction, staticFriction: friction, dynamicFriction: friction, restitution: boundedNumber(base.physics?.restitution, 0.1, 0, 1),
        tags,
      },
      lod: { '0': 1, '1': 0.4, '2': 0.15 },
      placementRules: { ...(base.placementRules || {}), snapMeters: boundedNumber(byId('creationBriefScale')?.value, base.placementRules?.snapMeters ?? scale, 0.25, 20), sockets, notes: String(byId('creationBriefPlacement')?.value || '').trim().slice(0, 240) },
    };
  }

  function fillBrief(brief = {}) {
    const set = (id, value) => { const node = byId(id); if (node) node.value = value ?? ''; };
    set('creationBriefName', brief.name || '');
    set('creationBriefType', brief.type || 'asset');
    set('creationBriefCategory', brief.category || 'Props');
    set('creationBriefStyle', brief.style || '');
    set('creationBriefScale', brief.scale || 2);
    set('creationBriefEngine', brief.targetEngine || 'unity');
    set('creationBriefMaterials', (brief.materials || []).join(', '));
    set('creationBriefCollider', brief.physics?.collider || 'Box');
    set('creationBriefMass', brief.physics?.mass ?? 0);
    set('creationBriefFriction', brief.physics?.friction ?? 0.6);
    set('creationBriefTriangles', brief.triangleBudget || 2500);
    set('creationBriefPlacement', brief.placementRules?.notes || 'Grid aligned; verify fit before export.');
    set('creationBriefSockets', brief.placementRules?.sockets ? JSON.stringify(brief.placementRules.sockets) : '');
  }

  function showMessage(role, textValue, state = '') {
    const item = document.createElement('article');
    item.className = `creation-message ${role}${state ? ` ${state}` : ''}`;
    const label = document.createElement('span');
    label.className = 'creation-message-role';
    label.textContent = t(role === 'user' ? 'creation.chat.you' : 'creation.chat.builder');
    const body = document.createElement('p');
    body.textContent = textValue;
    item.append(label, body);
    return item;
  }

  function renderConversation() {
    const list = byId('creationConversation');
    const empty = byId('creationConversationEmpty');
    if (!list) return;
    list.replaceChildren();
    const ordered = [...tasks].slice(0, 8).reverse();
    if (empty) empty.hidden = ordered.length > 0;
    ordered.forEach((task) => {
      list.append(showMessage('user', task.prompt));
      const statusText = t(statusKeys[task.state] || 'creation.status.review');
      const detail = task.error ? t('creation.chat.errorDetail', { detail: task.error }) : t('creation.chat.taskStatus', { state: statusText });
      list.append(showMessage('assistant', detail, task.state));
    });
    list.scrollTop = list.scrollHeight;
  }

  function renderTasks() {
    const list = byId('creationTaskList');
    if (!list) return;
    list.replaceChildren();
    byId('creationTaskCount').textContent = String(tasks.length);
    if (!tasks.length) {
      const empty = document.createElement('li');
      empty.className = 'creation-task-empty';
      empty.textContent = t('creation.queueEmpty');
      list.append(empty);
      return;
    }
    tasks.slice(0, 12).forEach((task) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `creation-task-card${task.id === currentId ? ' selected' : ''}`;
      button.setAttribute('aria-pressed', String(task.id === currentId));
      const title = document.createElement('strong');
      title.textContent = task.brief?.name || task.prompt.slice(0, 48);
      const state = document.createElement('span');
      state.className = `creation-state state-${task.state}`;
      state.textContent = t(statusKeys[task.state] || 'creation.status.review');
      const prompt = document.createElement('small');
      prompt.textContent = task.prompt;
      button.append(title, state, prompt);
      if (Number.isFinite(task.progress)) {
        const progress = document.createElement('progress');
        progress.max = 100;
        progress.value = task.progress;
        progress.setAttribute('aria-label', t('creation.progressLabel', { value: task.progress }));
        button.append(progress);
      }
      button.addEventListener('click', () => selectTask(task.id));
      item.append(button);
      list.append(item);
    });
  }

  function renderContract(contract, task) {
    const empty = byId('creationContractEmpty');
    const detail = byId('creationContractDetail');
    if (!contract) {
      if (empty) empty.hidden = false;
      if (detail) detail.hidden = true;
      preview.render(null, task);
      return;
    }
    if (empty) empty.hidden = true;
    if (detail) detail.hidden = false;
    const set = (id, value) => { const node = byId(id); if (node) node.textContent = String(value ?? '—'); };
    set('creationContractName', contract.name);
    set('creationContractCategory', contract.category);
    set('creationContractDimensions', `${contract.dimensions.x.toFixed(2)} × ${contract.dimensions.y.toFixed(2)} × ${contract.dimensions.z.toFixed(2)} m`);
    set('creationContractPivot', `${contract.pivot.x.toFixed(2)}, ${contract.pivot.y.toFixed(2)}, ${contract.pivot.z.toFixed(2)} m`);
    set('creationContractEngine', t(contract.engine === 'godot' ? 'creation.brief.godotVersion' : 'creation.brief.unityVersion'));
    set('creationContractPbr', `${contract.pbr.albedo} · ${contract.pbr.orm} · ${contract.pbr.normal}`);
    set('creationContractGeometry', `${contract.geometry.triangles.toLocaleString()} tris · ${contract.geometry.vertices.toLocaleString()} verts`);
    set('creationContractCollider', contract.collider);
    set('creationContractPhysics', `${contract.physics.mass} kg · μs ${contract.physics.staticFriction.toFixed(2)} / μd ${contract.physics.dynamicFriction.toFixed(2)} · e ${contract.physics.restitution.toFixed(2)}`);
    set('creationContractLod', `${Math.round(contract.lod['0'] * 100)}% / ${Math.round(contract.lod['1'] * 100)}% / ${Math.round(contract.lod['2'] * 100)}%`);
    const validation = byId('creationValidation');
    if (validation) {
      validation.replaceChildren();
      const badge = document.createElement('strong');
      badge.className = `validation-${contract.validation.status}`;
      badge.textContent = t(`creation.validation.${contract.validation.status}`);
      validation.append(badge);
      (contract.validation.issues || []).forEach((issue) => {
        const line = document.createElement('span');
        line.textContent = t(`creation.validation.issue.${issue}`);
        validation.append(line);
      });
    }
    const json = byId('creationContractJson');
    if (json) json.textContent = JSON.stringify(contract, null, 2);
    const taskLabel = byId('creationSelectedTaskState');
    if (taskLabel) taskLabel.textContent = t(statusKeys[task?.state] || 'creation.status.draft');
    preview.render(contract, task);
  }

  function render() {
    tasks = store.all();
    renderConversation();
    renderTasks();
    const task = currentTask();
    const contract = task?.output?.contract ? validateAssetContract(task.output.contract, task.brief?.triangleBudget) : task ? createOfflineAssetContract(task.brief, task.prompt, task.context) : null;
    renderContract(contract, task);
    const canReview = Boolean(task && contract && contract.validation.status !== 'fail' && ['offline_staged', 'complete', 'needs_review'].includes(task.state));
    const setDisabled = (id, disabled) => { const node = byId(id); if (node) node.disabled = disabled; };
    setDisabled('creationConfirmButton', !task || task.state !== 'draft');
    setDisabled('creationStageOfflineButton', !task || !['draft', 'failed', 'cancelled'].includes(task.state));
    setDisabled('creationDispatchStagedButton', !task || task.state !== 'offline_staged' || byId('creationProvider')?.value !== 'meshy');
    setDisabled('creationCatalogButton', !canReview || task.catalogAdded);
    setDisabled('creationPlaceButton', !canReview || !task.catalogAdded);
    setDisabled('creationSendButton', !canReview || !task.catalogAdded);
    setDisabled('creationDownloadContractButton', !contract);
    setDisabled('creationDownloadModelButton', !task || task.provider !== 'meshy' || !task.providerTaskId || !['complete', 'needs_review'].includes(task.state));
    setDisabled('creationRetryButton', !task || !['failed', 'cancelled'].includes(task.state));
    setDisabled('creationCancelButton', !task || !['draft', 'staged', 'queued', 'running', 'processing', 'offline_staged'].includes(task.state));
    setDisabled('creationReviseButton', !task);
    const statusKey = task ? statusKeys[task.state] || 'creation.status.review' : 'creation.status.ready';
    setStatus(statusKey, task?.state || '');
    setActivity('creation.activity.summary', { project: getProjectContext().projectName || 'Sovereign Kit', version: '1.9.0' });
    const bridge = byId('bridgeStatus')?.classList.contains('online') ? 'creation.activity.bridgeOnline' : 'creation.activity.bridgeOffline';
    const bridgeNode = byId('creationBridgeState');
    if (bridgeNode) bridgeNode.textContent = t(bridge);
    const lastSync = byId('creationLastSync');
    if (lastSync) lastSync.textContent = task?.timestamps?.updated ? new Date(task.timestamps.updated).toLocaleTimeString() : t('creation.activity.noSync');
  }

  function selectTask(id) {
    const task = store.find(id);
    if (!task) return;
    currentId = id;
    byId('creationProvider').value = task.provider === 'meshy' ? 'meshy' : 'offline';
    byId('creationPrompt').value = task.prompt;
    fillBrief(task.brief);
    render();
  }

  async function saveNewDraft(prompt) {
    const context = parseContextEditor();
    if (!context) return;
    const brief = parseCreationPrompt(prompt, context);
    const task = createGenerationTask({ prompt, brief, context, provider: byId('creationProvider').value });
    try {
      await store.insert(task);
      currentId = task.id;
      tasks = store.all();
      fillBrief(brief);
      setStatus('creation.status.draft', 'draft');
      setActivity('creation.activity.draftCreated');
      await persistContext(context);
      render();
      if (store.warning) setStatus('creation.storageUnavailable', 'error');
    } catch (error) {
      setStatus('creation.errors.taskCreate', 'error');
    }
  }

  async function handlePrompt(event) {
    event.preventDefault();
    const prompt = String(byId('creationPrompt')?.value || '').trim();
    if (!prompt) {
      setStatus('creation.errors.promptRequired', 'error');
      byId('creationPrompt')?.focus();
      return;
    }
    await saveNewDraft(prompt);
  }

  async function confirmTask() {
    const task = currentTask();
    if (!task || task.state !== 'draft') return;
    const context = parseContextEditor();
    const brief = readBrief(task.brief);
    if (!context || !brief) return;
    const selectedProvider = byId('creationProvider')?.value === 'meshy' ? 'meshy' : 'offline';
    const contract = createOfflineAssetContract(brief, task.prompt, context);
    let staged = transitionTask(task, 'staged', { brief, context, provider: selectedProvider, output: { ...task.output, contract }, error: null, eventCode: 'brief_confirmed' });
    if (!staged) return;
    await commitTask(staged);
    await persistContext(context);
    if (selectedProvider === 'offline') {
      const offline = transitionTask(staged, 'offline_staged', { provider: 'offline', progress: null, output: { ...staged.output, modelUrl: null, modelPath: null, contract }, eventCode: 'deterministic_contract_staged' });
      if (offline) await commitTask(offline);
      setStatus('creation.status.offline', 'offline_staged');
      setActivity('creation.activity.offlineReady');
      notify(t('creation.toast.offlineStaged'));
      return;
    }
    const queued = transitionTask(staged, 'queued', { provider: 'meshy', progress: null, error: null, eventCode: 'bridge_dispatch_started' });
    if (!queued) return;
    await commitTask(queued);
    setActivity('creation.activity.dispatching');
    try {
      const result = await provider.create(queued);
      if (cancelledPolls.has(queued.id)) return;
      const latest = store.find(queued.id);
      if (!latest || latest.state === 'cancelled') return;
      await commitTask({ ...latest, providerTaskId: result.providerTaskId, progress: null, error: null, timestamps: { ...latest.timestamps, updated: new Date().toISOString() }, events: [...latest.events, { at: new Date().toISOString(), state: 'queued', code: 'bridge_task_accepted' }].slice(-40) });
      setStatus('creation.status.queued', 'queued');
      setActivity('creation.activity.taskQueued');
      notify(t('creation.toast.meshyQueued'));
      void pollTask(queued.id);
    } catch (error) {
      const latest = store.find(queued.id);
      if (latest && latest.state !== 'cancelled') {
        const failed = transitionTask(latest, 'failed', { error: String(error?.message || 'bridge_unavailable').slice(0, 240), progress: null, eventCode: 'bridge_dispatch_failed' });
        if (failed) await commitTask(failed);
      }
      setStatus('creation.errors.dispatchFailed', 'error');
      setActivity('creation.activity.dispatchFailed');
      notify(t('creation.toast.dispatchFailed'));
    }
  }

  async function dispatchStaged() {
    const task = currentTask();
    if (!task || task.state !== 'offline_staged' || byId('creationProvider')?.value !== 'meshy') return;
    const context = parseContextEditor();
    if (!context) return;
    const next = createGenerationTask({ prompt: task.prompt, brief: task.brief, context, provider: 'meshy', retryOf: task.id });
    try { await store.insert(next); currentId = next.id; byId('creationPrompt').value = next.prompt; fillBrief(next.brief); tasks = store.all(); render(); await confirmTask(); }
    catch (error) { setStatus('creation.errors.taskCreate', 'error'); }
  }

  async function stageOffline() {
    const task = currentTask();
    if (!task || !['draft', 'failed', 'cancelled'].includes(task.state)) return;
    const context = parseContextEditor();
    if (!context) return;
    const brief = readBrief(task.brief) || task.brief;
    const contract = createOfflineAssetContract(brief, task.prompt, context);
    let staged = task.state === 'draft' ? transitionTask(task, 'staged', { brief, context, provider: 'offline', output: { ...task.output, contract }, error: null, eventCode: 'offline_stage_requested' }) : transitionTask(task, 'staged', { brief, context, provider: 'offline', providerTaskId: null, progress: null, output: { ...task.output, modelUrl: null, modelPath: null, contract }, error: null, eventCode: 'offline_retry_staged' });
    if (!staged) return;
    await commitTask(staged);
    const offline = transitionTask(staged, 'offline_staged', { provider: 'offline', progress: null, output: { ...staged.output, modelUrl: null, modelPath: null, contract }, eventCode: 'deterministic_contract_staged' });
    if (offline) await commitTask(offline);
    setActivity('creation.activity.offlineReady');
    notify(t('creation.toast.offlineStaged'));
  }

  async function pollTask(id) {
    if (pollers.has(id)) return;
    pollers.add(id);
    let delay = 1800;
    let failures = 0;
    try {
      for (let attempt = 0; attempt < 30; attempt += 1) {
        if (cancelledPolls.has(id)) return;
        const before = store.find(id);
        if (!before || !['queued', 'running', 'processing'].includes(before.state) || !before.providerTaskId) return;
        await sleep(delay);
        if (cancelledPolls.has(id)) return;
        try {
          const result = await provider.poll(before);
          failures = 0;
          const latest = store.find(id);
          if (!latest || latest.state === 'cancelled') return;
          if (result.state === 'failed') {
            const failed = transitionTask(latest, 'failed', { error: t('creation.errors.providerFailed'), progress: result.progress, eventCode: 'provider_task_failed' });
            if (failed) await commitTask(failed);
            setActivity('creation.activity.dispatchFailed');
            return;
          }
          if (result.state === 'complete') {
            const completedContract = validateAssetContract({ ...latest.output.contract, modelUrl: result.modelUrl || latest.output.contract?.modelUrl, validation: { status: 'warn', issues: ['provider_result_review', ...(result.modelUrl ? [] : ['model_file_pending'])] } }, latest.brief?.triangleBudget);
            let complete = transitionTask(latest, 'complete', { progress: 100, output: { ...latest.output, modelUrl: result.modelUrl || null, contract: completedContract }, error: null, eventCode: 'provider_task_complete' });
            if (complete && completedContract.validation.status !== 'pass') complete = transitionTask(complete, 'needs_review', { eventCode: 'contract_review_required' });
            if (complete) await commitTask(complete);
            setActivity('creation.activity.reviewResult');
            notify(t('creation.toast.meshyComplete'));
            return;
          }
          const nextState = result.state === 'running' ? 'running' : result.state === 'processing' ? 'processing' : 'queued';
          const next = transitionTask(latest, nextState, { progress: Number.isFinite(result.progress) ? result.progress : null, eventCode: `provider_${nextState}` });
          if (next) await commitTask(next);
          setActivity('creation.activity.polling');
        } catch (error) {
          failures += 1;
          if (failures >= 5) {
            const latest = store.find(id);
            if (latest && latest.state !== 'cancelled') {
              const failed = transitionTask(latest, 'failed', { error: t('creation.errors.pollFailed'), progress: null, eventCode: 'provider_poll_failed' });
              if (failed) await commitTask(failed);
            }
            setStatus('creation.errors.pollFailed', 'error');
            return;
          }
          setStatus('creation.status.running', 'running');
          setActivity('creation.activity.pollRetry');
        }
        delay = Math.min(15000, Math.round(delay * 1.45));
      }
      const latest = store.find(id);
      if (latest && ['queued', 'running', 'processing'].includes(latest.state)) {
        const stale = transitionTask(latest, 'failed', { error: t('creation.errors.pollTimeout'), progress: null, eventCode: 'provider_poll_timeout' });
        if (stale) await commitTask(stale);
      }
    } finally {
      pollers.delete(id);
    }
  }

  async function cancelTask() {
    const task = currentTask();
    if (!task) return;
    cancelledPolls.add(task.id);
    const cancelled = transitionTask(task, 'cancelled', { progress: null, eventCode: 'local_tracking_cancelled' });
    if (cancelled) await commitTask(cancelled);
    setActivity('creation.activity.cancelledLocal');
    notify(t('creation.toast.cancelled'));
  }

  async function retryTask() {
    const task = currentTask();
    if (!task || !['failed', 'cancelled'].includes(task.state)) return;
    byId('creationProvider').value = task.provider;
    const retry = createGenerationTask({ prompt: task.prompt, brief: task.brief, context: task.context, provider: task.provider, retryOf: task.id });
    try {
      await store.insert(retry);
      currentId = retry.id;
      fillBrief(retry.brief);
      tasks = store.all();
      render();
      await confirmTask();
    } catch (error) {
      setStatus('creation.errors.taskCreate', 'error');
    }
  }

  function reviseTask() {
    const task = currentTask();
    if (!task) return;
    byId('creationPrompt').value = task.prompt;
    byId('creationPrompt').focus();
    setStatus('creation.reviseHint', 'draft');
  }

  async function addToCatalog() {
    const task = currentTask();
    const contract = task?.output?.contract;
    if (!task || !contract || contract.validation?.status === 'fail' || task.catalogAdded) return;
    try {
      onAddAsset?.(contract);
      await commitTask({ ...task, catalogAdded: true, events: [...task.events, { at: new Date().toISOString(), state: task.state, code: 'asset_added_to_catalog' }].slice(-40) });
      await onRebuild?.();
      setActivity('creation.activity.catalogAdded');
      notify(t('creation.toast.catalogAdded'));
    } catch (error) {
      setStatus('creation.errors.catalogAdd', 'error');
    }
  }

  async function placeInScene() {
    const task = currentTask();
    if (!task?.catalogAdded || !task.output?.contract) return;
    try {
      const scene = getScene?.();
      if (!Array.isArray(scene)) throw new Error('scene_unavailable');
      const occupied = new Set(scene.map((node) => `${node.x}:${node.z}`));
      const position = Array.from({ length: 25 }, (_, index) => ({ x: index % 5 - 2, z: Math.floor(index / 5) - 2 })).find((spot) => !occupied.has(`${spot.x}:${spot.z}`));
      if (!position) { setStatus('creation.errors.gridFull', 'error'); return; }
      scene.push({ assetId: task.output.contract.id, x: position.x, y: 0, z: position.z, rotationY: 0 });
      await commitScene?.();
      setActivity('creation.activity.scenePlaced');
      notify(t('creation.toast.scenePlaced'));
    } catch (error) {
      setStatus('creation.errors.scenePlace', 'error');
    }
  }

  async function sendToEngine() {
    const task = currentTask();
    if (!task?.catalogAdded) return;
    const button = byId('creationSendButton');
    button.disabled = true;
    setActivity('creation.activity.syncing');
    try {
      await requestBridge(getBridgeUrl(), '/api/scene/hotreload', { scene: getLevelRecipe(), projectPath: getProjectPath() });
      setActivity('creation.activity.syncAccepted');
      notify(t('creation.toast.engineSynced'));
    } catch (error) {
      setActivity('creation.activity.syncOffline');
      setStatus('creation.errors.bridge', 'error');
    } finally {
      button.disabled = false;
    }
  }

  async function downloadModel() {
    const task = currentTask();
    if (!task || task.provider !== 'meshy' || !task.providerTaskId) return;
    try {
      const result = await provider.download(task, getProjectPath());
      const latest = store.find(task.id);
      if (latest) await commitTask({ ...latest, output: { ...latest.output, modelPath: result.path || null, files: [...(latest.output.files || []), result.path].filter(Boolean) } });
      await onRebuild?.();
      setActivity('creation.activity.modelDownloaded', { path: result.path || '' });
      notify(t('creation.toast.modelDownloaded'));
    } catch (error) {
      setStatus('creation.errors.downloadFailed', 'error');
    }
  }

  function downloadContract() {
    const contract = currentTask()?.output?.contract;
    if (!contract) return;
    downloadFile(`${contract.id}_AssetContract.json`, JSON.stringify(contract, null, 2), 'application/json');
    notify(t('creation.toast.contractDownloaded'));
  }

  function buildWfcRules() {
    const rules = clone(DEFAULT_WFC_RULES);
    const known = new Set(rules.tiles.map((tile) => tile.id));
    const directions = ['north', 'east', 'south', 'west'];
    tasks.filter((task) => task.catalogAdded && task.output?.contract?.placementRules?.sockets).forEach((task) => {
      const contract = task.output.contract;
      const sockets = contract.placementRules.sockets;
      if (known.has(contract.id) || directions.some((direction) => !['V', 'F', 'W', 'D'].includes(sockets[direction]))) return;
      rules.tiles.push({ id: contract.id, sockets: Object.fromEntries(directions.map((direction) => [direction, sockets[direction]])), weight: Math.max(0.1, Math.min(10, Number(contract.placementRules.wfcWeight) || 1)) });
      known.add(contract.id);
    });
    rules.grid_unit_meters = Number(getProjectContext().gridSizeMeters) || rules.grid_unit_meters;
    return rules;
  }

  function getFiles() {
    const contractTasks = tasks.filter((task) => task.output?.contract);
    const taskIndex = tasks.map((task) => ({
      id: task.id, prompt: task.prompt, brief: task.brief, state: task.state, provider: task.provider, providerTaskId: task.providerTaskId,
      timestamps: task.timestamps, progress: task.progress, error: task.error, output: { modelUrl: task.output?.modelUrl || null, modelPath: task.output?.modelPath || null, contractPath: task.output?.contract ? `Creation/AssetContracts/${task.output.contract.id}.json` : null, files: task.output?.files || [] },
      manifestVersion: task.manifestVersion, catalogAdded: task.catalogAdded, retryOf: task.retryOf || null, context: task.context, events: task.events,
    }));
    const context = savedContext || getProjectContext();
    const outputs = [
      { path: 'Creation/creation_manifest.json', group: 'AI creation', type: 'JSON', content: JSON.stringify({ schemaVersion: 2, manifestVersion: '1.9.0', providers: ['offline', 'meshy'], taskStates: TASK_STATES, coordinateSystem: 'Y-up right-handed metric', contractSchemaVersion: 2, taskIndexSchemaVersion: 2, contractDirectory: 'Creation/AssetContracts', taskIndex: 'Creation/tasks.json', bridgeRoutes: ['/api/meshy/dispatch', '/api/meshy/status', '/api/meshy/download'] }, null, 2) },
      { path: 'Creation/tasks.json', group: 'AI creation', type: 'JSON', content: JSON.stringify({ schemaVersion: 1, tasks: taskIndex }, null, 2) },
      { path: 'Creation/project_context.json', group: 'AI creation', type: 'JSON', content: JSON.stringify(context, null, 2) },
      { path: 'Creation/task_schema.json', group: 'AI creation', type: 'JSON', content: JSON.stringify({ states: TASK_STATES, required: ['id', 'prompt', 'brief', 'state', 'provider', 'timestamps', 'output', 'manifestVersion'] }, null, 2) },
      { path: 'Recipes/wfc_rules.json', group: 'AI creation', type: 'JSON', content: JSON.stringify(buildWfcRules(), null, 2) },
      { path: 'Documentation/AI_Creation_Guide.md', group: 'Documentation', type: 'MD', content: getReadmeSection().replace(/^## AI creation workspace\n\n/, '') },
    ];
    contractTasks.slice(0, 50).forEach((task) => outputs.push({ path: `Creation/AssetContracts/${task.output.contract.id}.json`, group: 'AI creation', type: 'JSON', content: JSON.stringify(task.output.contract, null, 2) }));
    return outputs;
  }

  function mergeProjectFiles(baseFiles) {
    const merged = [...baseFiles];
    getFiles().forEach((file) => { const index = merged.findIndex((existing) => existing.path === file.path); if (index >= 0) merged[index] = file; else merged.push(file); });
    const readme = merged.find((file) => file.path === 'README.md');
    if (readme) { readme.content = String(readme.content || '').replace('**Version:** 1.0.0', '**Version:** 1.9.0'); if (!readme.content.includes('## AI creation workspace')) readme.content += `\n\n${getReadmeSection()}`; }
    const manifest = merged.find((file) => file.path === 'metadata.json');
    if (manifest) { try { const data = JSON.parse(manifest.content); data.project = { ...(data.project || {}), version: '1.9.0' }; const categories = {}; getAssets().forEach((asset) => { const key = asset.category === 'Pickups/UI' ? 'Pickups_UI' : asset.category; categories[key] = (categories[key] || 0) + 1; }); data.asset_catalog = { ...(data.asset_catalog || {}), total_count: getAssets().length, categories, total_triangle_budget: getAssets().reduce((sum, asset) => sum + (Number(asset.tris) || 0), 0) }; data.artifacts = { ...(data.artifacts || {}), creation_manifest: 'Creation/creation_manifest.json', generation_tasks: 'Creation/tasks.json', asset_contracts: 'Creation/AssetContracts', physics_specs: 'Documentation/PhysicsSpecs.json', level_recipe: 'Recipes/LevelAssemblyRecipe.json', wfc_rules: 'Recipes/wfc_rules.json' }; manifest.content = JSON.stringify(data, null, 2); } catch (error) { manifest.content = JSON.stringify({ version: '1.9.0', creation_workspace: 'Creation/creation_manifest.json' }, null, 2); } }
    return merged;
  }

  function getReadmeSection() {
    return `## AI creation workspace\n\nOpen **AI Create** and describe an asset, kit, prop, or sector. Review the parsed brief and editable project context before confirming. The offline provider creates a deterministic contract and renders a live WebGL 2 PBR proxy at the contract dimensions (with an interactive 2D fallback when WebGL 2 is unavailable); it does not claim that a GLB was generated. Add an accepted contract to the catalog and place it in the active scene to include it in the shared recipes and Unity/Godot exports.\n\n### Meshy bridge setup\n\nKeep the Meshy credential on the local daemon, never in the browser. Set \`MESHY_API_KEY\` in the daemon process environment, start \`sovereign-daemon.js\` on port 8420, then choose **Meshy via bridge** in the creation workspace. The browser calls only the configured bridge URL. Routes are \`POST /api/meshy/dispatch\`, \`GET /api/meshy/status?taskId=...\`, and \`POST /api/meshy/download\`. Dispatch accepts a prompt, asset ID, category, target triangle count, engine, and brief; status returns provider state/progress/model URL; download writes the GLB under the selected project path.\n\n### Task states\n\n\`draft\` is awaiting brief review; \`staged\` is confirmed; \`queued\`, \`running\`, and \`processing\` reflect bridge/provider work; \`complete\` is a provider success; \`needs_review\` indicates contract checks need attention; \`failed\` records an error; \`cancelled\` stops local tracking (a remote provider job may continue); and \`offline_staged\` is a deterministic local contract ready for later dispatch. No fake progress or model URL is shown in offline mode.\n\n### First asset walkthrough\n\n1. Enter a short prompt such as “Create a modular sci-fi airlock door for a 2 metre metric grid.”\n2. Inspect and edit the brief, physics, LOD targets, placement sockets, and project context.\n3. Confirm in offline mode to create a persistent contract, or select Meshy via the secure bridge.\n4. Review validation, add the contract to the catalog, place it in the scene, then sync the recipe or download the project ZIP.\n5. Run the Unity or Godot build from the Project page.\n`;
  }

  async function loadContext() {
    const current = freshContext();
    let context = current;
    try {
      if (window.miniappsAI?.storage) {
        const raw = await window.miniappsAI.storage.getItem('sovereign-creation-context');
        if (raw) {
          try { const parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) context = parsed; } catch (error) { context = current; }
        }
      }
    } catch (error) {
      context = current;
    }
    savedContext = context;
    byId('creationContext').value = JSON.stringify(context, null, 2);
  }

  async function init() {
    setStatus('creation.status.ready');
    await loadContext();
    try { tasks = await store.load(); } catch (error) { tasks = []; }
    const restored = [...new Map(tasks.filter((task) => task.catalogAdded && task.output?.contract).map((task) => [task.output.contract.id, task.output.contract])).values()];
    restored.forEach((contract) => { try { onAddAsset?.(contract, { restore: true }); } catch (error) { /* Keep the rest of the task history available. */ } });
    for (const task of store.active()) {
      if (task.provider === 'meshy' && task.providerTaskId) continue;
      const failed = transitionTask(task, 'failed', { error: 'interrupted_before_provider_id', progress: null, eventCode: 'stale_task_detected' });
      if (failed) await store.update(task.id, failed);
    }
    tasks = store.all();
    currentId = tasks[0]?.id || null;
    if (currentId) selectTask(currentId);
    else {
      const context = savedContext || getProjectContext();
      fillBrief(parseCreationPrompt('', context));
      render();
    }
    setActivity(store.warning ? 'creation.activity.storageWarning' : 'creation.activity.ready');
    tasks.filter((task) => task.provider === 'meshy' && task.providerTaskId && ['queued', 'running', 'processing'].includes(task.state)).forEach((task) => { void pollTask(task.id); });
  }

  function bind() {
    byId('creationPromptForm')?.addEventListener('submit', handlePrompt);
    byId('creationBriefForm')?.addEventListener('submit', (event) => event.preventDefault());
    byId('creationProvider')?.addEventListener('change', render);
    byId('creationConfirmButton')?.addEventListener('click', () => { void confirmTask(); });
    byId('creationStageOfflineButton')?.addEventListener('click', () => { void stageOffline(); });
    byId('creationDispatchStagedButton')?.addEventListener('click', () => { void dispatchStaged(); });
    byId('creationCatalogButton')?.addEventListener('click', () => { void addToCatalog(); });
    byId('creationPlaceButton')?.addEventListener('click', () => { void placeInScene(); });
    byId('creationSendButton')?.addEventListener('click', () => { void sendToEngine(); });
    byId('creationDownloadModelButton')?.addEventListener('click', () => { void downloadModel(); });
    byId('creationDownloadContractButton')?.addEventListener('click', downloadContract);
    byId('creationRetryButton')?.addEventListener('click', () => { void retryTask(); });
    byId('creationCancelButton')?.addEventListener('click', () => { void cancelTask(); });
    byId('creationReviseButton')?.addEventListener('click', reviseTask);
    byId('creationRefreshContext')?.addEventListener('click', () => {
      const context = freshContext();
      savedContext = context;
      byId('creationContext').value = JSON.stringify(context, null, 2);
      setStatus('creation.contextRefreshed', 'success');
    });
    byId('creationSaveContext')?.addEventListener('click', async () => {
      const context = parseContextEditor();
      if (!context) return;
      const saved = await persistContext(context);
      setStatus(saved ? 'creation.contextSaved' : 'creation.storageUnavailable', saved ? 'success' : 'error');
    });
    document.querySelectorAll('[data-creation-prompt]').forEach((button) => button.addEventListener('click', () => {
      byId('creationPrompt').value = t(`creation.prompts.${button.dataset.creationPrompt}`);
      byId('creationPrompt').focus();
    }));
    preview.bind();
    document.addEventListener('creation:preview-refresh', () => {
      const task = currentTask();
      const contract = task?.output?.contract ? validateAssetContract(task.output.contract, task.brief?.triangleBudget) : task ? createOfflineAssetContract(task.brief, task.prompt, task.context) : null;
      preview.render(contract, task);
    });
    byId('creationOpenRuntime')?.addEventListener('click', () => document.querySelector('[data-page-target="runtime"]')?.click());
  }

  return { init, bind, render, getFiles, getReadmeSection, mergeProjectFiles, getTasks: () => store.all() };
}
