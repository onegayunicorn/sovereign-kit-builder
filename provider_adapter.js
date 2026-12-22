import { createOfflineAssetContract } from './asset_contract.js';

export function createProviderAdapter(meshyAdapter) {
  return {
    async create(task) {
      if (task.provider === 'meshy') return meshyAdapter.dispatch(task);
      return { provider: 'offline', state: 'offline_staged', contract: createOfflineAssetContract(task.brief, task.prompt, task.context) };
    },
    async poll(task) {
      if (task.provider !== 'meshy' || !task.providerTaskId) throw new Error('provider_task_missing');
      return meshyAdapter.poll(task.providerTaskId);
    },
    async download(task, projectPath) {
      if (task.provider !== 'meshy' || !task.providerTaskId) throw new Error('provider_task_missing');
      return meshyAdapter.download(task, projectPath);
    },
  };
}
