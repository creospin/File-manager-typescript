import { Check, Copy, Link2, Share2, ShieldOff, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as api from '../../services/api';
import type { ExplorerItem, ShareRecord } from '../../types/explorer';
import { nativeOrWebShare } from '../../utils/capacitorBridge';
import { formatDateTime } from '../../utils/formatters';

interface ShareDialogProps {
  item: ExplorerItem | null;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onShareChanged: () => void;
}

export function ShareDialog({ item, onClose, onNotify, onShareChanged }: ShareDialogProps) {
  const [shares, setShares] = useState<ShareRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [permission, setPermission] = useState<'view' | 'edit'>('view');
  const [expiresHours, setExpiresHours] = useState<string>('never');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadShares = useCallback(async () => {
    if (!item) return;
    setLoading(true);
    try {
      const list = await api.fetchShares(item.id);
      setShares(list);
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [item, onNotify]);

  useEffect(() => {
    if (item) {
      setPermission('view');
      setExpiresHours('never');
      loadShares();
    }
  }, [item, loadShares]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const buildPublicLink = (token: string) => {
    return `${window.location.origin}/s/${token}`;
  };

  const handleCreate = async () => {
    setCreating(true);
    try {
      const hours = expiresHours === 'never' ? null : Number(expiresHours);
      await api.createShareLink({
        resourceType: item.itemType,
        resourceId: item.id,
        permission: item.itemType === 'folder' ? permission : 'view',
        expiresInHours: hours,
      });
      await loadShares();
      onShareChanged();
      onNotify('success', 'Публичная ссылка создана');
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (share: ShareRecord) => {
    const url = buildPublicLink(share.token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(share.id);
      setTimeout(() => setCopiedId(null), 2000);
      onNotify('success', 'Ссылка скопирована в буфер обмена');
    } catch {
      onNotify('error', 'Не удалось скопировать ссылку');
    }
  };

  const handleSystemShare = async (share: ShareRecord) => {
    const url = buildPublicLink(share.token);
    const result = await nativeOrWebShare({
      title: item.name,
      text: `Открыть общий ресурс: ${item.name}`,
      url,
    });
    if (result === 'copied') {
      onNotify('success', 'Ссылка скопирована в буфер обмена');
    }
  };

  const handleRevoke = async (shareId: string) => {
    try {
      await api.revokeShareLink(shareId);
      await loadShares();
      onShareChanged();
      onNotify('info', 'Доступ по ссылке отозван');
    } catch (err) {
      onNotify('error', (err as Error).message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-teal-blue-surface border border-cyan-400/20 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-cyan-400/12 flex items-center justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-100">Настройка общего доступа</h2>
            <p className="text-xs text-slate-400 truncate mt-0.5">{item.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[46px] min-h-[46px] lg:min-w-[40px] lg:min-h-[40px] rounded-xl lg:rounded-lg text-slate-400 hover:text-white bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 flex items-center justify-center transition-all"
            aria-label="Закрыть"
          >
            <X className="w-6 h-6 lg:w-5 lg:h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="space-y-3 bg-[#091118] border border-cyan-400/15 rounded-xl p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm lg:text-xs font-medium text-slate-400 mb-1.5">
                  Права доступа
                </label>
                <select
                  value={item.itemType === 'folder' ? permission : 'view'}
                  disabled={item.itemType === 'file'}
                  onChange={(e) => setPermission(e.target.value as 'view' | 'edit')}
                  className="w-full min-h-[48px] lg:min-h-[40px] px-3 rounded-xl lg:rounded-lg bg-[#0F1A22] border border-cyan-400/20 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-60"
                >
                  <option value="view">Просмотр и скачивание</option>
                  {item.itemType === 'folder' && (
                    <option value="edit">Просмотр и загрузка файлов</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-sm lg:text-xs font-medium text-slate-400 mb-1.5">
                  Срок действия
                </label>
                <select
                  value={expiresHours}
                  onChange={(e) => setExpiresHours(e.target.value)}
                  className="w-full min-h-[48px] lg:min-h-[40px] px-3 rounded-xl lg:rounded-lg bg-[#0F1A22] border border-cyan-400/20 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                >
                  <option value="never">Без ограничения</option>
                  <option value="1">1 час</option>
                  <option value="24">24 часа</option>
                  <option value="168">7 дней</option>
                  <option value="720">30 дней</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreate}
              disabled={creating}
              className="w-full min-h-[52px] lg:min-h-[42px] px-4 py-2 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080C10] via-[#0F2432] to-[#143D4D] hover:from-[#0E151C] hover:via-[#143042] hover:to-[#1A4E61] border border-cyan-400/35 disabled:opacity-50 text-cyan-50 text-sm font-medium flex items-center justify-center gap-2 transition-all"
            >
              <Link2 className="w-5 h-5 lg:w-4 lg:h-4 text-cyan-300" />
              <span>{creating ? 'Создание...' : 'Создать новую ссылку'}</span>
            </button>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-medium text-slate-400">Существующие ссылки</h3>
            {loading ? (
              <p className="text-xs text-slate-500 py-3">Загрузка ссылок...</p>
            ) : shares.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Публичных ссылок для этого объекта пока нет.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {shares.map((share) => {
                  const active = share.isActive;
                  const url = buildPublicLink(share.token);
                  return (
                    <div
                      key={share.id}
                      className={`p-3 rounded-xl border ${
                        active
                          ? 'bg-[#091118] border-cyan-400/15'
                          : 'bg-[#091118]/50 border-white/[0.04] opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-slate-300 truncate">{url}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {active && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopy(share)}
                                className="min-w-[46px] min-h-[46px] lg:min-w-[36px] lg:min-h-[36px] rounded-xl lg:rounded-lg text-slate-200 hover:text-white bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 flex items-center justify-center transition-all"
                                title="Копировать ссылку"
                              >
                                {copiedId === share.id ? (
                                  <Check className="w-5 h-5 lg:w-4 lg:h-4 text-emerald-400" />
                                ) : (
                                  <Copy className="w-5 h-5 lg:w-4 lg:h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSystemShare(share)}
                                className="min-w-[46px] min-h-[46px] lg:min-w-[36px] lg:min-h-[36px] rounded-xl lg:rounded-lg text-slate-200 hover:text-white bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 flex items-center justify-center transition-all"
                                title="Поделиться"
                              >
                                <Share2 className="w-5 h-5 lg:w-4 lg:h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRevoke(share.id)}
                                className="min-w-[46px] min-h-[46px] lg:min-w-[36px] lg:min-h-[36px] rounded-xl lg:rounded-lg text-rose-300 bg-gradient-to-br from-[#14161A] via-[#261B1E] to-[#5C1D24]/90 hover:from-[#1B1E23] hover:via-[#332126] hover:to-[#74242D] border border-rose-400/30 flex items-center justify-center transition-all"
                                title="Отозвать доступ"
                              >
                                <ShieldOff className="w-5 h-5 lg:w-4 lg:h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span>
                          {share.permission === 'edit' ? 'Просмотр и загрузка' : 'Только просмотр'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {share.isRevoked
                            ? 'Отозвана'
                            : share.isExpired
                            ? 'Истекла'
                            : share.expiresAt
                            ? `До ${formatDateTime(share.expiresAt)}`
                            : 'Бессрочная'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
