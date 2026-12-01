import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { useToast } from '../hooks/useToast';

export interface ToastContainerProps {
  readonly className?: string;
}

export const ToastContainer: React.FC<Readonly<ToastContainerProps>> = ({ className = '' }) => {
  const { toasts, dismissToast } = useToast();

  return (
    <div
      className={`pointer-events-none fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2 ${className}`}
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            type="button"
            onClick={() => dismissToast(t.id)}
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="glass-surface pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-[13px] text-ink"
          >
            {t.tone === 'success' && <CheckCircle2 className="h-4 w-4 text-status-public" />}
            {t.tone === 'error' && <AlertCircle className="h-4 w-4 text-status-danger" />}
            {t.tone === 'default' && <Info className="h-4 w-4 text-accent" />}
            <span>{t.message}</span>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
};
