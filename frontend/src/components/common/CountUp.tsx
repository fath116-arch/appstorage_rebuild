/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useLayoutEffect, useRef } from 'react';
import { animate } from 'motion';
import { useRevealState } from './Reveal';
import { PAGE_REVEAL_DELAY_S } from '../../utils/pageTransition';

interface CountUpProps {
  value: number;
  prefix?: string;
  duration?: number;
  className?: string;
}

/**
 * Angka yang berhitung naik (atau turun) ke nilai tujuan dengan Motion.
 * Teks diatur langsung lewat ref, jadi React tidak ikut mengelola isi span ini.
 * Bila berada di dalam `Reveal`, hitungan baru berjalan setelah kartunya terlihat.
 * Dengan "kurangi gerakan" aktif, angka langsung tampil tanpa animasi.
 */
export const CountUp: React.FC<CountUpProps> = ({ value, prefix = '', duration = 1.1, className }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0); // nilai yang sedang tampil
  const firstRun = useRef(true);
  const { insideReveal, visible } = useRevealState();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const write = (n: number) => {
      el.textContent = `${prefix}${Math.round(n)}`;
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.current = value;
      el.textContent = `${prefix}${value}`;
      return;
    }

    if (!visible) {
      write(shown.current);
      return;
    }

    write(shown.current);

    // Tunggu sebentar saat halaman baru muncul lewat overslide.
    const revealing = document.documentElement.hasAttribute('data-page-reveal');
    const delay = firstRun.current ? (revealing ? PAGE_REVEAL_DELAY_S + 0.08 : insideReveal ? 0.1 : 0.2) : 0;
    firstRun.current = false;

    const controls = animate(shown.current, value, {
      duration,
      delay,
      ease: 'easeOut',
      onUpdate: (latest) => {
        shown.current = latest;
        write(latest);
      },
      onComplete: () => {
        shown.current = value;
        el.textContent = `${prefix}${value}`;
      },
    });

    return () => controls.stop();
  }, [value, prefix, duration, visible, insideReveal]);

  return <span ref={ref} className={className} />;
};
