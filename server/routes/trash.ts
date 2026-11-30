import { Router } from 'express';
import { DEFAULT_WORKSPACE_ID } from '../config/constants.ts';
import { broadcastRealtimeEvent } from '../realtime/wsHub.ts';
import * as fileService from '../services/fileExplorerService.ts';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const items = await fileService.getTrashItems(DEFAULT_WORKSPACE_ID);
    res.json(items);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/restore', async (req, res, next) => {
  try {
    const resourceType = req.body?.resourceType as 'folder' | 'file' | undefined;
    const result = await fileService.restoreTrashItem(DEFAULT_WORKSPACE_ID, req.params.id, resourceType);
    broadcastRealtimeEvent({
      type: 'trash:restored',
      workspaceId: DEFAULT_WORKSPACE_ID,
      itemId: req.params.id,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const resourceType = (req.query.type as 'folder' | 'file' | undefined) || undefined;
    await fileService.permanentlyDeleteTrashItem(DEFAULT_WORKSPACE_ID, req.params.id, resourceType);
    broadcastRealtimeEvent({
      type: 'trash:purged',
      workspaceId: DEFAULT_WORKSPACE_ID,
      itemId: req.params.id,
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/', async (_req, res, next) => {
  try {
    await fileService.emptyTrash(DEFAULT_WORKSPACE_ID);
    broadcastRealtimeEvent({
      type: 'trash:emptied',
      workspaceId: DEFAULT_WORKSPACE_ID,
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
