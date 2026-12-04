/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useLayoutEffect, type RefObject } from 'react';
import { animate, stagger } from 'motion';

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

    const targets = Array.from(root.querySelectorAll<HTMLElement>(selector));
    if (targets.length === 0) return;

    // Beri jeda bila halaman datang lewat lingkaran melebar dari navbar.
    const startDelay = document.documentElement.hasAttribute('data-page-reveal') ? 0.3 : 0;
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
