/**
 * Authentication Context (Server-Authoritative)
 * FieldOps IT Inventory Rebuild
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, UserProfile } from '../services/api';
import { normalizeRole } from '../utils/permissions';

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, passwordAttempt: string) => Promise<{ success: boolean; message?: string }>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function sanitizeUser(u: UserProfile): UserProfile {
  return { ...u, role: normalizeRole(u.role) };
}

function syncSessionFlag(authenticated: boolean) {
  try {
    if (authenticated) {
      localStorage.setItem('fieldops_has_session', '1');
      document.documentElement.setAttribute('data-skip-splash', '1');
    } else {
      localStorage.removeItem('fieldops_has_session');
      document.documentElement.removeAttribute('data-skip-splash');
    }
  } catch {
    // Abaikan bila penyimpanan lokal tidak tersedia
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.getMe();
      if (res.success && res.user) {
        syncSessionFlag(true);
        setUser(sanitizeUser(res.user));
      } else {
        syncSessionFlag(false);
        setUser(null);
      }
    } catch {
      syncSessionFlag(false);
      setUser(null);
    }
  }, []);

  // Verifikasi sesi server saat aplikasi dimuat
  useEffect(() => {
    let isMounted = true;
    api.getMe()
      .then(res => {
        if (isMounted) {
          if (res.success && res.user) {
            syncSessionFlag(true);
            setUser(sanitizeUser(res.user));
          } else {
            syncSessionFlag(false);
            setUser(null);
          }
        }
      })
      .catch(() => {
        if (isMounted) {
          syncSessionFlag(false);
          setUser(null);
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
        (window as Window & { __FIELDOPS_AUTH_READY?: boolean }).__FIELDOPS_AUTH_READY = true;
        window.dispatchEvent(new Event('fieldops:auth-ready'));
      });

    return () => { isMounted = false; };
  }, []);

  const login = async (username: string, passwordAttempt: string) => {
    try {
      const res = await api.login(username, passwordAttempt);
      if (res.success && res.user) {
        syncSessionFlag(true);
        setUser(sanitizeUser(res.user));
        return { success: true };
      }
      return { success: false, message: res.message || 'Login gagal.' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Terjadi kesalahan jaringan.' };
    }
  };

  const logout = async () => {
    try {
      await api.logout();
    } finally {
      syncSessionFlag(false);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, login, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
