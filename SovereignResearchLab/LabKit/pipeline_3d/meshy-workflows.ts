/**
 * meshy-workflows.ts - Meshy API v2 workflow automation
 * Docs: https://docs.meshy.ai/api/v2/tasks
 * Every create returns the same task object; read it back through
 * GET /openapi/v2/tasks/:id until SUCCEEDED / FAILED / CANCELED.
 * Results live in output.model_urls and expire at expires_at.
 */
export interface GenerationOptions { apiKey: string; baseUrl?: string }

export class MeshyWorkflowManager {
  private apiKey: string;
  private baseUrl: string;
  constructor(options: GenerationOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl || 'https://api.meshy.ai/openapi/v2';
  }
  private async request(endpoint: string, payload: Record<string, unknown>) {
    const res = await fetch(this.baseUrl + endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + this.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('API Error [' + res.status + ']: ' + (await res.text()));
    return res.json();
  }
  async getTask(id: string) {
    const res = await fetch(this.baseUrl + '/tasks/' + id, { headers: { Authorization: 'Bearer ' + this.apiKey } });
    if (!res.ok) throw new Error('API Error [' + res.status + ']');
    return res.json();
  }
  async waitForTask(id: string, maxAttempts = 60) {
    for (let i = 0; i < maxAttempts; i += 1) {
      const task = await this.getTask(id);
      if (['SUCCEEDED', 'FAILED', 'CANCELED'].includes(task.status)) return task;
      await new Promise((r) => setTimeout(r, 5000));
    }
    throw new Error('meshy_poll_timeout');
  }
  imageTo3D(imageUrl: string, options: { enablePbr?: boolean; quality?: string; textureModel?: string } = {}) {
    return this.request('/image-to-3d', { image_url: imageUrl, enable_pbr: options.enablePbr ?? true, should_texture: true, target_formats: ['glb'], ...(options.quality ? { quality: options.quality } : {}), ...(options.textureModel ? { texture_model: options.textureModel } : {}) });
  }
  async designGiftWorkflow(description: string, theme: string) {
    const concept = await this.request('/text-to-image', { prompt: 'A high quality, stylized bespoke gift diorama of ' + description + ', theme ' + theme + '. Intricate detailing, single self-contained base, solid neutral studio background, 3D render style.', aspect_ratio: '1:1' });
    const imageUrl = concept.output?.image_urls?.[0] || '';
    return imageUrl ? this.imageTo3D(imageUrl) : concept;
  }
  async batchModels(items: string[], themePrefix: string) {
    return Promise.all(items.map(async (item) => {
      const img = await this.request('/text-to-image', { prompt: themePrefix + ' ' + item + ', isolated game asset, solid white background, isometric studio lighting, clean silhouette.', aspect_ratio: '1:1' });
      const imageUrl = img.output?.image_urls?.[0] || '';
      const model = imageUrl ? await this.imageTo3D(imageUrl) : null;
      return { item, imageTaskId: img.id, modelTaskId: model?.id || null };
    }));
  }
  async sketchToToy(sketchImageUrl: string, description: string) {
    const toy = await this.request('/image-to-image', { ref_image_urls: [sketchImageUrl], prompt: 'Restyle into a premium vinyl collectible art toy of ' + description + '. Smooth surfaces, chunky limbs, rounded bevels, standing flat, semi-matte studio lighting, solid neutral background.' });
    const imageUrl = toy.output?.image_urls?.[0] || sketchImageUrl;
    return this.imageTo3D(imageUrl, { quality: 'ultra_2k' });
  }
  colorways(modelId: string, stylePrompts: string[]) {
    return Promise.all(stylePrompts.map((stylePrompt) => this.request('/retexture', { source_artifact_id: modelId, style_prompt: stylePrompt, enable_original_uv: true, enable_pbr: true })));
  }
  async printBasicsPipeline(modelUrl: string, targetHeightMm = 150) {
    const diagnosis = await this.request('/print-analyze', { model_url: modelUrl, target_height_mm: targetHeightMm });
    return { diagnosis, taskId: diagnosis.id };
  }
  convert(modelUrl: string, targetFormats: string[] = ['fbx']) {
    return this.request('/convert', { model_url: modelUrl, target_formats: targetFormats });
  }
  rig(modelUrl: string, animationType?: string) {
    return this.request('/rig', { model_url: modelUrl, ...(animationType ? { animation_type: animationType } : {}) });
  }
}
