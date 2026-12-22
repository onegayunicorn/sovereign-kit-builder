const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function findJsonEnd(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let depth = 0;
  let inString = false;
  let escaped = false;
  let started = false;
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index];
    if (byte >= 128) continue;
    const char = String.fromCharCode(byte);
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"' && started) {
      inString = true;
    } else if (char === '{') {
      depth += 1;
      started = true;
    } else if (char === '}' && started) {
      depth -= 1;
      if (depth === 0) return index + 1;
      if (depth < 0) return -1;
    }
  }
  return -1;
}

export function normalizeTripoEndpoint(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch (error) { throw new Error('tripo.errorInvalidEndpoint'); }
  if (!['ws:', 'wss:'].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error('tripo.errorInvalidEndpoint');
  if (window.location.protocol === 'https:' && url.protocol !== 'wss:') throw new Error('tripo.errorMixedContent');
  return url.href;
}

function fileExtension(name) {
  const match = String(name || '').toLowerCase().match(/\.[a-z0-9]+$/);
  return match ? match[0].slice(1) : 'bin';
}

function safeFileName(name) {
  const base = String(name || 'model.bin').split(/[\\/]/).pop().replace(/[\r\n\0]/g, '');
  return base || 'model.bin';
}

export class TripoBridgeClient {
  constructor(onEvent = () => {}) {
    this.onEvent = onEvent;
    this.socket = null;
    this.endpoint = '';
    this.handshake = null;
    this.recentMessages = [];
    this.waiters = new Set();
    this.ackWaiters = new Map();
    this.pendingPing = null;
    this.sendSequence = 0;
    this.manualClose = false;
  }

  get connected() {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  emit(event) {
    try { this.onEvent(event); } catch (error) { console.warn('Tripo event listener failed.', error); }
  }

  async connect(endpoint) {
    if (this.socket) this.disconnect();
    const url = normalizeTripoEndpoint(endpoint);
    this.endpoint = url;
    this.manualClose = false;
    this.recentMessages = [];
    this.emit({ type: 'status', state: 'connecting', endpoint: url });
    await new Promise((resolve, reject) => {
      let settled = false;
      let socket;
      try { socket = new WebSocket(url); } catch (error) { reject(new Error('tripo.errorConnection')); return; }
      this.socket = socket;
      socket.binaryType = 'arraybuffer';
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        socket.close();
        reject(new Error('tripo.errorTimeout'));
      }, 12000);
      socket.addEventListener('open', () => {
        clearTimeout(timer);
        settled = true;
        this.emit({ type: 'status', state: 'open', endpoint: url });
        this.sendJson({ type: 'handshake', payload: { clientName: 'sovereign-kit-builder', protocolVersion: '1.0.0' } });
        resolve();
      });
      socket.addEventListener('message', (event) => this.handleMessage(event.data));
      socket.addEventListener('error', () => {
        this.emit({ type: 'status', state: 'error', endpoint: url });
        if (!settled) {
          clearTimeout(timer);
          settled = true;
          reject(new Error('tripo.errorConnection'));
        }
      });
      socket.addEventListener('close', (event) => {
        clearTimeout(timer);
        this.emit({ type: 'status', state: 'closed', code: event.code, reason: event.reason, manual: this.manualClose });
        this.rejectPending(new Error('tripo.errorDisconnected'));
        if (!settled) {
          settled = true;
          reject(new Error('tripo.errorConnection'));
        }
      });
    });
  }

  disconnect() {
    this.manualClose = true;
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'Workspace disconnected');
    this.rejectPending(new Error('tripo.errorDisconnected'));
    this.emit({ type: 'status', state: 'offline', manual: true });
  }

  sendJson(message) {
    if (!this.connected) throw new Error('tripo.errorNotConnected');
    this.socket.send(JSON.stringify(message));
    this.emit({ type: 'sent', message });
  }

  handleMessage(data) {
    try {
      let parsed;
      let binary = false;
      if (typeof data === 'string') {
        parsed = JSON.parse(data);
      } else {
        binary = true;
        const bytes = new Uint8Array(data);
        const end = findJsonEnd(bytes);
        if (end < 0) throw new Error('tripo.errorInvalidFrame');
        parsed = JSON.parse(decoder.decode(bytes.slice(0, end)));
        parsed = { ...parsed, binaryBytes: bytes.length - end };
      }
      if (!parsed || typeof parsed.type !== 'string') throw new Error('tripo.errorInvalidFrame');
      this.emit({ type: 'message', direction: 'received', message: parsed, binary });
      this.recentMessages.push(parsed);
      if (this.recentMessages.length > 40) this.recentMessages.shift();
      if (parsed.type === 'handshake_ack') this.handshake = parsed.payload || {};
      if (parsed.type === 'pong' && this.pendingPing) {
        const pending = this.pendingPing;
        this.pendingPing = null;
        clearTimeout(pending.timer);
        pending.resolve(Math.round(performance.now() - pending.started));
      }
      if (parsed.type === 'file_transfer_ack') this.resolveAck(parsed);
      for (const waiter of [...this.waiters]) {
        if (waiter.predicate(parsed)) {
          this.waiters.delete(waiter);
          clearTimeout(waiter.timer);
          waiter.resolve(parsed);
        }
      }
    } catch (error) {
      this.emit({ type: 'protocol-error', error: error instanceof Error ? error.message : String(error) });
    }
  }

  resolveAck(message) {
    const payload = message.payload || {};
    const key = `${payload.fileId || ''}:${payload.fileIndex ?? payload.chunkIndex ?? ''}`;
    const waiter = this.ackWaiters.get(key);
    if (!waiter) return;
    this.ackWaiters.delete(key);
    clearTimeout(waiter.timer);
    if (payload.success === false) waiter.reject(new Error(`tripo.errorAck${payload.code ? ` (${payload.code})` : ''}`));
    else waiter.resolve(payload);
  }

  rejectPending(error) {
    for (const waiter of this.waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    this.waiters.clear();
    for (const waiter of this.ackWaiters.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    this.ackWaiters.clear();
    if (this.pendingPing) {
      clearTimeout(this.pendingPing.timer);
      this.pendingPing.reject(error);
      this.pendingPing = null;
    }
  }

  waitForMessage(type, predicate = () => true, timeoutMs = 30000) {
    const matches = (message) => message.type === type && predicate(message);
    const recentIndex = this.recentMessages.findIndex(matches);
    if (recentIndex >= 0) {
      const [message] = this.recentMessages.splice(recentIndex, 1);
      return Promise.resolve(message);
    }
    return new Promise((resolve, reject) => {
      const waiter = { predicate: matches, resolve, reject, timer: null };
      waiter.timer = setTimeout(() => {
        this.waiters.delete(waiter);
        reject(new Error('tripo.errorTimeout'));
      }, timeoutMs);
      this.waiters.add(waiter);
    });
  }

  waitForAck(fileId, chunkIndex, timeoutMs = 30000) {
    const key = `${fileId}:${chunkIndex}`;
    const recentIndex = this.recentMessages.findIndex((message) => {
      if (message.type !== 'file_transfer_ack') return false;
      const payload = message.payload || {};
      return `${payload.fileId || ''}:${payload.fileIndex ?? payload.chunkIndex ?? ''}` === key;
    });
    if (recentIndex >= 0) {
      const [message] = this.recentMessages.splice(recentIndex, 1);
      if (message.payload?.success === false) return Promise.reject(new Error('tripo.errorAck'));
      return Promise.resolve(message.payload || {});
    }
    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject, timer: null };
      waiter.timer = setTimeout(() => {
        this.ackWaiters.delete(key);
        reject(new Error('tripo.errorTimeout'));
      }, timeoutMs);
      this.ackWaiters.set(key, waiter);
    });
  }

  async ping(timeoutMs = 8000) {
    if (!this.connected) throw new Error('tripo.errorNotConnected');
    if (this.pendingPing) throw new Error('tripo.errorPingPending');
    const started = performance.now();
    const response = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingPing = null;
        reject(new Error('tripo.errorTimeout'));
      }, timeoutMs);
      this.pendingPing = { resolve, reject, timer, started };
    });
    this.sendJson({ type: 'ping', payload: { sentAt: Date.now() } });
    return response;
  }

  async sendFile(file, { chunkSize = 5242880, onProgress = () => {} } = {}) {
    if (!this.connected) throw new Error('tripo.errorNotConnected');
    if (!file?.size) throw new Error('tripo.errorEmptyFile');
    if (file.size > 104857600) throw new Error('tripo.errorFileTooLarge');
    const size = Math.min(5242880, Math.max(65536, Number(chunkSize) || 5242880));
    const chunkTotal = Math.ceil(file.size / size);
    const fileId = globalThis.crypto?.randomUUID?.() || `tripo-${Date.now()}-${++this.sendSequence}`;
    const fileName = safeFileName(file.name);
    const fileType = fileExtension(fileName);
    let completionWaiter = null;
    try {
      for (let chunkIndex = 0; chunkIndex < chunkTotal; chunkIndex += 1) {
        if (chunkIndex === chunkTotal - 1) {
          completionWaiter = this.waitForMessage('file_transfer_complete', (message) => message.payload?.fileId === fileId, 30000);
          completionWaiter.catch(() => {});
        }
        const buffer = await file.slice(chunkIndex * size, Math.min(file.size, (chunkIndex + 1) * size)).arrayBuffer();
        const header = encoder.encode(JSON.stringify({
          type: 'file_transfer',
          payload: { fileId, fileName, fileType, chunkIndex, chunkTotal, chunkSize: buffer.byteLength },
        }));
        const frame = new Uint8Array(header.length + buffer.byteLength);
        frame.set(header, 0);
        frame.set(new Uint8Array(buffer), header.length);
        const ack = this.waitForAck(fileId, chunkIndex);
        this.socket.send(frame);
        this.emit({ type: 'sent', message: { type: 'file_transfer', payload: { fileId, fileName, chunkIndex, chunkTotal, chunkSize: buffer.byteLength } }, binary: true });
        await ack;
        onProgress({ fileId, fileName, chunkIndex, chunkTotal, progress: ((chunkIndex + 1) / chunkTotal) * 90 });
      }
      await completionWaiter;
      onProgress({ fileId, fileName, chunkIndex: chunkTotal - 1, chunkTotal, progress: 100 });
      return { fileId, fileName, fileType, bytes: file.size, chunkTotal };
    } catch (error) {
      if (completionWaiter) {
        this.waiters.forEach((waiter) => {
          if (waiter.predicate({ type: 'file_transfer_complete', payload: { fileId } })) {
            clearTimeout(waiter.timer);
            this.waiters.delete(waiter);
          }
        });
      }
      throw error;
    }
  }
}
