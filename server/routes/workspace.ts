import { Router } from 'express';
import { DEFAULT_WORKSPACE_ID } from '../config/constants.ts';
import { broadcastRealtimeEvent } from '../realtime/wsHub.ts';
import * as fileService from '../services/fileExplorerService.ts';
import type { ConflictMode, SortDirection, SortField } from '../services/fileExplorerService.ts';

const router = Router();

router.get('/tree', async (_req, res, next) => {
  try {
    const tree = await fileService.getFolderTree(DEFAULT_WORKSPACE_ID);
    res.json(tree);
  } catch (err) {
    next(err);
  }
});

router.get('/search', async (req, res, next) => {
  try {
    const q = (req.query.q as string) || '';
    const sortBy = (req.query.sortBy as SortField) || 'name';
    const sortDir = (req.query.sortDir as SortDirection) || 'asc';
    const results = await fileService.searchWorkspace(DEFAULT_WORKSPACE_ID, q, sortBy, sortDir);
    res.json(results);
  } catch (err) {
    next(err);
  }
});

router.get('/recent', async (_req, res, next) => {
  try {
    const data = await fileService.getRecentView(DEFAULT_WORKSPACE_ID);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/favorites', async (_req, res, next) => {
  try {
    const data = await fileService.getFavoritesView(DEFAULT_WORKSPACE_ID);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/favorites/toggle', async (req, res, next) => {
  try {
    const { resourceType, resourceId } = req.body as {
      resourceType: 'folder' | 'file';
      resourceId: string;
    };
    const result = await fileService.toggleFavorite(DEFAULT_WORKSPACE_ID, resourceType, resourceId);
    broadcastRealtimeEvent({
      type: 'favorite:toggled',
      workspaceId: DEFAULT_WORKSPACE_ID,
      itemId: resourceId,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/bulk/move', async (req, res, next) => {
  try {
    const {
      folderIds = [],
      fileIds = [],
      targetParentId = null,
      conflictMode = 'rename',
    } = req.body as {
      folderIds?: string[];
      fileIds?: string[];
      targetParentId?: string | null;
      conflictMode?: ConflictMode;
    };

    for (const id of folderIds) {
      await fileService.moveFolder(DEFAULT_WORKSPACE_ID, id, targetParentId, conflictMode);
    }
    for (const id of fileIds) {
      await fileService.moveFile(DEFAULT_WORKSPACE_ID, id, targetParentId, conflictMode);
    }
    broadcastRealtimeEvent({
      type: 'bulk:moved',
      workspaceId: DEFAULT_WORKSPACE_ID,
      folderIds: [targetParentId ?? null, ...folderIds],
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post('/bulk/copy', async (req, res, next) => {
  try {
    const {
      folderIds = [],
      fileIds = [],
      targetParentId = null,
      conflictMode = 'rename',
    } = req.body as {
      folderIds?: string[];
      fileIds?: string[];
      targetParentId?: string | null;
      conflictMode?: ConflictMode;
    };

    for (const id of folderIds) {
      await fileService.copyFolder(DEFAULT_WORKSPACE_ID, id, targetParentId, conflictMode);
    }
    for (const id of fileIds) {
      await fileService.copyFile(DEFAULT_WORKSPACE_ID, id, targetParentId, conflictMode);
    }
    broadcastRealtimeEvent({
      type: 'bulk:copied',
      workspaceId: DEFAULT_WORKSPACE_ID,
      folderIds: [targetParentId ?? null],
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post('/bulk/delete', async (req, res, next) => {
  try {
    const { folderIds = [], fileIds = [] } = req.body as {
      folderIds?: string[];
      fileIds?: string[];
    };

    for (const id of folderIds) {
      await fileService.softDeleteFolder(DEFAULT_WORKSPACE_ID, id);
    }
    for (const id of fileIds) {
      await fileService.softDeleteFile(DEFAULT_WORKSPACE_ID, id);
    }
    broadcastRealtimeEvent({
      type: 'bulk:deleted',
      workspaceId: DEFAULT_WORKSPACE_ID,
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
