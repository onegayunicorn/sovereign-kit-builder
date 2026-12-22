import { createRealCharacterViewport } from './real_character_viewport.js';

const SETTINGS_KEY = 'sovereign-real-character-settings';
const DEFAULT_SETTINGS = Object.freeze({ exposure: 1, lightIntensity: 2, roughness: 0.65, metalness: 0, wireframe: false, grid: true, background: 'studio', turntable: false, playbackSpeed: 1 });
const FIELD_IDS = { exposure: 'realCharacterExposure', lightIntensity: 'realCharacterLightIntensity', roughness: 'realCharacterRoughness', metalness: 'realCharacterMetalness', wireframe: 'realCharacterWireframe', grid: 'realCharacterGrid', background: 'realCharacterBackground', turntable: 'realCharacterTurntable', playbackSpeed: 'realCharacterPlaybackSpeed' };

function download(url, name) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
}

export function createRealCharacterDashboard({ t, notify }) {
  const byId = (id) => document.getElementById(id);
  let viewport = null;
  let settings = { ...DEFAULT_SETTINGS };
  let loaded = false;
  let modelName = '';
  let stats = null;
  let playing = false;
  let saveChain = Promise.resolve();
  let lastFocus = null;

  function status(key, values = {}, state = '') {
    const node = byId('realCharacterStatus');
    if (!node) return;
    node.textContent = t(key, values);
    node.dataset.state = state;
  }

  function error(key, values = {}) {
    const node = byId('realCharacterError');
    if (node) {
      node.textContent = t(key, values);
      node.hidden = false;
    }
    status(key, values, 'error');
  }

  function clearError() {
    const node = byId('realCharacterError');
    if (node) node.hidden = true;
  }

  function syncSettings() {
    Object.entries(FIELD_IDS).forEach(([key, id]) => {
      const input = byId(id);
      if (!input) return;
      if (input.type === 'checkbox') input.checked = Boolean(settings[key]);
      else input.value = settings[key];
    });
    viewport?.setSettings(settings);
    const pairs = [['Exposure', settings.exposure.toFixed(2)], ['LightIntensity', settings.lightIntensity.toFixed(2)], ['Roughness', settings.roughness.toFixed(2)], ['Metalness', settings.metalness.toFixed(2)], ['PlaybackSpeed', `${settings.playbackSpeed.toFixed(2)}×`]];
    pairs.forEach(([name, value]) => { const output = byId(`realCharacter${name}Value`); if (output) output.textContent = value; });
  }

  function persistSettings() {
    saveChain = saveChain.catch(() => false).then(async () => {
      try { await window.miniappsAI?.storage?.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (error) { /* Preview settings remain available for this session. */ }
    });
  }

  function updateSetting(key, value) {
    settings = { ...settings, [key]: value };
    syncSettings();
    persistSettings();
  }

  function modelControls(enabled) {
    loaded = enabled;
    ['realCharacterFocus', 'realCharacterScreenshot', 'realCharacterExportSettings'].forEach((id) => { const button = byId(id); if (button) button.disabled = !enabled; });
    const fields = byId('realCharacterLookFields');
    if (fields) fields.disabled = !enabled;
    const empty = byId('realCharacterEmpty');
    if (empty) empty.hidden = enabled;
  }

  function resetStats() {
    ['realCharacterMeshCount', 'realCharacterVertexCount', 'realCharacterTriangleCount', 'realCharacterMaterialCount', 'realCharacterAnimationCount', 'realCharacterDimensions'].forEach((id) => { const node = byId(id); if (node) node.textContent = '—'; });
    stats = null;
  }

  function updateAnimations(count) {
    const hasAnimations = count > 0;
    const empty = byId('realCharacterNoAnimations');
    const fields = byId('realCharacterAnimationFields');
    if (empty) empty.hidden = hasAnimations;
    if (fields) fields.hidden = !hasAnimations;
    playing = false;
    const play = byId('realCharacterPlay');
    if (play) {
      play.setAttribute('aria-pressed', 'false');
      play.textContent = t('realCharacter.play');
      play.disabled = !hasAnimations;
    }
  }

  function onModel(model, modelStats) {
    modelName = model.name;
    stats = modelStats;
    modelControls(true);
    updateAnimations(model.animations.length);
    const badge = byId('realCharacterFileBadge');
    if (badge) badge.textContent = modelName;
    const renderState = byId('realCharacterRenderState');
    if (renderState) renderState.textContent = t('realCharacter.live');
    status('realCharacter.loaded', { name: modelName }, 'ready');
    notify(t('realCharacter.loaded', { name: modelName }));
  }

  async function importModel() {
    const input = byId('realCharacterModelFile');
    const file = input?.files?.[0];
    if (!file) { error('realCharacter.modelRequired'); return; }
    clearError();
    status('realCharacter.loading', { name: file.name });
    const submit = byId('realCharacterImportButton');
    if (submit) submit.disabled = true;
    try {
      const result = await viewport.loadFiles(file, [...(byId('realCharacterDependencies')?.files || [])]);
      if (!result) throw new Error('stale');
    } catch (reason) {
      const key = {
        formatUnsupported: 'realCharacter.formatUnsupported', fileTooLarge: 'realCharacter.fileTooLarge', dependencyTooLarge: 'realCharacter.dependencyTooLarge',
        modelRequired: 'realCharacter.modelRequired', loaderUnavailable: 'realCharacter.loaderUnavailable', viewerUnavailable: 'realCharacter.canvasError', stale: 'realCharacter.stale',
      }[reason?.message] || 'realCharacter.importError';
      error(key, { message: reason?.message || String(reason) });
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  function selectTab(name, focus = false) {
    const tabs = [...document.querySelectorAll('[data-real-character-tab]')];
    tabs.forEach((tab) => {
      const active = tab.dataset.realCharacterTab === name;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    });
    document.querySelectorAll('[data-real-character-panel]').forEach((panel) => { panel.hidden = panel.dataset.realCharacterPanel !== name; });
  }

  function pageVisibility(event) {
    const active = event?.detail?.page ? event.detail.page === 'realCharacter' : !byId('realCharacterPage')?.hidden;
    viewport?.setActive(Boolean(active && !byId('realCharacterPage')?.hidden));
    if (active) requestAnimationFrame(() => viewport?.resize());
  }

  function rememberFocus() {
    lastFocus = document.activeElement;
  }

  function restoreFocus() {
    if (lastFocus?.isConnected && !lastFocus.closest('[hidden]')) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }

  async function init() {
    try {
      const raw = await window.miniappsAI?.storage?.getItem(SETTINGS_KEY);
      if (raw) settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch (error) { settings = { ...DEFAULT_SETTINGS }; }
    syncSettings();
    modelControls(false);
    updateAnimations(0);
    resetStats();
  }

  function bind() {
    viewport = createRealCharacterViewport(byId('realCharacterCanvas'), {
      t,
      onModel,
      onError: () => error('realCharacter.canvasError'),
    });
    syncSettings();
    byId('realCharacterImportForm')?.addEventListener('submit', (event) => { event.preventDefault(); void importModel(); });
    byId('realCharacterEmptyImport')?.addEventListener('click', () => { rememberFocus(); byId('realCharacterModelFile')?.click(); });
    byId('realCharacterModelFile')?.addEventListener('cancel', restoreFocus);
    byId('realCharacterFocus')?.addEventListener('click', () => viewport.focus());
    byId('realCharacterScreenshot')?.addEventListener('click', () => {
      try {
        const image = viewport.screenshot();
        if (!image) throw new Error('noModel');
        download(image, `${modelName.replace(/\.[^.]+$/, '') || 'character'}-preview.png`);
        notify(t('realCharacter.screenshotSaved'));
      } catch (error) { notify(t('realCharacter.screenshotError')); }
    });
    byId('realCharacterExportSettings')?.addEventListener('click', () => {
      if (!loaded) return;
      const data = { app: 'Sovereign Real Character Studio', version: 1, exportedAt: new Date().toISOString(), model: modelName, stats, settings: viewport.getSettings() };
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      download(url, 'real-character-scene.json');
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(t('realCharacter.settingsExported'));
    });
    Object.entries(FIELD_IDS).forEach(([key, id]) => {
      byId(id)?.addEventListener('input', (event) => {
        const input = event.target;
        const value = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
        updateSetting(key, value);
      });
    });
    byId('realCharacterPlay')?.addEventListener('click', () => {
      playing = !playing;
      const clip = Number(byId('realCharacterClip')?.value || 0);
      viewport.playClip(clip, playing);
      const button = byId('realCharacterPlay');
      if (button) {
        button.setAttribute('aria-pressed', String(playing));
        button.textContent = t(playing ? 'realCharacter.pause' : 'realCharacter.play');
      }
    });
    byId('realCharacterClip')?.addEventListener('change', () => { if (playing) viewport.playClip(Number(byId('realCharacterClip').value), true); });
    const tabs = [...document.querySelectorAll('[data-real-character-tab]')];
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab.dataset.realCharacterTab));
      tab.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        selectTab(tabs[next].dataset.realCharacterTab, true);
      });
    });
    selectTab('model');
    window.addEventListener('sovereign:page-changed', pageVisibility);
    document.addEventListener('visibilitychange', pageVisibility);
    pageVisibility();
    const renderState = byId('realCharacterRenderState');
    if (renderState) renderState.textContent = t('realCharacter.waiting');
    const badge = byId('realCharacterFileBadge');
    if (badge) badge.textContent = t('realCharacter.noModel');
    status('realCharacter.idle');
  }

  return { init, bind, pageVisibility };
}
