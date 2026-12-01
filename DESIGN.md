# Design System: 拾光相册 · Atelier Lumina · 敦煌群青撒金岩彩 (Shiguang Album Fluid SPA)
**Project ID:** `9833073019199778096`  
**Selected Style Screen:** `d617bf74d66b4a3d83e5b872b85f20cc` (`拾光相册 - 敦煌群青·撒金岩彩境`)

## 1. Visual Theme & Atmosphere

A museum-grade Dunhuang mineral pigment aesthetic merging deep **Lapis Lazuli Ultramarine** (`#080E1B`), swirling **Malachite Mist** (`#0F3830`), delicate **Scattered Mineral Gold Foil** (`#E5C07B` / `#D4AF37`), and whispered **Cinnabar** (`#B83D2E`) warmth. Translucent ultramarine glass cards with burnished gold specular top edges float over animated mineral silk waves and gold-dust shimmer, paired with spring-physics SPA transitions and a Warm Mineral Paper light-mode twin.

## 2. Color Palette & Roles

### Darkroom Editorial (Default)
- **Obsidian Canvas** (`#0B0D12`) — Primary application canvas background beneath the animated silk contour and ambient glow layers
- **Deep Void Container** (`#0F121A`) — Secondary dark surface and recessed input wells
- **Frosted Charcoal Glass** (`rgba(18, 19, 24, 0.58)`) — Translucent card frames, floating navigation dock, and modal surfaces paired with `backdrop-filter: blur(28px)`
- **Elevated Graphite Glass** (`rgba(20, 23, 36, 0.78)`) — Floating inspector drawer, filmstrip dock, and hover-elevated controls
- **Warm Amber Gold** (`#E0A96D`) — Singular restrained primary accent for primary CTAs, active navigation capsules, active filter pills, and focus rings
- **Burnished Amber Container** (`#D4A373`) — Secondary accent tint for warm ambient halos, optical silk curves, and active indicators
- **Deep Espresso Ink** (`#2C1600`) — High-contrast text placed directly on Warm Amber Gold primary buttons
- **Warm Alabaster Ink** (`#F4F2EE`) — Primary editorial headings, album titles, and main UI labels
- **Soft Parchment Secondary** (`#CBC6BF`) — Body descriptions, poetic captions, and comment copy
- **Muted Stone** (`#8E8880`) — Metadata labels, timestamps, EXIF captions, and subtle placeholder hints
- **Specular Hairline Border** (`rgba(255, 255, 255, 0.10)`) & **Top Edge Reflection** (`rgba(255, 255, 255, 0.22)`) — Structural 1px glass edges without heavy shadows
- **Atmospheric Volumetric Glows** — Warm Amber Sunset (`rgba(212, 163, 115, 0.18)`), Dusk Apricot (`rgba(184, 107, 82, 0.12)`), and Deep Twilight Teal (`rgba(30, 78, 104, 0.16)`) slowly drifting behind glass surfaces
- **Semantic Status** — Public Emerald Dot (`#34D399`), Warning Amber (`#FBBF24`), Destructive Soft Coral (`#FFB4AB` / `#93000A`)

### Warm Alabaster Museum (Light Twin)
- **Warm Paper Canvas** (`#F7F5F0`) — Sunlit gallery paper base with soft apricot & cool sky silk contours
- **Gallery Mat Surface** (`rgba(255, 255, 255, 0.78)`) — Translucent glass mat frames with crisp subtle borders (`rgba(26, 26, 26, 0.08)`)
- **Deep Charcoal Ink** (`#1A1A1A`) — Editorial serif titles and high-legibility body copy
- **Terracotta Amber Accent** (`#B86239`) — Calibrated daytime counterpart to Warm Amber Gold

## 3. Typography Rules

- **Display / Editorial Headlines:** `Noto Serif SC`, `Instrument Serif`, serif — Weight 500–600, tight tracking (`-0.02em`), dignified magazine scale (`clamp(1.75rem, 3vw, 2.5rem)`) for page headers, album titles, and poetic login statements.
- **UI Body & Navigation:** `Geist`, `PingFang SC`, `Microsoft YaHei`, system sans-serif — Clean geometric clarity (`14px` / `1.65` line-height), comfortable reading width (`max-w-[65ch]`).
- **Metadata & Counters:** `JetBrains Mono`, `Cascadia Code`, monospace — Strictly `tabular-nums`, `11px–12px`, uppercase wide tracking (`0.06em`) for photo counts, dimensions, file sizes, timestamps, and shortcut keycaps (`⌘K`, `⌘N`).

## 4. Component Stylings

- **Floating Capsule Navigation:** Pill-shaped translucent glass bar (`rounded-full`) detached from the top viewport edge with breathing margin; features a geometric aperture SVG brand emblem, `layoutId` spring-sliding segmented route pills (`我的相册`, `公开广场`, `回收站`, `管理`), frosted search pill (`⌘K`), Warm Amber `+ 上传` CTA, theme switcher, and circular user avatar.
- **Buttons:** Pill-shaped (`rounded-full`) with subtle tactile press (`scale: 0.97`). Primary uses Warm Amber Gold (`#E0A96D`) with Espresso Ink text (`#2C1600`) and a soft warm hover halo (no neon glow). Secondary/Ghost uses frosted glass with hairline borders (`rgba(255,255,255,0.12)`).
- **Album & Photo Cards:** Generously rounded frames (`20px` radius) with `1px` specular top reflection, full-bleed `object-cover` photography, crisp frosted corner badges (`公开 · N 张` with emerald dot or `私密 · N 张` with lock icon), and smooth hover image scale (`1.04`) + amber hairline brightening.
- **Inputs & Modals:** Recessed translucent fields (`rgba(255, 255, 255, 0.04)`) with labels placed above, hairline borders shifting to Warm Amber Gold on focus, and backdrop-blurred centered glass modals.
- **Cinema Lightbox Stage:** Split asymmetric stage (left ~68% darkroom canvas with dynamic ambient halo + prev/next arrows + floating bottom filmstrip dock; right ~32% frosted inspector & single-level comment drawer).

## 5. Layout Principles & SPA Motion Philosophy

- **Asymmetric Editorial Rhythm:** Centered `max-w-[1380px]` container with generous horizontal padding (`24px–48px`). Album gallery uses an asymmetric grid where the featured lead album spans 2 columns on desktop with an interior floating frosted caption dock, paired with balanced cards and a minimalist dashed architectural `+ 创建新相册` slot. Photo walls use a responsive 1–4 column staggered masonry layout preserving natural photo aspect ratios.
- **Fluid SPA Choreography:**
  - **Spring Physics:** `stiffness: 260, damping: 28` for route transitions and sliding pill indicators; `stiffness: 180, damping: 24` for modal/lightbox entries.
  - **Live Flowing Background:** Subtle GPU-accelerated (`transform`, `opacity`) animated SVG silk contour lines + volumetric radial light orbs that gently shift ambient warmth when hovering albums or viewing photos.
  - **Staggered Cascade:** Gallery cards and masonry photos enter with gentle `35ms` staggered reveal (`opacity` + `translateY(14px)`).
  - **Accessibility:** Respects `prefers-reduced-motion` and collapses cleanly to single-column layouts on viewports below `768px`.
