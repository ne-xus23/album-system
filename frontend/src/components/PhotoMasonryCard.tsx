import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, MessageSquare, Star, Trash2 } from 'lucide-react';
import { formatBytes } from '../data/apiClient';
import type { Photo } from '../data/types';
import { useTheme } from '../hooks/useTheme';

export interface PhotoMasonryCardProps {
  readonly photo: Photo;
  readonly index: number;
  readonly displayNumber?: number;
  readonly isCover: boolean;
  readonly canManage: boolean;
  readonly onSetCover: (photoId: number) => void;
  readonly onClearCover: () => void;
  readonly onDelete: (photoId: number) => void;
}

export const PhotoMasonryCard: React.FC<Readonly<PhotoMasonryCardProps>> = ({
  photo,
  index,
  displayNumber,
  isCover,
  canManage,
  onSetCover,
  onClearCover,
  onDelete,
}) => {
  const { setAmbientImage } = useTheme();
  const displayName = photo.originalName.replace(/\.[^.]+$/, '');
  const seqNo = displayNumber ?? index + 1;

  return (
    <motion.figure
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.48, delay: Math.min(index * 0.04, 0.36), ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => setAmbientImage(photo.thumbUrl || photo.url)}
      onMouseLeave={() => setAmbientImage(null)}
      className="glass-surface glass-card-hover group mb-5 break-inside-avoid overflow-hidden rounded-[20px]"
    >
      <div className="relative overflow-hidden bg-void">
        <Link to={`/photos/${photo.id}`} className="block">
          <img
            src={photo.thumbUrl || photo.url}
            alt={displayName}
            loading="lazy"
            className="w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        </Link>

        {/* Top badges */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between">
          {isCover ? (
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-[10.5px] font-medium text-on-accent shadow-sm">
              封面
            </span>
          ) : (
            <span />
          )}
          <span className="glass-pill rounded-full px-2 py-0.5 font-mono text-[10px] text-ink opacity-0 transition-opacity duration-300 group-hover:opacity-100 tabular-nums">
            #{String(seqNo).padStart(3, '0')}
          </span>
        </div>

        {/* Hover action strip */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/35 to-transparent px-3.5 pb-3 pt-8 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
          <span className="font-mono text-[10px] text-white/85 tabular-nums">
            {photo.width}×{photo.height} · {formatBytes(photo.sizeBytes)}
          </span>
          <div className="flex items-center gap-1.5">
            <Link
              to={`/photos/${photo.id}`}
              title="沉浸查看大图"
              className="glass-pill inline-flex h-7 w-7 items-center justify-center rounded-full text-white hover:text-accent"
            >
              <Eye className="h-3.5 w-3.5" />
            </Link>
            {canManage && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  if (isCover) {
                    onClearCover();
                  } else {
                    onSetCover(photo.id);
                  }
                }}
                title={isCover ? '取消自定义封面（恢复默认）' : '设为相册封面'}
                aria-label={isCover ? '取消自定义封面' : '设为相册封面'}
                className={`glass-pill inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  isCover
                    ? 'border-accent/60 bg-accent/25 text-accent hover:bg-accent/35'
                    : 'text-white hover:text-accent'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${isCover ? 'fill-current' : ''}`} />
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onDelete(photo.id);
                }}
                title="移入回收站"
                className="glass-pill inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white hover:text-status-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <figcaption className="flex items-center justify-between gap-2 px-4 py-3">
        <Link
          to={`/photos/${photo.id}`}
          className="truncate font-serif text-sm font-medium text-ink transition-colors hover:text-accent"
        >
          {displayName}
        </Link>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-muted tabular-nums">
          {photo.commentCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              {photo.commentCount}
            </span>
          )}
          <span>{photo.createdAt.slice(5, 10)}</span>
        </div>
      </figcaption>
    </motion.figure>
  );
};
