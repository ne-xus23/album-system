import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from '../hooks/useTheme';

export interface AmbientBackdropProps {
  readonly className?: string;
}

export const AmbientBackdrop: React.FC<Readonly<AmbientBackdropProps>> = ({ className = '' }) => {
  const { ambientImage, mode } = useTheme();
  const isDark = mode === 'dark';

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden bg-canvas ${className}`}
      aria-hidden="true"
    >
      {/* Dynamic subtle photo-tinted ambient mist when hovering albums or viewing photos */}
      <AnimatePresence>
        {ambientImage && (
          <motion.div
            key={ambientImage}
            initial={{ opacity: 0 }}
            animate={{ opacity: isDark ? 0.14 : 0.1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 bg-cover bg-center blur-[96px] scale-110 saturate-150"
            style={{ backgroundImage: `url(${ambientImage})` }}
          />
        )}
      </AnimatePresence>

      {/* Deep Lapis Lazuli, Malachite Mineral Mist, Burnished Gold & Cinnabar Volumetric Orbs */}
      <div
        className="animate-wave-float absolute -top-[14%] left-[18%] h-[740px] w-[1160px] -translate-x-1/2 rounded-full blur-[110px]"
        style={{
          background:
            'radial-gradient(ellipse at center, var(--sg-halo-lapis) 0%, var(--sg-halo-malachite) 45%, transparent 72%)',
        }}
      />
      <div
        className="absolute -right-[8%] top-[4%] h-[780px] w-[880px] rounded-full blur-[125px]"
        style={{
          background:
            'radial-gradient(circle, var(--sg-halo-warm) 0%, var(--sg-halo-lapis) 50%, transparent 72%)',
        }}
      />
      <div
        className="animate-wave-slow absolute -left-[10%] top-[36%] h-[920px] w-[920px] rounded-full blur-[120px]"
        style={{
          background:
            'radial-gradient(circle, var(--sg-halo-malachite) 0%, var(--sg-halo-lapis) 54%, transparent 74%)',
        }}
      />
      <div
        className="absolute bottom-[2%] right-[6%] h-[720px] w-[920px] rounded-full blur-[130px]"
        style={{
          background:
            'radial-gradient(ellipse at bottom right, var(--sg-halo-warm) 0%, var(--sg-halo-malachite) 52%, transparent 74%)',
        }}
      />
      <div
        className="animate-wave-reverse absolute left-[30%] top-[58%] h-[580px] w-[580px] rounded-full blur-[120px]"
        style={{
          background:
            'radial-gradient(circle, var(--sg-halo-cinnabar) 0%, var(--sg-halo-lapis) 56%, transparent 72%)',
        }}
      />

      {/* Scattered Mineral Gold Foil Dust Flecks (撒金岩彩) */}
      <div
        className={`animate-gold-shimmer absolute inset-0 ${isDark ? 'mix-blend-color-dodge' : 'opacity-35'}`}
        style={{
          backgroundImage: 'radial-gradient(#e5c07b 1px, transparent 1px)',
          backgroundSize: '72px 72px',
        }}
      />
      <div
        className={`absolute inset-0 ${isDark ? 'opacity-25 mix-blend-screen' : 'opacity-20'}`}
        style={{
          backgroundImage: 'radial-gradient(#d4af37 1.3px, transparent 1.3px)',
          backgroundSize: '128px 128px',
          backgroundPosition: '36px 24px',
        }}
      />

      {/* Sweeping Dunhuang Mineral Ribbons & Burnished Gold Vector Contours */}
      <svg
        className={`absolute inset-0 h-full w-full ${isDark ? 'opacity-70 mix-blend-screen' : 'opacity-50'}`}
        viewBox="0 0 1600 1200"
        preserveAspectRatio="none"
        fill="none"
      >
        <defs>
          <linearGradient id="dunhuangGoldFoil" x1="0%" y1="0%" x2="100%" y2="80%">
            <stop offset="0%" stopColor="#E5C07B" stopOpacity="0.9" />
            <stop offset="35%" stopColor="#D4AF37" stopOpacity="0.95" />
            <stop offset="68%" stopColor="#B83D2E" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#144D42" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id="malachiteMineral" x1="100%" y1="10%" x2="0%" y2="90%">
            <stop offset="0%" stopColor="#2A7A6B" stopOpacity="0.7" />
            <stop offset="42%" stopColor="#144D42" stopOpacity="0.78" />
            <stop offset="75%" stopColor="#1A325A" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#E5C07B" stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id="lapisMineral" x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#E5C07B" stopOpacity="0.5" />
            <stop offset="45%" stopColor="#234375" stopOpacity="0.82" />
            <stop offset="85%" stopColor="#12213D" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#0F3830" stopOpacity="0.32" />
          </linearGradient>
        </defs>

        {/* Gold-Cinnabar Ribbon 1 (Top Wave) */}
        <path
          className="animate-wave-slow"
          d="M-100 240 C 320 80, 680 420, 1100 180 C 1380 30, 1550 260, 1750 140"
          stroke="url(#dunhuangGoldFoil)"
          strokeWidth="1.4"
        />
        <path
          className="animate-wave-slow"
          d="M-80 262 C 340 102, 700 442, 1110 202 C 1390 52, 1560 282, 1760 162"
          stroke="url(#dunhuangGoldFoil)"
          strokeOpacity="0.65"
          strokeWidth="0.75"
        />

        {/* Malachite-Gold Contour 2 (Mid Flow) */}
        <path
          className="animate-wave-float"
          d="M-150 680 C 260 520, 580 840, 990 620 C 1320 440, 1500 720, 1800 580"
          stroke="url(#malachiteMineral)"
          strokeWidth="1.6"
        />
        <path
          className="animate-wave-float"
          d="M-130 706 C 280 546, 600 866, 1010 646 C 1340 466, 1520 746, 1820 606"
          stroke="url(#malachiteMineral)"
          strokeOpacity="0.52"
          strokeWidth="0.75"
        />

        {/* Deep Lapis-Gold Ribbon 3 (Bottom Swirl) */}
        <path
          className="animate-wave-reverse"
          d="M-50 1020 C 400 860, 780 1150, 1220 940 C 1460 820, 1620 980, 1780 910"
          stroke="url(#lapisMineral)"
          strokeWidth="1.4"
        />
        <path
          className="animate-wave-reverse"
          d="M-30 1046 C 420 886, 800 1176, 1240 966 C 1480 846, 1640 1006, 1800 936"
          stroke="url(#dunhuangGoldFoil)"
          strokeOpacity="0.68"
          strokeWidth="0.65"
        />
      </svg>

      {/* Museum Vignette & Ultramarine Depth Gradient */}
      {isDark && (
        <div
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(circle at 50% 35%, transparent 32%, rgba(8, 14, 27, 0.72) 100%)',
          }}
        />
      )}
    </div>
  );
};
