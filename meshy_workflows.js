import { requestBridge } from './bridge_client.js';

/**
 * Meshy API v2 workflow client (browser side).
 *
 * All requests go through the local Sovereign bridge daemon
 * (127.0.0.1:8420), which holds MESHY_API_KEY in its environment.
 * The browser never sees the key. Every v2 create endpoint returns
 * the same task object; reads go through GET /openapi/v2/tasks/:id
 * on the daemon side, so this client polls /api/meshy/status and
 * maps the unified v2 task object (status, progress, output,
 * task_error, expires_at, preceding_tasks) into a small shape.
 *
 * Docs: https://docs.meshy.ai/api/v2/tasks
 */

export const MESHY_TASK_TYPES = Object.freeze([
  'text-to-3d-preview', 'text-to-3d-refine', 'text-to-3d',
  'image-to-3d', 'multi-image-to-3d', 'remesh', 'convert', 'resize',
  'uv-unwrap', 'model-edit', 'rig', 'rig-check', 'animate',
  'text-to-motion', 'video-to-motion', 'retexture',
  'text-to-image', 'image-to-image', 'print-multi-color',
  'print-analyze', 'print-repair', 'print-split', 'relief',
]);

const FINAL_STATUSES = new Set(['SUCCEEDED', 'FAILED', 'CANCELED']);

export function isFinalMeshyStatus(status) {
  return FINAL_STATUSES.has(String(status || '').toUpperCase());
}

/** Map a raw v2 task object (or the daemon's normalized shape) to a UI-friendly record. */
export function normalizeMeshyTask(raw = {}) {
  const status = String(raw.status || raw.providerStatus || 'PENDING').toUpperCase();
  const output = raw.output && typeof raw.output === 'object' ? raw.output : {};
  const modelUrls = output.model_urls || raw.model_urls || {};
  const progress = raw.progress !== null && raw.progress !== undefined && Number.isFinite(Number(raw.progress))
    ? Math.max(0, Math.min(100, Number(raw.progress)))
    : null;
  return {
    id: raw.id || raw.taskId || null,
    type: raw.type || null,
    status,
    progress,
    state: status === 'SUCCEEDED' ? 'complete'
      : status === 'FAILED' ? 'failed'
      : status === 'CANCELED' ? 'cancelled'
      : status === 'IN_PROGRESS' ? 'running' : 'queued',
    precedingTasks: Number.isFinite(Number(raw.preceding_tasks)) ? Number(raw.preceding_tasks) : null,
    consumedCredits: Number.isFinite(Number(raw.consumed_credits)) ? Number(raw.consumed_credits) : null,
    expiresAt: raw.expires_at || null,
    taskError: raw.task_error || null,
    modelUrl: raw.modelUrl || modelUrls.glb || null,
    modelUrls,
    thumbnailUrl: output.thumbnail_url || raw.thumbnail_url || null,
    textureUrls: Array.isArray(output.texture_urls) ? output.texture_urls : [],
    imageUrls: Array.isArray(output.image_urls) ? output.image_urls : [],
    output,
    raw,
  };
}

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

export class MeshyWorkflowClient {
  constructor(getBridgeUrl, { timeoutMs = 45000 } = {}) {
    this.getBridgeUrl = getBridgeUrl;
    this.timeoutMs = timeoutMs;
  }

  async request(path, body = null, method = 'POST', timeoutMs) {
    return requestBridge(this.getBridgeUrl?.(), path, body, method, timeoutMs || this.timeoutMs);
  }

  /** POST /api/meshy/workflow { workflow, ... } -> { taskId, type, status } */
  async dispatchWorkflow(workflow, payload = {}) {
    const result = await this.request('/api/meshy/workflow', { workflow, ...payload });
    const taskId = String(result.taskId || result.id || '');
    if (!taskId) throw new Error('meshy_task_id_missing');
    return { taskId, type: result.type || null, status: result.status || 'PENDING', raw: result };
  }

  /** GET /api/meshy/status?taskId=... -> normalized v2 task */
  async getTask(taskId) {
    const data = await this.request(`/api/meshy/status?taskId=${encodeURIComponent(taskId)}`, null, 'GET', 20000);
    return normalizeMeshyTask(data);
  }

  /** GET /api/meshy/tasks?type=...&page_size=... -> { tasks, hasMore } */
  async listTasks({ type = '', pageNum = 1, pageSize = 10 } = {}) {
    const params = new URLSearchParams({ page_num: String(pageNum), page_size: String(pageSize) });
    if (type) params.set('type', type);
    const data = await this.request(`/api/meshy/tasks?${params.toString()}`, null, 'GET', 20000);
    const rows = Array.isArray(data.data) ? data.data : Array.isArray(data.tasks) ? data.tasks : [];
    return { tasks: rows.map(normalizeMeshyTask), hasMore: Boolean(data.has_more ?? data.hasMore) };
  }

