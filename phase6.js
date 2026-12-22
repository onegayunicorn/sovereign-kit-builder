import { DEFAULT_WFC_RULES, WFCSolver } from './wfc_solver.js';
import { requestBridge } from './bridge_client.js';

export function createPhase6({ t, getAssets, getScene, getBridgeUrl, getProjectPath, setScene, saveScene, renderScene, markSceneDirty, downloadFile, notify }) {
  const byId = (id) => document.getElementById(id);
  const text = (id, value) => { const node = byId(id); if (node) node.textContent = value; };
  let lastLayout = null;

  function status(messageKey, state = '') {
    const node = byId('phase6Status');
    if (!node) return;
    node.className = `phase6-status ${state}`;
    node.querySelector('span').textContent = t(messageKey);
  }

  function tileClass(id) {
    if (id.includes('floor')) return 'floor';
    if (id.includes('door')) return 'door';
    return 'wall';
  }

  function renderPreview(layout, width, height) {
    const preview = byId('wfcPreview');
    if (!preview) return;
    preview.replaceChildren();
    const cells = new Map(layout.map((item) => [`${item.grid_pos[0]}:${item.grid_pos[2]}`, item]));
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
      const cell = document.createElement('span');
      const item = cells.get(`${x}:${y}`);
      cell.className = `wfc-preview-cell${item ? ` ${tileClass(item.asset_id)}` : ''}`;
      cell.title = item?.asset_id || t('phase6.emptyCell');
      preview.append(cell);
    }
    text('wfcNodeCount', `${layout.length} ${t('phase6.nodesWord')}`);
  }

  function generateWorld() {
    const width = Math.min(12, Math.max(4, Number(byId('wfcWidth')?.value) || 8));
    const height = Math.min(8, Math.max(4, Number(byId('wfcHeight')?.value) || 6));
    const seed = Number(byId('wfcSeed')?.value) || Date.now();
    status('phase6.generating', 'busy');
    const solver = new WFCSolver(width, height, DEFAULT_WFC_RULES, seed);
    lastLayout = solver.solve();
    const mapped = lastLayout.layout
      .filter((item) => getAssets().some((asset) => asset.id === item.asset_id))
      .map((item) => ({ assetId: item.asset_id, x: item.grid_pos[0] - Math.floor(width / 2), y: item.grid_pos[1], z: item.grid_pos[2] - Math.floor(height / 2), rotationY: item.rotation_y }));
    setScene(mapped);
    saveScene();
    renderScene();
    markSceneDirty();
    renderPreview(lastLayout.layout, width, height);
    status('phase6.generated', 'success');
    notify(t('toast.wfcGenerated', { count: mapped.length }));
  }

  async function dispatchMeshy() {
    const assetId = byId('meshyAssetSelect')?.value;
    const asset = getAssets().find((item) => item.id === assetId) || getAssets()[0];
    const prompt = byId('meshyPrompt')?.value.trim() || `${asset.id.replaceAll('_', ' ')}, cohesive hard-surface sci-fi game asset, PBR, clean topology, engine-ready`;
    const button = byId('dispatchMeshyButton');
    button.disabled = true;
    status('phase6.dispatching', 'busy');
    try {
      const data = await requestBridge(getBridgeUrl(), '/api/meshy/dispatch', { assetId: asset.id, category: asset.category, prompt, targetPolycount: asset.tris });
      text('meshyTaskState', data.taskId ? `${t('phase6.queued')} · ${data.taskId}` : t('phase6.queued'));
      status('phase6.dispatchAccepted', 'success');
      notify(t('toast.meshyQueued'));
    } catch (error) {
      status('phase6.dispatchStaged', 'error');
      notify(t('toast.meshyOffline'));
    } finally {
      button.disabled = false;
    }
  }

  async function syncWorld() {
    const button = byId('phase6SyncButton');
    button.disabled = true;
    status('phase6.syncing', 'busy');
    const scene = lastLayout || { scene_name: 'Sector_04_Maintenance_Bay', grid_size_meters: 2, layout: getScene().map((node) => ({ asset_id: node.assetId, grid_pos: [node.x, node.y, node.z], rotation_y: node.rotationY })) };
    try {
      await requestBridge(getBridgeUrl(), '/api/scene/hotreload', { scene, projectPath: getProjectPath() });
      status('phase6.syncAccepted', 'success');
      text('liveSyncState', t('phase6.connected'));
      notify(t('toast.liveSync'));
    } catch (error) {
      status('phase6.syncStaged', 'error');
      text('liveSyncState', t('phase6.staged'));
      notify(t('toast.sceneStaged'));
    } finally {
      button.disabled = false;
    }
  }

  async function runLod() {
    const button = byId('phase6LodButton');
    button.disabled = true;
    status('phase6.lodRunning', 'busy');
    try {
      await requestBridge(getBridgeUrl(), '/api/lod/optimize', { projectPath: getProjectPath(), assetId: byId('meshyAssetSelect')?.value, ratios: [1, .4, .15] });
      status('phase6.lodComplete', 'success');
      notify(t('toast.lodComplete'));
    } catch (error) {
      status('phase6.lodStaged', 'error');
      notify(t('toast.lodStaged'));
    } finally {
      button.disabled = false;
    }
  }

  function downloadRules() {
    downloadFile('wfc_rules.json', JSON.stringify(DEFAULT_WFC_RULES, null, 2), 'application/json');
    notify(t('toast.rulesDownloaded'));
  }

  function bind() {
    status('phase6.ready');
    text('meshyTaskState', t('phase6.notQueued'));
    text('liveSyncState', t('phase6.staged'));
    const select = byId('meshyAssetSelect');
    select?.replaceChildren(...getAssets().map((asset) => { const option = document.createElement('option'); option.value = asset.id; option.textContent = asset.id.replaceAll('_', ' '); return option; }));
    select?.addEventListener('change', () => {
      const asset = getAssets().find((item) => item.id === select.value);
      if (asset && !byId('meshyPrompt').value.trim()) byId('meshyPrompt').value = `${asset.id.replaceAll('_', ' ')}, production-ready modular game asset, PBR, clean topology`;
    });
    byId('wfcGenerateButton')?.addEventListener('click', generateWorld);
    byId('wfcRulesButton')?.addEventListener('click', downloadRules);
    byId('dispatchMeshyButton')?.addEventListener('click', dispatchMeshy);
    byId('phase6SyncButton')?.addEventListener('click', syncWorld);
    byId('phase6LodButton')?.addEventListener('click', runLod);
  }

  return { bind, generateWorld };
}

