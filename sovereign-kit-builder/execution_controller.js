import { requestBridge } from './bridge_client.js';
import { bytesToBase64, fileBytes } from './project_files.js';

export function createExecutionController({ t, getFiles, getBridgeUrl, getProjectPath, addJob, finishJob, setBridgeStatus, notify }) {
  const byId = (id) => document.getElementById(id);
  const errorMessage = (error, fallback) => t(error.code === 'BRIDGE_BLOCKED' ? 'execution.bridgeBlocked' : fallback);

  async function testBridge() {
    const job = addJob(t('jobs.bridgeTest'), t('jobs.connecting'));
    byId('connectButton').disabled = true;
    try {
      await requestBridge(getBridgeUrl(), '/api/project/write', null, 'OPTIONS');
      setBridgeStatus('online', 'execution.online');
      finishJob(job, 'success', t('jobs.bridgeReady'));
      notify(t('toast.bridgeOnline'));
    } catch (error) {
      setBridgeStatus('error', 'execution.offline');
      finishJob(job, 'error', t('jobs.bridgeUnavailable'));
      notify(errorMessage(error, 'toast.bridgeOffline'));
    } finally {
      byId('connectButton').disabled = false;
    }
  }

  async function syncProject() {
    const job = addJob(t('jobs.sync'), t('jobs.syncing'));
    byId('syncButton').disabled = true;
    const files = getFiles();
    try {
      const payload = {
        projectRoot: getProjectPath(),
        files: Object.fromEntries(files.map((file) => [file.path, file.binary
          ? { encoding: 'base64', data: bytesToBase64(fileBytes(file)) }
          : String(file.content ?? '')])),
      };
      const result = await requestBridge(getBridgeUrl(), '/api/project/write', payload);
      setBridgeStatus('online', 'execution.online');
      finishJob(job, 'success', t('jobs.synced', { count: result.writtenCount || files.length }));
      notify(t('toast.synced'));
    } catch (error) {
      setBridgeStatus('error', 'execution.offline');
      finishJob(job, 'error', t('jobs.syncError'));
      notify(errorMessage(error, 'toast.bridgeOffline'));
    } finally {
      byId('syncButton').disabled = false;
    }
  }

  async function executeBuild(engine) {
    const stateId = engine === 'unity' ? 'unityState' : 'godotState';
    const button = engine === 'unity' ? byId('unityButton') : byId('godotButton');
    const job = addJob(t(`jobs.${engine}`), t('jobs.starting'));
    button.disabled = true;
    byId(stateId).textContent = t('distribution.running');
    try {
      const result = await requestBridge(getBridgeUrl(), '/api/build/execute', { projectPath: getProjectPath(), engine });
      setBridgeStatus('online', 'execution.online');
      finishJob(job, 'success', result.output ? t('jobs.buildComplete') : t('jobs.buildAccepted'));
      byId(stateId).textContent = t('distribution.complete');
      notify(t('toast.buildComplete'));
    } catch (error) {
      setBridgeStatus('error', 'execution.offline');
      finishJob(job, 'error', t('jobs.buildError'));
      byId(stateId).textContent = t('distribution.ready');
      notify(errorMessage(error, 'toast.buildError'));
    } finally {
      button.disabled = false;
    }
  }

  return { testBridge, syncProject, executeBuild };
}
