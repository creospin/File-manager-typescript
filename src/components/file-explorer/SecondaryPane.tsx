import { useDroppable } from '@dnd-kit/core';
import { ChevronRight, Folder, Home, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '../../services/api';
import type { BreadcrumbItem, FileItem, FolderItem } from '../../types/explorer';
import { formatBytes } from '../../utils/formatters';
import { FileIcon } from './FileIcon';

interface SecondaryPaneProps {
  initialFolderId: string | null;
  refreshSignal: number;
  onClose: () => void;
  onPreviewFile: (file: FileItem, allImages: FileItem[]) => void;
}

export function SecondaryPane({
  initialFolderId,
  refreshSignal,
  onClose,
  onPreviewFile,
}: SecondaryPaneProps) {
  const [folderId, setFolderId] = useState<string | null>(initialFolderId);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([{ id: null, name: 'My Files' }]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const lastFolderRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    setFolderId(initialFolderId);
  }, [initialFolderId]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const data = await api.fetchFolderContents(folderId);
        setBreadcrumbs(data.breadcrumbs);
        setFolders(data.folders);
        setFiles(data.files);
      } catch {
        // Fallback to root if folder no longer exists
        setFolderId(null);
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [folderId]
  );

  useEffect(() => {
    const folderChanged = lastFolderRef.current !== folderId;
    lastFolderRef.current = folderId;
    load(!folderChanged);
  }, [load, folderId, refreshSignal]);

  const { isOver, setNodeRef } = useDroppable({
    id: `split-pane-target:${folderId || 'root'}`,
    data: { type: 'folder', folderId },
  });

  const imageFiles = files.filter((f) => f.mimeType.startsWith('image/'));

  return (
    <section
      ref={setNodeRef}
      className={`hidden xl:flex w-[380px] 2xl:w-[440px] h-full flex-col border-l border-cyan-400/15 bg-[#0A151E]/95 shrink-0 transition-colors ${
        isOver ? 'ring-2 ring-inset ring-cyan-400 bg-cyan-500/10' : ''
      }`}
    >
      <div className="h-12 px-3 border-b border-cyan-400/15 bg-teal-blue-surface flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto text-xs">
          <button
            type="button"
            onClick={() => setFolderId(null)}
            className="p-1.5 rounded bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 text-slate-300 shrink-0 transition-all"
            title="Go to root"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
          {breadcrumbs.map((b, i) => (
            <div key={b.id ?? 'root'} className="flex items-center gap-1 shrink-0">
              {i > 0 && <ChevronRight className="w-3 h-3 text-slate-600" />}
              <button
                type="button"
                onClick={() => setFolderId(b.id)}
                className="px-2 py-0.5 rounded hover:bg-gradient-to-br hover:from-[#0C151D] hover:to-[#132633] text-slate-300 max-w-[110px] truncate transition-all"
              >
                {b.name}
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 text-slate-400 hover:text-white flex items-center justify-center shrink-0 transition-all"
          title="Close secondary pane"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {loading ? (
          <div className="p-3 space-y-2">
            <div className="h-9 rounded bg-white/[0.04] animate-pulse" />
            <div className="h-9 rounded bg-white/[0.04] animate-pulse" />
          </div>
        ) : folders.length === 0 && files.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6">
            <Folder className="w-8 h-8 text-slate-600 mb-2" />
            <p className="text-xs text-slate-400">Empty folder</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Drag files here from the main pane to move them
            </p>
          </div>
        ) : (
          <>
            {folders.map((fld) => (
              <SplitFolderRow
                key={fld.id}
                folder={fld}
                onOpen={() => setFolderId(fld.id)}
              />
            ))}
            {files.map((fl) => (
              <div
                key={fl.id}
                onDoubleClick={() => onPreviewFile(fl, imageFiles)}
                onClick={() => onPreviewFile(fl, imageFiles)}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-white/[0.05] cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileIcon item={fl} size="sm" />
                  <span className="text-xs text-slate-200 truncate">{fl.name}</span>
                </div>
                <span className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">
                  {formatBytes(fl.size)}
                </span>
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

function SplitFolderRow({ folder, onOpen }: { folder: FolderItem; onOpen: () => void }) {
  const { isOver, setNodeRef } = useDroppable({
    id: `split-folder:${folder.id}`,
    data: { type: 'folder', folderId: folder.id },
  });

  return (
    <div
      ref={setNodeRef}
      onClick={onOpen}
      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
        isOver ? 'bg-blue-500/20 ring-1 ring-blue-400' : 'hover:bg-white/[0.05]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <FileIcon item={folder} size="sm" />
        <span className="text-xs font-medium text-slate-100 truncate">{folder.name}</span>
      </div>
      <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
    </div>
  );
}
