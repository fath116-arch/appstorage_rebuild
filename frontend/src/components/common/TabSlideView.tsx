/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { PAGE_TRANSITION_EASE_TUPLE, PAGE_TRANSITION_MS } from '../../utils/pageTransition';

/**
 * Pembungkus konten menu utama & sub-tab dengan animasi overslide terarah.
 *
 * Saat `tabKey` berubah, konten lama bergeser tipis (±22% arah berlawanan) dan meredup
 * di bawah sementara konten baru meluncur masuk di atas. Arah ditentukan dari urutan (`order`):
 * pindah ke kanan = konten masuk dari kanan, dan sebaliknya. Render pertama tanpa animasi.
 *
 * Catatan teknis:
 * - Jarak geser memakai piksel (bukan persen) supaya setelah selesai `transform` kembali
 *   `none` dan `zIndex` kembali `auto`. Dengan begitu modal/dropdown `position: fixed`
 *   di dalam konten tidak pernah terjebak.
 * - `popLayout` menjalankan panel keluar & masuk bersamaan di dalam area konten saja,
 *   sehingga sidebar, header, dan navbar mobile tetap diam.
 * - Kurangi gerakan: konten langsung berganti tanpa geser.
 */

const DURATION_S = PAGE_TRANSITION_MS / 1000;

export const TabSlideView: React.FC<{
  tabKey: string;
  /** Urutan menu/tab dari kiri ke kanan. */
  order: readonly string[];
  children: React.ReactNode;
  className?: string;
  /** Kelas tambahan pada panel konten yang bergeser (bawaan: 'space-y-5'). */
  contentClassName?: string;
}> = ({ tabKey, order, children, className = '', contentClassName = 'space-y-5' }) => {
  const reduced = useReducedMotion() ?? false;
  const containerRef = useRef<HTMLDivElement>(null);

  const index = order.indexOf(tabKey);
  const prevIndex = useRef(index);
  const direction = useRef<1 | -1>(1);
  if (index !== prevIndex.current) {
    direction.current = index > prevIndex.current ? 1 : -1;
    prevIndex.current = index;
  }
  const dir = direction.current;

  // Layar sempit: geser selebar layar (terasa seperti swipe). Layar lebar: geser lebih pendek.
  const width = containerRef.current?.offsetWidth ?? 360;
  const distance = width < 768 ? width : Math.min(width * 0.3, 360);
  // Panel lama bergeser tipis (~22%) dan meredup agar konsisten untuk menu utama & sub-tab.
  const exitDistance = Math.round(distance * 0.22);

  return (
    // overflow-x: clip memotong konten yang keluar sisi tanpa membuat area scroll baru;
    // margin negatif luar + padding dalam senilai padding <main> memberi ruang agar
    // bayangan kartu paling kiri/kanan tidak terpotong lurus/kotak di tepi kartu.
    <div ref={containerRef} className={`relative [overflow-x:clip] -mx-4 sm:-mx-5 lg:-mx-6 ${className}`}>
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.div
          key={tabKey}
          custom={dir}
          variants={{
            enter: (d: number) => ({
              x: reduced ? 0 : d * distance,
              opacity: reduced ? 1 : 0.92,
              zIndex: 2,
            }),
            center: { x: 0, opacity: 1, zIndex: 'auto' },
            exit: (d: number) => ({
              x: reduced ? 0 : -d * exitDistance,
              opacity: reduced ? 0 : [1, 0.55, 0],
              zIndex: 1,
              transition: reduced
                ? { duration: 0 }
                : {
                    x: { duration: DURATION_S, ease: PAGE_TRANSITION_EASE_TUPLE },
                    opacity: {
                      duration: DURATION_S,
                      times: [0, 0.72, 1],
                      ease: PAGE_TRANSITION_EASE_TUPLE,
                    },
                  },
            }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={
            reduced ? { duration: 0 } : { duration: DURATION_S, ease: PAGE_TRANSITION_EASE_TUPLE }
          }
          className={`${contentClassName} px-4 sm:px-5 lg:px-6`}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
