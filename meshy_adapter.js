import { MeshyWorkflowClient, normalizeMeshyTask } from './meshy_workflows.js';

/**
 * Creation-workspace adapter over the Meshy v2 workflow client.
 * Keeps the { dispatch, poll, download } contract used by
 * provider_adapter.js / creation_workspace.js, but every read now
 * goes through the unified v2 task object (status, progress,
 * output.model_urls, task_error, expires_at).
 */
export class MeshyBridgeAdapter {
  constructor(getBridgeUrl, timeoutMs = 18000) {
    this.getBridgeUrl = getBridgeUrl;
    this.timeoutMs = timeoutMs;
    this.client = new MeshyWorkflowClient(getBridgeUrl, { timeoutMs });
  }

  async dispatch(task) {
    const result = await this.client.textTo3D({
      prompt: task.prompt,
      targetPolycount: task.brief?.triangleBudget || 2500,
      engine: task.brief?.targetEngine || 'unity',
      assetId: task.output?.contract?.id || task.brief?.name,
      category: task.brief?.category || 'Props',
      brief: task.brief,
    });
    return { providerTaskId: result.taskId, providerStatus: result.status || 'PENDING', type: result.type || 'text-to-3d', raw: result.raw };
  }

  async poll(providerTaskId) {
    const task = await this.client.getTask(providerTaskId);
    return {
      state: task.state,
      progress: task.progress,
      modelUrl: task.modelUrl,
      modelUrls: task.modelUrls,
      thumbnailUrl: task.thumbnailUrl,
      textureUrls: task.textureUrls,
      taskError: task.taskError,
      expiresAt: task.expiresAt,
      precedingTasks: task.precedingTasks,
      consumedCredits: task.consumedCredits,
      providerStatus: task.status,
      type: task.type,
      raw: task.raw,
    };
  }

  async download(task, projectPath) {
    return this.client.downloadModel(task.providerTaskId, task.output?.contract?.id, task.brief?.category, projectPath);
  }

  /** Direct v2 helpers for the Image-to-3D panel and Lab tools. */
  async listTasks(options) { return this.client.listTasks(options); }
  async deleteTask(taskId) { return this.client.deleteTask(taskId); }
  async waitForTask(taskId, options) { return this.client.waitForTask(taskId, options); }
}

export { normalizeMeshyTask };
