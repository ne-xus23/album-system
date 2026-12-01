import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly tone?: 'danger' | 'accent';
  readonly loading?: boolean;
  readonly onConfirm: () => void | Promise<void>;
  readonly onCancel: () => void;
}

export const ConfirmDialog: React.FC<Readonly<ConfirmDialogProps>> = ({
  open,
  title,
  description,
  confirmLabel = '确认',
  cancelLabel = '取消',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => {
            if (!loading) onCancel();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-surface w-full max-w-md rounded-3xl p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                    tone === 'danger'
                      ? 'border-status-danger/35 bg-status-danger/12 text-status-danger'
                      : 'border-accent/35 bg-accent-soft text-accent'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <div>
                  <h2 id="confirm-dialog-title" className="font-serif text-lg font-medium text-ink">
                    {title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{description}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                aria-label="关闭弹窗"
                className="glass-pill inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:text-ink disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="glass-pill cursor-pointer rounded-full px-4 py-2 text-xs text-ink-secondary hover:text-ink disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onConfirm()}
                className={`cursor-pointer rounded-full px-5 py-2 text-xs font-medium transition-all hover:brightness-105 disabled:opacity-50 ${
                  tone === 'danger'
                    ? 'bg-status-danger text-white'
                    : 'bg-accent text-on-accent'
                }`}
              >
                {loading ? '处理中…' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
