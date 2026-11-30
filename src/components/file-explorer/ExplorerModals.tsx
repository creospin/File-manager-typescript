import { AlertTriangle, ChevronRight, Folder, HardDrive, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  BreadcrumbItem,
  ConflictMode,
  ConflictState,
  ExplorerItem,
  FileItem,
  FolderTreeNode,
} from '../../types/explorer';
import { formatBytes, formatDateTime, getHumanTypeLabel, isFolderDescendantInTree } from '../../utils/formatters';

interface TextPromptModalProps {
  isOpen: boolean;
  title: string;
  label: string;
  initialValue: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (value: string) => Promise<void>;
}

export function TextPromptModal({
  isOpen,
  title,
  label,
  initialValue,
  submitLabel,
  onClose,
  onSubmit,
}: TextPromptModalProps) {
  const [value, setValue] = useState(initialValue);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) setValue(initialValue);
  }, [isOpen, initialValue]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(value.trim());
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-teal-blue-surface border border-cyan-400/20 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-cyan-400/12 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[46px] min-h-[46px] lg:min-w-[36px] lg:min-h-[36px] rounded-xl lg:rounded-lg text-slate-400 hover:text-white bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 flex items-center justify-center transition-all"
          >
            <X className="w-5 h-5 lg:w-4 lg:h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-sm lg:text-xs font-medium text-slate-300 mb-1.5">{label}</label>
            <input
              type="text"
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-full min-h-[50px] lg:min-h-[42px] px-3.5 rounded-xl lg:rounded-lg bg-[#091118] border border-cyan-400/20 text-base lg:text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[52px] lg:min-h-[40px] px-5 lg:px-4 py-2 rounded-xl lg:rounded-lg text-sm lg:text-xs font-medium text-slate-300 bg-gradient-to-br from-[#090E14] to-[#121E28] hover:from-[#101822] hover:to-[#192937] border border-cyan-400/15 transition-all"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={!value.trim() || submitting}
              className="min-h-[52px] lg:min-h-[40px] px-5 lg:px-4 py-2 rounded-xl lg:rounded-lg text-sm lg:text-xs font-medium text-cyan-50 bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 disabled:opacity-50 transition-all"
            >
              {submitting ? 'Сохранение...' : submitLabel}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

interface ConflictModalProps {
  conflict: ConflictState | null;
  onClose: () => void;
}

export function ConflictModal({ conflict, onClose }: ConflictModalProps) {
  const [busy, setBusy] = useState(false);
  if (!conflict) return null;

  const choose = async (mode: ConflictMode) => {
    setBusy(true);
    try {
      await conflict.onResolve(mode);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-teal-blue-surface border border-cyan-400/20 rounded-2xl p-5 space-y-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">Конфликт имён</h2>
            <p className="text-sm lg:text-xs text-slate-400 mt-1 leading-relaxed">
              {conflict.itemType === 'folder' ? 'Папка' : 'Файл'} с именем{' '}
              <span className="text-slate-200 font-medium">«{conflict.itemName}»</span> уже существует в целевой директории.
            </p>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          {conflict.itemType === 'file' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => choose('replace')}
              className="w-full min-h-[54px] lg:min-h-[42px] px-4 rounded-xl bg-gradient-to-br from-[#0F0C08] via-[#2B200D] to-[#634312] hover:from-[#17120C] hover:via-[#3A2B11] hover:to-[#7D5417] border border-amber-400/35 text-amber-100 text-sm lg:text-xs font-medium transition-all"
            >
              Заменить существующий файл
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => choose('rename')}
            className="w-full min-h-[54px] lg:min-h-[42px] px-4 rounded-xl bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 text-cyan-50 text-sm lg:text-xs font-medium transition-all"
          >
            Сохранить под новым именем
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => choose('skip')}
            className="w-full min-h-[54px] lg:min-h-[42px] px-4 rounded-xl bg-gradient-to-br from-[#090E14] to-[#121E28] hover:from-[#101822] hover:to-[#192937] border border-cyan-400/15 text-slate-200 text-sm lg:text-xs font-medium transition-all"
          >
            Пропустить
          </button>
        </div>
      </div>
    </div>
  );
}

interface FolderPickerModalProps {
  isOpen: boolean;
  mode: 'move' | 'copy';
  title: string;
  tree: FolderTreeNode[];
  excludedFolderIds: string[];
  onClose: () => void;
  onConfirm: (targetFolderId: string | null) => Promise<void>;
}

