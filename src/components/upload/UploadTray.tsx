import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import type { UploadTask } from '../../types/explorer';

interface UploadTrayProps {
  tasks: UploadTask[];
  onClearFinished: () => void;
}

export function UploadTray({ tasks, onClearFinished }: UploadTrayProps) {
  if (tasks.length === 0) return null;

  const activeCount = tasks.filter((t) => t.status === 'uploading' || t.status === 'queued').length;

  return (
    <div className="fixed bottom-[86px] lg:bottom-5 right-4 z-40 w-[min(360px,calc(100vw-2rem))] bg-teal-blue-surface border border-cyan-400/20 rounded-2xl shadow-2xl overflow-hidden">
      <div className="px-4 py-2.5 border-b border-cyan-400/12 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-100">
          {activeCount > 0 ? `Загрузка файлов (${activeCount})` : `Загрузки завершены (${tasks.length})`}
        </span>
        {activeCount === 0 && (
          <button
            type="button"
            onClick={onClearFinished}
            className="w-9 h-9 lg:w-7 lg:h-7 rounded-lg bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 text-slate-400 hover:text-white flex items-center justify-center transition-all"
            aria-label="Скрыть список загрузок"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="max-h-56 overflow-y-auto divide-y divide-white/[0.06]">
        {tasks.map((task) => (
          <div key={task.id} className="px-4 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-200 truncate">{task.fileName}</span>
              <span className="shrink-0 flex items-center gap-1 text-xs font-mono tabular-nums text-slate-400">
                {task.status === 'uploading' && (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                    <span>{task.progress}%</span>
                  </>
                )}
                {task.status === 'queued' && <span>Ожидание</span>}
                {task.status === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                {task.status === 'skipped' && <span className="text-slate-500">Пропущен</span>}
                {task.status === 'error' && <AlertCircle className="w-4 h-4 text-rose-400" />}
              </span>
            </div>
            {(task.status === 'uploading' || task.status === 'queued') && (
              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-teal-400 via-cyan-400 to-blue-500 transition-[width] duration-150"
                  style={{ width: `${task.progress}%` }}
                />
              </div>
            )}
            {task.status === 'error' && task.error && (
              <p className="text-[11px] text-rose-400 truncate">{task.error}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
