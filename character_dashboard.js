import { createCharacterViewport } from './character_viewport.js';
import { downloadBlob } from './zip_builder.js';

const STORAGE_KEY = 'sovereign-character-preset';
const DEFAULT_STATE = Object.freeze({
  skinColor: '#ffdbac', head: 1, chest: 1, arms: 1, legs: 1,
  hairStyle: 'short', hairColor: '#331e13', eyeColor: '#2b6cb0',
  topStyle: 'tshirt', topColor: '#2563eb', bottomStyle: 'jeans', bottomColor: '#1e293b', shoeColor: '#e2e8f0',
  sway: false, turntable: 0.2,
});
const FIELDS = ['skinColor', 'head', 'chest', 'arms', 'legs', 'hairStyle', 'hairColor', 'eyeColor', 'topStyle', 'topColor', 'bottomStyle', 'bottomColor', 'shoeColor', 'turntable'];
const FIELD_IDS = { skinColor: 'characterSkinColor', head: 'characterHead', chest: 'characterChest', arms: 'characterArms', legs: 'characterLegs', hairStyle: 'characterHairStyle', hairColor: 'characterHairColor', eyeColor: 'characterEyeColor', topStyle: 'characterTopStyle', topColor: 'characterTopColor', bottomStyle: 'characterBottomStyle', bottomColor: 'characterBottomColor', shoeColor: 'characterShoeColor', turntable: 'characterTurntable' };
const RANGES = { head: [0.8, 1.3], chest: [0.75, 1.35], arms: [0.7, 1.4], legs: [0.85, 1.25], turntable: [0, 1] };
const COLORS = /^#[0-9a-f]{6}$/i;

function sanitize(raw) {
  const source = raw && typeof raw === 'object' ? (raw.character || raw) : {};
  const next = { ...DEFAULT_STATE };
  FIELDS.forEach((field) => {
    const value = source[field];
    if (value === undefined) return;
    if (RANGES[field]) {
      const number = Number(value);
      if (Number.isFinite(number)) next[field] = Math.max(RANGES[field][0], Math.min(RANGES[field][1], number));
    } else if (field.endsWith('Color') && COLORS.test(String(value))) next[field] = String(value);
    else if (typeof value === 'string') next[field] = value.slice(0, 40);
  });
  if (!['short', 'ponytail', 'afro', 'none'].includes(next.hairStyle)) next.hairStyle = DEFAULT_STATE.hairStyle;
  if (!['tshirt', 'jacket', 'sleeveless'].includes(next.topStyle)) next.topStyle = DEFAULT_STATE.topStyle;
  if (!['jeans', 'shorts'].includes(next.bottomStyle)) next.bottomStyle = DEFAULT_STATE.bottomStyle;
  next.sway = Boolean(source.sway);
  return next;
}

