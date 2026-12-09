/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Loader2 } from 'lucide-react';

export type SpinnerSize = 'xs' | 'sm' | 'md' | 'lg';

export interface SpinnerProps {
  /** Skala ukuran terstandar: xs (12px), sm (14px), md (16px), lg (24px) */
  size?: SpinnerSize;
  className?: string;
  /** Label untuk pembaca layar (sr-only). Kosongkan jika sudah ada teks pendamping. */
  label?: string;
}

const SPINNER_SIZE_CLASSES: Record<SpinnerSize, string> = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-6 h-6',
};

/**
 * Indikator muat berputar bersama berbasis Loader2 (currentColor).
 * Kelas `animate-spin` tetap aktif meski preferensi `prefers-reduced-motion` dinyalakan.
 */
export const Spinner: React.FC<SpinnerProps> = ({
  size = 'md',
  className = '',
  label = 'Memuat...',
}) => {
  if (!label) {
    return (
      <Loader2
        className={`animate-spin shrink-0 ${SPINNER_SIZE_CLASSES[size]} ${className}`.trim()}
        aria-hidden="true"
      />
    );
  }

  return (
    <span
      role="status"
      className={`inline-flex items-center justify-center shrink-0 ${className}`.trim()}
    >
      <Loader2
        className={`animate-spin shrink-0 ${SPINNER_SIZE_CLASSES[size]}`}
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
    </span>
  );
};
