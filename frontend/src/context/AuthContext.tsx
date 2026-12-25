/**
 * Authentication Context (Server-Authoritative Cookie Sessions)
 * FieldOps IT Inventory v1.4.2
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, UserProfile } from '../services/api';
import {
  attemptSessionRefresh,
  clearSessionAuthenticatedMarker,
  isWithinPostLoginGraceWindow,
  markSessionAuthenticated
} from '../services/httpClient';
import { normalizeRole } from '../utils/permissions';
import { getErrorMessage } from '../utils/errorUtils';

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  forceSignedOut: (message?: string) => void;
  login: (username: string, passwordAttempt: string) => Promise<{ success: boolean; message?: string }>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function sanitizeUser(u: UserProfile): UserProfile {
  return { ...u, role: normalizeRole(u.role) };
}

function hasSessionFlag(): boolean {
  try {
    return localStorage.getItem('fieldops_has_session') === '1';
  } catch {
    return false;
  }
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
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const forceSignedOut = useCallback((message?: string) => {
    clearSessionAuthenticatedMarker();
    syncSessionFlag(false);
    setUser(null);
    if (message) {
      setSessionNotice(message);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.getMe();
      if (res.success && res.user) {
        markSessionAuthenticated();
        syncSessionFlag(true);
        setUser(sanitizeUser(res.user));
      } else {
        clearSessionAuthenticatedMarker();
        syncSessionFlag(false);
        setUser(null);
        if (res.reason) {
          setSessionNotice(res.reason);
        }
      }
    } catch {
      clearSessionAuthenticatedMarker();
      syncSessionFlag(false);
      setUser(null);
    }
  }, []);

  // Dengarkan event sesi berakhir otomatis dari httpClient
  useEffect(() => {
    const handleExpired = (event: Event) => {
      const custom = event as CustomEvent<{ message?: string }>;
      const expiredMsg = custom.detail?.message || 'Sesi Anda telah berakhir. Silakan masuk kembali.';

      // Pada Safari macOS, pop-up Simpan Sandi dapat memicu kegagalan cookie sesaat tepat setelah login.
      if (isWithinPostLoginGraceWindow()) {
        void (async () => {
          try {
            const check = await api.getMe();
            if (check.success && check.user) {
              markSessionAuthenticated();
              syncSessionFlag(true);
              setUser(sanitizeUser(check.user));
              return;
            }
          } catch {
            // Lanjutkan sign-out bila verifikasi gagal
          }
          forceSignedOut(expiredMsg);
        })();
        return;
      }

      forceSignedOut(expiredMsg);
    };
    window.addEventListener('fieldops:session-expired', handleExpired);
    return () => window.removeEventListener('fieldops:session-expired', handleExpired);
  }, [forceSignedOut]);

  // Verifikasi sesi server saat aplikasi dimuat (dengan 1x auto-refresh bila access cookie 15m habis)
  useEffect(() => {
    let isMounted = true;
    const bootstrapAuth = async () => {
      try {
        const hadSession = hasSessionFlag();
        let res = await api.getMe();

        if (!res.success && hadSession && (!res.code || res.code === 'UNAUTHENTICATED' || res.code === 'INVALID_TOKEN')) {
          const refreshed = await attemptSessionRefresh();
          if (refreshed.ok) {
            res = await api.getMe();
          } else if (isMounted) {
            setSessionNotice(refreshed.message || res.reason || 'Sesi Anda telah berakhir. Silakan masuk kembali.');
          }
        }

        if (!isMounted) return;

        if (res.success && res.user) {
          markSessionAuthenticated();
          syncSessionFlag(true);
          setSessionNotice(null);
          setUser(sanitizeUser(res.user));
        } else {
          clearSessionAuthenticatedMarker();
          syncSessionFlag(false);
          setUser(null);
          if (hadSession && res.reason) {
            setSessionNotice(res.reason);
          }
        }
      } catch {
        if (isMounted) {
          clearSessionAuthenticatedMarker();
          syncSessionFlag(false);
          setUser(null);
        }
      } finally {
        if (isMounted) setIsLoading(false);
        (window as Window & { __FIELDOPS_AUTH_READY?: boolean }).__FIELDOPS_AUTH_READY = true;
        window.dispatchEvent(new Event('fieldops:auth-ready'));
      }
    };

    void bootstrapAuth();
    return () => { isMounted = false; };
  }, []);

  const login = async (username: string, passwordAttempt: string) => {
    try {
      setSessionNotice(null);
      const res = await api.login(username, passwordAttempt);
      if (res.success && res.user) {
        markSessionAuthenticated();
        syncSessionFlag(true);
        setUser(sanitizeUser(res.user));
        return { success: true };
      }
      return { success: false, message: res.message || 'Login gagal.' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Terjadi kesalahan jaringan.') };
    }
  };

  const logout = async () => {
    try {
      await api.logout();
    } finally {
      clearSessionAuthenticatedMarker();
      syncSessionFlag(false);
      setSessionNotice(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        sessionNotice,
        clearSessionNotice,
        forceSignedOut,
        login,
        refreshUser,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
