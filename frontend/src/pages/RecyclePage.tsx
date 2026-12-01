import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Clock, Folder, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageTransition } from '../components/PageTransition';
import { Pagination } from '../components/Pagination';
import { apiRequest, formatBytes, formatDateTime, isUnauthorizedError } from '../data/apiClient';
import type { PageResult, Photo } from '../data/types';
import { useToast } from '../hooks/useToast';

export interface RecyclePageProps {
  readonly className?: string;
}

const PAGE_SIZE = 24;

function getRemainingDays(deletedAt?: string | null): number {
  if (!deletedAt) return 30;
  const normalized = deletedAt.includes('T') ? deletedAt : deletedAt.replace(' ', 'T');
  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) return 30;
  const elapsedDays = Math.max(0, Math.floor((Date.now() - parsed) / (24 * 60 * 60 * 1000)));
  return Math.max(0, 30 - elapsedDays);
}

export const RecyclePage: React.FC<Readonly<RecyclePageProps>> = ({ className = '' }) => {
  const { pushToast } = useToast();
  const [items, setItems] = useState<Photo[]>([]);
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingPurge, setPendingPurge] = useState<Photo | null>(null);
  const [purging, setPurging] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<PageResult<Photo>>('GET', `/api/recycle?page=${page}&size=${PAGE_SIZE}`);
      setItems([...res.items]);
      setTotal(res.total);
    } catch (e) {
      if (isUnauthorizedError(e)) return;
      const msg = e instanceof Error ? e.message : '加载回收站失败';
      setLoadError(msg);
      pushToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [page, pushToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRestore = async (id: number) => {
    try {
      await apiRequest<null>('POST', `/api/photos/${id}/restore`);
      pushToast('照片已恢复（若原相册已删会同步恢复）', 'success');
      if (items.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await load();
      }
    } catch (e) {
      if (!isUnauthorizedError(e)) {
        pushToast(e instanceof Error ? e.message : '恢复失败', 'error');
      }
    }
  };

  const confirmPurgeAction = async () => {
    if (!pendingPurge) return;
    setPurging(true);
    try {
      await apiRequest<null>('DELETE', `/api/photos/${pendingPurge.id}/purge`);
      pushToast('已彻底删除', 'default');
      setPendingPurge(null);
      if (items.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await load();
      }
    } catch (e) {
      if (!isUnauthorizedError(e)) {
        pushToast(e instanceof Error ? e.message : '彻底删除失败', 'error');
      }
    } finally {
      setPurging(false);
    }
  };

  return (
    <PageTransition className={`mx-auto w-full max-w-[1380px] px-4 pt-9 sm:px-6 lg:px-8 ${className}`}>
      <div className="mb-8">
        <div className="flex flex-wrap items-baseline gap-4">
          <h1 className="font-serif text-3xl font-medium text-ink sm:text-[38px]">回收站</h1>
          {!loadError && (
            <span className="text-xs text-muted tabular-nums">
              共 {total} 张照片 · 删除满 30 天自动清理
            </span>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="glass-surface h-64 animate-pulse rounded-[20px]" />
          ))}
        </div>
      ) : loadError ? (
        <div className="glass-surface flex flex-col items-center justify-center rounded-[26px] px-6 py-20 text-center">
          <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full border border-status-danger/35 bg-status-danger/12 text-status-danger">
            <AlertCircle className="h-5 w-5" />
          </span>
          <h2 className="font-serif text-xl text-ink">回收站加载失败</h2>
          <p className="mt-2 max-w-md text-xs text-muted">{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-5 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-medium text-on-accent hover:brightness-105"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>重新加载</span>
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="glass-surface flex flex-col items-center justify-center rounded-[26px] py-24 text-center">
          <div className="font-serif text-xl text-ink">回收站干干净净</div>
          <p className="mt-2 text-xs text-muted">删除的照片会在这里保留 30 天，随时可以一键恢复</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((p, idx) => {
              const remainingDays = getRemainingDays(p.deletedAt);
              const urgent = remainingDays <= 5;
              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: Math.min(idx * 0.035, 0.35) }}
                  className="glass-surface overflow-hidden rounded-[20px]"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-void">
                    <img
                      src={p.thumbUrl || p.url}
                      alt={p.originalName}
                      loading="lazy"
                      className="h-full w-full object-cover opacity-80 grayscale-[20%]"
                    />
                    <span
                      className={`glass-pill absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] tabular-nums ${
                        urgent ? 'border-status-danger/50 text-status-danger' : 'text-accent'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      剩余 {remainingDays} 天
                    </span>
                    <span className="glass-pill absolute right-3 top-3 rounded-full px-2.5 py-0.5 font-mono text-[10px] text-ink tabular-nums">
                      {formatBytes(p.sizeBytes)}
                    </span>
                  </div>
                  <div className="p-4">
                    <div className="truncate font-serif text-sm font-medium text-ink" title={p.originalName}>
                      {p.originalName.replace(/\.[^.]+$/, '')}
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-secondary">
                      <Folder className="h-3 w-3 shrink-0 text-accent" />
                      <span className="truncate">{p.albumName || '原相册'}</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-muted tabular-nums">
                      删除于 {formatDateTime(p.deletedAt)}
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRestore(p.id)}
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-accent py-2 text-xs font-medium text-on-accent hover:brightness-105"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        恢复
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingPurge(p)}
                        className="glass-pill inline-flex cursor-pointer items-center justify-center gap-1 rounded-full px-3.5 py-2 text-xs text-status-danger hover:border-status-danger/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        彻底删
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          <Pagination page={page} size={PAGE_SIZE} total={total} onChange={handlePageChange} />
        </>
      )}

      <ConfirmDialog
        open={pendingPurge !== null}
        title="彻底删除这张照片？"
        description={`「${(pendingPurge?.originalName ?? '').replace(/\.[^.]+$/, '')}」删除后将永久清除原图和评论，无法找回。`}
        confirmLabel="确认彻底删除"
        tone="danger"
        loading={purging}
        onConfirm={confirmPurgeAction}
        onCancel={() => setPendingPurge(null)}
      />
    </PageTransition>
  );
};
