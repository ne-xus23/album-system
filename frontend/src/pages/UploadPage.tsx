import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  FolderOpen,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { AlbumModal } from '../components/AlbumModal';
import { PageTransition } from '../components/PageTransition';
import { apiRequest, apiUpload, formatBytes, isUnauthorizedError } from '../data/apiClient';
import type { Album, Category, UploadFailure, UploadResult } from '../data/types';
import { useToast } from '../hooks/useToast';

export interface UploadPageProps {
  readonly className?: string;
}

interface QueuedFile {
  readonly id: string;
  readonly file: File;
  readonly preview: string;
}

const ALLOWED_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif']);
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_BATCH_BYTES = 60 * 1024 * 1024;

function getFileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return '';
  return name.slice(dot + 1).toLowerCase();
}

export const UploadPage: React.FC<Readonly<UploadPageProps>> = ({ className = '' }) => {
  const [searchParams] = useSearchParams();
  const initialAlbumIdRef = useRef<string>(searchParams.get('albumId') ?? '');
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef<Map<string, string>>(new Map());

  const [albums, setAlbums] = useState<Album[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [albumsLoading, setAlbumsLoading] = useState(true);
  const [albumsError, setAlbumsError] = useState<string | null>(null);
  const [albumId, setAlbumId] = useState<string>(initialAlbumIdRef.current);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [preFailures, setPreFailures] = useState<UploadFailure[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<UploadResult | null>(null);

  const loadAlbums = useCallback(async () => {
    setAlbumsLoading(true);
    setAlbumsError(null);
    try {
      const [list, cats] = await Promise.all([
        apiRequest<Album[]>('GET', '/api/albums'),
        apiRequest<Category[]>('GET', '/api/categories'),
      ]);
      setAlbums(list);
      setCategories(cats);
      setAlbumId((current) => {
        if (current && list.some((a) => String(a.id) === current)) {
          return current;
        }
        return list.length > 0 ? String(list[0].id) : '';
      });
    } catch (e) {
      if (isUnauthorizedError(e)) return;
      const msg = e instanceof Error ? e.message : '加载相册失败';
      setAlbumsError(msg);
      pushToast(msg, 'error');
    } finally {
      setAlbumsLoading(false);
    }
  }, [pushToast]);

  // Sync target albumId if URL query changes
  const queryAlbumId = searchParams.get('albumId');
  useEffect(() => {
    if (queryAlbumId && albums.some((a) => String(a.id) === queryAlbumId)) {
      setAlbumId(queryAlbumId);
    }
  }, [queryAlbumId, albums]);

  // Fetch /api/albums ONCE on mount (no albumId dependency loop)
  useEffect(() => {
    void loadAlbums();
  }, [loadAlbums]);

  // Only revoke remaining preview Blob URLs on unmount
  useEffect(() => {
    const urlsMap = previewUrlsRef.current;
    return () => {
      urlsMap.forEach((url) => URL.revokeObjectURL(url));
      urlsMap.clear();
    };
  }, []);

  const totalQueueBytes = useMemo(
    () => queue.reduce((sum, item) => sum + item.file.size, 0),
    [queue],
  );
  const exceedsBatchLimit = totalQueueBytes > MAX_BATCH_BYTES;

  const clearQueue = useCallback(() => {
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    setQueue([]);
  }, []);

  const appendFiles = (files: FileList | null) => {
    if (!files || !files.length) return;
    const accepted: QueuedFile[] = [];
    const rejected: UploadFailure[] = [];

    Array.from(files).forEach((file, idx) => {
      const ext = getFileExtension(file.name);
      if (!ALLOWED_EXTS.has(ext)) {
        rejected.push({
          name: file.name,
          reason: '格式不支持，仅支持 jpg / jpeg / png / gif',
        });
        return;
      }
      if (file.size === 0) {
        rejected.push({
          name: file.name,
          reason: '文件为空',
        });
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        rejected.push({
          name: file.name,
          reason: '超过单张 10 MB 上限',
        });
        return;
      }

      const id = `${file.name}-${file.size}-${Date.now()}-${idx}`;
      const preview = URL.createObjectURL(file);
      previewUrlsRef.current.set(id, preview);
      accepted.push({ id, file, preview });
    });

    if (accepted.length > 0) {
      setQueue((prev) => [...prev, ...accepted]);
      setResult(null);
    }

    if (rejected.length > 0) {
      if (accepted.length === 0 && queue.length === 0) {
        // Nothing valid queued; display immediate failure result
        setPreFailures([]);
        setResult({
          success: 0,
          failed: rejected.length,
          okNames: [],
          failures: rejected,
        });
        pushToast(`${rejected.length} 个文件未通过预校验，未加入队列`, 'error');
      } else {
        setPreFailures((prev) => [...prev, ...rejected]);
        pushToast(`已跳过 ${rejected.length} 个不符合条件的文件，其余照片可正常上传`, 'error');
      }
    }
  };

  const removeQueued = (id: string) => {
    const url = previewUrlsRef.current.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      previewUrlsRef.current.delete(id);
    }
    setQueue((prev) => prev.filter((x) => x.id !== id));
  };

  const handleCreateAlbum = async (payload: {
    name: string;
    categoryId: number | null;
    visibility: 0 | 1;
  }) => {
    const created = await apiRequest<Album>('POST', '/api/albums', payload);
    pushToast(`已创建相册「${created.name}」`, 'success');
    setAlbums((prev) => [created, ...prev]);
    setAlbumId(String(created.id));
  };

  const handleUpload = async () => {
    if (!albumId) {
      pushToast('请先选择目标相册', 'error');
      return;
    }
    if (queue.length === 0) {
      pushToast('请先添加要上传的照片', 'error');
      return;
    }
    if (exceedsBatchLimit) {
      pushToast('单次合计超过 60 MB 上限，请移除部分照片后分批上传', 'error');
      return;
    }

    setUploading(true);
    setProgress(8);
    const localPreFailures = [...preFailures];
    try {
      const res = await apiUpload(
        Number(albumId),
        queue.map((q) => q.file),
        (pct) => setProgress(pct),
      );
      const mergedFailures: UploadFailure[] = [...localPreFailures, ...res.failures];
      const mergedResult: UploadResult = {
        success: res.success,
        failed: mergedFailures.length,
        okNames: res.okNames,
        failures: mergedFailures,
      };
      setResult(mergedResult);
      setPreFailures([]);
      if (res.success > 0) {
        pushToast(
          mergedFailures.length > 0
            ? `成功上传 ${res.success} 张，${mergedFailures.length} 张未通过校验`
            : `成功上传 ${res.success} 张照片`,
          'success',
        );
        clearQueue();
        setAlbums((prev) =>
          prev.map((a) =>
            String(a.id) === albumId ? { ...a, photoCount: a.photoCount + res.success } : a,
          ),
        );
      } else {
        pushToast('全部文件未通过校验', 'error');
      }
    } catch (e) {
      if (!isUnauthorizedError(e)) {
        pushToast(e instanceof Error ? e.message : '上传失败', 'error');
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <PageTransition className={`mx-auto w-full max-w-[1040px] px-4 pt-9 sm:px-6 lg:px-8 ${className}`}>
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-medium text-ink sm:text-[36px]">上传照片</h1>
          <p className="mt-1.5 text-xs text-muted">
            支持多选与拖拽上传，仅收 jpg / jpeg / png / gif，单张 ≤ 10 MB，单次合计 ≤ 60 MB
          </p>
        </div>

        {albums.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <FolderOpen className="h-4 w-4 text-accent" />
            <select
              value={albumId}
              onChange={(e) => setAlbumId(e.target.value)}
              className="glass-pill rounded-full px-4 py-2 text-xs text-ink focus:border-accent focus:outline-none"
            >
              {albums.map((a) => (
                <option key={a.id} value={a.id} className="bg-void text-ink">
                  目标相册：{a.name}（{a.photoCount} 张）
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="glass-pill inline-flex cursor-pointer items-center gap-1 rounded-full px-3.5 py-2 text-xs text-ink-secondary transition-colors hover:border-accent/50 hover:text-accent"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新建相册</span>
            </button>
          </div>
        )}
      </div>

      {/* Load error or Zero albums notice */}
      {albumsError ? (
        <div className="glass-surface mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[24px] border-status-danger/35 p-5">
          <div className="flex items-center gap-3 text-xs text-status-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>相册列表加载失败：{albumsError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAlbums()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-on-accent"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重试
          </button>
        </div>
      ) : !albumsLoading && albums.length === 0 ? (
        <div className="glass-surface mb-6 flex flex-col items-center justify-between gap-4 rounded-[24px] p-6 sm:flex-row">
          <div>
            <div className="font-serif text-lg font-medium text-ink">还没有相册，先去创建一个</div>
            <p className="mt-1 text-xs text-muted">上传照片需要先选择归属相册，新建后将自动为你选中。</p>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-5 py-2.5 text-xs font-medium text-on-accent hover:brightness-105"
            >
              <Plus className="h-3.5 w-3.5" />
              立即新建相册
            </button>
            <Link
              to="/albums"
              className="glass-pill rounded-full px-4 py-2.5 text-xs text-ink-secondary hover:text-ink"
            >
              去我的相册
            </Link>
          </div>
        </div>
      ) : null}

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          appendFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`glass-surface flex cursor-pointer flex-col items-center justify-center rounded-[26px] border-dashed px-6 py-16 text-center transition-all ${
          dragging ? 'scale-[1.01] border-accent bg-accent-soft' : 'border-hairline-strong hover:border-accent/55'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.gif,image/jpeg,image/png,image/gif"
          className="hidden"
          onChange={(e) => {
            appendFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-accent/35 bg-accent/10 text-accent shadow-[0_0_32px_4px_var(--sg-halo-warm)]">
          <CloudUpload className="h-7 w-7" />
        </div>
        <div className="font-serif text-xl text-ink">拖拽照片到这里，或点击选择文件</div>
        <p className="mt-2 text-xs text-muted">
          支持 jpg / jpeg / png / gif，单张 ≤ 10 MB，单次合计 ≤ 60 MB
        </p>
      </div>

      {/* Pre-validation excluded files banner */}
      {preFailures.length > 0 && (
        <div className="glass-surface mt-5 rounded-[22px] border-status-danger/35 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-status-danger">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>已自动拦截 {preFailures.length} 个不符合条件的文件（上传时不会发送它们）</span>
            </div>
            <button
              type="button"
              onClick={() => setPreFailures([])}
              className="cursor-pointer text-[11px] text-muted hover:text-ink"
            >
              清除提示
            </button>
          </div>
          <ul className="mt-3 space-y-1 text-xs text-ink-secondary">
            {preFailures.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-status-danger" />
                <span className="truncate font-mono">{f.name}</span>
                <span className="text-status-danger">— {f.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Preview Queue */}
      {queue.length > 0 && (
        <div className="glass-surface mt-6 rounded-[24px] p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-2.5 text-sm font-medium text-ink">
              <span>待上传队列</span>
              <span className="font-mono text-xs text-accent tabular-nums">{queue.length} 张</span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  exceedsBatchLimit ? 'text-status-danger' : 'text-muted'
                }`}
              >
                合计 {formatBytes(totalQueueBytes)} / 60 MB
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  clearQueue();
                  setPreFailures([]);
                }}
                disabled={uploading}
                className="glass-pill cursor-pointer rounded-full px-3.5 py-1.5 text-xs text-muted hover:text-ink disabled:opacity-45"
              >
                清空队列
              </button>
              <button
                type="button"
                onClick={() => void handleUpload()}
                disabled={uploading || !albumId || exceedsBatchLimit}
                className="cursor-pointer rounded-full bg-accent px-5 py-2 text-xs font-medium text-on-accent transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading ? `上传中 ${progress}%…` : `开始上传 (${queue.length})`}
              </button>
            </div>
          </div>

          {exceedsBatchLimit && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl border border-status-warn/45 bg-status-warn/12 px-4 py-3 text-xs text-status-warn">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                当前队列总大小为 {formatBytes(totalQueueBytes)}，超过了单次上传 60 MB 的上限，请移除部分照片后分批上传。
              </span>
            </div>
          )}

          {uploading && (
            <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-void">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
            {queue.map((item) => (
              <div
                key={item.id}
                className="group relative overflow-hidden rounded-2xl border border-hairline bg-void"
              >
                <img src={item.preview} alt={item.file.name} className="aspect-square w-full object-cover" />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => removeQueued(item.id)}
                  aria-label={`移除 ${item.file.name}`}
                  className="absolute right-2 top-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white hover:text-status-danger disabled:opacity-40"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <div className="truncate px-2.5 py-1.5 font-mono text-[10px] text-ink-secondary">
                  {item.file.name.replace(/\.[^.]+$/, '')} · {formatBytes(item.file.size)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Result Banner */}
      {result && (
        <div className="glass-surface mt-6 rounded-[24px] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {result.success > 0 ? (
                <CheckCircle2 className="h-5 w-5 text-status-public" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-status-danger" />
              )}
              <div className="text-sm text-ink">
                上传完成：成功 <b className="font-mono text-status-public">{result.success}</b> 张，失败{' '}
                <b className="font-mono text-status-danger">{result.failed}</b> 张
              </div>
            </div>
            {albumId && result.success > 0 && (
              <button
                type="button"
                onClick={() => navigate(`/albums/${albumId}`)}
                className="cursor-pointer rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-on-accent"
              >
                前往查看相册 →
              </button>
            )}
          </div>
          {result.failures.length > 0 && (
            <ul className="mt-4 space-y-1.5 border-t border-hairline pt-3 text-xs text-status-danger">
              {result.failures.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {f.name} — {f.reason}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-6 text-center">
        <Link to="/albums" className="text-xs text-muted hover:text-accent">
          ← 返回我的相册
        </Link>
      </div>

      <AlbumModal
        open={createModalOpen}
        categories={categories}
        onClose={() => setCreateModalOpen(false)}
        onSubmit={handleCreateAlbum}
      />
    </PageTransition>
  );
};
