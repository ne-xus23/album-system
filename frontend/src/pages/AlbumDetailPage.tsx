import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Globe2,
  Lock,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { AlbumModal } from '../components/AlbumModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageTransition } from '../components/PageTransition';
import { Pagination } from '../components/Pagination';
import { PhotoMasonryCard } from '../components/PhotoMasonryCard';
import { apiRequest, formatDateTime, isUnauthorizedError } from '../data/apiClient';
import type { Album, Category, PageResult, Photo } from '../data/types';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';

export interface AlbumDetailPageProps {
  readonly searchQuery: string;
}

const PAGE_SIZE = 24;

export const AlbumDetailPage: React.FC<Readonly<AlbumDetailPageProps>> = ({ searchQuery }) => {
  const { id } = useParams();
  const albumId = Number(id);
  const location = useLocation();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { setAmbientImage } = useTheme();

  const [album, setAlbum] = useState<Album | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState<boolean>(false);

  // Confirm modal states
  const [confirmDeleteAlbum, setConfirmDeleteAlbum] = useState(false);
  const [pendingDeletePhoto, setPendingDeletePhoto] = useState<Photo | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [albumId]);

  const loadData = useCallback(async () => {
    if (!albumId || Number.isNaN(albumId)) {
      setLoadError('相册编号无效');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [al, ph, cats] = await Promise.all([
        apiRequest<Album>('GET', `/api/albums/${albumId}`),
        apiRequest<PageResult<Photo>>('GET', `/api/albums/${albumId}/photos?page=${page}&size=${PAGE_SIZE}`),
        apiRequest<Category[]>('GET', '/api/categories'),
      ]);
      setAlbum(al);
      setPhotos([...ph.items]);
      setTotal(ph.total);
      setCategories(cats);
      setAmbientImage(al.coverUrl);
    } catch (e) {
      if (isUnauthorizedError(e)) return;
      const msg = e instanceof Error ? e.message : '相册加载失败';
      setLoadError(msg);
      pushToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [albumId, page, pushToast, setAmbientImage]);

  useEffect(() => {
    void loadData();
    return () => setAmbientImage(null);
  }, [loadData, setAmbientImage]);

  const filteredPhotos = useMemo(() => {
    const kw = searchQuery.trim().toLowerCase();
    if (!kw) return photos;
    return photos.filter((p) => p.originalName.toLowerCase().includes(kw));
  }, [photos, searchQuery]);

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSetCover = async (photoId: number) => {
    if (!album) return;
    try {
      await apiRequest<null>('PUT', `/api/albums/${album.id}/cover`, { photoId });
      pushToast('已更新相册封面', 'success');
      await loadData();
    } catch (e) {
      if (!isUnauthorizedError(e)) {
        pushToast(e instanceof Error ? e.message : '设封面失败', 'error');
      }
    }
  };

  const handleClearCover = async () => {
    if (!album) return;
    try {
      await apiRequest<null>('DELETE', `/api/albums/${album.id}/cover`);
      pushToast('已取消自定义封面，恢复默认封面', 'default');
      await loadData();
    } catch (e) {
      if (!isUnauthorizedError(e)) {
        pushToast(e instanceof Error ? e.message : '取消封面失败', 'error');
      }
    }
  };

  const confirmDeletePhotoAction = async () => {
    if (!pendingDeletePhoto) return;
    setDeleting(true);
    try {
      await apiRequest<null>('DELETE', `/api/photos/${pendingDeletePhoto.id}`);
      pushToast('照片已移入回收站（30 天内可恢复）', 'success');
      setPendingDeletePhoto(null);
      if (photos.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await loadData();
      }
    } catch (e) {
      if (!isUnauthorizedError(e)) {
        pushToast(e instanceof Error ? e.message : '删除失败', 'error');
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleEditAlbum = async (payload: {
    name: string;
    categoryId: number | null;
    visibility: 0 | 1;
  }) => {
    if (!album) return;
    await apiRequest<Album>('PUT', `/api/albums/${album.id}`, payload);
    pushToast('相册信息已更新', 'success');
    await loadData();
  };

  const confirmDeleteAlbumAction = async () => {
    if (!album) return;
    setDeleting(true);
    try {
      await apiRequest<null>('DELETE', `/api/albums/${album.id}`);
      pushToast('相册已移入回收站', 'success');
      setConfirmDeleteAlbum(false);
      navigate('/albums');
    } catch (e) {
      if (!isUnauthorizedError(e)) {
        pushToast(e instanceof Error ? e.message : '删除失败', 'error');
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleShare = async () => {
    if (!album) return;
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      pushToast('公开相册链接已复制，登录后的好友可直接打开', 'success');
    } catch {
      pushToast('当前地址：' + url, 'default');
    }
  };

  if (loading && !album) {
    return (
      <PageTransition className="mx-auto w-full max-w-[1380px] px-4 pt-9 sm:px-6 lg:px-8">
        <div className="glass-surface h-52 animate-pulse rounded-[24px]" />
        <div className="mt-8 columns-1 gap-5 sm:columns-2 lg:columns-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="glass-surface mb-5 h-64 animate-pulse rounded-[20px]" />
          ))}
        </div>
      </PageTransition>
    );
  }

  if (loadError || !album) {
    return (
      <PageTransition className="mx-auto w-full max-w-[920px] px-4 pt-12 sm:px-6 lg:px-8">
        <div className="glass-surface flex flex-col items-center justify-center rounded-[26px] px-6 py-20 text-center">
          <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full border border-status-danger/35 bg-status-danger/12 text-status-danger">
            <AlertCircle className="h-5 w-5" />
          </span>
          <h1 className="font-serif text-xl text-ink">无法加载相册</h1>
          <p className="mt-2 max-w-md text-xs text-muted">{loadError || '相册不存在或暂无访问权限'}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-medium text-on-accent hover:brightness-105"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>重试</span>
            </button>
            <Link
              to="/albums"
              className="glass-pill inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs text-ink-secondary hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回我的相册</span>
            </Link>
          </div>
        </div>
      </PageTransition>
    );
  }

  const displayTotalCount = Math.max(album.photoCount, total);
  const isSearchActive = searchQuery.trim().length > 0;
  const fromPublic = (location.state as { from?: string } | null)?.from === 'public' || !album.mine;

  return (
    <PageTransition className="mx-auto w-full max-w-[1380px] px-4 pt-7 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <div className="mb-5 flex items-center justify-between text-xs text-muted">
        <div className="flex items-center gap-2">
          <Link
            to={fromPublic ? '/public' : '/albums'}
            className="inline-flex items-center gap-1.5 text-ink-secondary transition-colors hover:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回{fromPublic ? '公开广场' : '我的相册'}</span>
          </Link>
          <span>/</span>
          <span className="text-ink-secondary">{album.name}</span>
        </div>
      </div>

      {/* Album Hero Banner */}
      <section className="glass-surface relative overflow-hidden rounded-[26px] p-6 sm:p-8">
        {album.coverUrl && (
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-20 blur-2xl scale-110"
            style={{ backgroundImage: `url(${album.coverUrl})` }}
          />
        )}
        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-accent/35 bg-accent-soft px-3 py-0.5 text-[11px] font-medium text-accent">
                {album.categoryName || '未分类'}
              </span>
              <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] text-ink-secondary">
                {album.visibility === 1 ? (
                  <Globe2 className="h-3 w-3 text-status-public" />
                ) : (
                  <Lock className="h-3 w-3 text-accent" />
                )}
                <span>{album.visibility === 1 ? '公开可见' : '仅自己可见'}</span>
                <span>·</span>
                <span className="font-mono tabular-nums">{displayTotalCount} 张照片</span>
              </span>
            </div>

            <h1 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-[38px]">
              {album.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary tabular-nums">
              <span>作者：{album.ownerNickname}</span>
              <span className="text-muted">·</span>
              <span>类别：{album.categoryName || '未分类'}</span>
              <span className="text-muted">·</span>
              <span>更新于 {formatDateTime(album.updatedAt)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {album.mine && (
              <Link
                to={`/upload?albumId=${album.id}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2.5 text-xs font-medium text-on-accent shadow-[0_8px_22px_-6px_var(--sg-halo-warm)] transition-all hover:brightness-105"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>上传照片</span>
              </Link>
            )}
            {album.mine && album.visibility === 1 && (
              <button
                type="button"
                onClick={() => void handleShare()}
                className="glass-pill inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2.5 text-xs text-ink-secondary hover:border-accent/40 hover:text-ink"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>分享链接</span>
              </button>
            )}
            {album.mine && (
              <>
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  title="编辑相册"
                  className="glass-pill inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:border-accent/40 hover:text-accent"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAlbum(true)}
                  title="删除相册"
                  className="glass-pill inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:border-status-danger/50 hover:text-status-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Staggered Masonry Photo Wall */}
      <section className="mt-8">
        {loading ? (
          <div className="columns-1 gap-5 sm:columns-2 lg:columns-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="glass-surface mb-5 h-64 animate-pulse rounded-[20px]" />
            ))}
          </div>
        ) : filteredPhotos.length === 0 ? (
          <div className="glass-surface flex flex-col items-center justify-center rounded-[24px] px-6 py-20 text-center">
            {isSearchActive && photos.length > 0 ? (
              <>
                <p className="font-serif text-lg text-ink">本页无匹配照片</p>
                <p className="mt-1.5 text-xs text-muted">
                  当前搜索框仅筛选本页已加载的照片，请尝试更换关键词或切换页码
                </p>
              </>
            ) : (
              <>
                <p className="font-serif text-lg text-ink">这个相册还没有照片</p>
                <p className="mt-1.5 text-xs text-muted">
                  {album.mine ? '点击下方按钮即可多选或拖拽上传照片' : '作者暂未上传照片'}
                </p>
                {album.mine && (
                  <Link
                    to={`/upload?albumId=${album.id}`}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-medium text-on-accent"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>立即上传</span>
                  </Link>
                )}
              </>
            )}
          </div>
        ) : (
          <>
            {isSearchActive && (
              <div className="mb-4 text-xs text-muted tabular-nums">
                本页筛选结果：{filteredPhotos.length} / {photos.length} 张（仅筛选当前第 {page} 页）
              </div>
            )}
            <div className="columns-1 gap-5 sm:columns-2 lg:columns-3 xl:columns-4">
              {filteredPhotos.map((photo, idx) => (
                <PhotoMasonryCard
                  key={photo.id}
                  photo={photo}
                  index={idx}
                  displayNumber={(page - 1) * PAGE_SIZE + idx + 1}
                  isCover={album.coverPhotoId === photo.id}
                  canManage={album.mine}
                  onSetCover={(pid) => void handleSetCover(pid)}
                  onClearCover={() => void handleClearCover()}
                  onDelete={(pid) => {
                    const target = photos.find((x) => x.id === pid) ?? null;
                    setPendingDeletePhoto(target);
                  }}
                />
              ))}

              {album.mine && !isSearchActive && (
                <Link
                  to={`/upload?albumId=${album.id}`}
                  className="glass-surface glass-card-hover mb-5 flex min-h-[210px] break-inside-avoid flex-col items-center justify-center rounded-[20px] border-dashed border-hairline-strong p-6 text-center"
                >
                  <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-accent/35 bg-accent/10 text-accent">
                    <Upload className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-medium text-ink">添加更多照片至此相册</span>
                  <span className="mt-1 text-[11px] text-muted">支持 jpg / jpeg / png / gif，单张 ≤ 10 MB</span>
                </Link>
              )}
            </div>
          </>
        )}

        <Pagination page={page} size={PAGE_SIZE} total={total} onChange={handlePageChange} />
      </section>

      <AlbumModal
        open={editOpen}
        categories={categories}
        initialAlbum={album}
        onClose={() => setEditOpen(false)}
        onSubmit={handleEditAlbum}
      />

      <ConfirmDialog
        open={confirmDeleteAlbum}
        title={`删除相册「${album.name}」？`}
        description="相册内的所有照片会一并移入回收站，30 天内可在回收站中恢复。"
        confirmLabel="确认删除"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDeleteAlbumAction}
        onCancel={() => setConfirmDeleteAlbum(false)}
      />

      <ConfirmDialog
        open={pendingDeletePhoto !== null}
        title="将照片移入回收站？"
        description={`「${(pendingDeletePhoto?.originalName ?? '').replace(/\.[^.]+$/, '')}」将从当前相册移入回收站，30 天内可随时恢复。`}
        confirmLabel="移入回收站"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDeletePhotoAction}
        onCancel={() => setPendingDeletePhoto(null)}
      />
    </PageTransition>
  );
};
