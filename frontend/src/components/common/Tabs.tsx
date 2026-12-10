/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SlidingTab, SlidingTabsTrack, SlidingTabsVariant } from './SlidingTabs';

export type TabTone = 'emerald' | 'blue' | 'cyan' | 'slate';
export type TabSize = 'xs' | 'sm' | 'md';
export type TabSurface = 'dark' | 'card' | 'inset' | 'bare';

export interface TabOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  count?: number | string;
  countClassName?: string;
  badge?: React.ReactNode;
  disabled?: boolean;
  title?: string;
  activeClassName?: string;
  highlightClassName?: string;
}

export interface TabsProps<T extends string> {
  items: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: SlidingTabsVariant;
  surface?: TabSurface;
  tone?: TabTone;
  size?: TabSize;
  fullWidth?: boolean;
  bordered?: boolean;
  ariaLabel?: string;
  roleMode?: 'tablist' | 'group';
  leadingSlot?: React.ReactNode;
  highlightClassName?: string;
  itemClassName?: string;
  className?: string;
}

const UNDERLINE_HIGHLIGHT: Record<TabTone, string> = {
  emerald: 'bg-emerald-600 dark:bg-emerald-400',
  blue: 'bg-blue-600 dark:bg-blue-400',
  cyan: 'bg-cyan-600 dark:bg-cyan-400',
  slate: 'bg-slate-900 dark:bg-white',
};

const UNDERLINE_ACTIVE_TEXT: Record<TabTone, string> = {
  emerald: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  blue: 'text-blue-700 dark:text-blue-400 font-semibold',
  cyan: 'text-cyan-700 dark:text-cyan-400 font-semibold',
  slate: 'text-slate-900 dark:text-white font-semibold',
};

const PILL_SURFACE_TRACK: Record<TabSurface, string> = {
  dark: 'bg-slate-100 dark:bg-[var(--color-surface-elevated)]',
  card: 'bg-slate-100 dark:bg-[var(--color-surface-elevated)]',
  inset: 'bg-slate-100 dark:bg-[var(--color-surface-inset)]',
  bare: 'bg-transparent',
};

const PILL_SURFACE_HIGHLIGHT: Record<TabSurface, string> = {
  dark: 'bg-slate-900 dark:bg-emerald-700 ui-shadow-1',
  card: 'bg-white dark:bg-[var(--color-surface-modal-elevated)] ui-shadow-1',
  inset: 'bg-white dark:bg-[var(--color-surface-modal-elevated)] ui-shadow-1',
  bare: 'bg-white dark:bg-[var(--color-surface-modal-elevated)] ui-shadow-1',
};

const PILL_SURFACE_ACTIVE_TEXT: Record<TabSurface, string> = {
  dark: 'text-white font-semibold',
  card: 'text-slate-900 dark:text-slate-100 font-semibold',
  inset: 'text-slate-900 dark:text-white font-semibold',
  bare: 'text-slate-900 dark:text-white font-semibold',
};

const UNDERLINE_SIZE_CLASS: Record<TabSize, string> = {
  xs: 'px-3 py-2 text-xs min-h-[44px]',
  sm: 'px-3 sm:px-3.5 py-2.5 text-xs min-h-[44px]',
  md: 'px-3 sm:px-4 py-3 sm:py-3.5 text-xs sm:text-sm min-h-[44px]',
};

const PILL_SIZE_CLASS: Record<TabSize, string> = {
  xs: 'px-2.5 py-1 text-xs min-h-[44px] sm:min-h-[28px]',
  sm: 'px-2.5 sm:px-3 py-1.5 text-xs min-h-[44px] sm:min-h-[32px]',
  md: 'px-3.5 py-2 text-xs min-h-[44px] sm:min-h-[36px]',
};

function TabsBase<T extends string>({
  items,
  value,
  onChange,
  variant = 'underline',
  surface = 'card',
  tone = 'emerald',
  size = 'sm',
  fullWidth = false,
  bordered = true,
  ariaLabel,
  roleMode = 'tablist',
  leadingSlot,
  highlightClassName,
  itemClassName = '',
  className = '',
}: TabsProps<T>) {
  const isPill = variant === 'pill';
  const trackHighlight =
    highlightClassName ?? (isPill ? PILL_SURFACE_HIGHLIGHT[surface] : UNDERLINE_HIGHLIGHT[tone]);
  const defaultActiveText = isPill ? PILL_SURFACE_ACTIVE_TEXT[surface] : UNDERLINE_ACTIVE_TEXT[tone];
  const defaultInactiveText = isPill
    ? 'text-slate-600 dark:text-slate-400 [@media(hover:hover)_and_(pointer:fine)]:hover:text-slate-900 [@media(hover:hover)_and_(pointer:fine)]:hover:dark:text-slate-100'
    : 'text-slate-500 dark:text-slate-400 [@media(hover:hover)_and_(pointer:fine)]:hover:text-slate-800 [@media(hover:hover)_and_(pointer:fine)]:hover:dark:text-slate-200';

  const trackLayoutClass = fullWidth
    ? 'grid grid-flow-col auto-cols-fr w-full'
    : isPill
      ? 'inline-flex items-center max-w-full overflow-x-auto'
      : 'flex items-center max-w-full overflow-x-auto overflow-y-hidden';

  const trackSurfaceClass = isPill
    ? `${PILL_SURFACE_TRACK[surface]} rounded-full ${
        surface === 'bare'
          ? 'gap-1.5'
          : `${size === 'xs' ? 'p-0.5 gap-1' : 'p-1 gap-1'} ${
              bordered
                ? 'border border-[var(--color-border-default)] dark:border-[var(--color-border-subtle)]'
                : ''
            }`
      }`
    : 'gap-1 sm:gap-2';

  const itemSizeClass = isPill ? PILL_SIZE_CLASS[size] : UNDERLINE_SIZE_CLASS[size];

  return (
    <SlidingTabsTrack
      variant={variant}
      role={roleMode}
      ariaLabel={ariaLabel}
      highlightClassName={trackHighlight}
      className={`${trackLayoutClass} ${trackSurfaceClass} ${className}`}
    >
      {leadingSlot}
      {items.map((item) => {
        const isActive = value === item.value;
        const disabled = Boolean(item.disabled);
        return (
          <SlidingTab
            key={item.value}
            role={roleMode === 'tablist' ? 'tab' : undefined}
            ariaSelected={roleMode === 'tablist' ? isActive : undefined}
            ariaPressed={roleMode === 'group' ? isActive : undefined}
            active={isActive}
            disabled={disabled}
            title={item.title}
            onClick={() => {
              if (!disabled) onChange(item.value);
            }}
            highlightClassName={item.highlightClassName}
            className={`${itemSizeClass} ${
              isPill ? 'rounded-full' : ''
            } font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
              disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
            } ${itemClassName}`}
            activeClassName={item.activeClassName ?? defaultActiveText}
            inactiveClassName={defaultInactiveText}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span
                className={
                  item.countClassName ??
                  'font-mono tabular-nums text-[0.92em] opacity-85'
                }
              >
                {item.count}
              </span>
            )}
            {item.badge}
          </SlidingTab>
        );
      })}
    </SlidingTabsTrack>
  );
}

export function Tabs<T extends string>(props: TabsProps<T>) {
  return <TabsBase<T> variant="underline" roleMode="tablist" {...props} />;
}

export function Segmented<T extends string>(props: TabsProps<T>) {
  return <TabsBase<T> variant="pill" roleMode="group" {...props} />;
}
