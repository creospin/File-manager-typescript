import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Download,
  Eye,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  List,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FileIcon } from '../components/file-explorer/FileIcon';
import { TextPromptModal } from '../components/file-explorer/ExplorerModals';
import { FilePreviewModal } from '../components/file-preview/FilePreviewModal';
import { UploadTray } from '../components/upload/UploadTray';
import { useRealtimeSync } from '../hooks/useRealtimeSync';
import * as api from '../services/api';
import type { FileItem, PublicShareView, UploadTask, ViewMode } from '../types/explorer';
import { generateClientId, triggerFileDownload } from '../utils/capacitorBridge';
import { formatBytes, formatShortDate, getHumanTypeLabel } from '../utils/formatters';

interface PublicSharePageProps {
  token: string;
  onBackToApp: () => void;
}

export function PublicSharePage({ token, onBackToApp }: PublicSharePageProps) {
  const [data, setData] = useState<PublicShareView | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadShare = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const view = await api.fetchPublicShare(token, currentFolderId);
        setData(view);
      } catch (err) {
        if (!silent) {
          setError((err as Error).message || 'Failed to open shared link');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [token, currentFolderId]
  );

  useEffect(() => {
    loadShare(false);
  }, [loadShare]);

  useRealtimeSync({
    enabled: true,
    shareToken: token,
    onUpdate: () => {
      void loadShare(true);
    },
  });

  const openFilePicker = useCallback(() => {
    const input = fileInputRef.current;
    if (!input) return;
    try {
      input.value = '';
    } catch {
      // Ignore
    }
    input.click();
  }, []);

  const handleUploadFiles = async (selectedFiles: File[]) => {
    if (!data || data.share.permission !== 'edit') return;
    const targetFolderId = currentFolderId || data.folder?.id || null;

    for (const file of selectedFiles) {
      const taskId = generateClientId();
      setUploadTasks((prev) => [
        ...prev,
        { id: taskId, file, fileName: file.name || 'File', parentId: targetFolderId, progress: 0, status: 'uploading' },
      ]);
      try {
        await api.uploadFileWithProgress({
          file,
          parentId: targetFolderId,
          conflictMode: 'rename',
          shareToken: token,
          onProgress: (pct) => {
            setUploadTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, progress: pct } : t)));
          },
        });
        setUploadTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: 'done', progress: 100 } : t)));
      } catch (err) {
        setUploadTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status: 'error', error: (err as Error).message } : t
          )
        );
      }
    }
    await loadShare(true);
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-[#0D1117] text-slate-100 flex items-center justify-center p-6">
        <div className="text-sm text-slate-400">Loading shared resource...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#0D1117] text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#161B22] border border-white/10 rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6 text-rose-400" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-100">Access unavailable</h1>
            <p className="text-xs text-slate-400 mt-1.5">{error || 'Invalid link'}</p>
          </div>
          <button
            type="button"
            onClick={onBackToApp}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 text-xs font-medium text-cyan-50 inline-flex items-center gap-2 transition-all"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-300" />
            <span>Go to Explorer</span>
          </button>
        </div>
      </div>
    );
  }

  // Single file share view
  if (data.resourceType === 'file' && data.file) {
    const sharedFile = data.file;
    const downloadUrl = api.getFileDownloadUrl(sharedFile.id, token);
    return (
      <div className="min-h-screen bg-teal-blue-canvas text-slate-100 flex flex-col">
        <header className="min-h-[64px] lg:h-14 px-4 bg-teal-blue-surface border-b border-cyan-400/15 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-5 h-5 text-cyan-300" />
            <span className="text-base lg:text-sm font-semibold">Shared File</span>
          </div>
          <button
            type="button"
            onClick={onBackToApp}
            className="min-h-[48px] lg:min-h-[36px] px-4 lg:px-3 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:to-[#183846] border border-cyan-400/20 text-sm lg:text-xs font-medium text-slate-100 transition-all"
          >
            To Explorer
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-teal-blue-surface border border-cyan-400/20 rounded-2xl p-6 space-y-5 shadow-2xl">
            <div className="h-36 rounded-xl bg-gradient-to-br from-[#080F16] via-[#0E1B26] to-[#132936]/90 border border-cyan-400/15 flex items-center justify-center overflow-hidden">
              <FileIcon item={sharedFile} size="lg" showThumbnail shareToken={token} />
            </div>

            <div>
              <h1 className="text-base font-semibold text-slate-100 break-all">{sharedFile.name}</h1>
              <p className="text-xs text-slate-400 mt-1">
                {getHumanTypeLabel(sharedFile)} ·{' '}
                <span className="font-mono tabular-nums">{formatBytes(sharedFile.size)}</span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPreviewFile(sharedFile)}
                className="min-h-[52px] lg:min-h-[42px] px-4 rounded-xl bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:to-[#183846] border border-cyan-400/20 text-sm lg:text-xs font-medium text-slate-100 flex items-center justify-center gap-2 transition-all"
              >
                <Eye className="w-5 h-5 lg:w-4 lg:h-4 text-cyan-300" />
                <span>Open</span>
              </button>
              <button
                type="button"
                onClick={() => triggerFileDownload(downloadUrl, sharedFile.name)}
                className="min-h-[52px] lg:min-h-[42px] px-4 rounded-xl bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 text-sm lg:text-xs font-medium text-cyan-50 flex items-center justify-center gap-2 transition-all"
              >
                <Download className="w-5 h-5 lg:w-4 lg:h-4 text-cyan-300" />
                <span>Download</span>
              </button>
            </div>
          </div>
        </main>

        <FilePreviewModal
          file={previewFile}
          imageFiles={previewFile ? [previewFile] : []}
          shareToken={token}
          onClose={() => setPreviewFile(null)}
          onSelectFile={setPreviewFile}
        />
      </div>
    );
  }

  // Shared Folder View
  const canEdit = data.share.permission === 'edit';
  const imageFiles = data.files.filter((f) => f.mimeType.startsWith('image/'));

  return (
    <div className="min-h-screen bg-teal-blue-canvas text-slate-100 flex flex-col">
      <header className="bg-teal-blue-surface border-b border-cyan-400/15">
        <div className="px-4 min-h-[64px] lg:h-14 py-2 lg:py-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <HardDrive className="w-5 h-5 text-cyan-300 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-base lg:text-sm font-semibold text-slate-100 truncate">
                {data.folder?.name || 'Shared Folder'}
              </h1>
              <p className="text-[11px] text-slate-400">
                {canEdit ? 'View & upload files' : 'View & download only'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => setShowNewFolder(true)}
                  className="min-h-[50px] min-w-[50px] lg:min-h-[38px] lg:min-w-[38px] rounded-xl lg:rounded-lg bg-gradient-to-br from-[#090B0E] via-[#1E2126] to-[#4A3B14]/90 hover:from-[#101318] hover:via-[#272B32] hover:to-[#5E4B19] border border-amber-400/30 text-amber-100 flex items-center justify-center transition-all"
                  title="New folder"
                  aria-label="New folder"
                >
                  <FolderPlus className="w-5 h-5 lg:w-4 lg:h-4 text-amber-400" />
                </button>
                <button
                  type="button"
                  onClick={openFilePicker}
                  className="min-h-[50px] min-w-[50px] lg:min-h-[38px] lg:min-w-[38px] rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#0F1B24] to-[#13313B] hover:from-[#0E1319] hover:via-[#142430] hover:to-[#183F4B] border border-cyan-400/30 text-cyan-100 flex items-center justify-center transition-all"
                  title="Upload files"
                  aria-label="Upload files"
                >
                  <Upload className="w-5 h-5 lg:w-4 lg:h-4 text-cyan-300" />
                </button>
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
                    void handleUploadFiles(selected).finally(() => {
                      try {
                        inputEl.value = '';
                      } catch {
                        // Ignore
                      }
                    });
                  }}
                />
              </>
            )}

            <button
              type="button"
              onClick={onBackToApp}
              className="min-h-[50px] lg:min-h-[38px] px-4 lg:px-3 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:to-[#183846] border border-cyan-400/20 text-sm lg:text-xs font-medium text-slate-100 transition-all"
            >
              Explorer
            </button>
          </div>
        </div>

        <div className="px-4 py-2 border-t border-white/[0.05] flex items-center justify-between gap-2 bg-[#0D1117]/40">
          <nav className="flex items-center gap-1 min-w-0 overflow-x-auto text-xs text-slate-400">
            {data.breadcrumbs.map((crumb, idx) => (
              <div key={crumb.id || idx} className="flex items-center gap-1 shrink-0">
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-600" />}
                <button
                  type="button"
                  onClick={() => setCurrentFolderId(crumb.id)}
                  className={`px-2 py-1 rounded-md transition-all ${
                    idx === data.breadcrumbs.length - 1
                      ? 'text-cyan-100 font-medium bg-gradient-to-br from-[#090F16] via-[#10202C] to-[#13323F] border border-cyan-400/25'
                      : 'hover:text-slate-100 hover:bg-gradient-to-br hover:from-[#0B1219] hover:to-[#12222E]'
                  }`}
                >
                  {crumb.name}
                </button>
              </div>
            ))}
          </nav>

          <div className="flex items-center p-0.5 bg-[#0D1117] border border-cyan-400/15 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`h-8 w-8 rounded-md flex items-center justify-center transition-all ${
                viewMode === 'list'
                  ? 'bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#13313B] border border-cyan-400/30 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`h-8 w-8 rounded-md flex items-center justify-center transition-all ${
                viewMode === 'grid'
                  ? 'bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#13313B] border border-cyan-400/30 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        {data.folders.length === 0 && data.files.length === 0 ? (
          <div className="h-72 flex flex-col items-center justify-center text-center p-6">
            <p className="text-sm font-medium text-slate-300">This folder is empty</p>
          </div>
        ) : viewMode === 'list' ? (
          <div>
            {data.folders.map((fld) => (
              <div
                key={fld.id}
                onClick={() => setCurrentFolderId(fld.id)}
                className="flex items-center justify-between gap-3 px-4 min-h-[46px] border-b border-white/[0.05] hover:bg-white/[0.04] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileIcon item={fld} size="sm" />
                  <span className="text-sm font-medium text-slate-100 truncate">{fld.name}</span>
                </div>
                <span className="text-xs text-slate-400 shrink-0">Folder</span>
              </div>
            ))}
            {data.files.map((fl) => (
              <div
                key={fl.id}
                onClick={() => setPreviewFile(fl)}
                className="flex items-center justify-between gap-3 px-4 min-h-[46px] border-b border-white/[0.05] hover:bg-white/[0.04] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileIcon item={fl} size="sm" />
                  <span className="text-sm text-slate-200 truncate">{fl.name}</span>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="hidden sm:inline text-xs text-slate-400 font-mono tabular-nums">
                    {formatShortDate(fl.updatedAt)}
                  </span>
                  <span className="text-xs text-slate-300 font-mono tabular-nums">
                    {formatBytes(fl.size)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerFileDownload(api.getFileDownloadUrl(fl.id, token), fl.name);
                    }}
                    className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 flex items-center justify-center text-slate-300 transition-all"
                    title="Download"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {data.folders.map((fld) => (
              <div
                key={fld.id}
                onClick={() => setCurrentFolderId(fld.id)}
                className="rounded-xl border border-cyan-400/15 bg-gradient-to-br from-[#0E1922]/95 via-[#13222D]/95 to-[#172B38]/90 hover:from-[#12202B] hover:to-[#1B3342] p-3 cursor-pointer space-y-2 transition-all"
              >
                <div className="h-24 rounded-lg bg-gradient-to-br from-[#080F16] via-[#0E1B26] to-[#132936]/90 border border-cyan-400/15 flex items-center justify-center">
                  <FileIcon item={fld} size="lg" />
                </div>
                <p className="text-xs font-medium text-slate-100 truncate">{fld.name}</p>
              </div>
            ))}
            {data.files.map((fl) => (
              <div
                key={fl.id}
                onClick={() => setPreviewFile(fl)}
                className="rounded-xl border border-white/[0.08] bg-gradient-to-br from-[#0B141C]/95 via-[#0F1C26]/95 to-[#122431]/90 hover:from-[#0E1A24] hover:to-[#162C3B] p-3 cursor-pointer space-y-2 transition-all"
              >
                <div className="h-24 rounded-lg bg-gradient-to-br from-[#080F16] via-[#0E1B26] to-[#132936]/90 border border-cyan-400/15 flex items-center justify-center overflow-hidden">
                  <FileIcon item={fl} size="lg" showThumbnail shareToken={token} />
                </div>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs text-slate-100 truncate">{fl.name}</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerFileDownload(api.getFileDownloadUrl(fl.id, token), fl.name);
                    }}
                    className="p-1.5 rounded-lg bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 text-slate-300 hover:text-white shrink-0 transition-all"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <FilePreviewModal
        file={previewFile}
        imageFiles={imageFiles}
        shareToken={token}
        onClose={() => setPreviewFile(null)}
        onSelectFile={setPreviewFile}
      />

      <TextPromptModal
        isOpen={showNewFolder}
        title="New folder"
        label="Folder name"
        initialValue=""
        submitLabel="Create"
        onClose={() => setShowNewFolder(false)}
        onSubmit={async (name) => {
          await api.createSharedSubfolder(token, name, currentFolderId || data.folder?.id || null);
          await loadShare();
        }}
      />

      <UploadTray
        tasks={uploadTasks}
        onClearFinished={() => setUploadTasks([])}
      />
    </div>
  );
}
