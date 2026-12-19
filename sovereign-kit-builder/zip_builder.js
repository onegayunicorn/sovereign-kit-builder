import { fileBytes } from './project_files.js';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = Math.max(1, date.getDate());
  const packedDate = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | day;
  return { time, date: packedDate };
}

function zipEntryHeader(entry, central, offset = 0) {
  const name = new TextEncoder().encode(entry.path);
  const header = new Uint8Array((central ? 46 : 30) + name.length);
  const view = new DataView(header.buffer);
  const stamp = dosDateTime();
  if (central) {
    view.setUint32(0, 0x02014b50, true); view.setUint16(4, 20, true); view.setUint16(6, 20, true);
    view.setUint16(8, 0x0800, true); view.setUint16(12, stamp.time, true); view.setUint16(14, stamp.date, true);
    view.setUint32(16, entry.crc, true); view.setUint32(20, entry.bytes.length, true); view.setUint32(24, entry.bytes.length, true);
    view.setUint16(28, name.length, true); view.setUint32(42, offset, true); header.set(name, 46);
  } else {
    view.setUint32(0, 0x04034b50, true); view.setUint16(4, 20, true); view.setUint16(6, 0x0800, true);
    view.setUint16(10, stamp.time, true); view.setUint16(12, stamp.date, true); view.setUint32(14, entry.crc, true);
    view.setUint32(18, entry.bytes.length, true); view.setUint32(22, entry.bytes.length, true);
    view.setUint16(26, name.length, true); header.set(name, 30);
  }
  return header;
}

export function createZipBlob(files, folderName) {
  const encoder = new TextEncoder();
  const safeRoot = String(folderName || 'Sovereign_Kit').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^\.+/, '') || 'Sovereign_Kit';
  const normalizedFiles = [];
  const directories = new Set();
  const seen = new Set();
  for (const file of files) {
    const relative = String(file?.path || '').replaceAll('\\', '/').replace(/^\/+/, '');
    const parts = relative.split('/');
    if (!relative || parts.some((part) => part === '..' || part === '.' || !part)) continue;
    const archivePath = `${safeRoot}/${relative}`;
    if (seen.has(archivePath)) continue;
    seen.add(archivePath);
    for (let index = 1; index < parts.length; index += 1) directories.add(`${safeRoot}/${parts.slice(0, index).join('/')}/`);
    const bytes = file.binary ? fileBytes(file) : encoder.encode(String(file.content ?? ''));
    normalizedFiles.push({ path: archivePath, bytes, crc: crc32(bytes) });
  }
  if (!normalizedFiles.length) throw new Error('No files are available.');
  const entries = [...[`${safeRoot}/`, ...[...directories].sort()].map((path) => ({ path, bytes: new Uint8Array(), crc: 0 })), ...normalizedFiles];
  const localChunks = [], centralChunks = [];
  let localOffset = 0;
  for (const entry of entries) {
    const localHeader = zipEntryHeader(entry, false);
    localChunks.push(localHeader, entry.bytes);
    centralChunks.push(zipEntryHeader(entry, true, localOffset));
    localOffset += localHeader.length + entry.bytes.length;
  }
  const centralSize = centralChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true); view.setUint16(8, entries.length, true); view.setUint16(10, entries.length, true);
  view.setUint32(12, centralSize, true); view.setUint32(16, localOffset, true);
  return new Blob([...localChunks, ...centralChunks, end], { type: 'application/zip' });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.hidden = true;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