export function FolderPickerModal({
  isOpen,
  mode,
  title,
  tree,
  excludedFolderIds,
  onClose,
  onConfirm,
}: FolderPickerModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) setSelectedId(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const isDisabledFolder = (candidateId: string): boolean => {
    return excludedFolderIds.some((srcId) => isFolderDescendantInTree(tree, srcId, candidateId));
  };

  const renderNode = (node: FolderTreeNode, depth: number) => {
    const disabled = mode === 'move' && isDisabledFolder(node.id);
    const active = selectedId === node.id;
    return (
      <div key={node.id}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setSelectedId(node.id)}
          style={{ paddingLeft: `${12 + depth * 18}px` }}
          className={`w-full min-h-[50px] lg:min-h-[40px] pr-3 py-2 rounded-xl lg:rounded-lg flex items-center gap-2 text-left text-base lg:text-sm transition-colors ${
            disabled
              ? 'opacity-40 cursor-not-allowed text-slate-500'
              : active
              ? 'bg-gradient-to-r from-teal-500/20 to-blue-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
              : 'text-slate-200 hover:bg-white/[0.06]'
          }`}
        >
          <ChevronRight className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-slate-500 shrink-0" />
          <Folder className="w-5 h-5 lg:w-4 lg:h-4 text-amber-400 shrink-0" />
          <span className="truncate">{node.name}</span>
        </button>
        {node.children.map((child) => renderNode(child, depth + 1))}
      </div>
    );
  };

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm(selectedId);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-teal-blue-surface border border-cyan-400/20 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-cyan-400/12 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[46px] min-h-[46px] lg:min-w-[36px] lg:min-h-[36px] rounded-xl lg:rounded-lg text-slate-400 hover:text-white bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 flex items-center justify-center transition-all"
          >
            <X className="w-5 h-5 lg:w-4 lg:h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="max-h-72 overflow-y-auto bg-[#091118] border border-cyan-400/15 rounded-xl p-2 space-y-1">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className={`w-full min-h-[50px] lg:min-h-[40px] px-3 py-2 rounded-xl lg:rounded-lg flex items-center gap-2 text-left text-base lg:text-sm transition-colors ${
                selectedId === null
                  ? 'bg-gradient-to-r from-teal-500/20 to-blue-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                  : 'text-slate-200 hover:bg-white/[0.06]'
              }`}
            >
              <HardDrive className="w-5 h-5 lg:w-4 lg:h-4 text-cyan-400 shrink-0" />
              <span>Мои файлы (корень)</span>
            </button>
            {tree.map((node) => renderNode(node, 1))}
          </div>

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[52px] lg:min-h-[40px] px-5 lg:px-4 py-2 rounded-xl lg:rounded-lg text-sm lg:text-xs font-medium text-slate-300 bg-gradient-to-br from-[#090E14] to-[#121E28] hover:from-[#101822] hover:to-[#192937] border border-cyan-400/15 transition-all"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirm}
              className="min-h-[52px] lg:min-h-[40px] px-5 lg:px-4 py-2 rounded-xl lg:rounded-lg text-sm lg:text-xs font-medium text-cyan-50 bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 disabled:opacity-50 transition-all"
            >
              {busy ? 'Выполнение...' : mode === 'move' ? 'Переместить сюда' : 'Копировать сюда'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface FileInfoModalProps {
  item: ExplorerItem | null;
  breadcrumbs: BreadcrumbItem[];
  onClose: () => void;
}

export function FileInfoModal({ item, breadcrumbs, onClose }: FileInfoModalProps) {
  if (!item) return null;
  const pathString = breadcrumbs.map((b) => b.name).join(' / ') || 'Мои файлы';

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-teal-blue-surface border border-cyan-400/20 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-cyan-400/12 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100">Свойства</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[46px] min-h-[46px] lg:min-w-[36px] lg:min-h-[36px] rounded-xl lg:rounded-lg text-slate-400 hover:text-white bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 flex items-center justify-center transition-all"
          >
            <X className="w-5 h-5 lg:w-4 lg:h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3 text-sm">
          <div className="grid grid-cols-[120px_1fr] gap-y-2.5 gap-x-3 text-xs">
            <span className="text-slate-400">Имя</span>
            <span className="text-slate-100 font-medium break-all">{item.name}</span>

            <span className="text-slate-400">Тип</span>
            <span className="text-slate-200">{getHumanTypeLabel(item)}</span>

            {item.itemType === 'file' && (
              <>
                <span className="text-slate-400">MIME-тип</span>
                <span className="text-slate-300 font-mono">{(item as FileItem).mimeType}</span>

                <span className="text-slate-400">Размер</span>
                <span className="text-slate-200 font-mono tabular-nums">
                  {formatBytes((item as FileItem).size)} ({(item as FileItem).size.toLocaleString('ru-RU')} Б)
                </span>
              </>
            )}

            <span className="text-slate-400">Расположение</span>
            <span className="text-slate-300 break-words">{pathString}</span>

            <span className="text-slate-400">Создан</span>
            <span className="text-slate-300 font-mono tabular-nums">{formatDateTime(item.createdAt)}</span>

            <span className="text-slate-400">Изменён</span>
            <span className="text-slate-300 font-mono tabular-nums">{formatDateTime(item.updatedAt)}</span>
          </div>

          <div className="pt-3 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[52px] lg:min-h-[40px] px-5 lg:px-4 py-2 rounded-xl lg:rounded-lg text-sm lg:text-xs font-medium text-cyan-50 bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 transition-all"
            >
              Закрыть
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel,
  danger = true,
  onClose,
  onConfirm,
}: ConfirmModalProps) {
  const [busy, setBusy] = useState(false);
  if (!isOpen) return null;

  const run = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-teal-blue-surface border border-cyan-400/20 rounded-2xl p-5 space-y-4 shadow-2xl">
        <h2 className="text-base font-semibold text-slate-100">{title}</h2>
        <p className="text-sm text-slate-300 leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] lg:min-h-[40px] px-5 lg:px-4 py-2 rounded-xl lg:rounded-lg text-sm lg:text-xs font-medium text-slate-300 bg-gradient-to-br from-[#090E14] to-[#121E28] hover:from-[#101822] hover:to-[#192937] border border-cyan-400/15 transition-all"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={run}
            className={`min-h-[52px] lg:min-h-[40px] px-5 lg:px-4 py-2 rounded-xl lg:rounded-lg text-sm lg:text-xs font-medium disabled:opacity-50 transition-all ${
              danger
                ? 'bg-gradient-to-br from-[#14161A] via-[#261B1E] to-[#5C1D24]/90 hover:from-[#1B1E23] hover:via-[#332126] hover:to-[#74242D] border border-rose-400/30 text-rose-100'
                : 'bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 text-cyan-50'
            }`}
          >
            {busy ? 'Выполнение...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
