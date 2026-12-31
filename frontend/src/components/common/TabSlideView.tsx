/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

/**
 * Pembungkus konten tab yang bergeser seperti swipe di layar HP.
 *
 * Saat `tabKey` berubah, konten lama keluar ke satu sisi dan konten baru masuk dari sisi
 * sebaliknya. Arah ditentukan dari urutan tab (`order`): pindah ke tab di kanan = konten
 * bergeser ke kiri, dan sebaliknya. Saat tab yang sama dirender ulang tidak ada animasi,
 * dan render pertama tidak menganimasikan apa pun.
 *
 * Catatan teknis:
 * - Jarak geser memakai piksel (bukan persen) supaya setelah selesai `transform` kembali
 *   `none`. Dengan begitu modal `position: fixed` di dalam konten tidak terjebak.
 * - `popLayout` menaruh konten lama di atas konten baru selama keluar, jadi keduanya
 *   bergeser bersamaan (bukan bergantian).
 * - Kurangi gerakan: konten langsung berganti tanpa geser.
 */

const EASE = [0.32, 0.72, 0, 1] as const;

export const TabSlideView: React.FC<{
  tabKey: string;
  /** Urutan tab dari kiri ke kanan, sama dengan urutan di baris tab. */
  order: readonly string[];
  children: React.ReactNode;
  className?: string;
}> = ({ tabKey, order, children, className = '' }) => {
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
            enter: (d: number) => ({ x: reduced ? 0 : d * distance, opacity: reduced ? 1 : 0 }),
            center: { x: 0, opacity: 1 },
            exit: (d: number) => ({ x: reduced ? 0 : -d * distance, opacity: 0 }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={reduced ? { duration: 0 } : { duration: 0.34, ease: EASE }}
          className="space-y-5 px-4 sm:px-5 lg:px-6"
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
