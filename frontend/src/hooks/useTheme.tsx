import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light';

interface ThemeContextValue {
  readonly mode: ThemeMode;
  readonly ambientImage: string | null;
  readonly toggleMode: (ev?: React.MouseEvent) => void;
  readonly setAmbientImage: (url: string | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const MODE_KEY = 'shiguang.spa.mode';

function applyHtmlMode(mode: ThemeMode): void {
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(mode);
}

export interface ThemeProviderProps {
  readonly children: React.ReactNode;
}

export const ThemeProvider: React.FC<Readonly<ThemeProviderProps>> = ({ children }) => {
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      /* ignore */
    }
    return 'dark';
  });
  const [ambientImage, setAmbientImage] = useState<string | null>(null);

  useEffect(() => {
    applyHtmlMode(mode);
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* ignore */
    }
  }, [mode]);

  const toggleMode = useCallback(
    (ev?: React.MouseEvent) => {
      const next: ThemeMode = mode === 'dark' ? 'light' : 'dark';
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!doc.startViewTransition || reduced) {
        setMode(next);
        return;
      }

      const x = ev ? ev.clientX : window.innerWidth - 60;
      const y = ev ? ev.clientY : 36;
      const endR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

      const vt = doc.startViewTransition(() => {
        applyHtmlMode(next);
        setMode(next);
      });

      vt.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endR}px at ${x}px ${y}px)`],
            },
            {
              duration: 520,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          );
        })
        .catch(() => {
          /* fallback already applied */
        });
    },
    [mode],
  );

  return (
    <ThemeContext.Provider value={{ mode, ambientImage, toggleMode, setAmbientImage }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
