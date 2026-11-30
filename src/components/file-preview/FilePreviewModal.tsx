import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileQuestion,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getFileDownloadUrl, getFilePreviewUrl } from '../../services/api';
import type { FileItem } from '../../types/explorer';
import { triggerFileDownload } from '../../utils/capacitorBridge';
import {
  formatBytes,
  formatDateTime,
  getHumanTypeLabel,
  isAudioPreviewable,
  isImagePreviewable,
  isPdfPreviewable,
  isTextPreviewable,
  isVideoPreviewable,
} from '../../utils/formatters';

interface FilePreviewModalProps {
  file: FileItem | null;
  imageFiles: FileItem[];
  shareToken?: string;
  onClose: () => void;
  onSelectFile: (file: FileItem) => void;
}

export function FilePreviewModal({
  file,
  imageFiles,
  shareToken,
  onClose,
  onSelectFile,
}: FilePreviewModalProps) {
  const [zoomed, setZoomed] = useState(false);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textLoading, setTextLoading] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);

  const isImg = file ? isImagePreviewable(file) : false;
  const currentImgIndex = isImg && file ? imageFiles.findIndex((f) => f.id === file.id) : -1;
  const hasPrev = isImg && currentImgIndex > 0;
  const hasNext = isImg && currentImgIndex >= 0 && currentImgIndex < imageFiles.length - 1;

  useEffect(() => {
    setZoomed(false);
    setTextContent(null);
    setTextError(null);

    if (!file || !isTextPreviewable(file)) return;
    if (file.size > 2 * 1024 * 1024) {
      setTextError('Файл слишком велик для текстового предпросмотра (> 2 МБ). Скачайте его для просмотра.');
      return;
    }

    let cancelled = false;
    setTextLoading(true);
    fetch(getFilePreviewUrl(file.id, shareToken))
      .then((res) => {
        if (!res.ok) throw new Error('Не удалось загрузить содержимое');
        return res.text();
      })
      .then((txt) => {
        if (!cancelled) setTextContent(txt);
      })
      .catch(() => {
        if (!cancelled) setTextError('Ошибка загрузки текстового файла');
      })
      .finally(() => {
        if (!cancelled) setTextLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [file, shareToken]);

  useEffect(() => {
    if (!file) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev) onSelectFile(imageFiles[currentImgIndex - 1]);
      if (e.key === 'ArrowRight' && hasNext) onSelectFile(imageFiles[currentImgIndex + 1]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, hasPrev, hasNext, currentImgIndex, imageFiles, onClose, onSelectFile]);

  if (!file) return null;

  const previewUrl = getFilePreviewUrl(file.id, shareToken);
  const downloadUrl = getFileDownloadUrl(file.id, shareToken);

  return (
    <div className="fixed inset-0 z-50 bg-black/88 backdrop-blur-sm flex flex-col">
      <header className="min-h-[64px] lg:h-14 px-4 py-2 border-b border-cyan-400/15 bg-teal-blue-surface flex items-center justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <h2 className="text-base lg:text-sm font-semibold text-slate-100 truncate">{file.name}</h2>
          <p className="text-xs text-slate-400 truncate">
            {getHumanTypeLabel(file)} · <span className="font-mono tabular-nums">{formatBytes(file.size)}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isImg && (
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="min-h-[50px] min-w-[50px] lg:min-h-[40px] lg:min-w-0 px-3.5 lg:px-3 py-2 rounded-xl lg:rounded-lg text-sm lg:text-xs font-medium text-slate-100 bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132934] hover:from-[#0E1319] hover:via-[#152531] hover:to-[#183846] border border-cyan-400/20 flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
            >
              {zoomed ? <Minimize2 className="w-5 h-5 lg:w-4 lg:h-4" /> : <Maximize2 className="w-5 h-5 lg:w-4 lg:h-4" />}
              <span className="hidden sm:inline">{zoomed ? 'По экрану' : 'Увеличить'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => triggerFileDownload(downloadUrl, file.name)}
            className="min-h-[50px] lg:min-h-[40px] px-4 lg:px-3 py-2 rounded-xl lg:rounded-lg text-sm lg:text-xs font-medium text-cyan-50 bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 flex items-center gap-2 lg:gap-1.5 transition-all whitespace-nowrap"
          >
            <Download className="w-5 h-5 lg:w-4 lg:h-4 text-cyan-300" />
            <span>Скачать</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[50px] min-h-[50px] lg:min-w-[40px] lg:min-h-[40px] rounded-xl lg:rounded-lg text-slate-300 hover:text-white bg-gradient-to-br from-[#0A0F14]/85 to-[#121E28]/85 hover:from-[#121A22] hover:to-[#1A2B38] border border-cyan-400/15 flex items-center justify-center transition-all"
            aria-label="Закрыть предпросмотр"
          >
            <X className="w-6 h-6 lg:w-5 lg:h-5" />
          </button>
        </div>
      </header>

      <div
        className="flex-1 relative overflow-auto flex items-center justify-center p-4 sm:p-6"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {isImg && (
          <>
            {hasPrev && (
              <button
                type="button"
                onClick={() => onSelectFile(imageFiles[currentImgIndex - 1])}
                className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-gradient-to-br from-[#090E14]/95 via-[#101C26]/95 to-[#162D3B]/95 hover:from-[#0E1620] hover:to-[#1B3A4C] border border-cyan-400/25 text-slate-100 flex items-center justify-center shadow-lg transition-all"
                aria-label="Предыдущее изображение"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img
              src={previewUrl}
              alt={file.name}
              referrerPolicy="no-referrer"
              onClick={() => setZoomed((z) => !z)}
              className={`rounded-lg shadow-2xl transition-transform duration-200 cursor-zoom-in ${
                zoomed
                  ? 'max-w-none max-h-none scale-100 cursor-zoom-out'
                  : 'max-w-full max-h-[calc(100vh-120px)] object-contain'
              }`}
            />

            {hasNext && (
              <button
                type="button"
                onClick={() => onSelectFile(imageFiles[currentImgIndex + 1])}
                className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-gradient-to-br from-[#090E14]/95 via-[#101C26]/95 to-[#162D3B]/95 hover:from-[#0E1620] hover:to-[#1B3A4C] border border-cyan-400/25 text-slate-100 flex items-center justify-center shadow-lg transition-all"
                aria-label="Следующее изображение"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </>
        )}

        {!isImg && isVideoPreviewable(file) && (
          <video
            key={file.id}
            src={previewUrl}
            controls
            autoPlay
            playsInline
            className="max-w-full max-h-[calc(100vh-120px)] rounded-xl bg-black shadow-2xl"
          />
        )}

        {!isImg && isAudioPreviewable(file) && (
          <div className="w-full max-w-md bg-gradient-to-br from-[#0A1219] via-[#0F1C26] to-[#142937] border border-cyan-400/20 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div>
              <p className="text-base font-semibold text-slate-100 truncate">{file.name}</p>
              <p className="text-xs text-slate-400 mt-1">
                {getHumanTypeLabel(file)} · <span className="font-mono tabular-nums">{formatBytes(file.size)}</span>
              </p>
            </div>
            <audio key={file.id} src={previewUrl} controls autoPlay className="w-full" />
          </div>
        )}

        {!isImg && isPdfPreviewable(file) && (
          <iframe
            title={file.name}
            src={previewUrl}
            className="w-full max-w-5xl h-[calc(100vh-110px)] rounded-xl bg-white border border-white/10"
          />
        )}

        {!isImg && isTextPreviewable(file) && (
          <div className="w-full max-w-4xl max-h-[calc(100vh-120px)] overflow-auto bg-gradient-to-br from-[#0A1219] via-[#0F1C26] to-[#132531] border border-cyan-400/20 rounded-xl p-5 shadow-2xl">
            {textLoading && <p className="text-sm text-slate-400">Загрузка текста...</p>}
            {textError && <p className="text-sm text-rose-400">{textError}</p>}
            {textContent !== null && (
              <pre className="text-xs sm:text-sm font-mono text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                {textContent}
              </pre>
            )}
          </div>
        )}

        {!isImg &&
          !isVideoPreviewable(file) &&
          !isAudioPreviewable(file) &&
          !isPdfPreviewable(file) &&
          !isTextPreviewable(file) && (
            <div className="w-full max-w-md bg-gradient-to-br from-[#0A1219] via-[#0F1C26] to-[#142937] border border-cyan-400/20 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#0D1922] to-[#172E3D] border border-cyan-400/20 flex items-center justify-center">
                <FileQuestion className="w-7 h-7 text-cyan-300/80" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-100 break-all">{file.name}</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Предпросмотр для этого формата недоступен
                </p>
              </div>
              <div className="text-xs text-slate-400 space-y-1 border-t border-cyan-400/15 pt-3">
                <p>Тип: {getHumanTypeLabel(file)}</p>
                <p>
                  Размер: <span className="font-mono tabular-nums">{formatBytes(file.size)}</span>
                </p>
                <p>
                  Изменён: <span className="font-mono tabular-nums">{formatDateTime(file.updatedAt)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => triggerFileDownload(downloadUrl, file.name)}
                className="w-full min-h-[48px] lg:min-h-[44px] rounded-xl bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 text-cyan-50 text-sm font-medium flex items-center justify-center gap-2 transition-all"
              >
                <Download className="w-4 h-4 text-cyan-300" />
                <span>Скачать файл</span>
              </button>
            </div>
          )}
      </div>
    </div>
  );
}
