import { Router } from 'express';
import { DEFAULT_WORKSPACE_ID } from '../config/constants.ts';
import { broadcastRealtimeEvent } from '../realtime/wsHub.ts';
import * as fileService from '../services/fileExplorerService.ts';
import type { ConflictMode, SortDirection, SortField } from '../services/fileExplorerService.ts';

const router = Router();

router.get('/:id', async (req, res, next) => {
  try {
    const data = await fileService.getFolderDetails(DEFAULT_WORKSPACE_ID, req.params.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/contents', async (req, res, next) => {
  try {
    const sortBy = (req.query.sortBy as SortField) || 'name';
    const sortDir = (req.query.sortDir as SortDirection) || 'asc';
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 200;
    const typeFilter = (req.query.type as string) || 'all';

    const data = await fileService.getFolderContents(DEFAULT_WORKSPACE_ID, req.params.id, {
      sortBy,
      sortDir,
      page,
      limit,
      typeFilter,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, parentId, conflictMode } = req.body as {
      name: string;
      parentId?: string | null;
      conflictMode?: ConflictMode;
    };
    const folder = await fileService.createFolder(
      DEFAULT_WORKSPACE_ID,
      name,
      parentId ?? null,
      conflictMode || 'ask'
    );
    broadcastRealtimeEvent({
      type: 'folder:created',
      workspaceId: DEFAULT_WORKSPACE_ID,
      folderIds: [parentId ?? null, folder.id],
      itemId: folder.id,
    });
    res.status(201).json(folder);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const { name } = req.body as { name: string };
    const updated = await fileService.renameFolder(DEFAULT_WORKSPACE_ID, req.params.id, name);
    broadcastRealtimeEvent({
      type: 'folder:updated',
      workspaceId: DEFAULT_WORKSPACE_ID,
      folderIds: [updated.parentId, updated.id],
      itemId: updated.id,
    });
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
    const copied = await fileService.copyFolder(
      DEFAULT_WORKSPACE_ID,
      req.params.id,
      targetParentId ?? null,
      conflictMode || 'rename'
    );
    broadcastRealtimeEvent({
      type: 'folder:created',
      workspaceId: DEFAULT_WORKSPACE_ID,
      folderIds: [targetParentId ?? null, copied.id],
      itemId: copied.id,
    });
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
    const moved = await fileService.moveFolder(
      DEFAULT_WORKSPACE_ID,
      req.params.id,
      targetParentId ?? null,
      conflictMode || 'ask'
    );
    broadcastRealtimeEvent({
      type: 'folder:updated',
      workspaceId: DEFAULT_WORKSPACE_ID,
      folderIds: [targetParentId ?? null, moved.id],
      itemId: moved.id,
    });
    res.json(moved);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await fileService.softDeleteFolder(DEFAULT_WORKSPACE_ID, req.params.id);
    broadcastRealtimeEvent({
      type: 'folder:deleted',
      workspaceId: DEFAULT_WORKSPACE_ID,
      itemId: req.params.id,
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
