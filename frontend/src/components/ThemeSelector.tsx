/**
 * Shared Theme Selector Component
 * Used in Navbar Master Dropdown and User Dropdown.
 */

import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { SlidingTab, SlidingTabsTrack } from './common/SlidingTabs';

interface ThemeSelectorProps {
  variant?: 'default' | 'compact';
}

const THEME_OPTIONS = [
  {
    id: 'light' as const,
    highlightClass: 'bg-white shadow-xs',
    activeTextClass: 'text-slate-900 font-semibold',
    label: 'Light',
    title: 'Mode Terang',
    icon: Sun,
    iconClass: 'text-amber-500'
  },
  {
    id: 'dark' as const,
    highlightClass: 'bg-slate-900 dark:bg-emerald-700 ui-shadow-1',
    activeTextClass: 'text-white font-semibold',
    label: 'Dark',
    title: 'Mode Gelap',
    icon: Moon,
    iconClass: 'text-indigo-400'
  },
  {
    id: 'system' as const,
    highlightClass: 'bg-white shadow-xs',
    activeTextClass: 'text-slate-900 font-semibold',
    label: 'System',
    title: 'Ikuti Sistem Perangkat',
    icon: Monitor,
    iconClass: 'text-blue-500'
  }
];

export const ThemeSelector: React.FC<ThemeSelectorProps> = ({ variant = 'default' }) => {
  const { themeMode, setThemeMode } = useTheme();
  const isCompact = variant === 'compact';

  return (
    <div
      className={
        isCompact
          ? 'px-3 py-2 bg-slate-50 dark:bg-[var(--color-surface-hover)]/65 border-b border-slate-200 dark:border-slate-600/40'
          : 'px-3 py-2 bg-slate-50/80 dark:bg-[var(--color-surface-hover)]/75 border-t border-slate-200 dark:border-slate-600/40'
      }
    >
      <div
        className={`text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center justify-between ${
          isCompact ? 'mb-1' : 'mb-1.5'
        }`}
      >
        <span>{isCompact ? 'Tema Tampilan' : 'Pilih Tema Tampilan'}</span>
        <span
          className={`font-mono text-xs text-slate-500 dark:text-slate-300 bg-slate-200 dark:bg-[var(--color-surface-input)] rounded capitalize ${
            isCompact ? 'px-1.5' : 'px-2 py-0.5 font-semibold'
          }`}
        >
          {themeMode}
        </span>
      </div>

      <SlidingTabsTrack
        role="radiogroup"
        ariaLabel="Mode tampilan"
        className="grid grid-cols-3 gap-1 p-1 font-medium rounded-[1.25rem] bg-slate-200/80 dark:bg-[var(--color-surface-input)] text-xs"
      >
        {THEME_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const isActive = themeMode === opt.id;
          return (
            <SlidingTab
              key={opt.id}
              active={isActive}
              ariaPressed={isActive}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setThemeMode(opt.id, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
              }}
              title={isCompact ? undefined : opt.title}
              highlightClassName={opt.highlightClass}
              className={`flex items-center justify-center rounded-[1rem] ${
                isCompact ? 'py-1 px-1.5 gap-1' : 'py-1 px-2 gap-1.5'
              }`}
              activeClassName={opt.activeTextClass}
              inactiveClassName="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <Icon className={`${isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5 shrink-0'} ${opt.iconClass}`} />
              <span>{opt.label}</span>
            </SlidingTab>
          );
        })}
      </SlidingTabsTrack>
    </div>
  );
};
