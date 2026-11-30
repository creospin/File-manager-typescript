import { CheckSquare, Copy, Download, FolderInput, Trash2, X } from 'lucide-react';

interface BulkActionBarProps {
  selectedCount: number;
  totalCount: number;
  isTrashMode: boolean;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onCopy: () => void;
  onMove: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

export function BulkActionBar({
  selectedCount,
  totalCount,
  isTrashMode,
  onSelectAll,
  onClearSelection,
  onCopy,
  onMove,
  onDownload,
  onDelete,
}: BulkActionBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div className="px-3 sm:px-4 py-2.5 lg:py-2 bg-gradient-to-r from-teal-950/85 via-cyan-950/80 to-blue-950/85 border-b border-cyan-400/30 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
      <div className="flex items-center gap-3">
        <span className="text-sm lg:text-xs font-semibold text-cyan-200 font-mono tabular-nums">
          Выбрано: {selectedCount}
        </span>
        {selectedCount < totalCount && (
          <button
            type="button"
            onClick={onSelectAll}
            className="min-h-[44px] lg:min-h-[30px] px-2.5 lg:px-2 rounded-lg text-sm lg:text-xs text-cyan-200 bg-gradient-to-br from-[#090F15] to-[#11222E] hover:from-[#0F1821] hover:to-[#162E3D] border border-cyan-400/20 flex items-center gap-1.5 whitespace-nowrap transition-all"
          >
            <CheckSquare className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            <span>Выбрать все</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 lg:gap-1.5">
        {!isTrashMode && (
          <>
            <button
              type="button"
              onClick={onCopy}
              className="min-h-[50px] lg:min-h-[36px] px-4 lg:px-3 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:via-[#152531] hover:to-[#183846] border border-cyan-400/25 text-sm lg:text-xs font-medium text-slate-100 flex items-center gap-2 lg:gap-1.5 whitespace-nowrap transition-all"
            >
              <Copy className="w-5 h-5 lg:w-3.5 lg:h-3.5 text-cyan-300" />
              <span>Копировать</span>
            </button>
            <button
              type="button"
              onClick={onMove}
              className="min-h-[50px] lg:min-h-[36px] px-4 lg:px-3 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:via-[#152531] hover:to-[#183846] border border-cyan-400/25 text-sm lg:text-xs font-medium text-slate-100 flex items-center gap-2 lg:gap-1.5 whitespace-nowrap transition-all"
            >
              <FolderInput className="w-5 h-5 lg:w-3.5 lg:h-3.5 text-cyan-300" />
              <span>Переместить</span>
            </button>
            <button
              type="button"
              onClick={onDownload}
              className="min-h-[50px] lg:min-h-[36px] px-4 lg:px-3 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:via-[#152531] hover:to-[#183846] border border-cyan-400/25 text-sm lg:text-xs font-medium text-slate-100 flex items-center gap-2 lg:gap-1.5 whitespace-nowrap transition-all"
            >
              <Download className="w-5 h-5 lg:w-3.5 lg:h-3.5 text-cyan-300" />
              <span>Скачать</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onDelete}
          className="min-h-[50px] lg:min-h-[36px] px-4 lg:px-3 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#14161A] via-[#261B1E] to-[#5C1D24]/90 hover:from-[#1B1E23] hover:via-[#332126] hover:to-[#74242D] border border-rose-400/30 text-sm lg:text-xs font-medium text-rose-100 flex items-center gap-2 lg:gap-1.5 transition-all whitespace-nowrap"
        >
          <Trash2 className="w-5 h-5 lg:w-3.5 lg:h-3.5 text-rose-300" />
          <span>{isTrashMode ? 'Удалить навсегда' : 'Удалить'}</span>
        </button>

        <button
          type="button"
          onClick={onClearSelection}
          className="min-w-[50px] min-h-[50px] lg:min-w-[36px] lg:min-h-[36px] rounded-xl lg:rounded-lg bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101923] hover:to-[#172B38] border border-cyan-400/15 text-slate-200 flex items-center justify-center transition-all"
          title="Снять выделение"
          aria-label="Снять выделение"
        >
          <X className="w-5 h-5 lg:w-4 lg:h-4" />
        </button>
      </div>
    </div>
  );
}
