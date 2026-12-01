import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiRequest, setUnauthorizedHandler } from '../data/apiClient';
import type { User } from '../data/types';
import { useToast } from './useToast';

interface AuthContextValue {
  readonly user: User | null;
  readonly loading: boolean;
  readonly refreshMe: () => Promise<User | null>;
  readonly login: (email: string, password: string) => Promise<User>;
  readonly register: (email: string, nickname: string, password: string) => Promise<User>;
  readonly logout: () => Promise<void>;
  readonly setUser: (u: User | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  readonly children: React.ReactNode;
}

export const AuthProvider: React.FC<Readonly<AuthProviderProps>> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const location = useLocation();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const locationRef = useRef(location);
  const handling401Ref = useRef(false);

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    setUnauthorizedHandler((message) => {
      if (handling401Ref.current) return;
      handling401Ref.current = true;
      window.setTimeout(() => {
        handling401Ref.current = false;
      }, 1200);

      setUser(null);

      const loc = locationRef.current;
      const isAuthPath =
        loc.pathname === '/login' ||
        loc.pathname === '/register' ||
        loc.pathname === '/forgot';
      if (isAuthPath) return;

      pushToast(message || '登录已过期，请重新登录', 'error');
      navigate('/login', { replace: true });
    });

    return () => setUnauthorizedHandler(null);
  }, [navigate, pushToast]);

  const refreshMe = useCallback(async () => {
    try {
      const u = await apiRequest<User>('GET', '/api/auth/me', undefined, { skipAuthRedirect: true });
      setUser(u);
      return u;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(async (email: string, password: string) => {
    const u = await apiRequest<User>('POST', '/api/auth/login', { email, password });
    setUser(u);
    return u;
  }, []);

  const register = useCallback(async (email: string, nickname: string, password: string) => {
    const u = await apiRequest<User>('POST', '/api/auth/register', { email, nickname, password });
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest<null>('POST', '/api/auth/logout', undefined, { skipAuthRedirect: true });
    } finally {
      setUser(null);
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  return (
    <AuthContext.Provider value={{ user, loading, refreshMe, login, register, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