export function createCharacterDashboard({ t, notify, onSaveAsset }) {
  const byId = (id) => document.getElementById(id);
  let state = { ...DEFAULT_STATE };
  let viewport = null;
  let saveChain = Promise.resolve();
  let rendererAvailable = true;

  function status(key, values = {}, isError = false) {
    const node = byId('characterStatus');
    if (!node) return;
    node.textContent = t(key, values);
    node.dataset.state = isError ? 'error' : 'ready';
  }
  function syncForm() {
    FIELDS.forEach((field) => {
      const input = byId(FIELD_IDS[field]);
      if (input) input.value = state[field];
    });
    ['Head', 'Chest', 'Arms', 'Legs', 'Turntable'].forEach((name) => {
      const field = name.toLowerCase();
      const output = byId(`character${name}Value`);
      if (output) output.textContent = Number(state[field]).toFixed(2);
    });
    const sway = byId('characterSwayButton');
    if (sway) {
      sway.setAttribute('aria-pressed', String(state.sway));
      sway.textContent = t(state.sway ? 'character.disableSway' : 'character.enableSway');
    }
    viewport?.setState(state);
  }
  function update(field, value) {
    state = sanitize({ ...state, [field]: value });
    syncForm();
    status('character.unsaved');
    saveChain = saveChain.catch(() => false).then(async () => {
      try { await window.miniappsAI?.storage?.setItem(STORAGE_KEY, JSON.stringify({ version: 1, character: state })); } catch (error) { /* Storage is optional; JSON export remains available. */ }
    });
  }
  async function init() {
    try {
      const raw = await window.miniappsAI?.storage?.getItem(STORAGE_KEY);
      if (raw) state = sanitize(JSON.parse(raw));
    } catch (error) { state = { ...DEFAULT_STATE }; }
    syncForm();
  }
  function selectTab(name, focus = false) {
    document.querySelectorAll('[data-character-tab]').forEach((tab) => {
      const active = tab.dataset.characterTab === name;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    });
    document.querySelectorAll('[data-character-panel]').forEach((panel) => { panel.hidden = panel.dataset.characterPanel !== name; });
    viewport?.resize();
  }
  function pageVisibility() {
    const page = byId('characterPage');
    viewport?.setActive(Boolean(page && !page.hidden));
    if (page && !page.hidden) viewport?.resize();
  }
  function randomize() {
    const pick = (items) => items[Math.floor(Math.random() * items.length)];
    const color = () => `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0')}`;
    state = sanitize({
      ...state,
      skinColor: pick(['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3836']),
      head: 0.85 + Math.random() * 0.4, chest: 0.8 + Math.random() * 0.5, arms: 0.75 + Math.random() * 0.55, legs: 0.88 + Math.random() * 0.32,
      hairStyle: pick(['short', 'ponytail', 'afro', 'none']), hairColor: color(), eyeColor: color(),
      topStyle: pick(['tshirt', 'jacket', 'sleeveless']), topColor: color(), bottomStyle: pick(['jeans', 'shorts']), bottomColor: color(), shoeColor: color(),
    });
    syncForm(); status('character.randomized'); notify(t('character.randomized'));
  }
  function save() {
    const blob = new Blob([JSON.stringify({ app: 'Sovereign Character Creator', version: 1, savedAt: new Date().toISOString(), character: state }, null, 2)], { type: 'application/json' });
    downloadBlob(blob, 'character-preset.json');
    status('character.saved'); notify(t('character.saved'));
    onSaveAsset?.({ id: `character-${Date.now().toString(36)}`, kind: 'character', name: t('character.presetName'), prompt: '', data: state, createdAt: new Date().toISOString() });
  }
  async function load(file) {
    if (!file) return;
    if (file.size > 1024 * 1024) { status('character.loadError', {}, true); return; }
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object') throw new Error('invalid');
      state = sanitize(parsed);
      syncForm(); status('character.loaded'); notify(t('character.loaded'));
    } catch (error) { status('character.loadError', {}, true); }
    byId('characterLoadFile').value = '';
  }
  function bind() {
    viewport = createCharacterViewport(byId('characterCanvas'), { onError: () => {
      rendererAvailable = false;
      status('character.canvasError', {}, true);
      const error = byId('characterCanvasError');
      if (error) { error.hidden = false; error.textContent = t('character.canvasError'); }
    } });
    FIELDS.forEach((field) => byId(FIELD_IDS[field])?.addEventListener('input', (event) => update(field, event.target.value)));
    byId('characterSwayButton')?.addEventListener('click', () => { state.sway = !state.sway; syncForm(); status('character.unsaved'); });
    byId('characterRandomizeButton')?.addEventListener('click', randomize);
    byId('characterFocusButton')?.addEventListener('click', () => { viewport?.focus(); status('character.focused'); });
    byId('characterSaveButton')?.addEventListener('click', save);
    byId('characterLoadButton')?.addEventListener('click', () => byId('characterLoadFile')?.click());
    byId('characterLoadFile')?.addEventListener('change', (event) => { void load(event.target.files?.[0]); });
    const tabs = [...document.querySelectorAll('[data-character-tab]')];
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab.dataset.characterTab));
      tab.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        selectTab(tabs[nextIndex].dataset.characterTab, true);
      });
    });
    selectTab('body');
    syncForm();
    window.addEventListener('sovereign:page-changed', pageVisibility);
    document.querySelectorAll('[data-page-target]').forEach((button) => button.addEventListener('click', () => requestAnimationFrame(pageVisibility)));
    pageVisibility();
    if (rendererAvailable) status('character.ready');
  }
  return { init, bind, pageVisibility, getState: () => ({ ...state }), getPreset: () => ({ kind: 'character', name: t('character.presetName'), data: { ...state } }) };
}
