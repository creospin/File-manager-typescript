import { ZipArchive } from 'archiver';
import { Router } from 'express';
import { DEFAULT_WORKSPACE_ID } from '../config/constants.ts';
import { uploadMiddleware } from '../middleware/upload.ts';
import * as fileService from '../services/fileExplorerService.ts';
import type { ConflictMode } from '../services/fileExplorerService.ts';
import { resolveStoragePath, safeUnlinkTemp } from '../storage/diskStorage.ts';
import { streamFileToResponse } from '../utils/streamFile.ts';

const router = Router();

router.post('/upload', uploadMiddleware.single('file'), async (req, res, next) => {
  const uploaded = req.file;
  try {
    if (!uploaded) {
      throw new fileService.AppError(400, 'NO_FILE', 'Файл не передан');
    }
    const parentId = (req.body.parentId as string | undefined) || null;
    const conflictMode = ((req.body.conflictMode as string | undefined) || 'ask') as ConflictMode;
    const customName = (req.body.fileName as string | undefined) || uploaded.originalname;

    const saved = await fileService.uploadFile(DEFAULT_WORKSPACE_ID, {
      tempPath: uploaded.path,
      originalName: customName,
      mimeType: uploaded.mimetype,
      size: uploaded.size,
      parentId,
      conflictMode,
    });
    res.status(201).json(saved);
  } catch (err) {
    await safeUnlinkTemp(uploaded?.path);
    next(err);
  }
});

router.post('/download-zip', async (req, res, next) => {
  try {
    const { folderIds = [], fileIds = [] } = req.body as {
      folderIds?: string[];
      fileIds?: string[];
    };
    const entries = await fileService.collectFilesForArchive(DEFAULT_WORKSPACE_ID, folderIds, fileIds);
    if (entries.length === 0) {
      throw new fileService.AppError(400, 'EMPTY_SELECTION', 'Нет файлов для скачивания');
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="files-archive.zip"');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const archive = new ZipArchive({ zlib: { level: 6 } });
    archive.on('error', (err: Error) => {
      if (!res.headersSent) next(err);
    });
    archive.pipe(res);

    for (const entry of entries) {
      const diskPath = resolveStoragePath(entry.storageKey);
      archive.file(diskPath, { name: entry.archivePath });
    }
    await archive.finalize();
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const data = await fileService.getFileDetails(DEFAULT_WORKSPACE_ID, req.params.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/download', async (req, res, next) => {
  try {
    const file = await fileService.getInternalFileRecord(DEFAULT_WORKSPACE_ID, req.params.id);
    await streamFileToResponse(req, res, file, 'download');
  } catch (err) {
    next(err);
  }
});

router.get('/:id/preview', async (req, res, next) => {
  try {
    const file = await fileService.getInternalFileRecord(DEFAULT_WORKSPACE_ID, req.params.id);
    await streamFileToResponse(req, res, file, 'preview');
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const { name } = req.body as { name: string };
    const updated = await fileService.renameFile(DEFAULT_WORKSPACE_ID, req.params.id, name);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/copy', async (req, res, next) => {
  try {
    const { targetParentId, conflictMode } = req.body as {
      targetParentId?: string | null;
      conflictMode?: ConflictMode;
    };
    const copied = await fileService.copyFile(
      DEFAULT_WORKSPACE_ID,
      req.params.id,
      targetParentId ?? null,
      conflictMode || 'rename'
    );
    res.status(201).json(copied);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/move', async (req, res, next) => {
  try {
    const { targetParentId, conflictMode } = req.body as {
      targetParentId?: string | null;
      conflictMode?: ConflictMode;
    };
    const moved = await fileService.moveFile(
      DEFAULT_WORKSPACE_ID,
      req.params.id,
      targetParentId ?? null,
      conflictMode || 'ask'
    );
    res.json(moved);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await fileService.softDeleteFile(DEFAULT_WORKSPACE_ID, req.params.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
