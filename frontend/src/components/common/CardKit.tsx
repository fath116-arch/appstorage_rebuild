/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { CountUp } from './CountUp';

/**
 * Kit komponen terpadu bergaya Dashboard referensi:
 * Hero banner terpadu (PageHeroCard + HeroSegmentedTrack), Bento KPI card (BentoKpiTile),
 * label kecil di atas judul besar (CardHeader), ikon dalam lingkaran (IconCircle),
 * badge pill (StatusPill), dan bar progres bersegmen (SegmentBar).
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

const ACTIVE_KPI_RING: Record<Tone, string> = {
  dark: 'border-slate-900 dark:border-emerald-500 ring-2 ring-slate-900/10 dark:ring-emerald-500/30',
  emerald: 'border-emerald-600 dark:border-emerald-500 ring-2 ring-emerald-500/15 dark:ring-emerald-500/30',
  amber: 'border-amber-600 dark:border-amber-500 ring-2 ring-amber-500/15 dark:ring-amber-500/30',
  blue: 'border-blue-600 dark:border-blue-500 ring-2 ring-blue-500/15 dark:ring-blue-500/30',
  rose: 'border-rose-600 dark:border-rose-500 ring-2 ring-rose-500/15 dark:ring-rose-500/30',
  slate: 'border-slate-700 dark:border-slate-400 ring-2 ring-slate-500/15',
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
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
}> = ({ eyebrow, title, subtitle, right }) => (
  <div className="flex items-start justify-between gap-3 flex-wrap">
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

/** Jalur segmen pill di dalam Hero Card Terpadu */
export const HeroSegmentedTrack: React.FC<{
  children: React.ReactNode;
  role?: string;
  ariaLabel?: string;
  className?: string;
}> = ({ children, role, ariaLabel, className = '' }) => (
  <div
    role={role}
    aria-label={ariaLabel}
    className={`inline-flex items-center max-w-full overflow-x-auto bg-slate-100 dark:bg-slate-900/60 p-1 rounded-full text-xs font-semibold border border-slate-200/70 dark:border-slate-700/50 ${className}`}
  >
    {children}
  </div>
);

/** Tombol tab/opsi di dalam HeroSegmentedTrack */
export const HeroSegmentedButton: React.FC<{
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  role?: string;
  ariaSelected?: boolean;
}> = ({ active, onClick, children, role, ariaSelected }) => (
  <button
    type="button"
    role={role}
    aria-selected={ariaSelected}
    onClick={onClick}
    className={`min-h-[38px] sm:min-h-[36px] px-3.5 py-1.5 rounded-full transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
      active
        ? 'bg-slate-900 text-white dark:bg-emerald-600 shadow-sm'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
    }`}
  >
    {children}
  </button>
);

/**
 * Hero Card Terpadu gaya Dashboard:
 * Satu kartu .glass di puncak halaman berisi eyebrow metadata bersih, judul display h1,
 * deskripsi ringkas, jalur sub-tab segmen, dan tombol aksi halaman.
 */
export const PageHeroCard: React.FC<{
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  tabs?: React.ReactNode;
  actions?: React.ReactNode;
  animated?: boolean;
  className?: string;
}> = ({ eyebrow, title, subtitle, tabs, actions, animated = false, className = '' }) => (
  <div
    {...(animated ? { 'data-anim-card': '' } : {})}
    className={`no-print glass p-5 sm:p-7 transition-colors ${className}`}
  >
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          {eyebrow}
        </div>
        <h1 className="text-2xl md:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight mt-2 font-display">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>

      {(tabs || actions) && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0 flex-wrap">
          {tabs}
          {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
        </div>
      )}
    </div>
  </div>
);

/**
 * Kartu Bento KPI terstandar gaya Dashboard:
 * Kartu luar .glass p-5, tile dalam .ui-inset p-3.5 berisi IconCircle + angka CountUp tabular,
 * serta label atas + keterangan bawah. Mendukung mode interaktif (klik-filter) untuk Katalog.
 */
export const BentoKpiTile: React.FC<{
  label: React.ReactNode;
  value: number;
  prefix?: string;
  suffix?: string;
  caption: React.ReactNode;
  icon: React.ReactNode;
  iconTone: Tone;
  valueClass?: string;
  badge?: React.ReactNode;
  extra?: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
  animated?: boolean;
}> = ({
  label,
  value,
  prefix,
  suffix,
  caption,
  icon,
  iconTone,
  valueClass = 'text-slate-900 dark:text-white',
  badge,
  extra,
  onClick,
  active = false,
  animated = true,
}) => {
  const sharedClassName = `text-left w-full glass p-5 flex flex-col justify-between gap-4 transition-all hover:-translate-y-0.5 ${
    onClick ? 'cursor-pointer' : ''
  } ${active ? ACTIVE_KPI_RING[iconTone] : ''}`;

  const body = (
    <>
      <div className="flex items-start justify-between gap-2 w-full">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">{label}</div>
        {badge}
      </div>

      <div className="ui-inset p-3.5 flex items-center gap-3 w-full">
        <IconCircle tone={iconTone}>{icon}</IconCircle>
        <div className={`min-w-0 text-3xl font-semibold font-display tabular-nums tracking-tight ${valueClass}`}>
          <CountUp value={value} prefix={prefix} />
          {suffix && <span className="text-base font-medium ml-1 opacity-75">{suffix}</span>}
          {extra && <div className="text-[11px] font-medium tabular-nums opacity-80 mt-0.5 truncate">{extra}</div>}
        </div>
      </div>

      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-snug w-full truncate">
        {caption}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        {...(animated ? { 'data-anim-card': '' } : {})}
        className={sharedClassName}
      >
        {body}
      </button>
    );
  }

  return (
    <div {...(animated ? { 'data-anim-card': '' } : {})} className={sharedClassName}>
      {body}
    </div>
  );
};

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
