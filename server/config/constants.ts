import path from 'path';

export const DEFAULT_WORKSPACE_ID = 'default-workspace';

export const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
export const FILES_DIR = path.resolve(STORAGE_ROOT, 'files');
export const TMP_DIR = path.resolve(STORAGE_ROOT, 'tmp');
export const DB_PATH = path.resolve(STORAGE_ROOT, 'explorer.db');

const rawMaxMb = Number(process.env.MAX_UPLOAD_SIZE_MB || 250);
export const MAX_UPLOAD_SIZE_BYTES = (Number.isFinite(rawMaxMb) && rawMaxMb > 0 ? rawMaxMb : 250) * 1024 * 1024;

export const PREVIEWABLE_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
]);

export const PREVIEWABLE_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
]);

export const PREVIEWABLE_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
]);

export const PREVIEWABLE_TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'csv',
  'log',
  'yml',
  'yaml',
  'xml',
  'ts',
  'tsx',
  'js',
  'jsx',
  'css',
  'html',
]);
