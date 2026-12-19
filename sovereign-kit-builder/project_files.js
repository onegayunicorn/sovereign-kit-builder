const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bytesToBase64(value) {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = '';
  for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return btoa(binary);
}

export function base64ToBytes(value) {
  const binary = atob(String(value || ''));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function fileBytes(file) {
  if (file?.bytes instanceof Uint8Array) return file.bytes;
  if (file?.base64) return base64ToBytes(file.base64);
  return encoder.encode(String(file?.content ?? ''));
}

export function fileText(file) {
  return file?.binary ? '' : String(file?.content ?? decoder.decode(fileBytes(file)));
}

export function cleanImportPath(value) {
  const path = String(value || '').replaceAll('\\', '/').replace(/^\.\//, '').replace(/^\/+/, '');
  const parts = path.split('/').filter((part) => part && part !== '.' && part !== '..');
  return parts.join('/').slice(0, 240);
}

export function makeBinaryFile(path, bytes, group = 'Imported assets') {
  const extension = path.split('.').pop()?.toUpperCase() || 'BIN';
  return { path, group, type: extension, binary: true, bytes, size: bytes.length, content: '', mime: 'application/octet-stream' };
}

export function serializeStudioRecord(record) {
  return JSON.stringify({ ...record, bytes: undefined });
}

export function deserializeStudioRecord(record) {
  if (!record || typeof record !== 'object') return null;
  return { ...record, bytes: record.base64 ? base64ToBytes(record.base64) : new Uint8Array() };
}
