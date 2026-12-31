/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { flushSync } from 'react-dom';

/** Durasi transisi overslide saat pindah halaman utama (ms). */
export const PAGE_TRANSITION_MS = 320;

/** Kurva gerak overslide bersama untuk menu utama dan sub-tab. */
export const PAGE_TRANSITION_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

/** Tuple cubic-bezier untuk Framer / Motion. */
export const PAGE_TRANSITION_EASE_TUPLE = [0.32, 0.72, 0, 1] as const;

/** Jeda ringan animasi masuk konten halaman (detik) agar selaras dengan overslide 320 ms. */
export const PAGE_REVEAL_DELAY_S = 0.14;

/** Urutan kanonik menu utama dari kiri ke kanan untuk menentukan arah overslide. */
export const MAIN_TAB_ORDER = [
  'dashboard',
  'catalog',
  'checklist',
  'reports-activity',
  'settings',
] as const;

export type PageTransitionDirection = 1 | -1 | 0;

/** Menghitung arah overslide: +1 ke kanan (masuk dari kanan), -1 ke kiri (masuk dari kiri), 0 tab sama. */
export function getMenuDirection(fromTab: string, toTab: string): PageTransitionDirection {
  if (fromTab === toTab) return 0;
  const fromIdx = MAIN_TAB_ORDER.indexOf(fromTab as (typeof MAIN_TAB_ORDER)[number]);
  const toIdx = MAIN_TAB_ORDER.indexOf(toTab as (typeof MAIN_TAB_ORDER)[number]);
  if (fromIdx === -1 || toIdx === -1) return 1;
  return toIdx > fromIdx ? 1 : -1;
}

/** Titik tengah sebuah elemen di layar (dipertahankan untuk kompatibilitas, dipakai transisi tema). */
export const centerOf = (el: Element): { x: number; y: number } => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

let revealTimer: number | null = null;

/**
 * Menandai pergantian halaman (`data-page-reveal`) agar animasi masuk konten menunggu
 * overslide di dalam `<main>` (`TabSlideView`). Tidak memakai View Transitions pada `root`
 * supaya sidebar, header, dan navbar mobile tetap diam (serta animasi notch/pill tetap hidup).
 * Transisi tema Light/Dark tetap memakai circle reveal via `ThemeContext`.
 */
export function runPageTransition(
  update: () => void,
  direction: PageTransitionDirection = 1
): void {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (direction === 0 || reduceMotion) {
    update();
    return;
  }

  const root = document.documentElement;
  if (revealTimer !== null) {
    window.clearTimeout(revealTimer);
    revealTimer = null;
  }

  root.setAttribute('data-page-reveal', '');
  flushSync(update);

  revealTimer = window.setTimeout(() => {
    root.removeAttribute('data-page-reveal');
    revealTimer = null;
  }, PAGE_TRANSITION_MS);
}
