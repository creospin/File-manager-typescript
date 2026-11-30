import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { MAX_UPLOAD_SIZE_BYTES } from '../config/constants.ts';
import { AppError } from '../services/fileExplorerService.ts';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      details: err.details,
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      const maxMb = Math.round(MAX_UPLOAD_SIZE_BYTES / (1024 * 1024));
      res.status(413).json({
        error: `File exceeds maximum allowed size (${maxMb} MB)`,
        code: 'FILE_TOO_LARGE',
      });
      return;
    }
    res.status(400).json({
      error: `File upload error: ${err.message}`,
      code: 'UPLOAD_ERROR',
    });
    return;
  }

  if (err instanceof Error) {
    if (
      err.message.includes('Name cannot be empty') ||
      err.message.includes('Invalid item name')
    ) {
      res.status(400).json({ error: err.message, code: 'VALIDATION_ERROR' });
      return;
    }
    console.error('Unhandled server error:', err);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
    return;
  }

  res.status(500).json({
    error: 'Unknown server error',
    code: 'INTERNAL_ERROR',
  });
}
