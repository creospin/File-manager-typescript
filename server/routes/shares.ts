import { Router } from 'express';
import { DEFAULT_WORKSPACE_ID } from '../config/constants.ts';
import { uploadMiddleware } from '../middleware/upload.ts';
import { broadcastRealtimeEvent } from '../realtime/wsHub.ts';
import * as fileService from '../services/fileExplorerService.ts';
import type { ConflictMode } from '../services/fileExplorerService.ts';
import { safeUnlinkTemp } from '../storage/diskStorage.ts';
import { streamFileToResponse } from '../utils/streamFile.ts';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const resourceId = (req.query.resourceId as string | undefined) || undefined;
    const list = await fileService.listShares(DEFAULT_WORKSPACE_ID, resourceId);
    res.json(list);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { resourceType, resourceId, permission, expiresInHours } = req.body as {
      resourceType: 'folder' | 'file';
      resourceId: string;
      permission: 'view' | 'edit';
      expiresInHours?: number | null;
    };
    const share = await fileService.createShareLink(DEFAULT_WORKSPACE_ID, {
      resourceType,
      resourceId,
      permission,
      expiresInHours,
    });
    broadcastRealtimeEvent({
      type: 'share:created',
      workspaceId: DEFAULT_WORKSPACE_ID,
      itemId: resourceId,
      shareToken: share.token,
    });
    res.status(201).json(share);
  } catch (err) {
    next(err);
  }
});

router.get('/:token', async (req, res, next) => {
  try {
    const subFolderId = (req.query.folderId as string | undefined) || undefined;
    const data = await fileService.getSharedResourceView(req.params.token, subFolderId);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/:token/download', async (req, res, next) => {
  try {
    const fileId = (req.query.fileId as string | undefined) || undefined;
    const { file } = await fileService.resolveSharedFileAccess(req.params.token, fileId);
    await streamFileToResponse(req, res, file, 'download');
  } catch (err) {
    next(err);
  }
});

router.get('/:token/preview', async (req, res, next) => {
  try {
    const fileId = (req.query.fileId as string | undefined) || undefined;
    const { file } = await fileService.resolveSharedFileAccess(req.params.token, fileId);
    await streamFileToResponse(req, res, file, 'preview');
  } catch (err) {
    next(err);
  }
});

router.post('/:token/upload', uploadMiddleware.single('file'), async (req, res, next) => {
  const uploaded = req.file;
  try {
    if (!uploaded) {
      throw new fileService.AppError(400, 'NO_FILE', 'No file uploaded');
    }
    const targetFolderId = (req.body.folderId as string | undefined) || undefined;
    const { share, folderId } = await fileService.assertShareEditFolderAccess(req.params.token, targetFolderId);
    const conflictMode = ((req.body.conflictMode as string | undefined) || 'rename') as ConflictMode;
    const customName = (req.body.fileName as string | undefined) || uploaded.originalname;
    const saved = await fileService.uploadFile(share.workspaceId, {
      tempPath: uploaded.path,
      originalName: customName,
      mimeType: uploaded.mimetype,
      size: uploaded.size,
      parentId: folderId,
      conflictMode,
    });
    broadcastRealtimeEvent({
      type: 'file:uploaded',
      workspaceId: share.workspaceId,
      folderIds: [folderId],
      itemId: saved.id,
      shareToken: req.params.token,
    });
    res.status(201).json(saved);
  } catch (err) {
    await safeUnlinkTemp(uploaded?.path);
    next(err);
  }
});

router.post('/:token/folders', async (req, res, next) => {
  try {
    const { name, parentId } = req.body as { name: string; parentId?: string };
    const { share, folderId } = await fileService.assertShareEditFolderAccess(req.params.token, parentId);
    const created = await fileService.createFolder(share.workspaceId, name, folderId, 'ask');
    broadcastRealtimeEvent({
      type: 'folder:created',
      workspaceId: share.workspaceId,
      folderIds: [folderId, created.id],
      itemId: created.id,
      shareToken: req.params.token,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const revoked = await fileService.revokeShareLink(DEFAULT_WORKSPACE_ID, req.params.id);
    broadcastRealtimeEvent({
      type: 'share:revoked',
      workspaceId: DEFAULT_WORKSPACE_ID,
      itemId: revoked.resourceId,
      shareToken: revoked.token,
    });
    res.json(revoked);
  } catch (err) {
    next(err);
  }
});

export default router;
