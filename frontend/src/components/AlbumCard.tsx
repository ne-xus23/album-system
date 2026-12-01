import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ImageOff, Lock } from 'lucide-react';
import { formatDateShort } from '../data/apiClient';
import type { Album } from '../data/types';
import { useTheme } from '../hooks/useTheme';

export interface AlbumCardProps {
  readonly album: Album;
  readonly featured?: boolean;
  readonly index: number;
  readonly showOwner?: boolean;
}

export const AlbumCard: React.FC<Readonly<AlbumCardProps>> = ({
  album,
  featured = false,
  index,
  showOwner = false,
}) => {
  const { setAmbientImage } = useTheme();
  const isPublic = album.visibility === 1;

  const badge = (
    <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] text-ink">
      {isPublic ? (
        <span className="h-1.5 w-1.5 rounded-full bg-status-public shadow-[0_0_8px_var(--sg-public)]" />
      ) : (
        <Lock className="h-3 w-3 text-accent" />
      )}
      <span>{isPublic ? '公开' : '私密'}</span>
      <span className="text-muted">·</span>
      <span className="tabular-nums">{album.photoCount} 张</span>
    </span>
  );

  if (featured) {
    return (
      <motion.article
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: index * 0.045, ease: [0.22, 1, 0.36, 1] }}
        onMouseEnter={() => setAmbientImage(album.coverUrl)}
        onMouseLeave={() => setAmbientImage(null)}
        className="glass-surface glass-card-hover hero-glow-halo group relative overflow-hidden rounded-[22px] md:col-span-2"
      >
        <Link
          to={`/albums/${album.id}`}
          state={{ from: showOwner ? 'public' : 'mine' }}
          className="relative block h-full min-h-[380px] sm:min-h-[430px]"
        >
          {album.coverUrl ? (
            <img
              src={album.coverUrl}
              alt={album.name}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-void text-muted">
              <ImageOff className="h-10 w-10 opacity-40" />
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/20" />

          <div className="relative z-10 flex items-center justify-between p-5">
            <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              最近更新
            </span>
            {badge}
          </div>

          <div className="absolute inset-x-4 bottom-4 z-10 sm:inset-x-5 sm:bottom-5">
            <div className="glass-surface rounded-2xl p-4 sm:p-5">
              <div className="mb-2 flex flex-wrap items-center gap-2.5">
                <span className="rounded-full border border-accent/35 bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
                  {album.categoryName || '未分类'}
                </span>
                {showOwner && (
                  <span className="ml-auto text-xs text-ink-secondary">作者：{album.ownerNickname}</span>
                )}
              </div>
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <h2 className="font-serif text-2xl font-medium tracking-tight text-ink sm:text-[26px]">
                    {album.name}
                  </h2>
                  <p className="mt-1 text-xs text-ink-secondary tabular-nums">
                    {isPublic ? '公开可见' : '仅自己可见'} · 共 {album.photoCount} 张照片
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-muted tabular-nums">
                  <span>{formatDateShort(album.updatedAt)}</span>
                  <ArrowRight className="h-4 w-4 text-accent transition-transform duration-300 group-hover:translate-x-1" />
                </div>
              </div>
            </div>
          </div>
        </Link>
      </motion.article>
    );
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.52, delay: index * 0.045, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => setAmbientImage(album.coverUrl)}
      onMouseLeave={() => setAmbientImage(null)}
      className="glass-surface glass-card-hover group flex flex-col overflow-hidden rounded-[22px]"
    >
      <Link
        to={`/albums/${album.id}`}
        state={{ from: showOwner ? 'public' : 'mine' }}
        className="flex h-full flex-col"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-void">
          {album.coverUrl ? (
            <img
              src={album.coverUrl}
              alt={album.name}
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted">
              <ImageOff className="h-8 w-8 opacity-35" />
              <span className="text-xs">暂无封面</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/15 opacity-80" />
          <div className="absolute right-3.5 top-3.5">{badge}</div>
        </div>

        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
                {album.categoryName || '未分类'}
              </span>
            </div>
            <h3 className="font-serif text-[19px] font-medium tracking-tight text-ink transition-colors group-hover:text-accent">
              {album.name}
            </h3>
            <p className="mt-1.5 text-xs text-ink-secondary tabular-nums">
              {isPublic ? '公开可见' : '仅自己可见'} · {album.photoCount} 张照片
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-hairline pt-3 font-mono text-[11px] text-muted tabular-nums">
            <span>{showOwner ? `作者 · ${album.ownerNickname}` : '最近更新'}</span>
            <span>{formatDateShort(album.updatedAt)}</span>
          </div>
        </div>
      </Link>
    </motion.article>
  );
};
