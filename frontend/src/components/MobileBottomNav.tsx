/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { motion, useReducedMotion, useSpring, useTransform, type MotionStyle } from 'motion/react';
import type { LucideIcon } from 'lucide-react';

export interface MobileNavTabItem<TId extends string> {
  kind: 'tab';
  id: TId;
  icon: LucideIcon;
  mobileLabel: string;
}

/** Tombol aksi (bukan halaman), mis. menu Input & Scan di tengah bar. */
export interface MobileNavActionItem {
  kind: 'action';
  key: string;
  icon: LucideIcon;
  ariaLabel: string;
  onClick: () => void;
}

export type MobileNavItem<TId extends string> = MobileNavTabItem<TId> | MobileNavActionItem;

interface MobileBottomNavProps<TId extends string> {
  items: MobileNavItem<TId>[];
  activeTab: TId;
  lowOrOutCount: number;
  onSelectTab: (id: TId, e: React.MouseEvent<HTMLElement>) => void;
  /** Sembunyikan dengan animasi slide down saat push sidebar mobile terbuka, lalu slide up saat tertutup. */
  hidden?: boolean;
}

/**
 * Bar navigasi bawah mobile (floating) dengan notch yang mengikuti tab aktif.
 * Satu spring Motion menggerakkan lekukan di bar dan lingkaran ikon sekaligus,
 * jadi keduanya selalu sinkron dan tidak bergantung pada CSS @property.
 */
export function MobileBottomNav<TId extends string>({
  items,
  activeTab,
  lowOrOutCount,
  onSelectTab,
  hidden = false,
}: MobileBottomNavProps<TId>) {
  const reduceMotion = useReducedMotion();

  const activeIndex = items.findIndex((item) => item.kind === 'tab' && item.id === activeTab);
  const hasActive = activeIndex >= 0;
  const activeItem = hasActive ? items[activeIndex] : null;
  const ActiveIcon = activeItem ? activeItem.icon : null;
  // Posisi tengah slot aktif dalam persen lebar bar (tombol aksi ikut dihitung sebagai slot).
  const targetX = hasActive ? ((activeIndex + 0.5) / items.length) * 100 : 50;

  const x = useSpring(targetX, { stiffness: 320, damping: 30, mass: 0.9 });
  useEffect(() => {
    if (reduceMotion) x.jump(targetX);
    else x.set(targetX);
  }, [targetX, reduceMotion, x]);

  const left = useTransform(x, (v) => `calc(12px + (100% - 24px) * ${v / 100})`);

  return (
    <motion.nav
      initial={false}
      animate={
        hidden
          ? { y: 128, opacity: 0 }
          : { y: 0, opacity: 1 }
      }
      transition={
        reduceMotion
          ? { duration: 0 }
          : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }
      }
      aria-hidden={hidden || undefined}
      className={`md:hidden fixed left-3 right-3 z-40 no-print ${
        hidden ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
      aria-label="Navigasi Bawah Smartphone"
    >
      <div className="relative h-16 ui-notch-shadow">
        {/* Latar bar dengan lekukan (notch) di belakang tab aktif */}
        <motion.div
          className="ui-notch-bg absolute inset-0 rounded-2xl bg-control border border-line/80 dark:border-line/45"
          data-notch={hasActive ? 'on' : 'off'}
          style={{ '--nx': left } as MotionStyle}
        />

        {/* Lingkaran ikon aktif yang naik ke atas notch */}
        <motion.div
          className="absolute top-0 -mt-[18px] w-11 h-11 rounded-full flex items-center justify-center text-on-cta bg-cta ui-shadow-3"
          style={{ left, x: '-50%' }}
          initial={false}
          animate={{ scale: hasActive ? 1 : 0.4, opacity: hasActive ? 1 : 0 }}
          transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 26 }}
          aria-hidden="true"
        >
          {ActiveIcon && (
            <motion.span
              key={activeTab}
              className="flex items-center justify-center"
              initial={reduceMotion ? false : { opacity: 0, y: 6, scale: 0.6 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
            >
              <ActiveIcon className="w-5 h-5" />
            </motion.span>
          )}
          {String(activeTab) === 'catalog' && lowOrOutCount > 0 && (
            <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-card"></span>
          )}
        </motion.div>

        {/* Tombol-tombol tab */}
        <div className="relative h-full px-3 flex items-stretch">
          {items.map((item) => {
            const Icon = item.icon;

            if (item.kind === 'action') {
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  aria-label={item.ariaLabel}
                  title={item.ariaLabel}
                  className="flex-1 flex items-center justify-center"
                >
                  <span className="w-11 h-11 rounded-full bg-accent-solid text-on-solid flex items-center justify-center ui-shadow-2 active:scale-95 transition-transform">
                    <Icon className="w-5 h-5" />
                  </span>
                </button>
              );
            }

            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => onSelectTab(item.id, e)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.mobileLabel}
                title={item.mobileLabel}
                className={`relative flex-1 flex items-center justify-center transition-colors ${
                  isActive
                    ? 'text-fg'
                    : 'text-fg-muted hover:text-fg-label'
                }`}
              >
                {/* Ikon tab tidak aktif; pada tab aktif ikon pindah ke lingkaran di atas notch */}
                <span
                  className={`relative transition-all duration-300 ${
                    isActive ? 'opacity-0 -translate-y-3 scale-75' : 'opacity-100 translate-y-0 scale-100'
                  }`}
                >
                  <Icon className="w-[22px] h-[22px] text-fg-muted" />
                  {String(item.id) === 'catalog' && lowOrOutCount > 0 && !isActive && (
                    <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-amber-500"></span>
                  )}
                </span>

                {/* Nama menu hanya tampil untuk tab aktif, di bawah notch */}
                <span
                  aria-hidden="true"
                  className={`absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-semibold leading-none transition-all duration-300 pointer-events-none ${
                    isActive ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
                  }`}
                >
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </motion.nav>
  );
}