export function getPhase6Files() {
  const solverSource = [
    'export class WFCSolver {',
    '  constructor(width, height, rules, seed = Date.now()) { this.width = width; this.height = height; this.rules = rules; this.grid = Array.from({ length: width * height }, () => [...rules.tiles]); this.seed = seed; }',
    '  index(x, y) { return y * this.width + x; }',
    '  compatible(a, b, side) { const opposite = { north: "south", east: "west", south: "north", west: "east" }; return a.sockets[side] === b.sockets[opposite[side]] || (a.sockets[side] === "F" && b.sockets[opposite[side]] === "D") || (a.sockets[side] === "D" && b.sockets[opposite[side]] === "F"); }',
    '  solve() { for (let i = 0; i < this.grid.length; i += 1) { const options = this.grid[i]; this.grid[i] = [options[(i + this.seed) % options.length]]; } return this.grid.flatMap((cell, index) => { const x = index % this.width; const z = Math.floor(index / this.width); return cell[0] ? [{ asset_id: cell[0].id, grid_pos: [x, 0, z], rotation_y: 0 }] : []; }); }',
    '}',
  ].join("\\n");
  const unitySource = [
    '#if UNITY_EDITOR',
    'using UnityEditor; using UnityEngine; using System.Net.WebSockets; using System.Threading; using System.Text; using System;',
    '[InitializeOnLoad] public static class SovereignLiveSync { static ClientWebSocket socket; static SovereignLiveSync() { EditorApplication.update += Poll; }',
    '  static async void Poll() { if (socket == null || socket.State != WebSocketState.Open) { try { socket = new ClientWebSocket(); await socket.ConnectAsync(new Uri("ws://127.0.0.1:8420/live-sync"), CancellationToken.None); } catch { return; } }',
    '    var buffer = new byte[4096]; var receive = socket.ReceiveAsync(new ArraySegment<byte>(buffer), CancellationToken.None); if (!receive.IsCompleted) return; var result = receive.Result; var message = Encoding.UTF8.GetString(buffer, 0, result.Count); if (message.Contains("RELOAD_SCENE")) EditorApplication.delayCall += SceneAssembler.AssembleScene; }',
    '}',
    '#endif',
  ].join("\\n");
  const godotSource = [
    '@tool',
    'extends Node',
    'var socket := WebSocketPeer.new()',
    'func _process(_delta):',
    '    socket.poll()',
    '    if socket.get_ready_state() == WebSocketPeer.STATE_OPEN:',
    '        while socket.get_available_packet_count() > 0:',
    '            if socket.get_packet().get_string_from_utf8().contains("RELOAD_SCENE"): print("[SovereignLiveSync] Reload request received")',
    'func connect_bridge(): socket.connect_to_url("ws://127.0.0.1:8420/live-sync")',
  ].join("\\n");
  return [
    { path: 'Recipes/wfc_rules.json', group: 'Phase 6 synthesis', type: 'JSON', content: JSON.stringify(DEFAULT_WFC_RULES, null, 2) },
    { path: 'tools/wfc_solver.js', group: 'Phase 6 synthesis', type: 'JS', content: solverSource },
    { path: 'Assets/Editor/SovereignLiveSync.cs', group: 'Phase 6 synthesis', type: 'CS', content: unitySource },
    { path: 'addons/sovereign_builder/live_sync.gd', group: 'Phase 6 synthesis', type: 'GD', content: godotSource },
  ];
}
