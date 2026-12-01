import React, { createContext, useCallback, useContext, useState } from 'react';

export interface ToastItem {
  readonly id: number;
  readonly message: string;
  readonly tone: 'default' | 'success' | 'error';
}

interface ToastContextValue {
  readonly toasts: readonly ToastItem[];
  readonly pushToast: (message: string, tone?: ToastItem['tone']) => void;
  readonly dismissToast: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
let seq = 1;

export interface ToastProviderProps {
  readonly children: React.ReactNode;
}

export const ToastProvider: React.FC<Readonly<ToastProviderProps>> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'default') => {
      const id = seq++;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => dismissToast(id), 2800);
    },
    [dismissToast],
  );

  return (
    <ToastContext.Provider value={{ toasts, pushToast, dismissToast }}>
      {children}
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
