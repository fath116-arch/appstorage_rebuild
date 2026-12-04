/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

/**
 * Kit komponen kecil bergaya dashboard referensi:
 * label kecil di atas judul besar, ikon dalam lingkaran, badge pill,
 * dan bar progres bersegmen. Warna memakai palet slate/emerald/amber yang sudah ada.
 */

export type Tone = 'dark' | 'emerald' | 'amber' | 'blue' | 'rose' | 'slate';

const ICON_TONE: Record<Tone, string> = {
  dark: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900',
  emerald: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400',
  amber: 'bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400',
  blue: 'bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400',
  rose: 'bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400',
  slate: 'bg-slate-900/5 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

const BADGE_TONE: Record<Tone, string> = {
  dark: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900',
  emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  rose: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

const SEG_TONE: Record<Tone, string> = {
  dark: 'bg-slate-900 dark:bg-slate-100',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  blue: 'bg-blue-500',
  rose: 'bg-rose-500',
  slate: 'bg-slate-400',
};

/** Ikon di dalam lingkaran */
export const IconCircle: React.FC<{
  tone?: Tone;
  size?: 'sm' | 'md';
  children: React.ReactNode;
}> = ({ tone = 'dark', size = 'md', children }) => (
  <div
    className={`rounded-full flex items-center justify-center shrink-0 ${
      size === 'sm' ? 'w-8 h-8' : 'w-10 h-10'
    } ${ICON_TONE[tone]}`}
  >
    {children}
  </div>
);

/** Badge status kecil berbentuk pill */
export const StatusPill: React.FC<{
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}> = ({ tone = 'emerald', children, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold leading-4 whitespace-nowrap ${BADGE_TONE[tone]} ${className}`}
  >
    {children}
  </span>
);

/** Kepala kartu: label kecil di atas, judul besar di bawahnya, slot kanan opsional */
export const CardHeader: React.FC<{
  eyebrow: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
}> = ({ eyebrow, title, subtitle, right }) => (
  <div className="flex items-start justify-between gap-3">
    <div className="min-w-0">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{eyebrow}</div>
      <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white font-display tracking-tight leading-snug mt-0.5">
        {title}
      </h2>
      {subtitle && (
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{subtitle}</p>
      )}
    </div>
    {right && <div className="shrink-0">{right}</div>}
  </div>
);

/**
 * Bar progres bersegmen (pil-pil kecil) dengan arsiran pada segmen kosong.
 * `value` / `max` menentukan jumlah segmen yang terisi.
 */
export const SegmentBar: React.FC<{
  value: number;
  max: number;
  segments?: number;
  tone?: Tone;
  className?: string;
}> = ({ value, max, segments = 10, tone = 'emerald', className = '' }) => {
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  // Nilai > 0 selalu menampilkan minimal satu segmen supaya tidak tampak kosong.
  const filled = value > 0 ? Math.max(1, Math.round(ratio * segments)) : 0;
  return (
    <div
      className={`flex gap-1 ${className}`}
      role="img"
      aria-label={`${Math.round(ratio * 100)} persen`}
    >
      {Array.from({ length: segments }).map((_, i) => (
        <span
          key={i}
          data-anim-seg={i < filled ? '' : undefined}
          className={`h-2.5 flex-1 rounded-full ${
            i < filled ? SEG_TONE[tone] : 'ui-stripe bg-slate-100 dark:bg-slate-800'
          }`}
        />
      ))}
    </div>
  );
};
