import {
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FolderInput,
  Info,
  Pencil,
  RotateCcw,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ContextMenuState, ExplorerItem } from '../../types/explorer';

export type ContextMenuAction =
  | 'open'
  | 'open-split'
  | 'download'
  | 'copy'
  | 'move'
  | 'rename'
  | 'share'
  | 'favorite'
  | 'info'
  | 'delete'
  | 'restore'
  | 'delete-forever';

interface ContextMenuProps {
  menu: ContextMenuState | null;
  isTrashMode: boolean;
  onClose: () => void;
  onAction: (action: ContextMenuAction, item: ExplorerItem) => void;
}

export function ContextMenu({ menu, isTrashMode, onClose, onAction }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!menu || menu.isMobileSheet || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 12;
    const left = Math.min(menu.x, window.innerWidth - rect.width - pad);
    const top = Math.min(menu.y, window.innerHeight - rect.height - pad);
    setCoords({
      left: Math.max(pad, left),
      top: Math.max(pad, top),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('touchstart', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('touchstart', onPointerDown);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const { item } = menu;
  const isFolder = item.itemType === 'folder';

  const actions: Array<{
    id: ContextMenuAction;
    label: string;
    icon: typeof ExternalLink;
    danger?: boolean;
    dividerBefore?: boolean;
  }> = isTrashMode
    ? [
        { id: 'restore', label: 'Восстановить', icon: RotateCcw },
        { id: 'delete-forever', label: 'Удалить навсегда', icon: Trash2, danger: true, dividerBefore: true },
      ]
    : isFolder
    ? [
        { id: 'open', label: 'Открыть', icon: ExternalLink },
        { id: 'open-split', label: 'Открыть в новой области', icon: Columns2 },
        { id: 'copy', label: 'Копировать', icon: Copy, dividerBefore: true },
        { id: 'move', label: 'Переместить', icon: FolderInput },
        { id: 'rename', label: 'Переименовать', icon: Pencil },
        { id: 'share', label: 'Поделиться', icon: Share2, dividerBefore: true },
        {
          id: 'favorite',
          label: item.isFavorite ? 'Убрать из избранного' : 'В избранное',
          icon: Star,
        },
        { id: 'delete', label: 'Удалить в корзину', icon: Trash2, danger: true, dividerBefore: true },
      ]
    : [
        { id: 'open', label: 'Открыть / Предпросмотр', icon: ExternalLink },
        { id: 'download', label: 'Скачать', icon: Download },
        { id: 'copy', label: 'Копировать', icon: Copy, dividerBefore: true },
        { id: 'move', label: 'Переместить', icon: FolderInput },
        { id: 'rename', label: 'Переименовать', icon: Pencil },
        { id: 'share', label: 'Поделиться', icon: Share2, dividerBefore: true },
        {
          id: 'favorite',
          label: item.isFavorite ? 'Убрать из избранного' : 'В избранное',
          icon: Star,
        },
        { id: 'info', label: 'Информация', icon: Info },
        { id: 'delete', label: 'Удалить в корзину', icon: Trash2, danger: true, dividerBefore: true },
      ];

  const renderRows = (isMobile: boolean) =>
    actions.map((act) => {
      const Icon = act.icon;
      return (
        <div key={act.id}>
          {act.dividerBefore && <div className="my-1.5 border-t border-cyan-400/10" />}
          <button
            type="button"
            onClick={() => {
              onAction(act.id, item);
              onClose();
            }}
            className={`w-full flex items-center gap-3.5 lg:gap-3 px-4 lg:px-3 text-left rounded-xl lg:rounded-lg transition-all ${
              isMobile ? 'min-h-[56px] text-base' : 'py-2 text-xs'
            } ${
              act.danger
                ? 'text-rose-400 hover:bg-gradient-to-r hover:from-[#1D1518] hover:to-[#4B1A20]/80'
                : 'text-slate-100 hover:bg-gradient-to-r hover:from-[#0C1821] hover:to-[#132E3C]'
            }`}
          >
            <Icon className={`${isMobile ? 'w-5 h-5' : 'w-4 h-4'} shrink-0 opacity-90`} />
            <span className="truncate">{act.label}</span>
          </button>
        </div>
      );
    });

  if (menu.isMobileSheet) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-xs">
        <div
          ref={menuRef}
          className="w-full max-w-lg bg-teal-blue-surface border-t border-cyan-400/20 rounded-t-3xl p-4 pb-safe shadow-2xl"
        >
          <div className="w-12 h-1.5 bg-cyan-400/30 rounded-full mx-auto mb-3.5" />
          <div className="px-3 pb-2.5 mb-1.5 border-b border-cyan-400/12">
            <p className="text-base font-semibold text-slate-100 truncate">{item.name}</p>
          </div>
          <div className="max-h-[65vh] overflow-y-auto space-y-1">{renderRows(true)}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={menuRef}
      style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
      className="fixed z-50 w-60 bg-teal-blue-surface border border-cyan-400/20 rounded-xl p-1.5 shadow-2xl"
    >
      {renderRows(false)}
    </div>
  );
}
