/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useId, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * Tombol pindah tab dengan SATU highlight bersama.
 *
 * Hanya tab aktif yang merender highlight, dan semua highlight dalam satu
 * `SlidingTabsTrack` berbagi `layoutId` yang sama. Saat tab lain diklik,
 * Motion menggeser dan melebarkan highlight dari tab lama ke tab baru
 * (spring), jadi tidak ada lagi dua tombol yang berganti warna sendiri-sendiri.
 *
 * Dua bentuk:
 * - `pill`      : latar bulat di belakang tab aktif (segmen, kapsul).
 * - `underline` : garis bawah di tab aktif (tab bergaris di modal/panel).
 *
 * Kurangi gerakan: highlight langsung pindah tanpa spring.
 */

export type SlidingTabsVariant = 'pill' | 'underline';

interface SlidingTabsContextValue {
  groupId: string;
  variant: SlidingTabsVariant;
  highlightClassName: string;
  reduced: boolean;
}

const SlidingTabsContext = createContext<SlidingTabsContextValue | null>(null);

const DEFAULT_HIGHLIGHT: Record<SlidingTabsVariant, string> = {
  pill: 'bg-slate-900 dark:bg-emerald-600 ui-shadow-1',
  underline: 'bg-emerald-600 dark:bg-emerald-400',
};

/** Spring yang sama rasanya dengan lekukan MobileBottomNav (kaku 320, redam 30). */
const HIGHLIGHT_SPRING = { type: 'spring', stiffness: 380, damping: 34, mass: 0.9 } as const;
const NO_MOTION = { duration: 0 } as const;

export const SlidingTabsTrack: React.FC<{
  children: React.ReactNode;
  variant?: SlidingTabsVariant;
  /** Kelas warna/bayangan highlight bersama. Bisa ditimpa per tab lewat `highlightClassName`. */
  highlightClassName?: string;
  role?: string;
  ariaLabel?: string;
  className?: string;
}> = ({ children, variant = 'pill', highlightClassName, role, ariaLabel, className = '' }) => {
  const groupId = useId();
  const reduced = useReducedMotion() ?? false;
  const trackRef = useRef<HTMLDivElement>(null);

  const handleTrackKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (role !== 'tablist' && role !== 'group' && role !== 'radiogroup') return;
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(e.key)) return;

    const container = trackRef.current;
    if (!container) return;

    const buttons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
    );
    if (buttons.length <= 1) return;

    const currentIndex = buttons.findIndex((btn) => btn === document.activeElement);
    if (currentIndex === -1) return;

    let nextIndex = currentIndex;
    if (e.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % buttons.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = buttons.length - 1;
    }

    if (nextIndex !== currentIndex) {
      e.preventDefault();
      const target = buttons[nextIndex];
      target.focus();
      if (role === 'tablist' || role === 'radiogroup') {
        target.click();
      }
    }
  };

  return (
    <SlidingTabsContext.Provider
      value={{
        groupId,
        variant,
        highlightClassName: highlightClassName ?? DEFAULT_HIGHLIGHT[variant],
        reduced,
      }}
    >
      {/* layoutScroll: highlight tetap akurat saat jalur tab digeser ke samping di layar sempit */}
      <motion.div
        ref={trackRef}
        layoutScroll
        role={role}
        aria-label={ariaLabel}
        onKeyDown={handleTrackKeyDown}
        className={`scrollbar-none ${className}`}
      >
        {children}
      </motion.div>
    </SlidingTabsContext.Provider>
  );
};

export const SlidingTab: React.FC<{
  active: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
  /** Kelas dasar tombol (ukuran, padding, tata letak). Jangan beri latar untuk keadaan aktif. */
  className?: string;
  /** Tambahan kelas saat aktif (biasanya warna teks). */
  activeClassName?: string;
  /** Tambahan kelas saat tidak aktif (warna teks + hover). */
  inactiveClassName?: string;
  /** Menimpa warna highlight untuk tab ini saja. */
  highlightClassName?: string;
  role?: string;
  ariaSelected?: boolean;
  ariaPressed?: boolean;
  title?: string;
  disabled?: boolean;
  tabIndex?: number;
  onKeyDown?: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
  buttonRef?: React.Ref<HTMLButtonElement>;
}> = ({
  active,
  onClick,
  children,
  className = '',
  activeClassName = '',
  inactiveClassName = '',
  highlightClassName,
  role,
  ariaSelected,
  ariaPressed,
  title,
  disabled,
  tabIndex,
  onKeyDown,
  buttonRef,
}) => {
  const ctx = useContext(SlidingTabsContext);
  if (!ctx) {
    throw new Error('SlidingTab harus berada di dalam SlidingTabsTrack');
  }
  const { groupId, variant, reduced } = ctx;
  const color = highlightClassName ?? ctx.highlightClassName;
  const resolvedTabIndex = tabIndex ?? (role === 'tab' ? (active ? 0 : -1) : undefined);

  return (
    <button
      ref={buttonRef}
      type="button"
      role={role}
      aria-selected={ariaSelected}
      aria-pressed={ariaPressed}
      title={title}
      disabled={disabled}
      tabIndex={resolvedTabIndex}
      onClick={onClick}
      onKeyDown={onKeyDown}
      // isolate: highlight (-z-10) tetap di belakang isi tombol, tidak ikut ke belakang jalur
      className={`relative isolate transition-colors ${className} ${active ? activeClassName : inactiveClassName}`}
    >
      {active && (
        <motion.span
          layoutId={groupId}
          aria-hidden="true"
          transition={reduced ? NO_MOTION : HIGHLIGHT_SPRING}
          // borderRadius lewat style supaya Motion ikut mengoreksi sudut saat highlight melebar
          style={variant === 'pill' ? { borderRadius: 9999 } : undefined}
          className={
            variant === 'pill'
              ? `absolute inset-0 -z-10 ${color}`
              : `absolute inset-x-2 bottom-0 h-0.5 -z-10 rounded-full ${color}`
          }
        />
      )}
      {children}
    </button>
  );
};
