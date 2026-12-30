/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { flushSync } from 'react-dom';

export type ThemeMode = 'light' | 'dark';

interface ThemeContextType {
  /** Tema efektif yang aktif saat ini ('light' | 'dark'). */
  themeMode: ThemeMode;
  effectiveTheme: ThemeMode;
  /** `origin` = titik layar (px) asal lingkaran transisi, biasanya pusat tombol yang diklik. */
  setThemeMode: (mode: ThemeMode, origin?: { x: number; y: number }) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = 'fieldops_theme_mode';

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readManualTheme(): ThemeMode | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
    return null;
  } catch {
    return null;
  }
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // null = belum memilih manual (termasuk nilai lama 'system') -> ikuti tema perangkat secara langsung.
  const [manualTheme, setManualTheme] = useState<ThemeMode | null>(() => readManualTheme());
  const [effectiveTheme, setEffectiveTheme] = useState<ThemeMode>(() => manualTheme ?? getSystemTheme());

  useEffect(() => {
    const root = document.documentElement;

    const syncColorScheme = (isDark: boolean) => {
      const value = isDark ? 'dark' : 'only light';
      root.style.colorScheme = value;
      const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      if (meta) {
        meta.content = value;
      }
    };

    const applyTheme = (resolved: ThemeMode) => {
      const isDark = resolved === 'dark';
      if (isDark) {
        root.classList.add('dark');
        root.setAttribute('data-theme', 'dark');
      } else {
        root.classList.remove('dark');
        root.setAttribute('data-theme', 'light');
      }
      syncColorScheme(isDark);
      setEffectiveTheme(resolved);

      // Dispatch custom event for global theme listeners
      window.dispatchEvent(new CustomEvent('themechange', { detail: { themeMode: resolved, effectiveTheme: resolved } }));
    };

    const resolvedTheme = manualTheme ?? getSystemTheme();
    applyTheme(resolvedTheme);

    try {
      if (manualTheme === 'light' || manualTheme === 'dark') {
        localStorage.setItem(STORAGE_KEY, manualTheme);
      } else if (localStorage.getItem(STORAGE_KEY) === 'system') {
        // Bersihkan nilai lama 'system' tanpa mengunci pilihan terang/gelap.
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (e) {
      console.warn('Failed to save theme setting', e);
    }

    // Ikuti perubahan tema sistem secara real-time selama pengguna belum memilih manual.
    if (manualTheme === null && typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => applyTheme(mediaQuery.matches ? 'dark' : 'light');
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [manualTheme]);

  const setThemeMode = (mode: ThemeMode, origin?: { x: number; y: number }) => {
    if (manualTheme === mode) return;

    const root = document.documentElement;
    const nextIsDark = mode === 'dark';
    const currentlyDark = root.classList.contains('dark');

    type ViewTransitionDoc = Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    const doc = document as ViewTransitionDoc;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Tanpa dukungan browser, dengan "kurangi gerakan", atau bila tampilan tidak berubah
    // (mis. perangkat sudah gelap dan pengguna mengunci Dark secara manual): langsung simpan.
    if (!doc.startViewTransition || reduceMotion || nextIsDark === currentlyDark) {
      setManualTheme(mode);
      return;
    }

    const x = origin?.x ?? window.innerWidth / 2;
    const y = origin?.y ?? window.innerHeight / 2;
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = doc.startViewTransition(() => {
      // Terapkan kelas dulu agar snapshot baru sudah bertema baru, lalu sinkronkan state React.
      root.classList.toggle('dark', nextIsDark);
      root.setAttribute('data-theme', nextIsDark ? 'dark' : 'light');
      const schemeValue = nextIsDark ? 'dark' : 'only light';
      root.style.colorScheme = schemeValue;
      const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      if (meta) {
        meta.content = schemeValue;
      }
      flushSync(() => {
        setManualTheme(mode);
        setEffectiveTheme(mode);
      });
    });

    transition.ready
      .then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 950, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
        );
      })
      .catch(() => {
        /* transisi dibatalkan; tema tetap berganti */
      });
  };

  return (
    <ThemeContext.Provider value={{ themeMode: effectiveTheme, effectiveTheme, setThemeMode }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
};
