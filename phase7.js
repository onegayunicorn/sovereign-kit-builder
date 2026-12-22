import { SovereignSimulator } from './simulator_engine.js';
import { SpatialAudioEngine } from './spatial_audio.js';
import { RuntimeSyncBridge } from './daemon_sync_bridge.js';
import { buildStandaloneRuntime } from './web_runtime_exporter.js';
import { createPhase8, getPhase8Files } from './phase8.js';

export function createPhase7({ t, getAssets, getScene, getGridSize, getBridgeUrl, getLevelRecipe, downloadFile, notify }) {
  const byId = (id) => document.getElementById(id);
  const text = (id, value) => { const node = byId(id); if (node) node.textContent = value; };
  let simulator = null;
  let audio = null;
  let bridge = null;
  let graphicsControls = null;
  let currentTab = 'runtime';

  function setStatus(key, state = '') { const node = byId('runtimeStatus'); if (!node) return; node.className = `runtime-status ${state}`; node.querySelector('span').textContent = t(key); }
  function log(key) { text('runtimeLog', t(key)); }
  function updateHud(stats = {}) { text('runtimeFps', `${t('phase7.fps')} ${Math.min(60, stats.fps || 60)}`); text('runtimeDraws', `${t('phase7.draws')} ${stats.drawCalls || getScene().length + 1}`); text('runtimeTris', `${t('phase7.triangles')} ${(stats.triangles || 0).toLocaleString()}`); }
  function drawRuntimePreview(view) {
    const canvas = byId('runtimePreviewCanvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(280, rect.width || 640);
    const height = Math.max(240, rect.height || 360);
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const context = canvas.getContext('2d');
    if (!context) { setStatus('phase7.previewUnavailable', 'error'); return; }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const palette = getComputedStyle(document.documentElement);
    const color = (token) => palette.getPropertyValue(token).trim();
    const background = color('--bg');
    const grid = color('--line');
    const accent = color('--primary');
    const secondary = color('--blue');
    const foreground = color('--text');
    const muted = color('--muted');
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = grid;
    context.lineWidth = 1;
    for (let x = 0; x < width; x += 32) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke(); }
    for (let y = 0; y < height; y += 32) { context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke(); }
    context.fillStyle = muted;
    context.font = '11px ui-monospace, monospace';
    context.fillText(t(view === 'asset' ? 'phase7.assetTab' : 'phase7.wfcTab'), 16, 22);

    if (view === 'asset') {
      const assets = Array.isArray(getAssets()) ? getAssets() : [];
      const selectedId = byId('inspectorSelect')?.value;
      const asset = assets.find((item) => item.id === selectedId) || assets[0];
      if (!asset) {
        context.fillStyle = foreground;
        context.fillText(t('phase7.previewEmpty'), 20, height / 2);
        return;
      }
      const centerX = width / 2;
      const centerY = height / 2 - 4;
      const unit = Math.min(width, height) * 0.2;
      context.strokeStyle = accent;
      context.fillStyle = accent;
      context.lineWidth = 2;
      if (asset.shape === 'character') {
        context.beginPath(); context.arc(centerX, centerY - unit * 0.95, unit * 0.2, 0, Math.PI * 2); context.stroke();
        context.strokeRect(centerX - unit * 0.25, centerY - unit * 0.68, unit * 0.5, unit * 0.82);
        context.beginPath(); context.moveTo(centerX - unit * 0.16, centerY + unit * 0.14); context.lineTo(centerX - unit * 0.32, centerY + unit * 0.8); context.moveTo(centerX + unit * 0.16, centerY + unit * 0.14); context.lineTo(centerX + unit * 0.32, centerY + unit * 0.8); context.stroke();
      } else if (asset.shape === 'drum') {
        context.beginPath(); context.ellipse(centerX, centerY - unit * 0.55, unit * 0.52, unit * 0.19, 0, 0, Math.PI * 2); context.stroke();
        context.beginPath(); context.moveTo(centerX - unit * 0.52, centerY - unit * 0.55); context.lineTo(centerX - unit * 0.52, centerY + unit * 0.55); context.ellipse(centerX, centerY + unit * 0.55, unit * 0.52, unit * 0.19, 0, Math.PI, Math.PI * 2); context.lineTo(centerX + unit * 0.52, centerY - unit * 0.55); context.stroke();
      } else {
        const boxWidth = asset.shape === 'wall' || asset.shape === 'door' ? unit * 1.5 : unit * 0.95;
        const boxHeight = asset.shape === 'tile' ? unit * 0.72 : unit * 1.15;
        const depth = unit * 0.34;
        const top = centerY - boxHeight / 2;
        context.beginPath(); context.moveTo(centerX, top - depth / 2); context.lineTo(centerX + boxWidth / 2, top); context.lineTo(centerX, top + depth / 2); context.lineTo(centerX - boxWidth / 2, top); context.closePath(); context.fill();
        context.beginPath(); context.moveTo(centerX - boxWidth / 2, top); context.lineTo(centerX - boxWidth / 2, top + boxHeight); context.lineTo(centerX, top + boxHeight + depth / 2); context.lineTo(centerX, top + depth / 2); context.closePath(); context.fill();
        context.fillStyle = secondary; context.beginPath(); context.moveTo(centerX, top + depth / 2); context.lineTo(centerX + boxWidth / 2, top); context.lineTo(centerX + boxWidth / 2, top + boxHeight); context.lineTo(centerX, top + boxHeight + depth / 2); context.closePath(); context.fill();
      }
      context.fillStyle = foreground;
      context.font = '12px ui-monospace, monospace';
      context.fillText(String(asset.id).replaceAll('_', ' ').slice(0, 52), 18, height - 42);
      context.fillStyle = muted;
      context.fillText(`${Number(asset.tris || 0).toLocaleString()} tris · ${asset.collider || 'Box'}`, 18, height - 22);
      return;
    }

    const nodes = (Array.isArray(getScene()) ? getScene() : []).map((node) => ({
      x: Number(node.x ?? node.grid_pos?.[0] ?? 0),
      z: Number(node.z ?? node.grid_pos?.[2] ?? 0),
      asset: getAssets().find((item) => item.id === (node.assetId || node.asset_id)),
    })).filter((node) => Number.isFinite(node.x) && Number.isFinite(node.z));
    if (!nodes.length) {
      context.fillStyle = foreground;
      context.fillText(t('phase7.previewEmpty'), 20, height / 2);
      return;
    }
    const minX = Math.min(...nodes.map((node) => node.x));
    const maxX = Math.max(...nodes.map((node) => node.x));
    const minZ = Math.min(...nodes.map((node) => node.z));
    const maxZ = Math.max(...nodes.map((node) => node.z));
    const columns = maxX - minX + 1;
    const rows = maxZ - minZ + 1;
    const cell = Math.max(18, Math.min(52, (width - 72) / columns, (height - 86) / rows));
    const originX = (width - columns * cell) / 2;
    const originY = (height - rows * cell) / 2 + 8;
    nodes.forEach((node) => {
      const x = originX + (node.x - minX) * cell;
      const y = originY + (node.z - minZ) * cell;
      context.fillStyle = node.asset?.category === 'Environment' ? accent : secondary;
      context.globalAlpha = 0.72;
      context.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      context.globalAlpha = 1;
      context.strokeStyle = grid;
      context.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
      context.fillStyle = background;
      context.font = '9px ui-monospace, monospace';
      const initials = String(node.asset?.id || 'NODE').split('_').map((part) => part[0]).join('').slice(0, 3).toUpperCase();
      context.fillText(initials, x + 6, y + cell / 2 + 3);
    });
    context.fillStyle = foreground;
    context.font = '11px ui-monospace, monospace';
    context.fillText(`${nodes.length} · ${t('phase7.wfcTab')}`, 16, height - 16);
  }

  function activateTab(tab) {
    const nextTab = tab?.dataset.tab;
    if (!['asset', 'wfc', 'runtime'].includes(nextTab)) return;
    currentTab = nextTab;
    document.querySelectorAll('.runtime-tab').forEach((item) => {
      const selected = item.dataset.tab === currentTab;
      item.classList.toggle('active', selected);
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    const liveView = currentTab === 'runtime';
    if (byId('runtimeCanvas')) byId('runtimeCanvas').hidden = !liveView;
    if (byId('runtimePreviewCanvas')) byId('runtimePreviewCanvas').hidden = liveView;
    if (byId('runtimeHud')) byId('runtimeHud').hidden = !liveView;
    if (byId('runtimeHelp')) byId('runtimeHelp').hidden = !liveView;
    const labelKey = currentTab === 'runtime' ? 'phase7.liveTab' : currentTab === 'asset' ? 'phase7.assetTab' : 'phase7.wfcTab';
    text('runtimeTabState', t(labelKey));
    if (liveView) {
      text('runtimeMode', t(byId('runtimeNoclip')?.checked ? 'phase7.noclip' : 'phase7.collisionMode'));
      const stats = simulator?.render();
      if (stats) updateHud(stats);
      graphicsControls?.refresh();
      return;
    }
    if (simulator?.running) {
      simulator.setRunning(false);
      audio?.stopAmbient();
      text('runtimePlayLabel', t('phase7.play'));
      setStatus('phase7.paused');
    }
    text('runtimeMode', t(labelKey));
    drawRuntimePreview(currentTab);
  }

  function handleTabKeydown(event) {
    const tabs = [...document.querySelectorAll('.runtime-tab')];
    const index = tabs.indexOf(event.currentTarget);
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    tabs[next]?.focus();
    activateTab(tabs[next]);
  }

  function ensureEngine() {
    if (simulator) return simulator;
    const canvas = byId('runtimeCanvas');
    try { simulator = new SovereignSimulator(canvas, { getAssets, getScene, getGridSize, onStep: () => audio?.playFootstep('metal'), onStats: updateHud }); audio = new SpatialAudioEngine(); bridge = new RuntimeSyncBridge(getBridgeUrl, (state) => { if (state === 'online') setStatus('phase7.live', 'live'); }); updateHud(); return simulator; }
    catch (error) { setStatus('phase7.webglError', 'error'); log('phase7.webglFallback'); return null; }
  }
  function play() { const engine = ensureEngine(); if (!engine) return; engine.setRunning(!engine.running); audio?.toggleAmbient(engine.running); text('runtimePlayLabel', engine.running ? t('phase7.pause') : t('phase7.play')); setStatus(engine.running ? 'phase7.running' : 'phase7.paused', engine.running ? 'live' : ''); log(engine.running ? 'phase7.playStarted' : 'phase7.playPaused'); }
  function reset() { ensureEngine()?.reset(); text('runtimePlayLabel', t('phase7.play')); audio?.stopAmbient(); setStatus('phase7.ready', ''); log('phase7.resetDone'); }
  function toggleNoclip(event) { const engine = ensureEngine(); if (!engine) return; engine.setNoclip(event.target.checked); text('runtimeMode', event.target.checked ? t('phase7.noclip') : t('phase7.collisionMode')); }
  function toggleColliders(event) { ensureEngine()?.setShowColliders(event.target.checked); }
  async function sync() { const engine = ensureEngine(); if (!engine || !bridge) return; const button = byId('runtimeSyncButton'); button.disabled = true; setStatus('phase7.syncing', ''); try { await bridge.broadcast(getLevelRecipe(), engine.snapshot()); setStatus('phase7.syncAccepted', 'live'); log('phase7.syncDone'); notify(t('toast.runtimeSynced')); } catch (error) { setStatus('phase7.syncStaged', 'error'); log('phase7.syncOffline'); notify(t('toast.runtimeStaged')); } finally { button.disabled = false; } }
  function exportRuntime() { const content = buildStandaloneRuntime(getLevelRecipe(), t('phase7.exportTitle'), simulator?.getGraphicsSettings()); downloadFile('SovereignWorldRuntime.html', content, 'text/html'); log('phase7.exported'); notify(t('toast.runtimeExported')); }
  function refresh() { if (simulator) { simulator.render(); updateHud(); } graphicsControls?.refresh(); }
  function bind() {
    ensureEngine();
    graphicsControls = createPhase8({ t, getSimulator: ensureEngine });
    graphicsControls.bind();
    setStatus('phase7.ready');
    log('phase7.logReady');
    text('runtimePlayLabel', t('phase7.play'));
    byId('runtimePlayButton')?.addEventListener('click', play);
    byId('runtimeResetButton')?.addEventListener('click', reset);
    byId('runtimeSyncButton')?.addEventListener('click', sync);
    byId('runtimeExportButton')?.addEventListener('click', exportRuntime);
    byId('runtimeNoclip')?.addEventListener('change', toggleNoclip);
    byId('runtimeColliders')?.addEventListener('change', toggleColliders);
    const tabs = [...document.querySelectorAll('.runtime-tab')];
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => activateTab(tab));
      tab.addEventListener('keydown', handleTabKeydown);
    });
    activateTab(tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') || tabs[0]);
  }
  return { bind, refresh, playtest: play };
}

