import { Copy, ExternalLink, Folder, File, Link2, ShieldOff } from 'lucide-react';
import type { ShareRecord } from '../../types/explorer';
import { formatDateTime } from '../../utils/formatters';

interface SharedLinksViewProps {
  shares: ShareRecord[];
  loading: boolean;
  onCopyLink: (token: string) => void;
  onOpenPublicLink: (token: string) => void;
  onRevokeShare: (shareId: string) => void;
}

export function SharedLinksView({
  shares,
  loading,
  onCopyLink,
  onOpenPublicLink,
  onRevokeShare,
}: SharedLinksViewProps) {
  if (loading) {
    return (
      <div className="p-4 space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-14 rounded-xl bg-white/[0.04] animate-pulse" />
        ))}
      </div>
    );
  }

  if (shares.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-3">
          <Link2 className="w-7 h-7 text-slate-500" />
        </div>
        <h3 className="text-sm font-semibold text-slate-200">Нет общих ссылок</h3>
        <p className="text-xs text-slate-400 mt-1 max-w-xs">
          Нажмите правой кнопкой мыши (или удерживайте на мобильном) на любой файл или папку и выберите «Поделиться».
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
      {shares.map((share) => {
        const active = share.isActive;
        return (
          <div
            key={share.id}
            className={`p-3.5 rounded-2xl lg:rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              active
                ? 'bg-gradient-to-br from-[#0B141C]/95 via-[#0F1C26]/95 to-[#132634]/90 border-cyan-400/15'
                : 'bg-gradient-to-br from-[#0A1118]/60 to-[#0F1A23]/50 border-white/[0.04] opacity-65'
            }`}
          >
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="w-10 h-10 lg:w-9 lg:h-9 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080F16] to-[#122533] border border-cyan-400/15 flex items-center justify-center shrink-0">
                {share.resourceType === 'folder' ? (
                  <Folder className="w-5 h-5 lg:w-4 lg:h-4 text-amber-400" />
                ) : (
                  <File className="w-5 h-5 lg:w-4 lg:h-4 text-cyan-400" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-base lg:text-sm font-medium text-slate-100 truncate">
                  {share.resourceName || 'Ресурс'}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {share.permission === 'edit' ? 'Просмотр и загрузка' : 'Только просмотр'}
                  {' · '}
                  {share.isRevoked
                    ? 'Отозвана'
                    : share.isExpired
                    ? 'Истекла'
                    : share.expiresAt
                    ? `До ${formatDateTime(share.expiresAt)}`
                    : 'Бессрочная'}
                  {' · '}
                  <span className="font-mono tabular-nums">{formatDateTime(share.createdAt)}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:gap-1.5 shrink-0 self-end sm:self-center">
              {active && (
                <>
                  <button
                    type="button"
                    onClick={() => onCopyLink(share.token)}
                    className="min-h-[48px] lg:min-h-[36px] px-4 lg:px-3 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:to-[#183846] border border-cyan-400/20 text-sm lg:text-xs font-medium text-slate-100 flex items-center gap-2 lg:gap-1.5 transition-all"
                  >
                    <Copy className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-cyan-300" />
                    <span>Копировать</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPublicLink(share.token)}
                    className="min-h-[48px] lg:min-h-[36px] px-4 lg:px-3 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#132C37] hover:from-[#0E141B] hover:to-[#183846] border border-cyan-400/20 text-sm lg:text-xs font-medium text-slate-100 flex items-center gap-2 lg:gap-1.5 transition-all"
                  >
                    <ExternalLink className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-cyan-300" />
                    <span>Открыть</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRevokeShare(share.id)}
                    className="min-h-[48px] lg:min-h-[36px] px-4 lg:px-3 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#14161A] via-[#261B1E] to-[#5C1D24]/90 hover:from-[#1B1E23] hover:via-[#332126] hover:to-[#74242D] border border-rose-400/30 text-sm lg:text-xs font-medium text-rose-200 flex items-center gap-2 lg:gap-1.5 transition-all"
                  >
                    <ShieldOff className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-rose-300" />
                    <span>Отозвать</span>
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
