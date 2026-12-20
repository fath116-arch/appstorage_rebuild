/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';

const BREAKPOINT_MAX_WIDTH: Record<'sm' | 'md', number> = {
  sm: 639,
  md: 767,
};

function matchesMaxWidth(maxPx: number): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(`(max-width: ${maxPx}px)`).matches;
}

/**
 * Mengembalikan `true` saat lebar viewport berada di bawah breakpoint yang diminta.
 */
export function useIsMobileBreakpoint(breakpoint: 'sm' | 'md' = 'md'): boolean {
  const maxPx = BREAKPOINT_MAX_WIDTH[breakpoint];
  const [isMobile, setIsMobile] = useState<boolean>(() => matchesMaxWidth(maxPx));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(max-width: ${maxPx}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [maxPx]);

  return isMobile;
}

export interface MobileStaggeredGridProps {
  children: React.ReactNode;
  /** Kelas tata letak grid/stack untuk layar Tablet/Desktop (>= breakpoint) */
  desktopClassName: string;
  /** Batas lebar layar mobile: 'sm' (<640px) atau 'md' (<768px) */
  breakpoint?: 'sm' | 'md';
  /** Kelas gap untuk susunan 2 kolom staggered di mobile */
  mobileGapClassName?: string;
  /** Kelas tambahan pada pembungkus mobile */
  mobileClassName?: string;
}

/**
 * Tata letak kartu staggered 2 kolom khusus mobile (< sm atau < md).
 * Memisahkan kartu secara bergantian kiri-kanan (urutan baca alami 0, 1, 2, 3...) ke dalam
 * dua tumpukan vertikal independen (`items-start`) sehingga kartu dengan tinggi berbeda
 * tersusun rapat tanpa ruang kosong canggung dan tanpa pemotongan bayangan CSS columns.
 *
 * Setiap kartu diberi `data-stagger-idx` di dalam `[data-stagger-grid]` agar animasi
 * `useStaggerIn` tetap bergelombang sesuai urutan visual kiri-ke-kanan, atas-ke-bawah.
 */
export const MobileStaggeredGrid: React.FC<MobileStaggeredGridProps> = ({
  children,
  desktopClassName,
  breakpoint = 'sm',
  mobileGapClassName = 'gap-3',
  mobileClassName = '',
}) => {
  const isMobile = useIsMobileBreakpoint(breakpoint);
  const items = React.Children.toArray(children);

  if (!isMobile || items.length <= 1) {
    return <div className={desktopClassName}>{children}</div>;
  }

  const leftItems: Array<{ node: React.ReactNode; index: number }> = [];
  const rightItems: Array<{ node: React.ReactNode; index: number }> = [];

  items.forEach((node, index) => {
    if (index % 2 === 0) {
      leftItems.push({ node, index });
    } else {
      rightItems.push({ node, index });
    }
  });

  return (
    <div
      data-stagger-grid=""
      className={`grid grid-cols-2 ${mobileGapClassName} items-start ${mobileClassName}`}
    >
      <div className={`flex flex-col ${mobileGapClassName} min-w-0`}>
        {leftItems.map(({ node, index }) => (
          <div key={index} data-stagger-idx={index} className="min-w-0">
            {node}
          </div>
        ))}
      </div>
      <div className={`flex flex-col ${mobileGapClassName} min-w-0`}>
        {rightItems.map(({ node, index }) => (
          <div key={index} data-stagger-idx={index} className="min-w-0">
            {node}
          </div>
        ))}
      </div>
    </div>
  );
};
