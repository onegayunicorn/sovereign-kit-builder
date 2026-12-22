import { TRIPO_ENGINES, TRIPO_REFERENCES, TRIPO_CONTENT_RECORD, getTripoEngine } from './tripo_engine_data.js';
import { TripoBridgeClient } from './tripo_protocol.js';
import { createZipBlob, downloadBlob } from './zip_builder.js';

const STORAGE_KEY = 'tripo-bridge-workspace-v1';
const MAX_LOG_ROWS = 60;
const MAX_HISTORY_ROWS = 20;

export function createTripoWorkspace({ t, notify }) {
  const byId = (id) => document.getElementById(id);
  const client = new TripoBridgeClient((event) => handleClientEvent(event));
  const sourceCache = new Map();
  let selectedEngine = 'maya';
  let selectedSource = TRIPO_REFERENCES[0].path;
  let history = [];
  let endpoint = '';
  let storageWarningShown = false;
  let logRows = 0;
  let transferActive = false;
  let activeTransfer = null;
  let sourceRequest = 0;

  function text(key, values) {
    try { return t(key, values); } catch (error) { return key; }
  }

  function setStatus(id, key, state = '', values) {
    const element = byId(id);
    if (!element) return;
    element.textContent = key ? text(key, values) : '';
    if (state) element.dataset.state = state;
    else element.removeAttribute('data-state');
  }

  function friendlyError(error) {
    const key = error?.message || '';
    if (key.startsWith('tripo.') && !key.includes(' ')) {
      const translated = text(key);
      if (translated !== key) return translated;
    }
    return text('tripo.errorGeneric', { detail: String(error?.message || error || 'Unknown error').slice(0, 180) });
  }

  function setConnectionState(state, statusKey) {
    const badge = byId('tripoConnectionBadge');
    if (badge) {
      badge.dataset.state = state;
      const label = badge.querySelector('span');
      if (label) label.textContent = text(statusKey || (state === 'online' ? 'tripo.online' : state === 'busy' ? 'tripo.connecting' : state === 'error' ? 'tripo.connectionError' : 'tripo.offline'));
    }
    const connected = state === 'online';
    const busy = state === 'busy';
    const value = byId('tripoStateValue');
    if (value) value.textContent = text(connected ? 'tripo.online' : busy ? 'tripo.connecting' : state === 'error' ? 'tripo.connectionError' : 'tripo.offline');
    byId('tripoDisconnectButton').disabled = !connected && !busy;
    byId('tripoPingButton').disabled = !connected;
    byId('tripoConnectButton').disabled = busy;
    updateTransferControls();
    const panelStatus = byId('tripoPanelStatus');
    if (panelStatus) panelStatus.textContent = text(connected ? 'tripo.panelConnected' : busy ? 'tripo.panelConnecting' : 'tripo.panelDisconnected');
  }

  function updateTransferControls() {
    const enabled = client.connected && !transferActive;
    byId('tripoModelFile').disabled = !client.connected || transferActive;
    byId('tripoChunkSize').disabled = !client.connected || transferActive;
    const file = byId('tripoModelFile').files?.[0];
    byId('tripoSendButton').disabled = !enabled || !file;
  }

  function addLog(message, direction = 'system', state = '') {
    const list = byId('tripoLog');
    const empty = byId('tripoLogEmpty');
    if (!list) return;
    const item = document.createElement('li');
    item.dataset.direction = direction;
    if (state) item.dataset.state = state;
    const time = document.createElement('time');
    time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const code = document.createElement('code');
    code.textContent = typeof message === 'string' ? message : JSON.stringify(message);
    item.append(time, code);
    list.prepend(item);
    logRows += 1;
    while (list.children.length > MAX_LOG_ROWS) list.lastElementChild.remove();
    if (empty) empty.hidden = logRows > 0;
  }

  function clearLog() {
    byId('tripoLog')?.replaceChildren();
    logRows = 0;
    const empty = byId('tripoLogEmpty');
    if (empty) empty.hidden = false;
  }

  function handleClientEvent(event) {
    if (event.type === 'status') {
      if (event.state === 'connecting' || event.state === 'open') {
        setConnectionState('busy', event.state === 'open' ? 'tripo.handshakeWaiting' : 'tripo.connecting');
        setStatus('tripoConnectionStatus', event.state === 'open' ? 'tripo.handshakeWaiting' : 'tripo.connectingStatus', 'busy', { endpoint: event.endpoint });
      } else if (event.state === 'error') {
        setConnectionState('error');
        setStatus('tripoConnectionStatus', 'tripo.errorConnection', 'error');
      } else if (event.state === 'closed' || event.state === 'offline') {
        setConnectionState(event.manual ? 'offline' : 'error');
        if (!transferActive) setStatus('tripoConnectionStatus', event.manual ? 'tripo.disconnected' : 'tripo.errorDisconnected', event.manual ? '' : 'error');
      }
      return;
    }
    if (event.type === 'sent' || event.type === 'message') {
      const message = { ...event.message };
      if (message.binaryBytes !== undefined) message.binaryBytes = `${message.binaryBytes} bytes`;
      addLog({ direction: event.direction || 'sent', ...message }, event.direction || 'sent');
      if (event.type === 'message') handleProtocolMessage(event.message);
      return;
    }
    if (event.type === 'protocol-error') addLog(friendlyError(new Error(event.error)), 'system', 'error');
  }

  function handleProtocolMessage(message) {
    if (message.type === 'handshake_ack') {
      const payload = message.payload || {};
      byId('tripoClientValue').textContent = payload.clientName || '—';
      byId('tripoProtocolValue').textContent = payload.protocolVersion || '1.0.0';
      const detail = payload.dccVersion ? ` · ${payload.dccVersion}` : '';
      setStatus('tripoConnectionStatus', 'tripo.connected', 'success', { client: payload.clientName || 'DCC', detail });
      const panelMessage = byId('tripoPanelMessage');
      if (panelMessage) panelMessage.textContent = text('tripo.connected', { client: payload.clientName || 'DCC', detail });
    }
    if (message.type === 'file_transfer_complete') {
      setStatus('tripoTransferStatus', 'tripo.importing', 'busy', { name: message.payload?.fileId || '' });
      const panelMessage = byId('tripoPanelMessage');
      if (panelMessage) panelMessage.textContent = text('tripo.importing', { name: message.payload?.fileId || '' });
    }
    if (message.type === 'import_complete') {
      const payload = message.payload || {};
      const success = payload.success !== false;
      setStatus('tripoTransferStatus', success ? 'tripo.importSuccess' : 'tripo.importFailed', success ? 'success' : 'error', { detail: payload.message || '' });
      const panelMessage = byId('tripoPanelMessage');
      if (panelMessage) panelMessage.textContent = payload.message || text(success ? 'tripo.importSuccess' : 'tripo.importFailed', { detail: '' });
      let entry = history.find((item) => item.id === payload.fileId);
      if (!entry && activeTransfer?.id === payload.fileId) {
        entry = { ...activeTransfer, state: success ? 'imported' : 'error', detail: payload.message || '' };
        history.unshift(entry);
        history = history.slice(0, MAX_HISTORY_ROWS);
        activeTransfer = null;
      }
      if (entry) {
        entry.state = success ? 'imported' : 'error';
        entry.detail = payload.message || '';
        renderHistory();
        void saveState();
      }
    }
  }

  async function connect(event) {
    event.preventDefault();
    if (transferActive) return;
    const value = byId('tripoEndpoint').value.trim();
    setConnectionState('busy');
    setStatus('tripoConnectionStatus', 'tripo.connectingStatus', 'busy', { endpoint: value });
    try {
      await client.connect(value);
      const acknowledgement = await client.waitForMessage('handshake_ack', () => true, 12000);
      if (!client.connected) throw new Error('tripo.errorDisconnected');
      endpoint = value;
      setConnectionState('online');
      handleProtocolMessage(acknowledgement);
      await saveState();
      notify(text('tripo.connectedToast'));
    } catch (error) {
      client.disconnect();
      setConnectionState('error');
      setStatus('tripoConnectionStatus', '', 'error');
      byId('tripoConnectionStatus').textContent = friendlyError(error);
      addLog(friendlyError(error), 'system', 'error');
    }
  }

  function disconnect() {
    client.disconnect();
    setConnectionState('offline');
    setStatus('tripoConnectionStatus', 'tripo.disconnected');
    resetProgress();
  }

  async function ping() {
    const button = byId('tripoPingButton');
    button.disabled = true;
    try {
      const latency = await client.ping();
      byId('tripoLatencyValue').textContent = text('tripo.milliseconds', { count: latency });
      setStatus('tripoConnectionStatus', 'tripo.pong', 'success', { count: latency });
    } catch (error) {
      setStatus('tripoConnectionStatus', '', 'error');
      byId('tripoConnectionStatus').textContent = friendlyError(error);
    } finally {
      button.disabled = !client.connected;
    }
  }

  function resetProgress() {
    byId('tripoTransferProgress').value = 0;
    byId('tripoPanelProgress').value = 0;
    byId('tripoProgressText').textContent = '0%';
    byId('tripoTransferCount').textContent = '0 / 0';
  }

  function updateProgress({ chunkIndex, chunkTotal, progress }) {
    const rounded = Math.round(progress);
    byId('tripoTransferProgress').value = rounded;
    byId('tripoPanelProgress').value = rounded;
    byId('tripoProgressText').textContent = `${rounded}%`;
    byId('tripoTransferCount').textContent = `${chunkIndex + 1} / ${chunkTotal}`;
  }

  async function sendFile(event) {
    event.preventDefault();
    const file = byId('tripoModelFile').files?.[0];
    if (!file || transferActive) return;
    transferActive = true;
    updateTransferControls();
    byId('tripoConnectButton').disabled = true;
    byId('tripoFileName').textContent = file.name;
    resetProgress();
    setStatus('tripoTransferStatus', 'tripo.sending', 'busy', { name: file.name });
    try {
      activeTransfer = { id: '', name: file.name, bytes: file.size, chunks: 0, state: 'sending', detail: '', createdAt: new Date().toISOString() };
      const result = await client.sendFile(file, {
        chunkSize: Number(byId('tripoChunkSize').value),
        onProgress: (progress) => {
          updateProgress(progress);
          if (activeTransfer && !activeTransfer.id) {
            activeTransfer.id = progress.fileId;
            activeTransfer.chunks = progress.chunkTotal;
          }
        },
      });
      const entry = history.find((item) => item.id === result.fileId);
      if (entry) {
        entry.state = 'importing';
        entry.chunks = result.chunkTotal;
      } else {
        history.unshift({ id: result.fileId, name: result.fileName, bytes: result.bytes, chunks: result.chunkTotal, state: 'importing', detail: '', createdAt: new Date().toISOString() });
      }
      activeTransfer = null;
      history = history.slice(0, MAX_HISTORY_ROWS);
      renderHistory();
      await saveState();
      setStatus('tripoTransferStatus', 'tripo.transferComplete', 'success', { name: result.fileName });
      notify(text('tripo.transferCompleteToast', { name: result.fileName }));
    } catch (error) {
      activeTransfer = null;
      history.unshift({ id: `${Date.now()}`, name: file.name, bytes: file.size, chunks: 0, state: 'error', detail: friendlyError(error), createdAt: new Date().toISOString() });
      history = history.slice(0, MAX_HISTORY_ROWS);
      renderHistory();
      await saveState();
      setStatus('tripoTransferStatus', '', 'error');
      byId('tripoTransferStatus').textContent = friendlyError(error);
      addLog(friendlyError(error), 'system', 'error');
    } finally {
      transferActive = false;
      activeTransfer = null;
      updateTransferControls();
      byId('tripoConnectButton').disabled = false;
    }
  }

  function renderEngines() {
    const list = byId('tripoEngineList');
    list.replaceChildren();
    TRIPO_ENGINES.forEach((engine) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tripo-engine-button';
      button.textContent = engine.name;
      button.setAttribute('aria-pressed', String(engine.id === selectedEngine));
      button.addEventListener('click', () => selectEngine(engine.id));
      list.append(button);
    });
    renderGuide();
  }

  function selectEngine(id) {
    selectedEngine = getTripoEngine(id).id;
    renderEngines();
    void saveState();
  }

  function renderGuide() {
    const engine = getTripoEngine(selectedEngine);
    byId('tripoEngineVersion').textContent = engine.version;
    byId('tripoEngineName').textContent = engine.name;
    byId('tripoEngineDescription').textContent = text(engine.descriptionKey);
    byId('tripoTutorialLink').href = engine.tutorial;
    byId('tripoImportPath').textContent = engine.importPath;
    byId('tripoPanelEngine').textContent = engine.name;
    const steps = byId('tripoInstallSteps');
    steps.replaceChildren();
    engine.steps.forEach((key) => {
      const item = document.createElement('li');
      item.textContent = text(key);
      steps.append(item);
    });
    setStatus('tripoGuideStatus', '');
  }

  function renderSourceOptions() {
    const select = byId('tripoSourceSelect');
    select.replaceChildren();
    TRIPO_REFERENCES.forEach((reference) => {
      const option = document.createElement('option');
      option.value = reference.path;
      option.textContent = `${getTripoEngine(reference.engine).name} · ${text(reference.labelKey)}`;
      if (reference.engine === 'protocol' || reference.engine === 'content') option.textContent = text(reference.labelKey);
      select.append(option);
    });
    select.value = selectedSource;
  }

  async function fetchReference(path) {
    if (sourceCache.has(path)) return sourceCache.get(path);
    const response = await fetch(new URL(path, import.meta.url), { cache: 'no-cache', credentials: 'same-origin' });
    if (!response.ok) throw new Error(`tripo.errorSource ${path}`);
    const content = await response.text();
    sourceCache.set(path, content);
    return content;
  }

  async function previewSource() {
    const path = byId('tripoSourceSelect').value;
    selectedSource = path;
    const request = ++sourceRequest;
    const preview = byId('tripoSourcePreview');
    preview.textContent = text('tripo.sourceLoading');
    try {
      const content = await fetchReference(path);
      if (request !== sourceRequest) return;
      preview.textContent = content.length > 16000 ? `${content.slice(0, 16000)}\n\n${text('tripo.sourceTruncated')}` : content;
    } catch (error) {
      if (request === sourceRequest) preview.textContent = friendlyError(error);
    }
  }

  async function downloadSelectedSource() {
    const button = byId('tripoDownloadSourceButton');
    button.disabled = true;
    try {
      const path = byId('tripoSourceSelect').value;
      const content = await fetchReference(path);
      downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), path.split('/').pop());
      setStatus('tripoGuideStatus', 'tripo.sourceDownloaded', 'success', { name: path.split('/').pop() });
    } catch (error) {
      notify(friendlyError(error));
    } finally {
      button.disabled = false;
    }
  }

  async function downloadReferences(engineId = '') {
    const references = engineId
      ? TRIPO_REFERENCES.filter((reference) => reference.engine === engineId || reference.engine === 'protocol')
      : TRIPO_REFERENCES;
    const files = [];
    for (const reference of references) {
      const content = await fetchReference(reference.path);
      files.push({ path: reference.path, content });
    }
    const engine = engineId ? getTripoEngine(engineId) : null;
    files.push({ path: 'START_HERE.md', content: text(engine ? 'tripo.scaffoldReadmeEngine' : 'tripo.scaffoldReadme', { engine: engine?.name || '' }) });
    return { files, engine };
  }

  async function downloadBundle(engineId = '') {
    const button = byId(engineId ? 'tripoDownloadEngineButton' : 'tripoDownloadBundleButton');
    button.disabled = true;
    if (engineId) setStatus('tripoGuideStatus', 'tripo.preparing', 'busy');
    try {
      const { files, engine } = await downloadReferences(engineId);
      const root = engine ? `Tripo3D_${engine.id}_Scaffold` : 'Tripo3D_Bridge_References';
      downloadBlob(createZipBlob(files, root), `${root}.zip`);
      if (engineId) setStatus('tripoGuideStatus', 'tripo.scaffoldDownloaded', 'success', { count: files.length, engine: engine.name });
      notify(text('tripo.bundleDownloaded', { count: files.length }));
    } catch (error) {
      if (engineId) {
        setStatus('tripoGuideStatus', '', 'error');
        byId('tripoGuideStatus').textContent = friendlyError(error);
      }
      notify(friendlyError(error));
    } finally {
      button.disabled = false;
    }
  }

  async function copyCommand() {
    const engine = getTripoEngine(selectedEngine);
    try {
      await navigator.clipboard.writeText(engine.command);
      setStatus('tripoGuideStatus', 'tripo.commandCopied', 'success');
    } catch (error) {
      setStatus('tripoGuideStatus', 'tripo.copyError', 'error');
    }
  }

  function renderContent() {
    const record = TRIPO_CONTENT_RECORD;
    byId('tripoContentName').textContent = record.title;
    byId('tripoContentCollection').textContent = record.collectionTitle;
    byId('tripoContentDimensions').textContent = `${record.width} × ${record.height} · ${record.orientation}`;
    byId('tripoContentFormat').textContent = `${record.format} · ${record.bytes.toLocaleString()} bytes`;
    byId('tripoContentColor').textContent = record.avgColor;
    byId('tripoContentDuplicates').textContent = String(record.duplicates);
    byId('tripoContentPaths').textContent = `${record.path}\n${record.thumb}\n${record.sourcePaths.join('\n')}`;
  }

  function renderHistory() {
    const list = byId('tripoHistoryList');
    list.replaceChildren();
    history.forEach((entry) => {
      const item = document.createElement('li');
      item.dataset.state = entry.state;
      const copy = document.createElement('span');
      const name = document.createElement('strong');
      name.textContent = entry.name;
      const detail = document.createElement('small');
      detail.textContent = `${new Date(entry.createdAt).toLocaleString()} · ${(entry.bytes / 1048576).toFixed(2)} MB · ${entry.chunks} ${text('tripo.chunks')}${entry.detail ? ` · ${entry.detail}` : ''}`;
      copy.append(name, detail);
      const state = document.createElement('span');
      state.textContent = text(`tripo.history.${entry.state}`);
      item.append(copy, state);
      list.append(item);
    });
    byId('tripoHistoryEmpty').hidden = history.length > 0;
  }

  async function clearHistory() {
    history = [];
    renderHistory();
    await saveState();
    notify(text('tripo.historyCleared'));
  }

  async function loadState() {
    try {
      const raw = window.miniappsAI?.storage ? await window.miniappsAI.storage.getItem(STORAGE_KEY) : null;
      const saved = raw ? JSON.parse(raw) : {};
      if (saved && typeof saved === 'object') {
        endpoint = typeof saved.endpoint === 'string' ? saved.endpoint : '';
        selectedEngine = getTripoEngine(saved.engine).id;
        history = Array.isArray(saved.history) ? saved.history.filter((item) => item && typeof item.name === 'string' && typeof item.id === 'string').slice(0, MAX_HISTORY_ROWS) : [];
      }
    } catch (error) {
      history = [];
      if (!storageWarningShown) {
        storageWarningShown = true;
        notify(text('tripo.storageWarning'));
      }
    }
    byId('tripoEndpoint').value = endpoint;
    byId('tripoPanelEndpoint').textContent = endpoint || 'ws://127.0.0.1:PORT';
    renderEngines();
    renderHistory();
  }

  async function saveState() {
    try {
      if (window.miniappsAI?.storage) await window.miniappsAI.storage.setItem(STORAGE_KEY, JSON.stringify({ endpoint, engine: selectedEngine, history }));
    } catch (error) {
      if (!storageWarningShown) {
        storageWarningShown = true;
        notify(text('tripo.storageWarning'));
      }
    }
  }

  function bind() {
    byId('tripoConnectionForm').addEventListener('submit', connect);
    byId('tripoDisconnectButton').addEventListener('click', disconnect);
    byId('tripoPingButton').addEventListener('click', ping);
    byId('tripoTransferForm').addEventListener('submit', sendFile);
    byId('tripoModelFile').addEventListener('change', () => {
      const file = byId('tripoModelFile').files?.[0];
      byId('tripoFileName').textContent = file?.name || text('tripo.noFile');
      resetProgress();
      updateTransferControls();
    });
    byId('tripoEndpoint').addEventListener('input', (event) => { byId('tripoPanelEndpoint').textContent = event.target.value || 'ws://127.0.0.1:PORT'; });
    byId('tripoClearLogButton').addEventListener('click', clearLog);
    byId('tripoClearHistoryButton').addEventListener('click', () => { void clearHistory(); });
    byId('tripoSourceSelect').addEventListener('change', previewSource);
    byId('tripoDownloadSourceButton').addEventListener('click', () => { void downloadSelectedSource(); });
    byId('tripoDownloadBundleButton').addEventListener('click', () => { void downloadBundle(); });
    byId('tripoDownloadEngineButton').addEventListener('click', () => { void downloadBundle(selectedEngine); });
    byId('tripoCopyCommandButton').addEventListener('click', () => { void copyCommand(); });
    byId('tripoDownloadContentButton').addEventListener('click', () => {
      downloadBlob(new Blob([JSON.stringify(TRIPO_CONTENT_RECORD, null, 2)], { type: 'application/json' }), 'community-record.json');
      notify(text('tripo.contentDownloaded'));
    });
    renderSourceOptions();
    renderContent();
    setConnectionState('offline');
    updateTransferControls();
    void loadState().then(previewSource);
    window.addEventListener('beforeunload', () => client.disconnect());
  }

  return { bind, client, getHistory: () => history };
}
