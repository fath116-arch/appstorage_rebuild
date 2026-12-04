/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { flushSync } from 'react-dom';

type ViewTransitionDoc = Document & {
  startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> };
};

/** Durasi lingkaran melebar saat pindah halaman (ms). */
export const PAGE_TRANSITION_MS = 750;

/** Titik tengah sebuah elemen di layar, dipakai sebagai asal lingkaran. */
export const centerOf = (el: Element): { x: number; y: number } => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/**
 * Menjalankan `update` (mis. ganti tab) dengan transisi lingkaran melebar dari `origin`,
 * memakai View Transitions API. Tanpa dukungan browser atau dengan "kurangi gerakan",
 * `update` dijalankan langsung tanpa efek.
 */
export function runPageTransition(update: () => void, origin?: { x: number; y: number }): void {
  const doc = document as ViewTransitionDoc;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!doc.startViewTransition || reduceMotion) {
    update();
    return;
  }

  const root = document.documentElement;
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? window.innerHeight / 2;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  // Penanda agar animasi masuk halaman (PageEnter) dan animasi Motion lain menunggu lingkaran.
  root.setAttribute('data-page-reveal', '');

  const transition = doc.startViewTransition(() => {
    flushSync(update);
  });

  transition.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: PAGE_TRANSITION_MS,
          easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)',
        }
      );
    })
    .catch(() => {
      /* transisi dilewati; halaman tetap berpindah */
    });

  const clear = () => root.removeAttribute('data-page-reveal');
  transition.finished.then(clear, clear);
}
