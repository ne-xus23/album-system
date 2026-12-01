import React from 'react';
import { BRAND_META } from '../data/mockData';

export interface FooterProps {
  readonly className?: string;
}

export const Footer: React.FC<Readonly<FooterProps>> = ({ className = '' }) => {
  return (
    <footer
      className={`relative z-10 mx-auto mt-16 w-full max-w-[1380px] border-t border-hairline px-4 py-7 sm:px-6 lg:px-8 ${className}`}
    >
      <div className="flex flex-col items-center justify-between gap-3 text-xs text-muted sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="text-ink-secondary">{BRAND_META.name}</span>
          <span>·</span>
          <span>{BRAND_META.tagline}</span>
        </div>
        <div className="flex items-center gap-3">
          <span>{BRAND_META.footerNote}</span>
          <span className="font-mono text-[11px] text-muted">{BRAND_META.version}</span>
        </div>
      </div>
    </footer>
  );
};
