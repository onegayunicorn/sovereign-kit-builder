const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

export class BridgeBlockedError extends Error {
  constructor() {
    super('bridge_blocked');
    this.name = 'BridgeBlockedError';
    this.code = 'BRIDGE_BLOCKED';
  }
}

export function resolveBridgeUrl(value) {
  const base = String(value || '').trim().replace(/\/$/, '');
  if (!base) throw new Error('bridge_url_missing');
  let url;
  try { url = new URL(base); } catch (error) { throw new Error('bridge_url_invalid'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('bridge_url_invalid');
  const pageHost = window.location.hostname.replace(/^\[|\]$/g, '');
  const bridgeHost = url.hostname.replace(/^\[|\]$/g, '');
  const hostedPage = !LOOPBACK_HOSTS.has(pageHost);
  if ((window.location.protocol === 'https:' && url.protocol !== 'https:') || (hostedPage && LOOPBACK_HOSTS.has(bridgeHost))) {
    throw new BridgeBlockedError();
  }
  return base;
}

export async function requestBridge(baseUrl, path, payload, method = 'POST', timeoutMs = 18000) {
  const base = resolveBridgeUrl(baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const options = { method, headers: { 'Content-Type': 'application/json' }, signal: controller.signal };
  if (payload !== null && payload !== undefined) options.body = JSON.stringify(payload);
  try {
    const response = await fetch(`${base}${path}`, options);
    let data = {};
    try { data = await response.json(); } catch (error) { data = {}; }
    if (!response.ok) throw new Error(String(data.error || data.message || `Bridge returned ${response.status}`).slice(0, 240));
    return data;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('bridge_timeout');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
