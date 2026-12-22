const STORAGE_KEY = 'sovereign-studio-asset-library';
const MAX_ASSETS = 100;

const SEED_ASSETS = [
  { id: 'seed-cyber-samurai', kind: 'prompt', name: 'Cyber Samurai', prompt: 'Cyberpunk samurai armor with a glowing visor, modular plates, clean PBR materials, game-ready topology', tag: 'Character' },
  { id: 'seed-solaris-mech', kind: 'prompt', name: 'Solaris Mech', prompt: 'Solar-powered exploration mech, weathered ceramic armor, orange accents, clean quad topology', tag: 'Hard surface' },
  { id: 'seed-fable-druid', kind: 'prompt', name: 'Fable Druid', prompt: 'Stylized forest druid character with layered leather clothing, wooden staff, biped-ready proportions', tag: 'Fantasy' },
  { id: 'seed-steampunk-golem', kind: 'prompt', name: 'Steampunk Golem', prompt: 'Brass and stone steampunk golem with a stable base, printable separated armor parts, no fragile overhangs', tag: 'Printable' },
];

function cleanRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = ['prompt', 'character', 'model', 'content'].includes(raw.kind) ? raw.kind : 'content';
  const name = String(raw.name || 'Untitled asset').trim().slice(0, 120) || 'Untitled asset';
  const record = {
    id: String(raw.id || `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`).slice(0, 100),
    kind, name,
    prompt: String(raw.prompt || '').slice(0, 2000),
    tag: String(raw.tag || kind).slice(0, 60),
    modelUrl: typeof raw.modelUrl === 'string' ? raw.modelUrl.slice(0, 2000) : '',
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl.slice(0, 2000) : '',
    data: raw.data && typeof raw.data === 'object' ? raw.data : {},
    createdAt: String(raw.createdAt || new Date().toISOString()).slice(0, 40),
    source: String(raw.source || 'local').slice(0, 60),
  };
  return record;
}

function safeWebUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch (error) { return ''; }
}

export function createAssetLibrary() {
  let assets = [];
  let loaded = false;
  let writeChain = Promise.resolve();

  function persist() {
    writeChain = writeChain.catch(() => false).then(async () => {
      if (!window.miniappsAI?.storage) throw new Error('storage_unavailable');
      await window.miniappsAI.storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, assets }));
      return true;
    });
    return writeChain;
  }

  async function init() {
    if (loaded) return assets;
    loaded = true;
    try {
      const raw = await window.miniappsAI?.storage?.getItem(STORAGE_KEY);
      if (raw === null || raw === undefined) {
        assets = SEED_ASSETS.map((record) => cleanRecord({ ...record, createdAt: new Date().toISOString(), source: 'starter' }));
        await persist();
      } else {
        const parsed = JSON.parse(raw);
        const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.assets) ? parsed.assets : [];
        assets = rows.map(cleanRecord).filter(Boolean).slice(0, MAX_ASSETS);
      }
    } catch (error) {
      assets = [];
      throw new Error('library_load_failed');
    }
    return assets;
  }

  async function add(raw) {
    const record = cleanRecord({ ...raw, id: raw?.id || `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, createdAt: new Date().toISOString() });
    if (!record) throw new Error('invalid_asset');
    assets = [record, ...assets.filter((item) => item.id !== record.id)].slice(0, MAX_ASSETS);
    await persist();
    return record;
  }

  async function remove(id) {
    assets = assets.filter((item) => item.id !== id);
    await persist();
  }

  async function clear() {
    assets = [];
    await persist();
  }

  async function importRecords(raw) {
    const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.assets) ? raw.assets : null;
    if (!rows) throw new Error('invalid_library');
    const imported = rows.map(cleanRecord).filter(Boolean).slice(0, MAX_ASSETS);
    const merged = new Map(assets.map((item) => [item.id, item]));
    imported.forEach((item) => merged.set(item.id, item));
    assets = [...merged.values()].slice(0, MAX_ASSETS);
    await persist();
    return imported.length;
  }

  function exportPayload() {
    return JSON.stringify({ app: 'Sovereign Studio', version: 1, exportedAt: new Date().toISOString(), assets }, null, 2);
  }

  return {
    init, add, remove, clear, importRecords, exportPayload,
    all: () => assets.map((item) => ({ ...item })),
    safeWebUrl,
  };
}
