import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  Reply,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { apiRequest, formatBytes, formatDateTime, isUnauthorizedError } from '../data/apiClient';
import type { Album, CommentItem, PageResult, Photo } from '../data/types';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';

export interface PhotoLightboxPageProps {
  readonly className?: string;
}

const FILMSTRIP_SIZE = 60;

export const PhotoLightboxPage: React.FC<Readonly<PhotoLightboxPageProps>> = ({ className = '' }) => {
  const { id } = useParams();
  const photoId = Number(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const { setAmbientImage } = useTheme();
  const activeThumbRef = useRef<HTMLButtonElement | null>(null);
  const commentInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [photo, setPhoto] = useState<Photo | null>(null);
  const [isCover, setIsCover] = useState<boolean>(false);
  const [siblings, setSiblings] = useState<Photo[]>([]);
  const [filmstripPage, setFilmstripPage] = useState<number>(1);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [sending, setSending] = useState(false);
  const [direction, setDirection] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Confirm modal states
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(false);
  const [pendingDeleteComment, setPendingDeleteComment] = useState<CommentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // F8: immediately reset comment composer state whenever photoId changes
  useEffect(() => {
    setReplyTo(null);
    setCommentText('');
  }, [photoId]);

  const loadPhoto = useCallback(async () => {
    if (!photoId || Number.isNaN(photoId)) {
      setLoadError('照片编号无效');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [p, cms] = await Promise.all([
        apiRequest<Photo>('GET', `/api/photos/${photoId}`),
        apiRequest<CommentItem[]>('GET', `/api/photos/${photoId}/comments`),
      ]);
      setPhoto(p);
      setComments(cms);
      setAmbientImage(p.url);
      const filmPage = p.albumIndex ? Math.ceil(p.albumIndex / FILMSTRIP_SIZE) : 1;
      setFilmstripPage(filmPage);
      const [list, al] = await Promise.all([
        apiRequest<PageResult<Photo>>(
          'GET',
          `/api/albums/${p.albumId}/photos?page=${filmPage}&size=${FILMSTRIP_SIZE}`,
        ),
        apiRequest<Album>('GET', `/api/albums/${p.albumId}`),
      ]);
      setSiblings([...list.items]);
      setIsCover(al.coverPhotoId === p.id);
    } catch (e) {
      if (isUnauthorizedError(e)) return;
      const msg = e instanceof Error ? e.message : '照片加载失败';
      setLoadError(msg);
      pushToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [photoId, pushToast, setAmbientImage]);

  useEffect(() => {
    void loadPhoto();
    return () => setAmbientImage(null);
  }, [loadPhoto, setAmbientImage]);

  useEffect(() => {
    activeThumbRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [photo?.id, siblings]);

  const goPhoto = useCallback(
    (targetId: number | null | undefined, dir: number) => {
      if (!targetId) return;
      setDirection(dir);
      navigate(`/photos/${targetId}`, { replace: true });
    },
    [navigate],
  );

  const hasConfirmOpen = confirmDeletePhoto || pendingDeleteComment !== null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hasConfirmOpen) return;
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'INPUT') {
        return;
      }
      if (e.key === 'ArrowLeft' && photo?.prevId) goPhoto(photo.prevId, -1);
      if (e.key === 'ArrowRight' && photo?.nextId) goPhoto(photo.nextId, 1);
      if (e.key === 'Escape' && photo) navigate(`/albums/${photo.albumId}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photo, goPhoto, navigate, hasConfirmOpen]);

  const groupedComments = useMemo(() => {
    const roots = comments.filter((c) => c.parentId == null);
    const repliesMap = new Map<number, CommentItem[]>();
    comments
      .filter((c) => c.parentId != null)
      .forEach((r) => {
        const key = r.parentId as number;
        const arr = repliesMap.get(key) ?? [];
        arr.push(r);
        repliesMap.set(key, arr);
      });
    return { roots, repliesMap };
  }, [comments]);

  const handleToggleCover = async () => {
    if (!photo) return;
    try {
      if (isCover) {
        await apiRequest<null>('DELETE', `/api/albums/${photo.albumId}/cover`);
        setIsCover(false);
        pushToast('已取消自定义封面，恢复默认封面', 'default');
      } else {
        await apiRequest<null>('PUT', `/api/albums/${photo.albumId}/cover`, { photoId: photo.id });
        setIsCover(true);
        pushToast('已设为相册封面', 'success');
      }
    } catch (e) {
      if (!isUnauthorizedError(e)) {
        pushToast(e instanceof Error ? e.message : '操作失败', 'error');
      }
    }
  };

  const confirmDeletePhotoAction = async () => {
    if (!photo) return;
    setDeleting(true);
    try {
      await apiRequest<null>('DELETE', `/api/photos/${photo.id}`);
      pushToast('已移入回收站（30 天内可恢复）', 'success');
      setConfirmDeletePhoto(false);
      navigate(`/albums/${photo.albumId}`);
    } catch (e) {
      if (!isUnauthorizedError(e)) {
        pushToast(e instanceof Error ? e.message : '删除失败', 'error');
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photo) return;
    const text = commentText.trim();
    if (!text) return;
    setSending(true);
    try {
      await apiRequest<CommentItem>('POST', `/api/photos/${photo.id}/comments`, {
        content: text,
        parentId: replyTo ? replyTo.id : null,
      });
      setCommentText('');
      setReplyTo(null);
      const cms = await apiRequest<CommentItem[]>('GET', `/api/photos/${photo.id}/comments`);
      setComments(cms);
      pushToast('评论已发布', 'success');
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        pushToast(err instanceof Error ? err.message : '发送失败', 'error');
      }
    } finally {
      setSending(false);
    }
  };

  const confirmDeleteCommentAction = async () => {
    if (!photo || !pendingDeleteComment) return;
    setDeleting(true);
    try {
      await apiRequest<null>('DELETE', `/api/comments/${pendingDeleteComment.id}`);
      const cms = await apiRequest<CommentItem[]>('GET', `/api/photos/${photo.id}/comments`);
      setComments(cms);
      if (replyTo?.id === pendingDeleteComment.id) {
        setReplyTo(null);
      }
      setPendingDeleteComment(null);
      pushToast('评论已删除', 'default');
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        pushToast(err instanceof Error ? err.message : '删除失败', 'error');
      }
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !photo) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-sm text-muted">
        加载中…
      </div>
    );
  }

  if (loadError || !photo) {
    return (
      <div className="mx-auto flex min-h-[100dvh] max-w-lg items-center justify-center px-4">
        <div className="glass-surface w-full rounded-[26px] px-6 py-14 text-center">
          <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full border border-status-danger/35 bg-status-danger/12 text-status-danger">
            <AlertCircle className="h-5 w-5" />
          </span>
          <h1 className="font-serif text-xl text-ink">照片加载失败</h1>
          <p className="mt-2 text-xs text-muted">{loadError || '照片不存在或暂无查看权限'}</p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadPhoto()}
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
              <span>返回相册</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const title = photo.originalName.replace(/\.[^.]+$/, '');
  const currentSiblingIdx = siblings.findIndex((s) => s.id === photo.id);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      className={`flex min-h-[100dvh] flex-col lg:h-[100dvh] lg:flex-row lg:overflow-hidden ${className}`}
    >
      {/* Left 68% Cinema Darkroom Stage */}
      <div className="relative flex flex-1 flex-col justify-between px-4 py-4 sm:px-6 sm:py-5 lg:w-[68%]">
        {/* Floating Top Overlay Controls */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2">
          <div className="glass-pill flex items-center gap-3 rounded-full px-4 py-2 text-xs">
            <Link
              to={`/albums/${photo.albumId}`}
              className="inline-flex items-center gap-1.5 text-ink hover:text-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回 · {photo.albumName || '相册'}</span>
            </Link>
            {photo.albumIndex != null && photo.albumTotal != null && (
              <>
                <span className="text-hairline-strong">|</span>
                <span className="font-mono text-[11px] text-accent tabular-nums">
                  {String(photo.albumIndex).padStart(2, '0')} / {String(photo.albumTotal).padStart(2, '0')}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {photo.mine && (
              <button
                type="button"
                onClick={() => void handleToggleCover()}
                title={isCover ? '点击取消自定义封面，恢复默认首图' : '设为相册封面'}
                aria-label={isCover ? '取消封面' : '设为封面'}
                className={`glass-pill inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs transition-colors ${
                  isCover
                    ? 'border-accent/55 bg-accent-soft text-accent hover:brightness-105'
                    : 'text-ink-secondary hover:border-accent/40 hover:text-accent'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${isCover ? 'fill-current' : ''}`} />
                <span className="hidden sm:inline">{isCover ? '取消封面' : '设为封面'}</span>
              </button>
            )}
            <a
              href={photo.url}
              download={photo.originalName}
              className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs text-ink-secondary hover:border-accent/40 hover:text-ink"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">下载原图</span>
            </a>
            {photo.mine && (
              <button
                type="button"
                onClick={() => setConfirmDeletePhoto(true)}
                className="glass-pill inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs text-ink-secondary hover:border-status-danger/50 hover:text-status-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">删除照片</span>
              </button>
            )}
            <Link
              to={`/albums/${photo.albumId}`}
              title="关闭大图预览"
              className="glass-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary hover:text-ink"
            >
              <X className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Center Main Photo Canvas with Ambient Halo & Directional Transition */}
        <div className="relative my-4 flex flex-1 items-center justify-center overflow-hidden">
          {photo.prevId && (
            <button
              type="button"
              onClick={() => goPhoto(photo.prevId, -1)}
              aria-label="上一张"
              className="glass-pill absolute left-2 z-20 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink transition-transform hover:scale-105 hover:border-accent/50 hover:text-accent sm:left-4"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={photo.id}
              custom={direction}
              initial={{ opacity: 0, x: direction * 36, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: direction * -28, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 240, damping: 28 }}
              className="relative flex max-h-[68dvh] max-w-[86%] items-center justify-center"
            >
              <div
                className="pointer-events-none absolute -inset-8 -z-10 rounded-full opacity-45 blur-3xl"
                style={{
                  backgroundImage: `url(${photo.url})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              />
              <img
                src={photo.url}
                alt={title}
                className="max-h-[68dvh] max-w-full rounded-[18px] border border-hairline object-contain shadow-[0_32px_80px_-20px_rgba(0,0,0,0.75)]"
              />
            </motion.div>
          </AnimatePresence>

          {photo.nextId && (
            <button
              type="button"
              onClick={() => goPhoto(photo.nextId, 1)}
              aria-label="下一张"
              className="glass-pill absolute right-2 z-20 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink transition-transform hover:scale-105 hover:border-accent/50 hover:text-accent sm:right-4"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Bottom Floating Filmstrip Dock */}
        {siblings.length > 1 && (
          <div className="relative z-20 mx-auto max-w-full overflow-x-auto">
            <div className="glass-surface inline-flex items-center gap-2 rounded-2xl p-2">
              {siblings.map((s, idx) => {
                const active = s.id === photo.id;
                const absNo = (filmstripPage - 1) * FILMSTRIP_SIZE + idx + 1;
                const dir = currentSiblingIdx >= 0 ? (idx < currentSiblingIdx ? -1 : 1) : 1;
                return (
                  <button
                    key={s.id}
                    ref={active ? activeThumbRef : null}
                    type="button"
                    onClick={() => goPhoto(s.id, dir)}
                    className={`relative h-12 w-16 shrink-0 cursor-pointer overflow-hidden rounded-xl border transition-all ${
                      active
                        ? 'scale-105 border-accent ring-2 ring-accent/40'
                        : 'border-transparent opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={s.thumbUrl || s.url}
                      alt={s.originalName}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-0.5 right-1 font-mono text-[9px] text-white/90 drop-shadow tabular-nums">
                      {String(absNo).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right 32% Frosted Glass Inspector & Comment Drawer */}
      <aside className="glass-surface flex w-full flex-col border-t border-hairline lg:h-full lg:w-[400px] lg:border-l lg:border-t-0 xl:w-[430px]">
        {/* Photo Title & Metadata */}
        <div className="border-b border-hairline p-6">
          <div className="flex items-center justify-between gap-2">
            <h1 className="truncate font-serif text-xl font-medium text-ink">{title}</h1>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl border border-hairline bg-void/45 p-4">
            <div>
              <div className="text-[11px] text-muted">尺寸</div>
              <div className="mt-0.5 font-mono text-xs text-ink tabular-nums">
                {photo.width} × {photo.height} px
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted">大小</div>
              <div className="mt-0.5 font-mono text-xs text-ink tabular-nums">{formatBytes(photo.sizeBytes)}</div>
            </div>
            <div>
              <div className="text-[11px] text-muted">上传时间</div>
              <div className="mt-0.5 font-mono text-xs text-ink tabular-nums">{formatDateTime(photo.createdAt)}</div>
            </div>
            <div>
              <div className="text-[11px] text-muted">所属相册</div>
              <div className="mt-0.5 truncate text-xs text-ink">{photo.albumName || '—'}</div>
            </div>
          </div>
        </div>

        {/* Single-Level Comment Thread */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-medium text-ink">
              评论
              <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[11px] text-accent tabular-nums">
                {comments.length}
              </span>
            </h2>
            <span className="text-[11px] text-muted">支持回复主楼</span>
          </div>

          {groupedComments.roots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-hairline py-10 text-center text-xs text-muted">
              还没有评论，来写下第一条留言吧
            </div>
          ) : (
            <div className="space-y-5">
              {groupedComments.roots.map((root) => {
                const replies = groupedComments.repliesMap.get(root.id) ?? [];
                const canDelRoot = Boolean(user && (root.userId === user.id || photo.mine || user.admin));
                return (
                  <div key={root.id} className="space-y-3">
                    <div className="flex gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent/30 bg-accent/10 font-serif text-xs text-accent">
                        {(root.nickname || '?').slice(0, 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-ink">{root.nickname}</span>
                          <span className="font-mono text-[10px] text-muted tabular-nums">
                            {formatDateTime(root.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink-secondary">
                          {root.content}
                        </p>
                        <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(root);
                              window.setTimeout(() => commentInputRef.current?.focus(), 20);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 hover:text-accent"
                          >
                            <Reply className="h-3 w-3" />
                            回复
                          </button>
                          {canDelRoot && (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteComment(root)}
                              className="cursor-pointer hover:text-status-danger"
                            >
                              删除
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {replies.length > 0 && (
                      <div className="ml-8 space-y-2.5 border-l border-hairline pl-3.5">
                        {replies.map((rep) => {
                          const canDelRep = Boolean(user && (rep.userId === user.id || photo.mine || user.admin));
                          return (
                            <div key={rep.id} className="flex gap-2.5">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-hairline bg-void text-[10px] text-ink-secondary">
                                {(rep.nickname || '?').slice(0, 1)}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium text-ink">{rep.nickname}</span>
                                  <span className="font-mono text-[10px] text-muted tabular-nums">
                                    {formatDateTime(rep.createdAt)}
                                  </span>
                                </div>
                                <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-secondary">
                                  {rep.content}
                                </p>
                                {canDelRep && (
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteComment(rep)}
                                    className="mt-1 cursor-pointer text-[11px] text-muted hover:text-status-danger"
                                  >
                                    删除
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Pinned Glass Composer */}
        <form onSubmit={handleSendComment} className="border-t border-hairline p-4">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-xl bg-accent-soft px-3 py-1.5 text-xs text-accent">
              <span className="truncate">回复 @{replyTo.nickname}：{replyTo.content}</span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="ml-2 cursor-pointer hover:opacity-75"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2 rounded-2xl border border-hairline bg-void/65 p-2.5 focus-within:border-accent/60">
            <textarea
              ref={commentInputRef}
              rows={2}
              maxLength={500}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && commentText.trim() && !sending) {
                  e.preventDefault();
                  void handleSendComment(e);
                }
              }}
              placeholder={replyTo ? `回复 ${replyTo.nickname}…` : '写下此刻的感受或评论…'}
              className="flex-1 resize-none bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none"
            />
            <div className="flex flex-col items-end gap-1.5">
              {commentText.length > 0 && (
                <span className="font-mono text-[10px] text-muted tabular-nums">
                  {commentText.length}/500
                </span>
              )}
              <button
                type="submit"
                disabled={sending || !commentText.trim()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-accent px-4 py-2 text-xs font-medium text-on-accent transition-all hover:brightness-105 disabled:opacity-45"
              >
                <span>发送</span>
                <Send className="h-3 w-3" />
              </button>
            </div>
          </div>
        </form>
      </aside>

      <ConfirmDialog
        open={confirmDeletePhoto}
        title="将照片移入回收站？"
        description={`「${title}」将从当前相册移入回收站，30 天内可在回收站恢复。`}
        confirmLabel="移入回收站"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDeletePhotoAction}
        onCancel={() => setConfirmDeletePhoto(false)}
      />

      <ConfirmDialog
        open={pendingDeleteComment !== null}
        title="确定删除这条评论？"
        description="删除后无法恢复。若为主评论，其下的回复将一并删除。"
        confirmLabel="确认删除"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDeleteCommentAction}
        onCancel={() => setPendingDeleteComment(null)}
      />
    </motion.div>
  );
};
