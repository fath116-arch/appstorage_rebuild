/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useLayoutEffect, type RefObject } from 'react';
import { animate, stagger } from 'motion';
import { PAGE_REVEAL_DELAY_S } from '../utils/pageTransition';

/**
 * Mengurutkan target animasi di dalam grup `[data-stagger-grid]` berdasarkan `data-stagger-idx`
 * agar kartu staggered 2 kolom di mobile tetap muncul bergelombang kiri-ke-kanan, atas-ke-bawah.
 */
export function orderStaggerTargets(targets: HTMLElement[]): HTMLElement[] {
  const ordered: HTMLElement[] = [];
  let i = 0;

  while (i < targets.length) {
    const el = targets[i];
    const grid = el.closest('[data-stagger-grid]');
    if (!grid) {
      ordered.push(el);
      i++;
      continue;
    }

    const group: Array<{ el: HTMLElement; idx: number; domOrder: number }> = [];
    while (i < targets.length && targets[i].closest('[data-stagger-grid]') === grid) {
      const current = targets[i];
      const holder = current.closest<HTMLElement>('[data-stagger-idx]');
      const parsed = holder ? Number(holder.dataset.staggerIdx) : Number.NaN;
      group.push({
        el: current,
        idx: Number.isFinite(parsed) ? parsed : i,
        domOrder: i,
      });
      i++;
    }

    group.sort((a, b) => (a.idx !== b.idx ? a.idx - b.idx : a.domOrder - b.domOrder));
    group.forEach((item) => ordered.push(item.el));
  }

  return ordered;
}

/**
 * Memunculkan elemen bertanda (selector) secara bertahap di dalam `scope` dengan Motion.
 * Animasi diulang setiap `deps` berubah. Dinonaktifkan bila pengguna memilih "kurangi gerakan".
 * Total sebaran waktu dibatasi (maks 0,5 detik) supaya daftar panjang tidak terasa lambat.
 */
export function useStaggerIn(
  scope: RefObject<HTMLElement | null>,
  selector: string,
  deps: ReadonlyArray<unknown>,
  options: { y?: number; duration?: number } = {}
): void {
  const { y = 14, duration = 0.4 } = options;

  useLayoutEffect(() => {
    const root = scope.current;
    if (!root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const rawTargets = Array.from(root.querySelectorAll<HTMLElement>(selector));
    if (rawTargets.length === 0) return;
    const targets = orderStaggerTargets(rawTargets);

    // Beri jeda singkat bila halaman datang lewat overslide dari menu navigasi.
    const startDelay = document.documentElement.hasAttribute('data-page-reveal') ? PAGE_REVEAL_DELAY_S : 0;
    const spread = Math.min(0.5, targets.length * 0.05);
    const perItem = targets.length > 1 ? spread / (targets.length - 1) : 0;

    // Sembunyikan sebelum cat pertama agar tidak berkedip saat menunggu giliran.
    root.classList.add('anim-busy');
    targets.forEach((el) => {
      el.style.opacity = '0';
    });

    const controls = animate(
      targets,
      { opacity: [0, 1], y: [y, 0] },
      { duration, ease: [0.22, 1, 0.36, 1], delay: stagger(perItem, { startDelay }) }
    );

    const cleanup = () => {
      root.classList.remove('anim-busy');
      targets.forEach((el) => {
        el.style.removeProperty('opacity');
        el.style.removeProperty('transform');
      });
    };
    controls.then(cleanup);

    return () => {
      controls.stop();
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, selector, y, duration, ...deps]);
}
