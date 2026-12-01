import React, { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { Footer } from './components/Footer';
import { ToastContainer } from './components/ToastContainer';
import { TopNav } from './components/TopNav';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider } from './hooks/useToast';
import { AdminPage } from './pages/AdminPage';
import { AlbumDetailPage } from './pages/AlbumDetailPage';
import { AlbumsPage } from './pages/AlbumsPage';
import { AuthPage } from './pages/AuthPage';
import { PhotoLightboxPage } from './pages/PhotoLightboxPage';
import { RecyclePage } from './pages/RecyclePage';
import { SettingsPage } from './pages/SettingsPage';
import { UploadPage } from './pages/UploadPage';

export interface AppShellProps {
  readonly className?: string;
}

const AppShell: React.FC<Readonly<AppShellProps>> = ({ className = '' }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setSearchQuery('');
  }, [location.pathname]);

  const isAuthRoute =
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/forgot';
  const isLightboxRoute = location.pathname.startsWith('/photos/');

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-xs text-muted">
        加载中…
      </div>
    );
  }

  if (!user && !isAuthRoute) {
    return <Navigate to="/login" replace />;
  }

  const showChrome = !isAuthRoute && !isLightboxRoute;

  return (
    <div className={`relative isolate flex min-h-[100dvh] flex-col ${className}`}>
      <AmbientBackdrop />
      {showChrome && (
        <TopNav
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            location.pathname.startsWith('/albums/') ? '筛选本页照片' : '搜索相册或作者'
          }
        />
      )}

      <main className="relative z-10 flex-1">
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route path="/login" element={<AuthPage initialTab="login" />} />
            <Route path="/register" element={<AuthPage initialTab="register" />} />
            <Route path="/forgot" element={<AuthPage initialTab="forgot" />} />
            <Route path="/" element={<Navigate to="/albums" replace />} />
            <Route path="/albums" element={<AlbumsPage view="mine" searchQuery={searchQuery} />} />
            <Route path="/public" element={<AlbumsPage view="public" searchQuery={searchQuery} />} />
            <Route path="/albums/:id" element={<AlbumDetailPage searchQuery={searchQuery} />} />
            <Route path="/photos/:id" element={<PhotoLightboxPage />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/recycle" element={<RecyclePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/albums" replace />} />
          </Routes>
        </AnimatePresence>
      </main>

      {showChrome && <Footer />}
      <ToastContainer />
    </div>
  );
};

export interface AppProps {
  readonly className?: string;
}

export const App: React.FC<Readonly<AppProps>> = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <HashRouter>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </HashRouter>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
