import { normalizeAssetContract } from './asset_contract.js';

export const TASK_SCHEMA_VERSION = 2;
export const TASK_STATES = Object.freeze(['draft', 'staged', 'queued', 'running', 'processing', 'complete', 'needs_review', 'failed', 'cancelled', 'offline_staged']);
const STATE_SET = new Set(TASK_STATES);
const ACTIVE_STATES = new Set(['queued', 'running', 'processing']);

const ALLOWED = {
  draft: new Set(['staged', 'queued', 'offline_staged', 'cancelled', 'failed']),
  staged: new Set(['queued', 'offline_staged', 'cancelled', 'failed']),
  queued: new Set(['running', 'processing', 'complete', 'needs_review', 'failed', 'cancelled']),
  running: new Set(['processing', 'complete', 'needs_review', 'failed', 'cancelled']),
  processing: new Set(['complete', 'needs_review', 'failed', 'cancelled']),
  complete: new Set(['needs_review', 'failed']),
  needs_review: new Set(['complete', 'failed', 'cancelled']),
  failed: new Set(['staged', 'queued', 'offline_staged', 'cancelled']),
  cancelled: new Set(['staged', 'queued', 'offline_staged']),
  offline_staged: new Set(['queued', 'cancelled', 'needs_review']),
};

function migrateTask(raw) {
  const task = raw && typeof raw === 'object' ? raw : {};
  const state = STATE_SET.has(task.state) ? task.state : 'needs_review';
  const created = task.timestamps?.created || new Date().toISOString();
  const rawProgress = task.progress;
  const hasProgress = rawProgress !== null && rawProgress !== undefined && String(rawProgress).trim() !== '';
  const progress = hasProgress && Number.isFinite(Number(rawProgress)) ? Math.max(0, Math.min(100, Number(rawProgress))) : null;
  const output = task.output && typeof task.output === 'object' ? task.output : {};
  return {
    ...task,
    schemaVersion: TASK_SCHEMA_VERSION,
    id: String(task.id || `restored-${Date.now().toString(36)}`),
    prompt: String(task.prompt || ''),
    brief: task.brief && typeof task.brief === 'object' ? task.brief : {},
    context: task.context && typeof task.context === 'object' ? task.context : {},
    state,
    provider: task.provider === 'meshy' ? 'meshy' : 'offline',
    providerTaskId: task.providerTaskId ? String(task.providerTaskId) : null,
    timestamps: { created, started: task.timestamps?.started || null, finished: task.timestamps?.finished || null, updated: task.timestamps?.updated || created },
    progress: state === 'offline_staged' ? null : progress,
    error: task.error ? String(task.error).slice(0, 300) : null,
    output: { modelUrl: output.modelUrl || null, modelPath: output.modelPath || null, contract: output.contract && typeof output.contract === 'object' ? normalizeAssetContract(output.contract) : null, files: Array.isArray(output.files) ? output.files : [] },
    manifestVersion: String(task.manifestVersion || '1.9.0'),
    catalogAdded: Boolean(task.catalogAdded),
    events: Array.isArray(task.events) ? task.events.slice(-40) : [],
  };
}

export function canTransition(from, to) {
  return STATE_SET.has(to) && (from === to || Boolean(ALLOWED[from]?.has(to)));
}

export function transitionTask(task, state, patch = {}) {
  if (!task || !canTransition(task.state, state)) return null;
  const now = new Date().toISOString();
  const next = { ...task, ...patch, state, timestamps: { ...(task.timestamps || {}), updated: now } };
  if (state === 'running' && !next.timestamps.started) next.timestamps.started = now;
  if (['complete', 'needs_review', 'failed', 'cancelled'].includes(state)) next.timestamps.finished = now;
  next.events = [...(Array.isArray(task.events) ? task.events : []), { at: now, state, code: patch.eventCode || `state_${state}` }].slice(-40);
  delete next.eventCode;
  return next;
}

export class GenerationTaskStore {
  constructor(key = 'sovereign-creation-tasks') {
    this.key = key;
    this.tasks = [];
    this.storage = window.miniappsAI?.storage || null;
    this.warning = null;
    this.writeChain = Promise.resolve();
  }

  async load() {
    try {
      if (!this.storage) return this.tasks;
      const raw = await this.storage.getItem(this.key);
      if (!raw) return this.tasks;
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        this.warning = 'stored_task_data_invalid';
        return this.tasks;
      }
      const records = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.tasks) ? parsed.tasks : [];
      this.tasks = records.filter((task) => task && typeof task === 'object').map(migrateTask).slice(0, 100);
      return this.tasks;
    } catch (error) {
      this.warning = 'task_storage_unavailable';
      return this.tasks;
    }
  }

  async persist() {
    const write = async () => {
      try {
        if (!this.storage) {
          this.warning = 'task_storage_unavailable';
          return false;
        }
        const payload = JSON.stringify({ schemaVersion: TASK_SCHEMA_VERSION, tasks: this.tasks.slice(0, 100) });
        await this.storage.setItem(this.key, payload);
        this.warning = null;
        return true;
      } catch (error) {
        this.warning = 'task_storage_unavailable';
        return false;
      }
    };
    this.writeChain = this.writeChain.catch(() => false).then(write);
    return this.writeChain;
  }

  async insert(task) {
    this.tasks = [migrateTask(task), ...this.tasks].slice(0, 100);
    await this.persist();
    return this.find(task.id);
  }

  async update(id, patch) {
    const index = this.tasks.findIndex((task) => task.id === id);
    if (index < 0) return null;
    this.tasks[index] = { ...this.tasks[index], ...patch, timestamps: { ...this.tasks[index].timestamps, ...(patch.timestamps || {}), updated: new Date().toISOString() } };
    await this.persist();
    return this.tasks[index];
  }

  find(id) { return this.tasks.find((task) => task.id === id) || null; }
  all() { return [...this.tasks]; }
  active() { return this.tasks.filter((task) => ACTIVE_STATES.has(task.state)); }
}
