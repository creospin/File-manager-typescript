import crypto from 'crypto';
import path from 'path';

const EXTENSION_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
  json: 'application/json',
  csv: 'text/csv',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  tar: 'application/x-tar',
  gz: 'application/gzip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export function sanitizeItemName(rawName: string): string {
  if (typeof rawName !== 'string') {
    throw new Error('Некорректное имя объекта');
  }
  // Remove control characters, null bytes, and path separators
  let cleaned = rawName
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[\/\\<>:"|?*]/g, '_')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error('Имя не может быть пустым или содержать системные ссылки');
  }

  // Collapse multiple spaces
  cleaned = cleaned.replace(/\s+/g, ' ');

  if (cleaned.length > 200) {
    const ext = path.extname(cleaned);
    const base = path.basename(cleaned, ext).slice(0, Math.max(1, 200 - ext.length));
    cleaned = `${base}${ext}`;
  }

  return cleaned;
}

export function decodeOriginalFilename(rawName: string): string {
  // Multer sometimes interprets UTF-8 headers as latin1
  try {
    const looksLatin1Utf8 = /[\u00C0-\u00FF][\u0080-\u00BF]/.test(rawName);
    if (looksLatin1Utf8) {
      const decoded = Buffer.from(rawName, 'latin1').toString('utf8');
      if (!decoded.includes('\uFFFD')) {
        return decoded;
      }
    }
  } catch {
    // Fallback to rawName
  }
  return rawName;
}

export function extractExtension(filename: string): string {
  const ext = path.extname(filename).toLowerCase().replace(/^\./, '');
  return ext.replace(/[^a-z0-9]/g, '').slice(0, 16);
}

export function resolveSafeMimeType(filename: string, uploadedMime?: string): string {
  const ext = extractExtension(filename);
  if (ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }
  if (uploadedMime && /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(uploadedMime)) {
    // Never treat uploaded HTML/JS as executable web pages
    if (uploadedMime === 'text/html' || uploadedMime === 'application/javascript') {
      return 'text/plain';
    }
    return uploadedMime.toLowerCase();
  }
  return 'application/octet-stream';
}

export function generateStorageKey(): string {
  return crypto.randomUUID();
}

export function generateShareToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function splitNameAndExt(filename: string): { base: string; ext: string } {
  const idx = filename.lastIndexOf('.');
  if (idx <= 0) {
    return { base: filename, ext: '' };
  }
  return {
    base: filename.slice(0, idx),
    ext: filename.slice(idx),
  };
}

export function encodeContentDisposition(filename: string, inline = false): string {
  const fallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(filename);
  const type = inline ? 'inline' : 'attachment';
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
