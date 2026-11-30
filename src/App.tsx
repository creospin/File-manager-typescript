import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { CheckCircle2, Info, XCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { ContextMenu, type ContextMenuAction } from './components/context-menu/ContextMenu';
import { BulkActionBar } from './components/file-explorer/BulkActionBar';
import {
  ConflictModal,
  ConfirmModal,
  FileInfoModal,
  FolderPickerModal,
  TextPromptModal,
} from './components/file-explorer/ExplorerModals';
import { ExplorerItemsView, makeItemKey } from './components/file-explorer/ExplorerItemsView';
import { ExplorerToolbar } from './components/file-explorer/ExplorerToolbar';
import { MobileBottomNav } from './components/file-explorer/MobileBottomNav';
import { SecondaryPane } from './components/file-explorer/SecondaryPane';
import { SharedLinksView } from './components/file-explorer/SharedLinksView';
import { FilePreviewModal } from './components/file-preview/FilePreviewModal';
import { ShareDialog } from './components/share-dialog/ShareDialog';
import { Sidebar } from './components/sidebar/Sidebar';
import { UploadTray } from './components/upload/UploadTray';
import { PublicSharePage } from './pages/PublicSharePage';
import * as api from './services/api';
import type {
  BreadcrumbItem,
  ConflictMode,
  ConflictState,
  ContextMenuState,
  ExplorerItem,
  FileItem,
  FolderItem,
  FolderTreeNode,
  ShareRecord,
  SidebarSection,
  SortDirection,
  SortField,
  ToastMessage,
  UploadTask,
  ViewMode,
} from './types/explorer';
import { useRealtimeSync } from './hooks/useRealtimeSync';
import {
  generateClientId,
  registerAndroidBackHandler,
  triggerFileDownload,
} from './utils/capacitorBridge';
import { isFolderDescendantInTree } from './utils/formatters';

interface HistoryEntry {
  section: SidebarSection;
  folderId: string | null;
}

function getShareTokenFromLocation(): string | null {
  const match = /^\/s\/([A-Za-z0-9_-]+)$/.exec(window.location.pathname);
  return match ? match[1] : null;
}

export default function App() {
  const [publicShareToken, setPublicShareToken] = useState<string | null>(() =>
    getShareTokenFromLocation()
  );

  // Navigation & History
  const [section, setSection] = useState<SidebarSection>('my-files');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([
    { section: 'my-files', folderId: null },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // View & Sort
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortBy, setSortBy] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('explorer_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleDesktopSidebar = useCallback(() => {
    setDesktopSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('explorer_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Split Pane
  const [splitPaneOpen, setSplitPaneOpen] = useState(false);
  const [splitFolderId, setSplitFolderId] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Data
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([
    { id: null, name: 'My Files' },
  ]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [tree, setTree] = useState<FolderTreeNode[]>([]);
  const [sharesList, setSharesList] = useState<ShareRecord[]>([]);
  const [trashCount, setTrashCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selection & DnD
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [lastAnchorKey, setLastAnchorKey] = useState<string | null>(null);
  const [draggedKeys, setDraggedKeys] = useState<Set<string>>(new Set());
  const [activeDragLabel, setActiveDragLabel] = useState<string | null>(null);

  // Overlays & Modals
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [previewPool, setPreviewPool] = useState<FileItem[]>([]);
  const [shareItem, setShareItem] = useState<ExplorerItem | null>(null);
  const [infoItem, setInfoItem] = useState<ExplorerItem | null>(null);
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ExplorerItem | null>(null);
  const [pickerState, setPickerState] = useState<{
    mode: 'move' | 'copy';
    items: ExplorerItem[];
  } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [conflictState, setConflictState] = useState<ConflictState | null>(null);

  // Uploads & Toasts
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = generateClientId();
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Browser URL popstate listener for /s/:token
  useEffect(() => {
    const onPopState = () => {
      setPublicShareToken(getShareTokenFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshSidebarMeta = useCallback(async () => {
    try {
      const [treeRes, trashRes] = await Promise.all([api.fetchFolderTree(), api.fetchTrash()]);
      setTree(treeRes);
      setTrashCount(trashRes.folders.length + trashRes.files.length);
    } catch {
      // Non-blocking background sync
    }
  }, []);

  const loadView = useCallback(
    async (pageNum = 1, append = false, silent = false) => {
      if (publicShareToken) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const trimmedSearch = searchQuery.trim();
        if (trimmedSearch) {
          const res = await api.searchWorkspace(trimmedSearch, sortBy, sortDir);
          setFolders(res.folders);
          setFiles(res.files);
          setHasMore(false);
          setBreadcrumbs([{ id: null, name: 'My Files' }]);
          return;
        }

        if (section === 'my-files') {
          const res = await api.fetchFolderContents(currentFolderId, {
            sortBy,
            sortDir,
            page: pageNum,
            limit: 200,
          });
          setBreadcrumbs(res.breadcrumbs);
          setFolders((prev) => (append ? [...prev, ...res.folders] : res.folders));
          setFiles((prev) => (append ? [...prev, ...res.files] : res.files));
          setHasMore(res.hasMore);
        } else if (section === 'trash') {
          const res = await api.fetchTrash();
          setFolders(res.folders);
          setFiles(res.files);
          setTrashCount(res.folders.length + res.files.length);
          setHasMore(false);
        } else if (section === 'favorites') {
          const res = await api.fetchFavorites();
          setFolders(res.folders);
          setFiles(res.files);
          setHasMore(false);
        } else if (section === 'recent') {
          const res = await api.fetchRecent();
          setFolders(res.folders);
          setFiles(res.files);
          setHasMore(false);
        } else if (section === 'shared') {
          const list = await api.fetchShares();
          setSharesList(list);
          setFolders([]);
          setFiles([]);
          setHasMore(false);
        }
      } catch (err) {
        if (silent && err instanceof api.ApiError && err.status === 404 && currentFolderId) {
          setCurrentFolderId(null);
          return;
        }
        if (!silent) {
          setError((err as Error).message || 'Failed to load data');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [publicShareToken, searchQuery, section, currentFolderId, sortBy, sortDir]
  );

  useEffect(() => {
    setPage(1);
    setSelectedKeys(new Set());
    setLastAnchorKey(null);
    loadView(1, false);
  }, [loadView]);

  useEffect(() => {
    if (!publicShareToken) {
      refreshSidebarMeta();
    }
  }, [publicShareToken, refreshSidebarMeta, refreshSignal]);

  const triggerReload = useCallback(() => {
    setRefreshSignal((s) => s + 1);
    loadView(1, false, true);
  }, [loadView]);

  useRealtimeSync({
    enabled: !publicShareToken,
    onUpdate: triggerReload,
  });

  const navigateTo = useCallback(
    (nextSection: SidebarSection, nextFolderId: string | null) => {
      setSearchQuery('');
      setSection(nextSection);
      setCurrentFolderId(nextFolderId);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const last = sliced[sliced.length - 1];
        if (last && last.section === nextSection && last.folderId === nextFolderId) {
          return sliced;
        }
        const updated = [...sliced, { section: nextSection, folderId: nextFolderId }];
        setHistoryIndex(updated.length - 1);
        return updated;
      });
    },
    [historyIndex]
  );

  const handleBack = useCallback(() => {
    if (historyIndex <= 0) return;
    const prevIdx = historyIndex - 1;
    const entry = history[prevIdx];
    setHistoryIndex(prevIdx);
    setSection(entry.section);
    setCurrentFolderId(entry.folderId);
    setSearchQuery('');
  }, [history, historyIndex]);

  const handleForward = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    const entry = history[nextIdx];
    setHistoryIndex(nextIdx);
    setSection(entry.section);
    setCurrentFolderId(entry.folderId);
    setSearchQuery('');
  }, [history, historyIndex]);

  // All displayed items in visual order for Shift+Click range selection
  const allItems = useMemo<ExplorerItem[]>(() => [...folders, ...files], [folders, files]);
  const selectedItems = useMemo(
    () => allItems.filter((item) => selectedKeys.has(makeItemKey(item))),
    [allItems, selectedKeys]
  );

  // Android Hardware Back Button support
  useEffect(() => {
    return registerAndroidBackHandler(() => {
      if (previewFile) {
        setPreviewFile(null);
        return true;
      }
      if (contextMenu) {
        setContextMenu(null);
        return true;
      }
      if (mobileSidebarOpen) {
        setMobileSidebarOpen(false);
        return true;
      }
      if (shareItem || infoItem || showNewFolderModal || renameTarget || pickerState || confirmState) {
        setShareItem(null);
        setInfoItem(null);
        setShowNewFolderModal(false);
        setRenameTarget(null);
        setPickerState(null);
        setConfirmState(null);
        return true;
      }
      if (selectedKeys.size > 0) {
        setSelectedKeys(new Set());
        return true;
      }
      if (historyIndex > 0) {
        handleBack();
        return true;
      }
      return false;
    });
  }, [
    previewFile,
    contextMenu,
    mobileSidebarOpen,
    shareItem,
    infoItem,
    showNewFolderModal,
    renameTarget,
    pickerState,
    confirmState,
    selectedKeys.size,
    historyIndex,
    handleBack,
  ]);

  // Upload queue processor with conflict resolution
  const uploadSingleFile = useCallback(
    async (taskId: string, file: File, targetParentId: string | null, conflictMode: ConflictMode) => {
      setUploadTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: 'uploading', progress: 0 } : t))
      );
      try {
        await api.uploadFileWithProgress({
          file,
          parentId: targetParentId,
          conflictMode,
          onProgress: (pct) => {
            setUploadTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, progress: pct } : t)));
          },
        });
        setUploadTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: 'done', progress: 100 } : t))
        );
        triggerReload();
      } catch (err) {
        if (err instanceof api.ApiError && err.status === 409) {
          setUploadTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, status: 'conflict' } : t))
          );
          await new Promise<void>((resolve) => {
            setConflictState({
              taskId,
              actionType: 'upload',
              itemName: file.name,
              itemType: 'file',
              onResolve: async (mode) => {
                if (mode === 'skip') {
                  setUploadTasks((prev) =>
                    prev.map((t) => (t.id === taskId ? { ...t, status: 'skipped' } : t))
                  );
                } else {
                  await uploadSingleFile(taskId, file, targetParentId, mode);
                }
                resolve();
              },
            });
          });
        } else {
          const msg = (err as Error).message || 'Upload error';
          setUploadTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, status: 'error', error: msg } : t))
          );
          notify('error', msg);
        }
      }
    },
    [notify, triggerReload]
  );

  const enqueueUploads = useCallback(
    async (incomingFiles: File[], targetFolderId?: string | null) => {
      const destId = targetFolderId !== undefined ? targetFolderId : currentFolderId;
      const newTasks: UploadTask[] = incomingFiles.map((file) => ({
        id: generateClientId(),
        file,
        fileName: file.name || 'File',
        parentId: destId,
        progress: 0,
        status: 'queued',
      }));
      setUploadTasks((prev) => [...prev, ...newTasks]);

      for (const t of newTasks) {
        await uploadSingleFile(t.id, t.file, destId, 'ask');
      }
    },
    [currentFolderId, uploadSingleFile]
  );

  const openFilePicker = useCallback(() => {
    const input = fileInputRef.current;
    if (!input) return;
    try {
      input.value = '';
    } catch {
      // Ignore readonly value reset errors on older WebViews
    }
    input.click();
  }, []);

  // Selection logic (single, Ctrl+Click, Shift+Click range)
  const handleItemClick = (item: ExplorerItem, e: React.MouseEvent) => {
    const key = makeItemKey(item);
    if (e.shiftKey && lastAnchorKey) {
      const idxA = allItems.findIndex((i) => makeItemKey(i) === lastAnchorKey);
      const idxB = allItems.findIndex((i) => makeItemKey(i) === key);
      if (idxA !== -1 && idxB !== -1) {
        const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
        const next = new Set(e.ctrlKey || e.metaKey ? selectedKeys : []);
        for (let i = start; i <= end; i += 1) {
          next.add(makeItemKey(allItems[i]));
        }
        setSelectedKeys(next);
        return;
      }
    }

    if (e.ctrlKey || e.metaKey) {
      const next = new Set(selectedKeys);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      setSelectedKeys(next);
      setLastAnchorKey(key);
      return;
    }

    setSelectedKeys(new Set([key]));
    setLastAnchorKey(key);
  };

  const handleToggleSelectCheckbox = (item: ExplorerItem, e: React.MouseEvent | React.TouchEvent) => {
    const key = makeItemKey(item);
    if ('shiftKey' in e && e.shiftKey && lastAnchorKey) {
      const idxA = allItems.findIndex((i) => makeItemKey(i) === lastAnchorKey);
      const idxB = allItems.findIndex((i) => makeItemKey(i) === key);
      if (idxA !== -1 && idxB !== -1) {
        const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
        const next = new Set(selectedKeys);
        for (let i = start; i <= end; i += 1) next.add(makeItemKey(allItems[i]));
        setSelectedKeys(next);
        return;
      }
    }
    const next = new Set(selectedKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelectedKeys(next);
    setLastAnchorKey(key);
  };

  const handleOpenItem = (item: ExplorerItem) => {
    if (section === 'trash') return;
    if (item.itemType === 'folder') {
      navigateTo('my-files', item.id);
    } else {
      const imgs = files.filter((f) => f.mimeType.startsWith('image/'));
      setPreviewPool(imgs);
      setPreviewFile(item);
    }
  };

  // Drag & Drop Sensors & Handlers
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 320, tolerance: 8 } })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const item = event.active.data.current?.item as ExplorerItem | undefined;
    if (!item) return;
    const key = makeItemKey(item);
    const keys = selectedKeys.has(key) && selectedKeys.size > 1 ? new Set(selectedKeys) : new Set([key]);
    setDraggedKeys(keys);
    setActiveDragLabel(keys.size > 1 ? `Items: ${keys.size}` : item.name);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const keysToMove = new Set(draggedKeys);
    setDraggedKeys(new Set());
    setActiveDragLabel(null);

    const overData = event.over?.data.current as { type?: string; folderId?: string | null } | undefined;
    if (!overData || overData.type !== 'folder') return;
    const targetFolderId = overData.folderId ?? null;

    const folderIds: string[] = [];
    const fileIds: string[] = [];

    for (const k of keysToMove) {
      if (k.startsWith('folder:')) {
        const id = k.slice('folder:'.length);
        if (id === targetFolderId || isFolderDescendantInTree(tree, id, targetFolderId)) {
          notify('error', 'Cannot move a folder into itself or its subfolders');
          return;
        }
        folderIds.push(id);
      } else if (k.startsWith('file:')) {
        fileIds.push(k.slice('file:'.length));
      }
    }

    if (folderIds.length === 0 && fileIds.length === 0) return;

    try {
      if (folderIds.length === 1 && fileIds.length === 0) {
        await api.moveFolder(folderIds[0], targetFolderId, 'ask');
      } else if (fileIds.length === 1 && folderIds.length === 0) {
        await api.moveFile(fileIds[0], targetFolderId, 'ask');
      } else {
        await api.bulkMove(folderIds, fileIds, targetFolderId, 'rename');
      }
      setSelectedKeys(new Set());
      triggerReload();
      notify('success', 'Moved successfully');
    } catch (err) {
      if (err instanceof api.ApiError && err.status === 409) {
        const conflictName = (err.details?.conflictName as string) || 'Item';
        const conflictType = (err.details?.existingType as 'folder' | 'file') || 'file';
        setConflictState({
          actionType: 'move',
          itemName: conflictName,
          itemType: conflictType,
          onResolve: async (mode) => {
            if (mode === 'skip') return;
            await api.bulkMove(folderIds, fileIds, targetFolderId, mode);
            setSelectedKeys(new Set());
            triggerReload();
            notify('success', 'Moved successfully');
          },
        });
      } else {
        notify('error', (err as Error).message);
      }
    }
  };

  // Context menu action execution
  const handleContextAction = async (action: ContextMenuAction, item: ExplorerItem) => {
    try {
      switch (action) {
        case 'open':
          handleOpenItem(item);
          break;
        case 'open-split':
          if (item.itemType === 'folder') {
            setSplitFolderId(item.id);
            setSplitPaneOpen(true);
          }
          break;
        case 'download':
          if (item.itemType === 'file') {
            triggerFileDownload(api.getFileDownloadUrl(item.id), item.name);
          } else {
            await api.downloadSelectionZip([item.id], []);
          }
          break;
        case 'copy':
          setPickerState({ mode: 'copy', items: [item] });
          break;
        case 'move':
          setPickerState({ mode: 'move', items: [item] });
          break;
        case 'rename':
          setRenameTarget(item);
          break;
        case 'share':
          setShareItem(item);
          break;
        case 'favorite': {
          const res = await api.toggleFavorite(item.itemType, item.id);
          triggerReload();
          notify('success', res.isFavorite ? 'Added to Favorites' : 'Removed from Favorites');
          break;
        }
        case 'info':
          setInfoItem(item);
          break;
        case 'delete':
          if (item.itemType === 'folder') await api.deleteFolder(item.id);
          else await api.deleteFile(item.id);
          setSelectedKeys((prev) => {
            const next = new Set(prev);
            next.delete(makeItemKey(item));
            return next;
          });
          triggerReload();
          notify('info', `Moved to Trash: ${item.name}`);
          break;
        case 'restore':
          await api.restoreFromTrash(item.id, item.itemType);
          triggerReload();
          notify('success', `Restored: ${item.name}`);
          break;
        case 'delete-forever':
          setConfirmState({
            title: 'Delete permanently?',
            message: `"${item.name}" will be permanently deleted and cannot be recovered.`,
            confirmLabel: 'Delete forever',
            onConfirm: async () => {
              await api.deletePermanently(item.id, item.itemType);
              triggerReload();
              notify('info', 'Permanently deleted');
            },
          });
          break;
      }
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  // Bulk operations
  const handleBulkDownload = async () => {
    const fIds = selectedItems.filter((i) => i.itemType === 'folder').map((i) => i.id);
    const flIds = selectedItems.filter((i) => i.itemType === 'file').map((i) => i.id);
    if (fIds.length === 0 && flIds.length === 1) {
      const single = selectedItems[0] as FileItem;
      triggerFileDownload(api.getFileDownloadUrl(single.id), single.name);
      return;
    }
    try {
      await api.downloadSelectionZip(fIds, flIds);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleBulkDelete = async () => {
    if (section === 'trash') {
      setConfirmState({
        title: 'Delete selected items permanently?',
        message: `Selected items: ${selectedItems.length}. They will be permanently deleted from disk.`,
        confirmLabel: 'Delete forever',
        onConfirm: async () => {
          for (const item of selectedItems) {
            await api.deletePermanently(item.id, item.itemType);
          }
          setSelectedKeys(new Set());
          triggerReload();
          notify('info', 'Selected items permanently deleted');
        },
      });
      return;
    }

    const fIds = selectedItems.filter((i) => i.itemType === 'folder').map((i) => i.id);
    const flIds = selectedItems.filter((i) => i.itemType === 'file').map((i) => i.id);
    try {
      await api.bulkDelete(fIds, flIds);
      setSelectedKeys(new Set());
      triggerReload();
      notify('info', `Moved to Trash: ${selectedItems.length}`);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    if (publicShareToken) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedKeys(new Set(allItems.map(makeItemKey)));
      } else if (e.key === 'Escape') {
        setSelectedKeys(new Set());
        setContextMenu(null);
      } else if (e.key === 'Delete' && selectedItems.length > 0) {
        e.preventDefault();
        handleBulkDelete();
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleForward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (publicShareToken) {
    return (
      <PublicSharePage
        token={publicShareToken}
        onBackToApp={() => {
          window.history.pushState({}, '', '/');
          setPublicShareToken(null);
        }}
      />
    );
  }

  const sectionTitles: Record<SidebarSection, string> = {
    'my-files': 'My Files',
    shared: 'Shared',
    recent: 'Recent',
    favorites: 'Favorites',
    trash: 'Trash',
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="h-screen w-screen overflow-hidden bg-teal-blue-canvas text-slate-100 flex">
        <Sidebar
          activeSection={section}
          currentFolderId={currentFolderId}
          tree={tree}
          trashCount={trashCount}
          desktopCollapsed={desktopSidebarCollapsed}
          isOpenMobile={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onSelectSection={(sec) => navigateTo(sec, sec === 'my-files' ? currentFolderId : null)}
          onSelectFolder={(fId) => navigateTo('my-files', fId)}
        />

        <div className="flex-1 min-w-0 flex flex-col h-full pb-[76px] lg:pb-0">
          <ExplorerToolbar
            section={section}
            sectionTitle={sectionTitles[section]}
            breadcrumbs={breadcrumbs}
            canGoBack={historyIndex > 0}
            canGoForward={historyIndex < history.length - 1}
            searchQuery={searchQuery}
            viewMode={viewMode}
            sortBy={sortBy}
            sortDir={sortDir}
            splitPaneOpen={splitPaneOpen}
            desktopSidebarCollapsed={desktopSidebarCollapsed}
            onToggleDesktopSidebar={toggleDesktopSidebar}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            onBack={handleBack}
            onForward={handleForward}
            onGoRoot={() => navigateTo('my-files', null)}
            onNavigateBreadcrumb={(id) => navigateTo('my-files', id)}
            onSearchChange={setSearchQuery}
            onViewModeChange={setViewMode}
            onSortChange={setSortBy}
            onToggleSortDir={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
            onNewFolder={() => setShowNewFolderModal(true)}
            onUploadClick={openFilePicker}
            hasTrashItems={folders.length + files.length > 0}
            onEmptyTrash={() =>
              setConfirmState({
                title: 'Empty Trash?',
                message: 'All files and folders in Trash will be permanently deleted from the server.',
                confirmLabel: 'Empty Trash',
                onConfirm: async () => {
                  await api.emptyTrash();
                  triggerReload();
                  notify('info', 'Trash emptied');
                },
              })
            }
            onToggleSplitPane={() => setSplitPaneOpen((v) => !v)}
          />

          <BulkActionBar
            selectedCount={selectedItems.length}
            totalCount={allItems.length}
            isTrashMode={section === 'trash'}
            onSelectAll={() => setSelectedKeys(new Set(allItems.map(makeItemKey)))}
            onClearSelection={() => setSelectedKeys(new Set())}
            onCopy={() => setPickerState({ mode: 'copy', items: selectedItems })}
            onMove={() => setPickerState({ mode: 'move', items: selectedItems })}
            onDownload={handleBulkDownload}
            onDelete={handleBulkDelete}
          />

          <div className="flex-1 min-h-0 flex">
            {section === 'shared' && !searchQuery.trim() ? (
              <SharedLinksView
                shares={sharesList}
                loading={loading}
                onCopyLink={async (token) => {
                  const url = `${window.location.origin}/s/${token}`;
                  await navigator.clipboard.writeText(url);
                  notify('success', 'Link copied');
                }}
                onOpenPublicLink={(token) => {
                  window.history.pushState({}, '', `/s/${token}`);
                  setPublicShareToken(token);
                }}
                onRevokeShare={async (shareId) => {
                  await api.revokeShareLink(shareId);
                  triggerReload();
                  notify('info', 'Share link revoked');
                }}
              />
            ) : (
              <ExplorerItemsView
                section={section}
                folders={folders}
                files={files}
                loading={loading}
                error={error}
                viewMode={viewMode}
                selectedKeys={selectedKeys}
                draggedKeys={draggedKeys}
                tree={tree}
                hasMore={hasMore}
                onLoadMore={() => {
                  const nextPage = page + 1;
                  setPage(nextPage);
                  loadView(nextPage, true);
                }}
                onRetry={() => loadView(1, false)}
                onItemClick={handleItemClick}
                onItemDoubleClick={handleOpenItem}
                onItemContextMenu={(item, coords, isMobileSheet) =>
                  setContextMenu({ item, x: coords.x, y: coords.y, isMobileSheet })
                }
                onToggleSelectCheckbox={handleToggleSelectCheckbox}
                onExternalFilesDrop={(dropped, targetFldId) =>
                  enqueueUploads(dropped, targetFldId)
                }
                onCreateFolderClick={() => setShowNewFolderModal(true)}
                onUploadClick={openFilePicker}
              />
            )}

            {splitPaneOpen && (
              <SecondaryPane
                initialFolderId={splitFolderId}
                refreshSignal={refreshSignal}
                onClose={() => setSplitPaneOpen(false)}
                onPreviewFile={(fl, imgs) => {
                  setPreviewPool(imgs);
                  setPreviewFile(fl);
                }}
              />
            )}
          </div>
        </div>

        <MobileBottomNav
          activeSection={section}
          onSelectSection={(sec) => {
            setSearchQuery('');
            navigateTo(sec, sec === 'my-files' ? currentFolderId : null);
          }}
        />
      </div>

      {/* Off-screen multi-file picker compatible with Android WebView & mobile browsers */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        className="fixed -top-[9999px] left-0 w-px h-px opacity-0 pointer-events-none"
        onClick={(e) => {
          try {
            e.currentTarget.value = '';
          } catch {
            // Ignore
          }
        }}
        onChange={(e) => {
          const inputEl = e.currentTarget;
          const selected = inputEl.files ? Array.from(inputEl.files) : [];
          if (selected.length === 0) return;
          void enqueueUploads(selected).finally(() => {
            try {
              inputEl.value = '';
            } catch {
              // Ignore
            }
          });
        }}
      />

      {/* Drag Overlay */}
      <DragOverlay>
        {activeDragLabel && (
          <div className="px-4 py-2.5 rounded-xl btn-teal-blue text-white text-xs font-medium shadow-2xl border border-cyan-300/50">
            {activeDragLabel}
          </div>
        )}
      </DragOverlay>

      {/* Context Menu */}
      <ContextMenu
        menu={contextMenu}
        isTrashMode={section === 'trash'}
        onClose={() => setContextMenu(null)}
        onAction={handleContextAction}
      />

      {/* Preview Modal */}
      <FilePreviewModal
        file={previewFile}
        imageFiles={previewPool}
        onClose={() => setPreviewFile(null)}
        onSelectFile={setPreviewFile}
      />

      {/* Share Dialog */}
      <ShareDialog
        item={shareItem}
        onClose={() => setShareItem(null)}
        onNotify={notify}
        onShareChanged={triggerReload}
      />

      {/* File Info Modal */}
      <FileInfoModal
        item={infoItem}
        breadcrumbs={breadcrumbs}
        onClose={() => setInfoItem(null)}
      />

      {/* New Folder Modal */}
      <TextPromptModal
        isOpen={showNewFolderModal}
        title="New Folder"
        label="Folder name"
        initialValue=""
        submitLabel="Create"
        onClose={() => setShowNewFolderModal(false)}
        onSubmit={async (name) => {
          const destParent = section === 'my-files' ? currentFolderId : null;
          try {
            await api.createFolder(name, destParent, 'ask');
            triggerReload();
            notify('success', `Folder "${name}" created`);
          } catch (err) {
            if (err instanceof api.ApiError && err.status === 409) {
              setConflictState({
                actionType: 'create-folder',
                itemName: name,
                itemType: 'folder',
                onResolve: async (mode) => {
                  if (mode === 'skip') return;
                  await api.createFolder(name, destParent, mode);
                  triggerReload();
                  notify('success', 'Folder created');
                },
              });
            } else {
              notify('error', (err as Error).message);
            }
          }
        }}
      />

      {/* Rename Modal */}
      <TextPromptModal
        isOpen={Boolean(renameTarget)}
        title="Rename"
        label="New name"
        initialValue={renameTarget?.name || ''}
        submitLabel="Save"
        onClose={() => setRenameTarget(null)}
        onSubmit={async (newName) => {
          if (!renameTarget) return;
          try {
            if (renameTarget.itemType === 'folder') {
              await api.renameFolder(renameTarget.id, newName);
            } else {
              await api.renameFile(renameTarget.id, newName);
            }
            triggerReload();
            notify('success', 'Renamed');
          } catch (err) {
            notify('error', (err as Error).message);
          }
        }}
      />

      {/* Folder Picker for Move / Copy */}
      <FolderPickerModal
        isOpen={Boolean(pickerState)}
        mode={pickerState?.mode || 'move'}
        title={
          pickerState?.mode === 'copy'
            ? `Copy (${pickerState.items.length})`
            : `Move (${pickerState?.items.length || 0})`
        }
        tree={tree}
        excludedFolderIds={(pickerState?.items || [])
          .filter((i) => i.itemType === 'folder')
          .map((i) => i.id)}
        onClose={() => setPickerState(null)}
        onConfirm={async (targetParentId) => {
          if (!pickerState) return;
          const folderIds = pickerState.items
            .filter((i) => i.itemType === 'folder')
            .map((i) => i.id);
          const fileIds = pickerState.items
            .filter((i) => i.itemType === 'file')
            .map((i) => i.id);
          try {
            if (pickerState.mode === 'move') {
              await api.bulkMove(folderIds, fileIds, targetParentId, 'rename');
              notify('success', 'Moved successfully');
            } else {
              await api.bulkCopy(folderIds, fileIds, targetParentId, 'rename');
              notify('success', 'Copied successfully');
            }
            setSelectedKeys(new Set());
            triggerReload();
          } catch (err) {
            notify('error', (err as Error).message);
          }
        }}
      />

      {/* Conflict Resolution Modal */}
      <ConflictModal
        conflict={conflictState}
        onClose={() => setConflictState(null)}
      />

      {/* Dangerous Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        onClose={() => setConfirmState(null)}
        onConfirm={async () => {
          if (confirmState) await confirmState.onConfirm();
        }}
      />

      {/* Upload Progress Tray */}
      <UploadTray
        tasks={uploadTasks}
        onClearFinished={() =>
          setUploadTasks((prev) =>
            prev.filter((t) => t.status === 'uploading' || t.status === 'queued')
          )
        }
      />

      {/* Toast Notifications */}
      <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 pointer-events-none max-w-[min(360px,calc(100vw-2rem))]">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto px-3.5 py-2.5 rounded-xl border shadow-xl text-xs font-medium flex items-center gap-2.5 backdrop-blur-md ${
              toast.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                : toast.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
                : 'bg-[#1C2128]/95 border-white/15 text-slate-100'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            {toast.type === 'error' && <XCircle className="w-4 h-4 text-rose-400 shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-blue-400 shrink-0" />}
            <span>{toast.text}</span>
          </div>
        ))}
      </div>
    </DndContext>
  );
}