export function getPhase7Files() {
  return [
    ...getPhase8Files(),
    { path: 'Runtime/simulator_engine.js', group: 'Phase 7 runtime', type: 'JS', content: `export class SovereignSimulator {\n  constructor(canvas, recipe) { this.canvas = canvas; this.recipe = recipe; this.running = false; }\n  start() { this.running = true; }\n  stop() { this.running = false; }\n  snapshot() { return { running: this.running, scene: this.recipe.scene_name }; }\n}` },
    { path: 'Runtime/spatial_audio.js', group: 'Phase 7 runtime', type: 'JS', content: `export class SpatialAudioEngine {\n  constructor() { this.context = new (window.AudioContext || window.webkitAudioContext)(); }\n  playFootstep() { const oscillator = this.context.createOscillator(); oscillator.frequency.value = 180; oscillator.connect(this.context.destination); oscillator.start(); oscillator.stop(this.context.currentTime + 0.05); }\n}` },
    { path: 'Runtime/web_runtime_exporter.js', group: 'Phase 7 runtime', type: 'JS', content: `export function exportRuntime(recipe) { return '<!doctype html><canvas id="world"></canvas><script>const recipe=' + JSON.stringify(recipe).replace(/<\\//g, '<\\\\/') + '; console.log(recipe.scene_name);<\\/script>'; }` },
    { path: 'Runtime/daemon_sync_bridge.js', group: 'Phase 7 runtime', type: 'JS', content: `export async function syncRuntime(baseUrl, scene, player) { const response = await fetch(baseUrl + '/api/runtime/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scene, player }) }); if (!response.ok) throw new Error('Runtime sync failed'); return response.json(); }` },
    { path: 'Runtime/runtime_manifest.json', group: 'Phase 7 runtime', type: 'JSON', content: JSON.stringify({ phase: 7, renderer: 'WebGL', physics: 'swept kinematic AABB', audio: 'Web Audio synthesized HRTF-ready bus', controls: 'WASD + pointer look', exports: ['Standalone HTML5 runtime', 'Unity live sync', 'Godot live sync'] }, null, 2) },
  ];
}
