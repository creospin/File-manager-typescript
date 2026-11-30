import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  Check,
  FolderOpen,
  Link2,
  MoreVertical,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { useLongPress } from '../../hooks/useLongPress';
import type {
  ExplorerItem,
  FileItem,
  FolderTreeNode,
  SidebarSection,
  ViewMode,
} from '../../types/explorer';
import {
  formatBytes,
  formatShortDate,
  getHumanTypeLabel,
  isFolderDescendantInTree,
} from '../../utils/formatters';
import { FileIcon } from './FileIcon';

interface ExplorerItemsViewProps {
  section: SidebarSection;
  folders: ExplorerItem[];
  files: ExplorerItem[];
  loading: boolean;
  error: string | null;
  viewMode: ViewMode;
  selectedKeys: Set<string>;
  draggedKeys: Set<string>;
  tree: FolderTreeNode[];
  hasMore: boolean;
  shareToken?: string;
  readOnly?: boolean;
  onLoadMore?: () => void;
  onRetry: () => void;
  onItemClick: (item: ExplorerItem, e: React.MouseEvent) => void;
  onItemDoubleClick: (item: ExplorerItem) => void;
  onItemContextMenu: (item: ExplorerItem, coords: { x: number; y: number }, isMobileSheet: boolean) => void;
  onToggleSelectCheckbox: (item: ExplorerItem, e: React.MouseEvent | React.TouchEvent) => void;
  onExternalFilesDrop: (files: File[], targetFolderId?: string | null) => void;
  onCreateFolderClick?: () => void;
  onUploadClick?: () => void;
}

export function makeItemKey(item: ExplorerItem): string {
  return `${item.itemType}:${item.id}`;
}

interface ItemRowCardProps {
  item: ExplorerItem;
  viewMode: ViewMode;
  isSelected: boolean;
  isAnySelected: boolean;
  isInvalidDropTarget: boolean;
  isTrashMode: boolean;
  shareToken?: string;
  readOnly?: boolean;
  onItemClick: (item: ExplorerItem, e: React.MouseEvent) => void;
  onItemDoubleClick: (item: ExplorerItem) => void;
  onItemContextMenu: (item: ExplorerItem, coords: { x: number; y: number }, isMobileSheet: boolean) => void;
  onToggleSelectCheckbox: (item: ExplorerItem, e: React.MouseEvent | React.TouchEvent) => void;
  onExternalDropOnFolder: (files: File[], folderId: string) => void;
}

