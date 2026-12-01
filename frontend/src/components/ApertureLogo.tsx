import React from 'react';

export interface ApertureLogoProps {
  readonly size?: number;
  readonly className?: string;
}

export const ApertureLogo: React.FC<Readonly<ApertureLogoProps>> = ({ size = 34, className = '' }) => {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border border-accent/35 bg-accent/10 text-accent shadow-[0_0_20px_-4px_var(--sg-halo-warm)] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 28 28" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="14" cy="14" r="10.5" strokeOpacity="0.85" />
        <circle cx="14" cy="14" r="4.2" />
        <path d="M14 3.5L17.4 10.6" strokeLinecap="round" strokeOpacity="0.7" />
        <path d="M23.1 8.8L18.1 14" strokeLinecap="round" strokeOpacity="0.7" />
        <path d="M23.1 19.2L15.6 18.1" strokeLinecap="round" strokeOpacity="0.7" />
        <path d="M14 24.5L10.6 17.4" strokeLinecap="round" strokeOpacity="0.7" />
        <path d="M4.9 19.2L9.9 14" strokeLinecap="round" strokeOpacity="0.7" />
        <path d="M4.9 8.8L12.4 9.9" strokeLinecap="round" strokeOpacity="0.7" />
      </svg>
    </span>
  );
};
