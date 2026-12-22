import { downloadBlob } from './zip_builder.js';

const DISCOVER_PROMPTS = [
  { id: 'discover-cyber-samurai', name: 'Cyber Samurai', tag: 'Meshy 7.5', prompt: 'Cyberpunk samurai with glowing visor, layered modular armor, clean PBR textures' },
  { id: 'discover-solaris-mech', name: 'Solaris Mech', tag: 'Smart topology', prompt: 'Solar exploration mech with weathered ceramic armor and orange accents, clean quad topology' },
  { id: 'discover-fable-druid', name: 'Fable Druid', tag: 'Biped rig', prompt: 'Stylized forest druid with layered leather clothing and biped-ready proportions' },
  { id: 'discover-steampunk-golem', name: 'Steampunk Golem', tag: 'Printable', prompt: 'Brass and stone steampunk golem with stable base and printable separated armor' },
  { id: 'discover-void-runner', name: 'Void Runner', tag: 'Character', prompt: 'Sleek sci-fi void runner with reflective suit and emissive cyan visor' },
  { id: 'discover-relic-keeper', name: 'Relic Keeper', tag: 'Fantasy', prompt: 'Ancient relic keeper robot with carved stone plates and golden mechanisms' },
];

export function createStudioDashboard({ t, notify, library, meshyDashboard, onOpenPage, onInstall }) {
  const byId = (id) => document.getElementById(id);
  let discoverOrder = [...DISCOVER_PROMPTS];

  function status(key, state = '', values = {}) {
    const node = byId('studioDashboardStatus');
    if (!node) return;
    node.textContent = key ? t(key, values) : '';
    node.dataset.state = state;
  }
  function switchView(name, focus = false) {
    document.querySelectorAll('[data-studio-view]').forEach((tab) => {
      const active = tab.dataset.studioView === name;
      if (active) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    });
    document.querySelectorAll('[data-studio-panel]').forEach((panel) => { panel.hidden = panel.dataset.studioPanel !== name; });
    if (name === 'assets') renderAssets();
    status('');
  }
  function renderDiscover() {
    const grid = byId('studioDiscoverGrid');
    if (!grid) return;
    grid.replaceChildren();
    discoverOrder.forEach((preset) => {
      const card = document.createElement('article'); card.className = 'studio-asset-card';
      const visual = document.createElement('div'); visual.className = 'studio-asset-visual'; visual.setAttribute('aria-hidden', 'true');
      const cube = document.createElement('span'); cube.textContent = preset.name.split(' ').map((part) => part[0]).join('').slice(0, 2);
      const tag = document.createElement('span'); tag.className = 'studio-asset-tag'; tag.textContent = preset.tag;
      visual.append(cube, tag);
      const body = document.createElement('div'); body.className = 'studio-asset-body';
      const title = document.createElement('strong'); title.textContent = preset.name;
      const use = document.createElement('button'); use.type = 'button'; use.className = 'button button-small button-primary'; use.textContent = t('studioDashboard.usePreset');
      use.addEventListener('click', () => {
        if (byId('studioCreatePrompt')) byId('studioCreatePrompt').value = preset.prompt;
        switchView('create'); status('studioDashboard.presetLoaded', 'success', { name: preset.name });
      });
      const save = document.createElement('button'); save.type = 'button'; save.className = 'button button-small button-ghost'; save.textContent = t('studioDashboard.save');
      save.addEventListener('click', () => { void savePrompt(preset); });
      body.append(title, use, save); card.append(visual, body); grid.append(card);
    });
  }
  async function savePrompt(preset) {
    try {
      await library.add({ kind: 'prompt', name: preset.name, prompt: preset.prompt, tag: preset.tag, source: 'discover' });
      renderAssets(); notify(t('studioDashboard.assetSaved'));
    } catch (error) { notify(t('studioDashboard.saveError')); }
  }
  function renderAssets() {
    const assets = library?.all() || [];
    const grid = byId('studioAssetsGrid');
    if (byId('studioAssetCount')) byId('studioAssetCount').textContent = String(assets.length);
    if (byId('studioAssetsEmpty')) byId('studioAssetsEmpty').hidden = assets.length > 0;
    if (!grid) return;
    grid.replaceChildren();
    assets.forEach((asset) => {
      const card = document.createElement('article'); card.className = 'studio-asset-card';
      const visual = document.createElement('div'); visual.className = 'studio-asset-visual';
      const thumbUrl = library.safeWebUrl(asset.thumbnailUrl);
      if (thumbUrl) { const image = document.createElement('img'); image.src = thumbUrl; image.alt = ''; image.loading = 'lazy'; visual.append(image); }
      else { const initials = document.createElement('span'); initials.textContent = asset.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase(); visual.append(initials); }
      const tag = document.createElement('span'); tag.className = 'studio-asset-tag'; tag.textContent = asset.tag || asset.kind; visual.append(tag);
      const body = document.createElement('div'); body.className = 'studio-asset-body';
      const title = document.createElement('strong'); title.textContent = asset.name;
      const kind = document.createElement('small'); kind.textContent = asset.kind;
      body.append(title, kind);
      const modelUrl = library.safeWebUrl(asset.modelUrl);
      if (modelUrl) { const open = document.createElement('a'); open.className = 'button button-small button-primary'; open.href = modelUrl; open.target = '_blank'; open.rel = 'noopener noreferrer'; open.textContent = t('studioDashboard.openModel'); body.append(open); }
      if (asset.kind === 'prompt' && asset.prompt) {
        const use = document.createElement('button'); use.type = 'button'; use.className = 'button button-small button-secondary'; use.textContent = t('studioDashboard.use');
        use.addEventListener('click', () => { if (byId('studioCreatePrompt')) byId('studioCreatePrompt').value = asset.prompt; switchView('create'); });
        body.append(use);
      }
      if (asset.kind === 'character') {
        const use = document.createElement('button'); use.type = 'button'; use.className = 'button button-small button-secondary'; use.textContent = t('studioDashboard.downloadPreset');
        use.addEventListener('click', () => downloadBlob(new Blob([JSON.stringify({ version: 1, character: asset.data }, null, 2)], { type: 'application/json' }), `${asset.name.replace(/[^a-z0-9_-]+/gi, '_')}.json`));
        body.append(use);
      }
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'button button-small button-ghost'; remove.textContent = t('studioDashboard.delete');
      remove.addEventListener('click', () => { void removeAsset(asset.id); });
      body.append(remove); card.append(visual, body); grid.append(card);
    });
  }
  async function removeAsset(id) {
    try { await library.remove(id); renderAssets(); status('studioDashboard.assetDeleted', 'success'); window.dispatchEvent(new Event('sovereign:library-changed')); }
    catch (error) { status('studioDashboard.saveError', 'error'); }
  }
  function exportLibrary() {
    if (!library) return;
    downloadBlob(new Blob([library.exportPayload()], { type: 'application/json' }), 'sovereign-asset-library.json');
    status('studioDashboard.exported', 'success');
  }
  async function importLibrary(file) {
    if (!file) return;
    if (file.size > 1024 * 1024) { status('studioDashboard.importError', 'error'); return; }
    try {
      const count = await library.importRecords(JSON.parse(await file.text()));
      renderAssets(); status('studioDashboard.imported', 'success', { count }); window.dispatchEvent(new Event('sovereign:library-changed'));
    } catch (error) { status('studioDashboard.importError', 'error'); }
    byId('studioImportLibrary').value = '';
  }
  function prepareCreate(event) {
    event.preventDefault();
    const prompt = byId('studioCreatePrompt')?.value.trim() || '';
    const pipeline = byId('studioCreatePipeline')?.value || 'text-to-3d';
    if (!prompt && pipeline !== 'image-to-3d') { status('studioDashboard.promptRequired', 'error'); return; }
    const file = byId('studioCreateImage')?.files?.[0];
    if (pipeline === 'image-to-3d' && file && meshyDashboard) {
      const transfer = new DataTransfer(); transfer.items.add(file);
      const target = byId('meshyDashboardImage'); if (target) { target.files = transfer.files; target.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    const workflow = pipeline === 'smart-topology' || pipeline === 'relief' ? 'text-to-3d' : pipeline;
    meshyDashboard?.prepare({ workflow, prompt: `${prompt}${pipeline === 'smart-topology' ? '\nUse clean smart topology and a low-poly game-ready mesh.' : pipeline === 'relief' ? '\nCreate a single-sided relief suitable for extrusion.' : ''}` });
    status('studioDashboard.handedOff', 'success');
  }
  function prepareAnimate(event) {
    event.preventDefault();
    const source = byId('studioAnimateSource')?.value.trim() || '';
    const motion = byId('studioAnimateMotion')?.value || 'walking';
    if (!source) { status('studioDashboard.sourceRequired', 'error'); return; }
    meshyDashboard?.prepare({ workflow: byId('studioAnimateRig')?.checked ? 'rig' : 'animate', source, motion, prompt: motion });
  }
  function preparePrint(event) {
    event.preventDefault();
    const source = byId('studioPrintSource')?.value.trim() || '';
    const height = Number(byId('studioPrintHeight')?.value) || 150;
    const printer = byId('studioPrintType')?.value || 'fdm';
    if (!source) { status('studioDashboard.sourceRequired', 'error'); return; }
    const minimum = printer === 'sla' ? 0.8 : printer === 'full_color' ? 1.0 : 1.2;
    const guide = byId('studioPrintGuide');
    if (guide) {
      guide.hidden = false; guide.replaceChildren();
      const title = document.createElement('strong'); title.textContent = t('studioDashboard.printGuideTitle');
      const copy = document.createElement('p'); copy.textContent = t('studioDashboard.printGuideCopy', { height, minimum, printer: printer.toUpperCase() });
      guide.append(title, copy);
    }
    meshyDashboard?.prepare({ workflow: 'print-basics', source, targetHeightMm: height });
  }
  async function init() {
    try { await library?.init(); } catch (error) { status('studioDashboard.libraryError', 'error'); }
    renderDiscover(); renderAssets();
  }
  function bind() {
    const tabs = [...document.querySelectorAll('[data-studio-view]')];
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => switchView(tab.dataset.studioView));
      tab.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        switchView(tabs[next].dataset.studioView, true);
      });
    });
    byId('studioShuffleButton')?.addEventListener('click', () => {
      discoverOrder = [...discoverOrder].sort(() => Math.random() - 0.5); renderDiscover(); status('studioDashboard.shuffled', 'success');
    });
    byId('studioCreateForm')?.addEventListener('submit', prepareCreate);
    byId('studioAnimateForm')?.addEventListener('submit', prepareAnimate);
    byId('studioPrintForm')?.addEventListener('submit', preparePrint);
    byId('studioExportAssets')?.addEventListener('click', exportLibrary);
    byId('studioExportLibrary')?.addEventListener('click', exportLibrary);
    byId('studioImportLibrary')?.addEventListener('change', (event) => { void importLibrary(event.target.files?.[0]); });
    byId('studioClearLibrary')?.addEventListener('click', () => { void (async () => { try { await library.clear(); renderAssets(); status('studioDashboard.libraryCleared', 'success'); } catch (error) { status('studioDashboard.saveError', 'error'); } })(); });
    byId('studioInstallButton')?.addEventListener('click', () => onInstall?.());
    byId('studioOpenSettings')?.addEventListener('click', () => onOpenPage?.('settings'));
    window.addEventListener('sovereign:library-changed', renderAssets);
    switchView('discover');
  }
  return { init, bind, renderAssets, switchView };
}
