import { requestBridge } from './bridge_client.js';

export class MeshyBridgeAdapter {
  constructor(getBridgeUrl, timeoutMs = 18000) {
    this.getBridgeUrl = getBridgeUrl;
    this.timeoutMs = timeoutMs;
  }

  async request(path, options = {}) {
    let payload;
    try { payload = options.body ? JSON.parse(options.body) : null; } catch (error) { throw new Error('bridge_payload_invalid'); }
    return requestBridge(this.getBridgeUrl?.(), path, payload, options.method || 'POST', this.timeoutMs);
  }

  async dispatch(task) {
    const result = await this.request('/api/meshy/dispatch', {
      method: 'POST',
      body: JSON.stringify({
        taskId: task.id,
        assetId: task.output?.contract?.id || task.brief?.name,
        category: task.brief?.category || 'Props',
        prompt: task.prompt,
        targetPolycount: task.brief?.triangleBudget || 2500,
        engine: task.brief?.targetEngine || 'unity',
        brief: task.brief,
      }),
    });
    if (!result.taskId && !result.result) throw new Error('meshy_task_id_missing');
    return { providerTaskId: String(result.taskId || result.result), providerStatus: result.status || 'queued', raw: result };
  }

  async poll(providerTaskId) {
    const query = `?taskId=${encodeURIComponent(providerTaskId)}`;
    const data = await this.request(`/api/meshy/status${query}`, { method: 'GET' });
    const rawState = String(data.status || data.taskStatus || '').toLowerCase();
    const state = ['succeeded', 'success', 'complete', 'completed'].includes(rawState) ? 'complete'
      : ['failed', 'expired', 'error'].includes(rawState) ? 'failed'
        : ['in_progress', 'running', 'processing'].includes(rawState) ? 'running' : 'queued';
    const progress = data.progress !== null && data.progress !== undefined && Number.isFinite(Number(data.progress)) ? Math.max(0, Math.min(100, Number(data.progress))) : null;
    return { state, progress, modelUrl: data.modelUrl || data.model_urls?.glb || null, providerStatus: rawState, raw: data };
  }

  async download(task, projectPath) {
    return this.request('/api/meshy/download', {
      method: 'POST',
      body: JSON.stringify({ taskId: task.providerTaskId, assetId: task.output?.contract?.id, category: task.brief?.category, projectPath }),
    });
  }
}