  /** DELETE /api/meshy/tasks/:id (409 while IN_PROGRESS on Meshy) */
  async deleteTask(taskId) {
    return this.request(`/api/meshy/tasks/${encodeURIComponent(taskId)}`, null, 'DELETE', 20000);
  }

  /**
   * Poll until a final status. Honors the daemon's retryAfter hint
   * (seconds) when present; falls back to a capped backoff.
   * onUpdate(task) fires on every poll that returns a task.
   */
  async waitForTask(taskId, { onUpdate, maxAttempts = 60, signal } = {}) {
    let delayMs = 3000;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      if (signal?.aborted) throw new Error('meshy_wait_aborted');
      await sleep(delayMs);
      if (signal?.aborted) throw new Error('meshy_wait_aborted');
      const task = await this.getTask(taskId);
      onUpdate?.(task);
      if (isFinalMeshyStatus(task.status)) return task;
      const hint = Number(task.raw?.retryAfter);
      delayMs = Number.isFinite(hint) && hint > 0
        ? Math.min(30000, Math.max(1000, hint * 1000))
        : Math.min(15000, Math.round(delayMs * 1.4));
    }
    throw new Error('meshy_poll_timeout');
  }

  // ---- The six workflows (daemon-side v2 endpoints) ----

  /** 1. Image to 3D: image_url (URL or data URI) -> textured GLB task. */
  imageTo3D(payload) { return this.dispatchWorkflow('image-to-3d', payload); }

  /** Multi-view reconstruction: 1–4 matching images -> one textured GLB task. */
  multiImageTo3D(payload) { return this.dispatchWorkflow('multi-image-to-3d', payload); }

  /** 2. Design a Gift: text-to-image concept, then image-to-3d. */
  designGift(payload) { return this.dispatchWorkflow('design-gift', payload); }

  /** 3. Batch Models: N concepts -> N image-to-3d tasks (daemon fans out). */
  batchModels(payload) { return this.dispatchWorkflow('batch-models', payload); }

  /** 4. Sketch to Toy: image-to-image restyle, then image-to-3d. */
  sketchToToy(payload) { return this.dispatchWorkflow('sketch-to-toy', payload); }

  /** 5. Colorways: retexture one model under several style prompts. */
  colorways(payload) { return this.dispatchWorkflow('colorways', payload); }

  /** 6. Print Basics: analyze printability, optionally repair. */
  printBasics(payload) { return this.dispatchWorkflow('print-basics', payload); }

  /** Text to 3D (creation workspace route). */
  textTo3D(payload) { return this.dispatchWorkflow('text-to-3d', payload); }

  /** Rig / animate a character model. */
  rig(payload) { return this.dispatchWorkflow('rig', payload); }
  animate(payload) { return this.dispatchWorkflow('animate', payload); }

  /** Convert formats (glb/fbx/obj/stl/usdz...) via the convert task type. */
  convert(payload) { return this.dispatchWorkflow('convert', payload); }

  /** Download a succeeded task's GLB to the project folder via the daemon. */
  async downloadModel(taskId, assetId, category, projectPath) {
    return this.request('/api/meshy/download', { taskId, assetId, category, projectPath });
  }
}

/** The six workflow prompt templates, shared with the downloadable kit docs. */
export const MESHY_WORKFLOW_PROMPTS = Object.freeze({
  imageTo3D: 'Convert the provided single-view concept/photo into a clean, game-ready or 3D-printable model with balanced geometry and realistic PBR textures. Clear silhouette, isolated clean background, preserved proportions, no floating artifacts, unified origin at base center.',
  designGift: 'Design a personalized bespoke gift item (bobblehead, figurine, engraved desk clock, souvenir diorama) with a self-contained base, no fragile overhangs, then convert to a textured 3D model and run a print check for stable base contact and watertight geometry.',
  batchModels: 'Produce a cohesive batch of game/decor props under one master style definition: consistent materials, bevels, palette and level of detail; one clean concept image per prop; parallel 3D conversion; uniform scale and base-level pivots.',
  sketchToToy: 'Transform a rough 2D sketch into a tactile designer vinyl toy: smooth jagged lines, thicken thin limbs, chunky chibi proportions, semi-matte vinyl finish, flat standing base or integrated plinth.',
  colorways: 'Generate alternative thematic color variants (Cyberpunk, Vintage, Pastel Kawaii, Monochrome Stealth) for an existing model without changing geometry: fresh PBR maps on the original UVs, remapped base color, metallic, roughness and emissive channels.',
  printBasics: 'Run a pre-flight printability evaluation: watertight/manifold integrity, wall thickness (FDM >= 1.2 mm, SLA >= 0.8 mm at 150 mm target height), overhangs over 45 degrees, and optimal build-plate orientation; repair when required.',
});
