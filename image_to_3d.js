import { MeshyWorkflowClient, normalizeMeshyTask } from './meshy_workflows.js';

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const ACCEPTED = new Set(['image/png', 'image/jpeg', 'image/webp']);

function bytesToBase64(bytes) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

export function createImageTo3DController({ t, getBridgeUrl, notify, onTask, getProjectPath }) {
  const byId = (id) => document.getElementById(id);
  const client = new MeshyWorkflowClient(getBridgeUrl);
  let objectUrl = null;
  let selected = null;
  let busy = false;
  const tasks = [];
  const controllers = new Map();

  function status(key, state = '', values = {}) {
    const node = byId('imageTo3DStatus');
    if (!node) return;
    node.textContent = t(key, values);
    node.dataset.state = state;
  }
  function setBusy(value) {
    busy = value;
    ['imageTo3DInput', 'imageTo3DButton', 'imageTo3DClearButton', 'imageTo3DWorkflow'].forEach((id) => { const node = byId(id); if (node) node.disabled = value; });
  }
  function clear() {
    selected = null;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    const input = byId('imageTo3DInput');
    const preview = byId('imageTo3DPreview');
    if (input) input.value = '';
    if (preview) { preview.hidden = true; preview.removeAttribute('src'); }
    if (byId('imageTo3DButton')) byId('imageTo3DButton').disabled = true;
    status('imageTo3D.empty');
  }
  async function choose(file) {
    if (!file) return clear();
    if (!ACCEPTED.has(file.type) || file.size > MAX_IMAGE_BYTES) {
      clear();
      status('imageTo3D.invalid', 'error');
      return;
    }
    selected = file;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    const preview = byId('imageTo3DPreview');
    if (preview) { preview.src = objectUrl; preview.hidden = false; }
    if (byId('imageTo3DButton')) byId('imageTo3DButton').disabled = false;
    status('imageTo3D.selected', '', { name: file.name, size: Math.ceil(file.size / 1024) });
  }
  function taskLabel(task) {
    if (task.state === 'complete') return t('imageTo3D.taskComplete', { id: task.providerId || task.id });
    if (task.state === 'failed') return t('imageTo3D.taskFailed', { id: task.providerId || task.id });
    if (task.progress !== null && task.progress !== undefined) return t('imageTo3D.taskProgress', { id: task.providerId || task.id, progress: task.progress });
    if (task.precedingTasks) return t('imageTo3D.taskQueued', { id: task.providerId || task.id, position: task.precedingTasks });
    return t('imageTo3D.task', { id: task.providerId || task.id, state: task.state });
  }
  function renderTasks() {
    const list = byId('imageTo3DTaskList');
    if (!list) return;
    list.replaceChildren();
    tasks.slice(0, 8).forEach((task) => {
      const item = document.createElement('li');
      item.dataset.state = task.state;
      const label = document.createElement('span');
      label.textContent = taskLabel(task);
      item.append(label);
      if (task.modelUrl) {
        const download = document.createElement('a');
        download.href = task.modelUrl;
        download.download = '';
        download.className = 'button button-small button-ghost';
        download.textContent = t('imageTo3D.downloadModel');
        download.addEventListener('click', () => { notify(t('imageTo3D.downloadStarted')); });
        item.append(download);
      }
      if (task.providerId && ['queued', 'running'].includes(task.state)) {
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'button button-small button-ghost';
        cancel.textContent = t('imageTo3D.cancelTask');
        cancel.addEventListener('click', () => { void cancelTask(task.id); });
        item.append(cancel);
      }
      list.append(item);
    });
    if (byId('imageTo3DTaskEmpty')) byId('imageTo3DTaskEmpty').hidden = tasks.length > 0;
  }
  async function cancelTask(localId) {
    const task = tasks.find((item) => item.id === localId);
    if (!task?.providerId) return;
    controllers.get(localId)?.abort();
    try {
      await client.deleteTask(task.providerId);
      task.state = 'cancelled';
      status('imageTo3D.cancelled', '', { id: task.providerId });
    } catch (error) {
      // IN_PROGRESS tasks cannot be deleted on Meshy (409); stop local tracking only.
      task.state = 'cancelled';
      status('imageTo3D.cancelLocal', 'error');
    }
    renderTasks();
  }
  async function submit(event) {
    event?.preventDefault();
    if (busy) return;
    const workflow = byId('imageTo3DWorkflow')?.value || 'image-to-3d';
    const prompt = byId('imageTo3DPrompt')?.value.trim() || '';
    const textureModel = byId('imageTo3DTextureModel')?.value || '';
    const localId = `image_${Date.now().toString(36)}`;
    const entry = { id: localId, state: 'sending', providerId: null, progress: null, precedingTasks: null, modelUrl: null, workflow };
    tasks.unshift(entry);
    renderTasks();
    setBusy(true);
    status('imageTo3D.sending', 'busy');
    try {
      let dispatched;
      if (workflow === 'image-to-3d') {
        if (!selected) { tasks.shift(); renderTasks(); status('imageTo3D.invalid', 'error'); return; }
        const bytes = new Uint8Array(await selected.arrayBuffer());
        dispatched = await client.imageTo3D({
          imageUrl: `data:${selected.type};base64,${bytesToBase64(bytes)}`,
          enablePbr: true,
          textureModel: textureModel || undefined,
          prompt: prompt || undefined,
        });
      } else if (workflow === 'design-gift') {
        dispatched = await client.designGift({ prompt: prompt || undefined, description: prompt || 'miniature research lab diorama', theme: 'cyberpunk research lab' });
      } else if (workflow === 'batch-models') {
        const items = (prompt || 'lab workbench, containment pod, holographic monitor, sample vial rack').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12);
        dispatched = await client.batchModels({ items, themePrefix: 'Cyberpunk research lab prop, PBR game asset' });
        const created = Array.isArray(dispatched.raw?.tasks) ? dispatched.raw.tasks : [];
        created.forEach((createdTask) => {
          tasks.unshift({ id: `${localId}_${createdTask.modelTaskId || created.length}`, state: 'queued', providerId: createdTask.modelTaskId || null, progress: null, precedingTasks: null, modelUrl: null, workflow });
        });
        tasks.shift();
        renderTasks();
        status('imageTo3D.batchQueued', 'success', { count: created.length });
        notify(t('imageTo3D.batchQueued', { count: created.length }));
        tasks.filter((task) => task.providerId && task.workflow === 'batch-models').forEach((task) => { void poll(task.id, task.providerId); });
        return;
      } else if (workflow === 'sketch-to-toy') {
        if (!selected) { tasks.shift(); renderTasks(); status('imageTo3D.invalid', 'error'); return; }
        const bytes = new Uint8Array(await selected.arrayBuffer());
        dispatched = await client.sketchToToy({ imageUrl: `data:${selected.type};base64,${bytesToBase64(bytes)}`, description: prompt || 'designer vinyl toy figure', quality: 'ultra_2k' });
      } else if (workflow === 'colorways') {
        const sourceId = byId('imageTo3DSourceId')?.value.trim() || '';
        if (!sourceId) { tasks.shift(); renderTasks(); status('imageTo3D.sourceRequired', 'error'); return; }
        const styles = (prompt || 'Cyberpunk neon, Vintage bronze, Pastel kawaii, Monochrome stealth').split(',').map((s) => s.trim()).filter(Boolean);
        dispatched = await client.colorways({ modelId: sourceId, stylePrompts: styles });
        const created = Array.isArray(dispatched.raw?.tasks) ? dispatched.raw.tasks : [];
        created.forEach((createdTask) => {
          tasks.unshift({ id: `${localId}_${createdTask.taskId}`, state: 'queued', providerId: createdTask.taskId || null, progress: null, precedingTasks: null, modelUrl: null, workflow });
        });
        tasks.shift();
        renderTasks();
        status('imageTo3D.batchQueued', 'success', { count: created.length });
        tasks.filter((task) => task.providerId && task.workflow === 'colorways').forEach((task) => { void poll(task.id, task.providerId); });
        return;
      } else if (workflow === 'print-basics') {
        const modelUrl = byId('imageTo3DSourceId')?.value.trim() || '';
        if (!modelUrl) { tasks.shift(); renderTasks(); status('imageTo3D.sourceRequired', 'error'); return; }
        dispatched = await client.printBasics({ modelUrl });
      } else {
        throw new Error('unknown_workflow');
      }
      const providerId = dispatched.taskId;
      if (!providerId) throw new Error('image_task_id_missing');
      entry.providerId = providerId;
      entry.state = 'queued';
      renderTasks();
      onTask?.(entry);
      status('imageTo3D.queued', 'success', { id: providerId });
      notify(t('imageTo3D.queued', { id: providerId }));
      void poll(localId, providerId);
    } catch (error) {
      entry.state = 'failed';
      renderTasks();
      status('imageTo3D.failed', 'error');
      notify(t('imageTo3D.failed'));
    } finally {
      setBusy(false);
    }
  }
  async function poll(localId, providerId) {
    const controller = new AbortController();
    controllers.set(localId, controller);
    try {
      const finished = await client.waitForTask(providerId, {
        signal: controller.signal,
        maxAttempts: 80,
        onUpdate: (task) => {
          const entry = tasks.find((item) => item.id === localId);
          if (!entry || entry.state === 'cancelled') return;
          entry.state = task.state;
          entry.progress = task.progress;
          entry.precedingTasks = task.precedingTasks;
          entry.modelUrl = task.modelUrl;
          entry.expiresAt = task.expiresAt;
          entry.taskError = task.taskError;
          renderTasks();
          if (task.state === 'running' && task.progress !== null) status('imageTo3D.taskProgress', 'busy', { id: providerId, progress: task.progress });
          if (task.state === 'queued' && task.precedingTasks) status('imageTo3D.taskQueued', 'busy', { id: providerId, position: task.precedingTasks });
        },
      });
      const entry = tasks.find((item) => item.id === localId);
      if (!entry || entry.state === 'cancelled') return;
      entry.state = finished.state;
      entry.progress = finished.progress;
      entry.modelUrl = finished.modelUrl;
      renderTasks();
      if (finished.state === 'complete') {
        status('imageTo3D.complete', 'success');
        notify(t('imageTo3D.complete'));
        onTask?.(entry);
      } else if (finished.state === 'failed') {
        status('imageTo3D.failed', 'error');
      }
    } catch (error) {
      const entry = tasks.find((item) => item.id === localId);
      if (entry && entry.state !== 'cancelled') {
        entry.state = 'failed';
        renderTasks();
        status(error.message === 'meshy_poll_timeout' ? 'imageTo3D.pollTimeout' : 'imageTo3D.pollFailed', 'error');
      }
    } finally {
      controllers.delete(localId);
    }
  }
  async function refreshRecent() {
    try {
      const { tasks: recent } = await client.listTasks({ pageSize: 5 });
      const list = byId('imageTo3DRecentList');
      if (!list) return;
      list.replaceChildren();
      recent.forEach((task) => {
        const item = document.createElement('li');
        item.textContent = t('imageTo3D.task', { id: task.id, state: task.state });
        list.append(item);
      });
    } catch (error) {
      // Bridge offline: recent Meshy tasks simply unavailable.
    }
  }
  function bind() {
    byId('imageTo3DInput')?.addEventListener('change', (event) => { void choose(event.target.files?.[0]); });
    byId('imageTo3DForm')?.addEventListener('submit', submit);
    byId('imageTo3DClearButton')?.addEventListener('click', clear);
    byId('imageTo3DRefreshButton')?.addEventListener('click', () => { void refreshRecent(); });
    const workflowSelect = byId('imageTo3DWorkflow');
    if (workflowSelect) {
      const needsImage = () => ['image-to-3d', 'sketch-to-toy'].includes(workflowSelect.value);
      const needsSource = () => ['colorways', 'print-basics'].includes(workflowSelect.value);
      const sync = () => {
        const input = byId('imageTo3DInput');
        const source = byId('imageTo3DSourceField');
        if (input) input.disabled = !needsImage() && workflowSelect.value !== 'design-gift' && workflowSelect.value !== 'batch-models';
        if (source) source.hidden = !needsSource();
        if (byId('imageTo3DButton')) byId('imageTo3DButton').disabled = needsImage() ? !selected : false;
      };
      workflowSelect.addEventListener('change', sync);
      sync();
    }
    clear();
    renderTasks();
    void refreshRecent();
  }
  return { bind, choose, getTasks: () => tasks, refreshRecent };
}

export { normalizeMeshyTask };
