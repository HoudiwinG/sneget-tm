'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import { AuthUser, isManager, UserRole, UserAccess } from '@snegpm/shared';
import { api } from './api';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  isManager: boolean;
  canAssign: boolean;
  isAdmin: boolean;
  hasAccess: (key: keyof UserAccess) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const me = await api.get<AuthUser>('/auth/me');
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!user) return;
    const ping = () =>
      api
        .post<{ user: AuthUser }>('/auth/ping')
        .then((res) => setUser(res.user))
        .catch(() => undefined);
    ping();
    const timer = setInterval(ping, 30000);
    return () => clearInterval(timer);
  }, [user?.id]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api.post<{ user: AuthUser }>('/auth/login', {
      username,
      password,
    });
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* ignore network errors on logout */
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      refresh,
      isManager: user ? isManager(user.role) : false,
      canAssign: user
        ? [UserRole.ADMIN, UserRole.RUKOVODITEL, UserRole.NACHALNIK].includes(
            user.role,
          )
        : false,
      isAdmin: user?.role === UserRole.ADMIN,
      hasAccess: (key: keyof UserAccess) => (user?.access ? user.access[key] : false),
    }),
    [user, loading, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
