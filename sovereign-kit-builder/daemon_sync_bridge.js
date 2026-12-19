import { requestBridge, resolveBridgeUrl } from './bridge_client.js';

export class RuntimeSyncBridge {
  constructor(baseUrl, onState) { this.baseUrl = baseUrl; this.onState = onState; this.socket = null; }
  async health() {
    try { const data = await requestBridge(this.baseUrl(), '/health', null, 'GET'); this.onState?.('online', data); return data; }
    catch (error) { this.onState?.('offline', error); throw error; }
  }
  async broadcast(scene, player) {
    try { const data = await requestBridge(this.baseUrl(), '/api/runtime/sync', { scene, player }); this.onState?.('online', data); return data; }
    catch (error) { this.onState?.('offline', error); throw error; }
  }
  connectSocket() {
    if (!window.WebSocket) return false;
    try {
      const url = new URL(resolveBridgeUrl(this.baseUrl()));
      this.socket = new WebSocket(url.href.replace(/^http/, 'ws').replace(/\/$/, '') + '/live-sync');
      this.socket.onopen = () => this.onState?.('online');
      this.socket.onclose = () => this.onState?.('offline');
      return true;
    } catch (error) { this.onState?.('offline', error); return false; }
  }
  close() { this.socket?.close(); this.socket = null; }
}

export function getRuntimeBridgeArtifact() {
  return `export class RuntimeSyncBridge {\n  constructor(baseUrl, onState) { this.baseUrl = baseUrl; this.onState = onState; }\n  async broadcast(scene, player) { const response = await fetch(this.baseUrl + '/api/runtime/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scene, player }) }); if (!response.ok) throw new Error('Runtime sync failed'); return response.json(); }\n}`;
}