function DraggableExplorerItem({
  item,
  viewMode,
  isSelected,
  isAnySelected,
  isInvalidDropTarget,
  isTrashMode,
  shareToken,
  readOnly,
  onItemClick,
  onItemDoubleClick,
  onItemContextMenu,
  onToggleSelectCheckbox,
  onExternalDropOnFolder,
}: ItemRowCardProps) {
  const key = makeItemKey(item);
  const isFolder = item.itemType === 'folder';
  const [extDragOver, setExtDragOver] = useState(false);

  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    transform,
    isDragging,
  } = useDraggable({
    id: `item:${key}`,
    data: { item },
    disabled: isTrashMode || readOnly,
  });

  const { isOver, setNodeRef: setDropRef } = useDroppable({
    id: `folder-target:${item.id}`,
    data: { type: 'folder', folderId: item.id },
    disabled: !isFolder || isTrashMode || readOnly || isInvalidDropTarget,
  });

  const setCombinedRef = (el: HTMLElement | null) => {
    setDragRef(el);
    if (isFolder) setDropRef(el);
  };

  const { touchHandlers, consumeLongPressFlag } = useLongPress({
    onLongPress: (coords) => {
      onItemContextMenu(item, coords, true);
    },
  });

  const handleClick = (e: React.MouseEvent) => {
    if (consumeLongPressFlag()) return;
    const isTouchPointer = window.matchMedia('(pointer: coarse)').matches;
    if (isTouchPointer && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      if (isAnySelected) {
        onToggleSelectCheckbox(item, e);
      } else {
        onItemDoubleClick(item);
      }
      return;
    }
    onItemClick(item, e);
  };

  const handleDragOverExternal = (e: React.DragEvent) => {
    if (!isFolder || isTrashMode || readOnly) return;
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      e.stopPropagation();
      setExtDragOver(true);
    }
  };

  const handleDropExternal = (e: React.DragEvent) => {
    if (!isFolder || isTrashMode || readOnly) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      setExtDragOver(false);
      onExternalDropOnFolder(Array.from(e.dataTransfer.files), item.id);
    }
  };

  const style = transform
    ? {
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.45 : 1,
      }
    : undefined;

  const isHighlightedDrop = (isOver && !isInvalidDropTarget) || extDragOver;

  if (viewMode === 'grid') {
    return (
      <div
        ref={setCombinedRef}
        style={style}
        {...listeners}
        {...attributes}
        {...touchHandlers}
        onClick={handleClick}
        onDoubleClick={() => onItemDoubleClick(item)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onItemContextMenu(item, { x: e.clientX, y: e.clientY }, false);
        }}
        onDragOver={handleDragOverExternal}
        onDragLeave={() => setExtDragOver(false)}
        onDrop={handleDropExternal}
        className={`group relative rounded-2xl lg:rounded-xl border p-3.5 lg:p-3 transition-colors select-none-touch cursor-pointer flex flex-col gap-2.5 ${
          isHighlightedDrop
            ? 'bg-gradient-to-br from-teal-500/25 to-blue-500/20 border-cyan-400 ring-1 ring-cyan-400'
            : isSelected
            ? 'bg-gradient-to-br from-teal-500/20 to-blue-500/15 border-cyan-400/60'
            : isFolder
            ? 'bg-gradient-to-br from-[#0E1922]/95 via-[#13222D]/95 to-[#172B38]/90 border-cyan-400/15 hover:border-cyan-400/35 hover:from-[#12202B] hover:to-[#1B3342]'
            : 'bg-gradient-to-br from-[#0B141C]/95 via-[#0F1C26]/95 to-[#122431]/90 border-white/[0.08] hover:border-cyan-400/30 hover:from-[#0E1A24] hover:to-[#162C3B]'
        }`}
      >
        {/* Top bar with 150% larger checkbox & menu button on phone/tablet */}
        <div className="flex items-center justify-between gap-1">
          {!readOnly ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelectCheckbox(item, e);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`w-9 h-9 lg:w-6 lg:h-6 rounded-xl lg:rounded-md border flex items-center justify-center transition-all ${
                isSelected
                  ? 'bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] border-cyan-400 text-cyan-200 opacity-100'
                  : 'border-cyan-400/25 bg-gradient-to-br from-[#080B0F]/70 to-[#101C26]/70 text-transparent opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100'
              }`}
              aria-label={`Выбрать ${item.name}`}
            >
              <Check className="w-5 h-5 lg:w-3.5 lg:h-3.5" />
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1.5">
            {item.isFavorite && <Star className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-amber-400 fill-amber-400" />}
            {item.isShared && <Link2 className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-cyan-400" />}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const rect = e.currentTarget.getBoundingClientRect();
                onItemContextMenu(
                  item,
                  { x: rect.right, y: rect.bottom },
                  window.innerWidth < 1024
                );
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="min-w-[44px] min-h-[44px] lg:min-w-[28px] lg:min-h-[28px] rounded-xl lg:rounded-md flex items-center justify-center text-slate-300 hover:text-white bg-gradient-to-br from-[#080C11]/60 to-[#101D28]/60 hover:from-[#0E161E] hover:to-[#172B3A] border border-transparent hover:border-cyan-400/20 transition-all"
              aria-label={`Действия для ${item.name}`}
            >
              <MoreVertical className="w-5 h-5 lg:w-4 lg:h-4" />
            </button>
          </div>
        </div>

        {/* Icon / Thumbnail Preview */}
        <div className="h-24 w-full rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080F16] via-[#0E1B26] to-[#132936]/90 border border-cyan-400/15 flex items-center justify-center overflow-hidden">
          <FileIcon item={item} size="lg" showThumbnail shareToken={shareToken} />
        </div>

        {/* Name & subtle metadata */}
        <div className="min-w-0">
          <p className="text-sm lg:text-xs font-medium text-slate-100 truncate" title={item.name}>
            {item.name}
          </p>
          <p className="text-xs lg:text-[11px] text-slate-400 mt-0.5 truncate font-mono tabular-nums">
            {isFolder ? 'Папка' : formatBytes((item as FileItem).size)}
          </p>
        </div>
      </div>
    );
  }

  // LIST VIEW
  return (
    <div
      ref={setCombinedRef}
      style={style}
      {...listeners}
      {...attributes}
      {...touchHandlers}
      onClick={handleClick}
      onDoubleClick={() => onItemDoubleClick(item)}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onItemContextMenu(item, { x: e.clientX, y: e.clientY }, false);
      }}
      onDragOver={handleDragOverExternal}
      onDragLeave={() => setExtDragOver(false)}
      onDrop={handleDropExternal}
      className={`group grid grid-cols-[auto_minmax(0,1fr)_auto] md:grid-cols-[auto_minmax(0,1fr)_140px_100px_130px_56px] lg:grid-cols-[auto_minmax(0,1fr)_140px_100px_130px_44px] items-center gap-3 px-3 sm:px-4 min-h-[68px] lg:min-h-[42px] border-b border-cyan-400/10 select-none-touch cursor-pointer transition-colors ${
        isHighlightedDrop
          ? 'bg-gradient-to-r from-teal-500/20 to-blue-500/20 ring-1 ring-inset ring-cyan-400'
          : isSelected
          ? 'bg-gradient-to-r from-teal-500/18 to-blue-500/14'
          : 'hover:bg-white/[0.04]'
      }`}
    >
      {/* Checkbox (150% larger on phone & tablet) */}
      {!readOnly ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelectCheckbox(item, e);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className={`w-9 h-9 lg:w-5 lg:h-5 rounded-xl lg:rounded border flex items-center justify-center transition-all shrink-0 ${
            isSelected
              ? 'bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] border-cyan-400 text-cyan-200'
              : 'bg-gradient-to-br from-[#080B0F]/60 to-[#101C26]/60 border-cyan-400/25 text-transparent group-hover:border-cyan-400/50'
          }`}
          aria-label={`Выбрать ${item.name}`}
        >
          <Check className="w-5 h-5 lg:w-3.5 lg:h-3.5" />
        </button>
      ) : (
        <span className="w-2" />
      )}

      {/* Name + Icon + Badges */}
      <div className="flex items-center gap-3.5 lg:gap-3 min-w-0">
        <div className="w-10 h-10 lg:w-7 lg:h-7 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#0A1219] via-[#101E29] to-[#152B39] border border-cyan-400/20 flex items-center justify-center shrink-0 overflow-hidden">
          <FileIcon item={item} size={window.innerWidth < 1024 ? 'md' : 'sm'} showThumbnail={false} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`text-base lg:text-sm truncate ${
                isFolder ? 'font-medium text-slate-100' : 'text-slate-200'
              }`}
            >
              {item.name}
            </span>
            {item.isFavorite && <Star className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-amber-400 fill-amber-400 shrink-0" />}
            {item.isShared && <Link2 className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-cyan-400 shrink-0" />}
          </div>
          <p className="md:hidden text-xs text-slate-400 truncate mt-0.5">
            {getHumanTypeLabel(item)}
            {!isFolder && (
              <>
                {' · '}
                <span className="font-mono tabular-nums">{formatBytes((item as FileItem).size)}</span>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Type */}
      <span className="hidden md:block text-sm lg:text-xs text-slate-400 truncate">
        {getHumanTypeLabel(item)}
      </span>

      {/* Size */}
      <span className="hidden md:block text-sm lg:text-xs text-slate-300 font-mono tabular-nums text-right">
        {isFolder ? '—' : formatBytes((item as FileItem).size)}
      </span>

      {/* Updated Date */}
      <span className="hidden md:block text-sm lg:text-xs text-slate-400 font-mono tabular-nums text-right">
        {formatShortDate(item.updatedAt)}
      </span>

      {/* Row Action button (150% larger on phone & tablet) */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            onItemContextMenu(
              item,
              { x: rect.right, y: rect.bottom },
              window.innerWidth < 1024
            );
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="min-w-[52px] min-h-[52px] lg:min-w-[32px] lg:min-h-[32px] rounded-xl lg:rounded-lg flex items-center justify-center text-slate-300 hover:text-white bg-gradient-to-br from-[#080C11]/50 to-[#101D28]/50 hover:from-[#0E161E] hover:to-[#172B3A] border border-transparent hover:border-cyan-400/20 transition-all"
          aria-label={`Меню для ${item.name}`}
        >
          <MoreVertical className="w-6 h-6 lg:w-4 lg:h-4" />
        </button>
      </div>
    </div>
  );
}

export function ExplorerItemsView({
  section,
  folders,
  files,
  loading,
  error,
  viewMode,
  selectedKeys,
  draggedKeys,
  tree,
  hasMore,
  shareToken,
  readOnly,
  onLoadMore,
  onRetry,
  onItemClick,
  onItemDoubleClick,
  onItemContextMenu,
  onToggleSelectCheckbox,
  onExternalFilesDrop,
  onCreateFolderClick,
  onUploadClick,
}: ExplorerItemsViewProps) {
  const [externalOverlay, setExternalOverlay] = useState(false);
  const allItems: ExplorerItem[] = [...folders, ...files];
  const isTrashMode = section === 'trash';
  const isAnySelected = selectedKeys.size > 0;

  const isInvalidDropFolder = (folderId: string): boolean => {
    for (const key of draggedKeys) {
      if (key.startsWith('folder:')) {
        const srcFolderId = key.slice('folder:'.length);
        if (srcFolderId === folderId || isFolderDescendantInTree(tree, srcFolderId, folderId)) {
          return true;
        }
      }
    }
    return false;
  };

  const handleContainerDragOver = (e: React.DragEvent) => {
    if (isTrashMode || readOnly) return;
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      setExternalOverlay(true);
    }
  };

  const handleContainerDrop = (e: React.DragEvent) => {
    if (isTrashMode || readOnly) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      setExternalOverlay(false);
      onExternalFilesDrop(Array.from(e.dataTransfer.files), undefined);
    } else {
      setExternalOverlay(false);
    }
  };

  if (loading && allItems.length === 0) {
    return (
      <div className="p-4 space-y-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-14 lg:h-11 rounded-xl lg:rounded-lg bg-cyan-500/[0.05] animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <p className="text-sm text-rose-400 mb-4">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[52px] lg:min-h-[40px] px-6 lg:px-4 py-2 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:to-[#183846] border border-cyan-400/25 text-sm lg:text-xs font-medium text-slate-100 transition-all"
        >
          Повторить
        </button>
      </div>
    );
  }

  return (
    <div
      className="flex-1 relative overflow-y-auto"
      onDragOver={handleContainerDragOver}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setExternalOverlay(false);
        }
      }}
      onDrop={handleContainerDrop}
    >
      {externalOverlay && (
        <div className="absolute inset-3 z-30 rounded-2xl border-2 border-dashed border-cyan-400 bg-gradient-to-br from-teal-500/15 to-blue-500/15 backdrop-blur-xs flex flex-col items-center justify-center gap-2 pointer-events-none">
          <UploadCloud className="w-10 h-10 text-cyan-300" />
          <p className="text-sm font-medium text-cyan-100">Отпустите файлы для загрузки в текущую папку</p>
        </div>
      )}

      {allItems.length === 0 ? (
        <div className="h-full min-h-[280px] flex flex-col items-center justify-center p-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500/15 to-blue-500/15 border border-cyan-400/20 flex items-center justify-center mb-4">
            {isTrashMode ? (
              <Trash2 className="w-8 h-8 text-slate-400" />
            ) : (
              <FolderOpen className="w-8 h-8 text-cyan-300/70" />
            )}
          </div>
          <h3 className="text-base lg:text-sm font-semibold text-slate-200">
            {isTrashMode
              ? 'Корзина пуста'
              : section === 'favorites'
              ? 'В избранном пока пусто'
              : section === 'recent'
              ? 'Недавних файлов пока нет'
              : 'Эта папка пуста'}
          </h3>
          <p className="text-sm lg:text-xs text-slate-400 mt-1.5 max-w-xs">
            {isTrashMode
              ? 'Удалённые файлы и папки можно будет восстановить отсюда.'
              : readOnly
              ? 'В этом каталоге пока нет опубликованных объектов.'
              : 'Перетащите файлы с компьютера или воспользуйтесь кнопками ниже.'}
          </p>
          {!isTrashMode && !readOnly && section === 'my-files' && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {onCreateFolderClick && (
                <button
                  type="button"
                  onClick={onCreateFolderClick}
                  className="min-h-[54px] lg:min-h-[40px] px-6 lg:px-4 py-2.5 lg:py-2 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#090B0E] via-[#1E2126] to-[#4A3B14]/90 hover:from-[#101318] hover:via-[#272B32] hover:to-[#5E4B19] border border-amber-400/30 text-sm lg:text-xs font-medium text-amber-100 transition-all"
                >
                  Создать папку
                </button>
              )}
              {onUploadClick && (
                <button
                  type="button"
                  onClick={onUploadClick}
                  className="min-h-[54px] lg:min-h-[40px] px-6 lg:px-4 py-2.5 lg:py-2 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#0F1B24] to-[#13313B] hover:from-[#0E1319] hover:via-[#142430] hover:to-[#183F4B] border border-cyan-400/30 text-sm lg:text-xs font-medium text-cyan-100 shadow-lg shadow-cyan-950/40 transition-all"
                >
                  Загрузить файлы
                </button>
              )}
            </div>
          )}
        </div>
      ) : viewMode === 'list' ? (
        <div>
          <div className="hidden md:grid grid-cols-[auto_minmax(0,1fr)_140px_100px_130px_56px] lg:grid-cols-[auto_minmax(0,1fr)_140px_100px_130px_44px] items-center gap-3 px-4 h-10 lg:h-9 border-b border-cyan-400/12 bg-[#0D1821]/80 text-xs lg:text-[11px] font-medium text-slate-400 sticky top-0 z-10 backdrop-blur-xs">
            <span className="w-9 lg:w-5" />
            <span>Имя</span>
            <span>Тип</span>
            <span className="text-right">Размер</span>
            <span className="text-right">Изменён</span>
            <span />
          </div>
          <div>
            {allItems.map((item) => (
              <DraggableExplorerItem
                key={makeItemKey(item)}
                item={item}
                viewMode="list"
                isSelected={selectedKeys.has(makeItemKey(item))}
                isAnySelected={isAnySelected}
                isInvalidDropTarget={
                  item.itemType === 'folder' ? isInvalidDropFolder(item.id) : false
                }
                isTrashMode={isTrashMode}
                shareToken={shareToken}
                readOnly={readOnly}
                onItemClick={onItemClick}
                onItemDoubleClick={onItemDoubleClick}
                onItemContextMenu={onItemContextMenu}
                onToggleSelectCheckbox={onToggleSelectCheckbox}
                onExternalDropOnFolder={onExternalFilesDrop}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
          {allItems.map((item) => (
            <DraggableExplorerItem
              key={makeItemKey(item)}
              item={item}
              viewMode="grid"
              isSelected={selectedKeys.has(makeItemKey(item))}
              isAnySelected={isAnySelected}
              isInvalidDropTarget={
                item.itemType === 'folder' ? isInvalidDropFolder(item.id) : false
              }
              isTrashMode={isTrashMode}
              shareToken={shareToken}
              readOnly={readOnly}
              onItemClick={onItemClick}
              onItemDoubleClick={onItemDoubleClick}
              onItemContextMenu={onItemContextMenu}
              onToggleSelectCheckbox={onToggleSelectCheckbox}
              onExternalDropOnFolder={onExternalFilesDrop}
            />
          ))}
        </div>
      )}

      {hasMore && onLoadMore && (
        <div className="p-4 flex justify-center">
          <button
            type="button"
            onClick={onLoadMore}
            className="min-h-[52px] lg:min-h-[40px] px-6 lg:px-5 py-2.5 lg:py-2 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:to-[#183846] border border-cyan-400/20 text-sm lg:text-xs font-medium text-slate-200 transition-all"
          >
            Показать ещё
          </button>
        </div>
      )}
    </div>
  );
}
