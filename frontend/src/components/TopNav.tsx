import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  LogIn,
  LogOut,
  Moon,
  Search,
  Settings,
  Sun,
  Upload,
  UserRoundCog,
  X,
} from 'lucide-react';
import { BRAND_META } from '../data/mockData';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { ApertureLogo } from './ApertureLogo';

export interface TopNavProps {
  readonly searchQuery: string;
  readonly onSearchChange: (q: string) => void;
  readonly searchPlaceholder?: string;
}

export const TopNav: React.FC<Readonly<TopNavProps>> = ({
  searchQuery,
  onSearchChange,
  searchPlaceholder = '搜索相册或作者',
}) => {
  const location = useLocation();
  const { user, logout } = useAuth();
  const { mode, toggleMode } = useTheme();
  const { pushToast } = useToast();
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const compactInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [compactSearchOpen, setCompactSearchOpen] = useState(false);

  const isSearchableRoute =
    location.pathname === '/albums' ||
    location.pathname === '/public' ||
    location.pathname.startsWith('/albums/');

  const routeFromPublic = (location.state as { from?: string } | null)?.from === 'public';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!isSearchableRoute) return;
        e.preventDefault();
        if (window.innerWidth >= 1024) {
          desktopInputRef.current?.focus();
          desktopInputRef.current?.select();
        } else {
          setCompactSearchOpen(true);
          window.setTimeout(() => {
            compactInputRef.current?.focus();
            compactInputRef.current?.select();
          }, 40);
        }
      } else if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [isSearchableRoute]);

  useEffect(() => {
    setMenuOpen(false);
    setCompactSearchOpen(false);
  }, [location.pathname]);

  const handleSearchInput = (val: string) => {
    onSearchChange(val);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    pushToast('已退出登录', 'default');
  };

  const navItems = [
    {
      key: 'albums',
      label: '我的相册',
      to: '/albums',
      match: (p: string) => p === '/' || p === '/albums' || (p.startsWith('/albums/') && !routeFromPublic),
    },
    {
      key: 'public',
      label: '公开广场',
      to: '/public',
      match: (p: string) => p === '/public' || (p.startsWith('/albums/') && routeFromPublic),
    },
    { key: 'recycle', label: '回收站', to: '/recycle', match: (p: string) => p === '/recycle' },
    ...(user?.admin
      ? [{ key: 'admin', label: '管理', to: '/admin', match: (p: string) => p.startsWith('/admin') }]
      : []),
  ];

  const avatarInitial = (user?.nickname || '?').slice(0, 1);

  return (
    <header className="sticky top-4 z-40 mx-auto w-full max-w-[1380px] px-4 sm:px-6 lg:px-8">
      <div className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-full px-4 py-2.5 sm:px-5">
        {/* Brand */}
        <Link
          to="/albums"
          className="group flex items-center gap-3 pr-2 transition-opacity hover:opacity-90"
        >
          <ApertureLogo size={36} className="transition-transform duration-500 group-hover:rotate-45" />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5 font-serif text-[15px] font-medium tracking-wide text-ink">
              {BRAND_META.name}
            </div>
            <div className="text-[10.5px] tracking-wide text-muted">{BRAND_META.subtitle}</div>
          </div>
        </Link>

        {/* Segmented sliding pill navigation */}
        <nav
          aria-label="主导航"
          className="glass-pill hidden items-center gap-1 rounded-full p-1 md:flex"
        >
          {navItems.map((item) => {
            const active = item.match(location.pathname);
            return (
              <Link
                key={item.key}
                to={item.to}
                className={`relative isolate rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
                  active ? 'text-on-accent' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="top-nav-active-pill"
                    transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                    className="absolute inset-0 z-0 rounded-full bg-accent shadow-[0_6px_18px_-4px_var(--sg-halo-warm)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right utilities */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Desktop search pill (>= 1024px) — keep layout width reserved on non-searchable routes so nav buttons never shift */}
          <div
            aria-hidden={!isSearchableRoute}
            className={`glass-pill hidden items-center gap-2 rounded-full px-3.5 py-1.5 transition-colors focus-within:border-accent/60 lg:flex ${
              isSearchableRoute ? '' : 'invisible pointer-events-none select-none'
            }`}
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
            <input
              ref={desktopInputRef}
              type="text"
              tabIndex={isSearchableRoute ? 0 : -1}
              disabled={!isSearchableRoute}
              value={searchQuery}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-36 bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none xl:w-44"
            />
            <button
              type="button"
              tabIndex={isSearchableRoute && searchQuery ? 0 : -1}
              onClick={() => onSearchChange('')}
              aria-label="清空搜索"
              className={`h-3.5 w-3.5 shrink-0 cursor-pointer text-muted hover:text-ink ${
                isSearchableRoute && searchQuery ? '' : 'invisible pointer-events-none'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Compact search toggle (< 1024px) — keep layout width reserved */}
          <button
            type="button"
            aria-hidden={!isSearchableRoute}
            tabIndex={isSearchableRoute ? 0 : -1}
            disabled={!isSearchableRoute}
            onClick={() => {
              setCompactSearchOpen((prev) => {
                const next = !prev;
                if (next) {
                  window.setTimeout(() => compactInputRef.current?.focus(), 40);
                }
                return next;
              });
            }}
            title={isSearchableRoute ? searchPlaceholder : undefined}
            aria-label={searchPlaceholder}
            className={`glass-pill inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors lg:hidden ${
              !isSearchableRoute
                ? 'invisible pointer-events-none select-none'
                : compactSearchOpen || searchQuery
                  ? 'border-accent/55 text-accent'
                  : 'text-ink-secondary hover:border-accent/40 hover:text-accent'
            }`}
          >
            <Search className="h-4 w-4" />
          </button>

          <Link
            to="/upload"
            className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-[13px] font-medium text-on-accent shadow-[0_8px_22px_-6px_var(--sg-halo-warm)] transition-all hover:brightness-105 active:scale-[0.97]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>上传</span>
          </Link>

          <button
            type="button"
            onClick={(e) => toggleMode(e)}
            title={mode === 'dark' ? '切换浅色模式' : '切换深色模式'}
            className="glass-pill inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:border-accent/40 hover:text-accent active:scale-95"
          >
            {mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Auth-aware User Avatar or Login button */}
          {user ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                title={`${user.nickname}（${user.email}）`}
                className="glass-pill inline-flex h-9 cursor-pointer items-center gap-2 rounded-full pl-1.5 pr-3 text-xs text-ink transition-colors hover:border-accent/50 active:scale-[0.98]"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-accent/45 bg-accent/18 font-serif text-xs font-medium text-accent">
                  {avatarInitial}
                </span>
                <span className="hidden max-w-[76px] truncate font-medium sm:inline">{user.nickname}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-muted transition-transform duration-200 ${menuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.18 }}
                    className="glass-surface absolute right-0 mt-2.5 w-52 overflow-hidden rounded-2xl p-1.5"
                  >
                    <div className="border-b border-hairline px-3 py-2.5">
                      <div className="truncate text-xs font-medium text-ink">{user.nickname}</div>
                      <div className="mt-0.5 truncate font-mono text-[10.5px] text-muted">{user.email}</div>
                    </div>
                    <div className="py-1">
                      <Link
                        to="/settings"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink"
                      >
                        <Settings className="h-3.5 w-3.5 text-accent" />
                        <span>账号设置</span>
                      </Link>
                      <Link
                        to="/login"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink"
                      >
                        <UserRoundCog className="h-3.5 w-3.5 text-accent" />
                        <span>切换账号</span>
                      </Link>
                    </div>
                    <div className="border-t border-hairline pt-1">
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs text-status-danger transition-colors hover:bg-status-danger/10"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>退出登录</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Link
              to="/login"
              className="glass-pill inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent active:scale-95"
            >
              <LogIn className="h-3.5 w-3.5 text-accent" />
              <span>登入</span>
            </Link>
          )}
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        aria-label="移动导航"
        className="glass-pill mt-2 flex items-center justify-around gap-1 rounded-full p-1 md:hidden"
      >
        {navItems.map((item) => {
          const active = item.match(location.pathname);
          return (
            <Link
              key={item.key}
              to={item.to}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                active ? 'bg-accent text-on-accent' : 'text-ink-secondary'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Compact search row for < 1024px viewports */}
      {isSearchableRoute && (compactSearchOpen || searchQuery) && (
        <div className="mt-2 lg:hidden">
          <div className="glass-pill flex items-center gap-2 rounded-full px-4 py-2 transition-colors focus-within:border-accent/60">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
            <input
              ref={compactInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder={searchPlaceholder}
              className="flex-1 bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="清空搜索"
                className="cursor-pointer text-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
