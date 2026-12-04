/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { flushSync } from 'react-dom';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextType {
  themeMode: ThemeMode;
  effectiveTheme: 'light' | 'dark';
  /** `origin` = titik layar (px) asal lingkaran transisi, biasanya pusat tombol yang diklik. */
  setThemeMode: (mode: ThemeMode, origin?: { x: number; y: number }) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = 'fieldops_theme_mode';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as ThemeMode;
      return (saved === 'light' || saved === 'dark' || saved === 'system') ? saved : 'system';
    } catch {
      return 'system';
    }
  });

  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const root = document.documentElement;

    const applyTheme = () => {
      let isDark = false;
      if (themeMode === 'dark') {
        isDark = true;
      } else if (themeMode === 'light') {
        isDark = false;
      } else {
        // System preference
        isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      }

      if (isDark) {
        root.classList.add('dark');
        root.setAttribute('data-theme', 'dark');
        root.style.colorScheme = 'dark';
        setEffectiveTheme('dark');
      } else {
        root.classList.remove('dark');
        root.setAttribute('data-theme', 'light');
        root.style.colorScheme = 'light';
        setEffectiveTheme('light');
      }

      // Dispatch custom event for global theme listeners
      window.dispatchEvent(new CustomEvent('themechange', { detail: { themeMode, effectiveTheme: isDark ? 'dark' : 'light' } }));
    };

    applyTheme();

    try {
      localStorage.setItem(STORAGE_KEY, themeMode);
    } catch (e) {
      console.warn('Failed to save theme setting', e);
    }

    // Listen for system theme changes if mode is 'system'
    if (themeMode === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => applyTheme();
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [themeMode]);

  const setThemeMode = (mode: ThemeMode, origin?: { x: number; y: number }) => {
    if (mode === themeMode) return;

    const root = document.documentElement;
    const nextIsDark =
      mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const currentlyDark = root.classList.contains('dark');

    type ViewTransitionDoc = Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    const doc = document as ViewTransitionDoc;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Tanpa dukungan browser, dengan "kurangi gerakan", atau bila tampilan tidak berubah: ganti langsung.
    if (!doc.startViewTransition || reduceMotion || nextIsDark === currentlyDark) {
      setThemeModeState(mode);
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
      root.style.colorScheme = nextIsDark ? 'dark' : 'light';
      flushSync(() => setThemeModeState(mode));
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
    <ThemeContext.Provider value={{ themeMode, effectiveTheme, setThemeMode }}>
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
