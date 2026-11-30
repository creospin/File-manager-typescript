import type { Request, Response } from 'express';
import fs from 'fs';
import type { FileRow } from '../db/schema.ts';
import { getStoredFileStats, resolveStoragePath } from '../storage/diskStorage.ts';
import { encodeContentDisposition } from './sanitize.ts';

const SAFE_INLINE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
]);

export async function streamFileToResponse(
  req: Request,
  res: Response,
  file: FileRow,
  mode: 'preview' | 'download'
): Promise<void> {
  const diskPath = resolveStoragePath(file.storageKey);
  const stats = await getStoredFileStats(file.storageKey);
  const totalSize = stats.size;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'bytes');

  if (mode === 'download') {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', encodeContentDisposition(file.name, false));
    res.setHeader('Content-Length', String(totalSize));
    const stream = fs.createReadStream(diskPath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    stream.pipe(res);
    return;
  }

  // Preview mode: strictly sandbox SVG or potentially active documents, and force attachment for unsafe MIMEs
  const isSafeInline = SAFE_INLINE_MIMES.has(file.mimeType);
  if (!isSafeInline) {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', encodeContentDisposition(file.name, false));
    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(diskPath).pipe(res);
    return;
  }

  if (file.mimeType === 'image/svg+xml') {
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  }

  const contentType =
    file.mimeType.startsWith('text/') || file.mimeType === 'application/json'
      ? `${file.mimeType}; charset=utf-8`
      : file.mimeType;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', encodeContentDisposition(file.name, true));

  const rangeHeader = req.headers.range;
  if (rangeHeader && totalSize > 0) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }

    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(Number.parseInt(match[2], 10), totalSize - 1) : totalSize - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }

    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(chunkSize));

    const stream = fs.createReadStream(diskPath, { start, end });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    stream.pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(totalSize));
  const stream = fs.createReadStream(diskPath);
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
  });
  stream.pipe(res);
}
