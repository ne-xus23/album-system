import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Globe2, Lock, X } from 'lucide-react';
import type { Album, Category } from '../data/types';

export interface AlbumModalProps {
  readonly open: boolean;
  readonly categories: readonly Category[];
  readonly initialAlbum?: Album | null;
  readonly onClose: () => void;
  readonly onSubmit: (payload: { name: string; categoryId: number | null; visibility: 0 | 1 }) => Promise<void>;
}

export const AlbumModal: React.FC<Readonly<AlbumModalProps>> = ({
  open,
  categories,
  initialAlbum = null,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [visibility, setVisibility] = useState<0 | 1>(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(initialAlbum?.name ?? '');
      setCategoryId(initialAlbum?.categoryId != null ? String(initialAlbum.categoryId) : '');
      setVisibility(initialAlbum?.visibility ?? 0);
      setError('');
    }
  }, [open, initialAlbum]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('请填写相册名称');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        name: trimmed,
        categoryId: categoryId ? Number(categoryId) : null,
        visibility,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          onClick={() => {
            if (!saving) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 280, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-surface w-full max-w-md rounded-3xl p-6"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-serif text-xl font-medium text-ink">
                {initialAlbum ? '编辑相册' : '新建相册'}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="glass-pill inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted hover:text-ink disabled:opacity-45"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-secondary">相册名称</label>
                <input
                  type="text"
                  maxLength={30}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：南师秋色、樱花季"
                  autoFocus
                  className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-secondary">分类归档</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-2xl border border-hairline bg-void/80 px-4 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
                >
                  <option value="">暂不分类</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-medium text-ink-secondary">可见范围</label>
                  <span className="text-[11px] text-accent">
                    当前：{visibility === 0 ? '私密（仅自己可见）' : '公开（广场展示）'}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="相册可见范围"
                  className="grid grid-cols-2 gap-2 rounded-2xl border border-hairline bg-void/60 p-1.5"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={visibility === 0}
                    onClick={() => setVisibility(0)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs transition-all ${
                      visibility === 0
                        ? 'bg-accent text-on-accent shadow-[0_6px_18px_-6px_var(--sg-halo-warm)]'
                        : 'text-ink-secondary hover:bg-white/[0.04] hover:text-ink'
                    }`}
                  >
                    <Lock className="h-4 w-4 shrink-0" />
                    <div>
                      <div className="font-medium">私密</div>
                      <div className={`text-[10.5px] ${visibility === 0 ? 'opacity-85' : 'text-muted'}`}>
                        仅自己可见
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={visibility === 1}
                    onClick={() => setVisibility(1)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs transition-all ${
                      visibility === 1
                        ? 'bg-accent text-on-accent shadow-[0_6px_18px_-6px_var(--sg-halo-warm)]'
                        : 'text-ink-secondary hover:bg-white/[0.04] hover:text-ink'
                    }`}
                  >
                    <Globe2 className="h-4 w-4 shrink-0" />
                    <div>
                      <div className="font-medium">公开</div>
                      <div className={`text-[10.5px] ${visibility === 1 ? 'opacity-85' : 'text-muted'}`}>
                        广场展示与评论
                      </div>
                    </div>
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-muted">
                  {visibility === 0
                    ? '新建相册默认私密，只有你自己登录后可浏览，后续可随时改为公开。'
                    : '公开后其他登录用户可在公开广场浏览本相册并发表评论。'}
                </p>
              </div>

              {error && <p className="text-xs text-status-danger">{error}</p>}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="glass-pill cursor-pointer rounded-full px-4 py-2 text-xs text-ink-secondary hover:text-ink"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="cursor-pointer rounded-full bg-accent px-5 py-2 text-xs font-medium text-on-accent transition-all hover:brightness-105 disabled:opacity-50"
                >
                  {saving ? '保存中…' : initialAlbum ? '保存修改' : '创建相册'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
