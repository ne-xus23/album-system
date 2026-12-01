import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowDownUp, Plus, RefreshCw } from 'lucide-react';
import { AlbumCard } from '../components/AlbumCard';
import { AlbumModal } from '../components/AlbumModal';
import { PageTransition } from '../components/PageTransition';
import { apiRequest, isUnauthorizedError } from '../data/apiClient';
import type { Album, Category, PageResult, Photo } from '../data/types';
import { useToast } from '../hooks/useToast';

export interface AlbumsPageProps {
  readonly view: 'mine' | 'public';
  readonly searchQuery: string;
}

export const AlbumsPage: React.FC<Readonly<AlbumsPageProps>> = ({ view, searchQuery }) => {
  const { pushToast } = useToast();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [recycleTotal, setRecycleTotal] = useState<number>(0);
  const [activeCat, setActiveCat] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<'updated' | 'count'>('updated');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState<boolean>(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [albumList, catList, rec] = await Promise.all([
        apiRequest<Album[]>('GET', view === 'public' ? '/api/albums/public' : '/api/albums'),
        apiRequest<Category[]>('GET', '/api/categories'),
        view === 'mine'
          ? apiRequest<PageResult<Photo>>('GET', '/api/recycle?page=1&size=1')
          : Promise.resolve<PageResult<Photo>>({ items: [], total: 0, page: 1, size: 1 }),
      ]);
      setAlbums(albumList);
      setCategories(catList);
      setRecycleTotal(rec.total);
    } catch (e) {
      if (isUnauthorizedError(e)) return;
      const msg = e instanceof Error ? e.message : '加载相册失败';
      setLoadError(msg);
      pushToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [view, pushToast]);

  useEffect(() => {
    setActiveCat(null);
    void fetchAll();
  }, [fetchAll, view]);

  const filtered = useMemo(() => {
    const kw = searchQuery.trim().toLowerCase();
    return albums
      .filter((a) => (activeCat == null ? true : a.categoryId === activeCat))
      .filter((a) =>
        kw ? a.name.toLowerCase().includes(kw) || a.ownerNickname.toLowerCase().includes(kw) : true,
      )
      .sort((a, b) =>
        sortBy === 'count' ? b.photoCount - a.photoCount : a.updatedAt < b.updatedAt ? 1 : -1,
      );
  }, [albums, activeCat, searchQuery, sortBy]);

  const totalPhotos = useMemo(() => albums.reduce((sum, a) => sum + a.photoCount, 0), [albums]);

  const handleCreateAlbum = async (payload: {
    name: string;
    categoryId: number | null;
    visibility: 0 | 1;
  }) => {
    await apiRequest<Album>('POST', '/api/albums', payload);
    pushToast(`已创建相册「${payload.name}」`, 'success');
    await fetchAll();
  };

  return (
    <PageTransition className="mx-auto w-full max-w-[1380px] px-4 pt-9 sm:px-6 lg:px-8">
      {/* Page Title Row */}
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
            <h1 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-[38px]">
              {view === 'public' ? '公开广场' : '我的相册'}
            </h1>
            {!loadError && (
              <p className="text-xs text-muted tabular-nums">
                <span className="font-mono text-ink-secondary">{albums.length}</span> 个相册
                <span className="mx-2 opacity-40">·</span>
                <span className="font-mono text-ink-secondary">{totalPhotos}</span> 张照片
                {view === 'mine' && (
                  <>
                    <span className="mx-2 opacity-40">·</span>
                    <Link to="/recycle" className="transition-colors hover:text-accent">
                      <span className="font-mono text-accent">{recycleTotal}</span> 张在回收站
                    </Link>
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        {view === 'mine' && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="glass-pill inline-flex cursor-pointer items-center gap-2 self-start rounded-full px-5 py-2.5 text-[13px] text-ink transition-all hover:border-accent/50 hover:text-accent active:scale-[0.98] sm:self-auto"
          >
            <Plus className="h-4 w-4 text-accent" />
            <span>新建相册</span>
          </button>
        )}
      </div>

      {/* Fluid Category Filter Ribbon */}
      {!loadError && (
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: null as number | null, name: '全部', count: albums.length },
              ...categories.map((c) => ({
                id: c.id as number | null,
                name: c.name,
                count: albums.filter((a) => a.categoryId === c.id).length,
              })),
            ].map((item) => {
              const active = activeCat === item.id;
              return (
                <button
                  key={item.id ?? 'all'}
                  type="button"
                  onClick={() => setActiveCat(item.id)}
                  className={`relative isolate cursor-pointer rounded-full px-4 py-1.5 text-[13px] transition-colors ${
                    active
                      ? 'font-medium text-on-accent'
                      : 'glass-pill text-ink-secondary hover:border-accent/35 hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`cat-active-pill-${view}`}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="absolute inset-0 z-0 rounded-full bg-accent shadow-[0_6px_18px_-4px_var(--sg-halo-warm)]"
                    />
                  )}
                  <span className="relative z-10">{item.name}</span>
                  <span
                    className={`relative z-10 ml-1.5 font-mono text-[11px] tabular-nums ${
                      active ? 'opacity-80' : 'text-muted'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'updated' ? 'count' : 'updated'))}
            className="glass-pill inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-xs text-ink-secondary transition-colors hover:border-accent/40 hover:text-ink"
          >
            <ArrowDownUp className="h-3.5 w-3.5 text-accent" />
            <span>{sortBy === 'updated' ? '按最近更新' : '按照片数量'}</span>
          </button>
        </div>
      )}

      {/* Loading / Error / Grid */}
      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="glass-surface h-[400px] animate-pulse rounded-[22px] md:col-span-2" />
          <div className="glass-surface h-[400px] animate-pulse rounded-[22px]" />
          <div className="glass-surface h-[340px] animate-pulse rounded-[22px]" />
          <div className="glass-surface h-[340px] animate-pulse rounded-[22px]" />
        </div>
      ) : loadError ? (
        <div className="glass-surface mt-8 flex flex-col items-center justify-center rounded-[26px] px-6 py-20 text-center">
          <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full border border-status-danger/35 bg-status-danger/12 text-status-danger">
            <AlertCircle className="h-5 w-5" />
          </span>
          <h2 className="font-serif text-xl text-ink">相册加载失败</h2>
          <p className="mt-2 max-w-md text-xs text-muted">{loadError}</p>
          <button
            type="button"
            onClick={() => void fetchAll()}
            className="mt-5 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-medium text-on-accent hover:brightness-105"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>重新加载</span>
          </button>
        </div>
      ) : view === 'public' && filtered.length === 0 ? (
        <div className="glass-surface mt-8 flex flex-col items-center justify-center rounded-[26px] px-6 py-20 text-center">
          <div className="font-serif text-xl text-ink">
            {searchQuery.trim() || activeCat != null ? '当前筛选条件下暂无公开相册' : '公开广场暂时还没有相册'}
          </div>
          <p className="mt-2 text-xs text-muted">
            {searchQuery.trim() || activeCat != null
              ? '可以切换其他分类或清空搜索关键词试试'
              : '将自己的相册设为「公开」后，即可在这里展示与交流'}
          </p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {filtered.map((album, idx) => (
            <AlbumCard
              key={album.id}
              album={album}
              index={idx}
              featured={idx === 0 && filtered.length >= 2}
              showOwner={view === 'public'}
            />
          ))}

          {view === 'mine' && (
            <motion.button
              type="button"
              onClick={() => setModalOpen(true)}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.52, delay: filtered.length * 0.045 }}
              className="glass-surface glass-card-hover group flex min-h-[300px] cursor-pointer flex-col items-center justify-center rounded-[22px] border-dashed border-hairline-strong p-8 text-center"
            >
              <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-accent/35 bg-accent/10 text-accent shadow-[0_0_32px_4px_var(--sg-halo-warm)] transition-transform duration-500 group-hover:scale-110">
                <Plus className="h-6 w-6" />
              </div>
              <div className="font-serif text-lg font-medium text-ink">创建新相册</div>
              <p className="mt-2 max-w-[220px] text-xs leading-relaxed text-muted">
                新建相册默认仅自己可见，可随时调整为公开分享
              </p>
            </motion.button>
          )}
        </div>
      )}

      {!loading && !loadError && view === 'mine' && filtered.length === 0 && (
        <div className="mt-6 text-center text-xs text-muted">
          {searchQuery.trim() || activeCat != null
            ? '当前筛选条件下暂无相册，可清空筛选或点击上方卡片新建。'
            : '还没有相册，点击上方卡片即可新建第一本。'}
        </div>
      )}

      {view === 'mine' && (
        <AlbumModal
          open={modalOpen}
          categories={categories}
          onClose={() => setModalOpen(false)}
          onSubmit={handleCreateAlbum}
        />
      )}
    </PageTransition>
  );
};
