/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext } from 'react';
import { CountUp } from './CountUp';
import { DataSyncStatus } from './DataSyncStatus';
import { SlidingTab, SlidingTabsTrack } from './SlidingTabs';

/**
 * Kit komponen terpadu bergaya Dashboard referensi:
 * Hero banner terpadu (PageHeroCard + HeroSegmentedTrack), Bento KPI card (BentoKpiTile),
 * label kecil di atas judul besar (CardHeader), ikon dalam lingkaran (IconCircle),
 * badge pill (StatusPill), dan bar progres bersegmen (SegmentBar).
 */

export type Tone = 'dark' | 'emerald' | 'amber' | 'blue' | 'rose' | 'slate';

export type StatusPillTone =
  | Tone
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'cyan'
  | 'indigo';

export type StatusPillSize = 'xs' | 'sm' | 'md';

export interface StatusPillProps {
  tone?: StatusPillTone;
  size?: StatusPillSize;
  bordered?: boolean;
  mono?: boolean;
  uppercase?: boolean;
  children: React.ReactNode;
  className?: string;
}

const ICON_TONE: Record<Tone, string> = {
  dark: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900',
  emerald: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400',
  amber: 'bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400',
  blue: 'bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400',
  rose: 'bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400',
  slate: 'bg-slate-900/5 text-slate-600 dark:bg-[var(--color-surface-elevated)] dark:text-slate-200',
};

const BADGE_TONE: Record<StatusPillTone, string> = {
  dark: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900',
  emerald: 'bg-[var(--color-success-bg)] text-[var(--color-success-fg)]',
  success: 'bg-[var(--color-success-bg)] text-[var(--color-success-fg)]',
  amber: 'bg-[var(--color-warning-bg)] text-[var(--color-warning-fg)]',
  warning: 'bg-[var(--color-warning-bg)] text-[var(--color-warning-fg)]',
  rose: 'bg-[var(--color-danger-bg)] text-[var(--color-danger-fg)]',
  danger: 'bg-[var(--color-danger-bg)] text-[var(--color-danger-fg)]',
  info: 'bg-[var(--color-info-bg)] text-[var(--color-info-fg)]',
  cyan: 'bg-[var(--color-info-bg)] text-[var(--color-info-fg)]',
  blue: 'bg-blue-100 text-blue-800 dark:bg-blue-950/75 dark:text-blue-300',
  indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
  slate: 'bg-slate-100 text-slate-700 dark:bg-[var(--color-surface-elevated)] dark:text-slate-200',
};

const BADGE_BORDER_TONE: Record<StatusPillTone, string> = {
  dark: 'border border-slate-800 dark:border-slate-300/40',
  emerald: 'border border-[var(--color-success-border)]',
  success: 'border border-[var(--color-success-border)]',
  amber: 'border border-[var(--color-warning-border)]',
  warning: 'border border-[var(--color-warning-border)]',
  rose: 'border border-[var(--color-danger-border)]',
  danger: 'border border-[var(--color-danger-border)]',
  info: 'border border-[var(--color-info-border)]',
  cyan: 'border border-[var(--color-info-border)]',
  blue: 'border border-blue-200 dark:border-blue-700/50',
  indigo: 'border border-indigo-200 dark:border-indigo-700/50',
  slate: 'border border-[var(--color-border-default)]',
};

const PILL_SIZE: Record<StatusPillSize, string> = {
  xs: 'px-2 py-0.5 text-[10px] leading-4',
  sm: 'px-2.5 py-0.5 text-[10px] leading-4',
  md: 'px-2.5 py-0.5 text-[11px] leading-4',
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
export const StatusPill: React.FC<StatusPillProps> = ({
  tone = 'emerald',
  size = 'sm',
  bordered = false,
  mono = false,
  uppercase = false,
  children,
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap ${PILL_SIZE[size]} ${BADGE_TONE[tone]} ${
      bordered ? BADGE_BORDER_TONE[tone] : ''
    } ${mono ? 'font-mono tabular-nums' : ''} ${uppercase ? 'uppercase tracking-wider' : ''} ${className}`.trim()}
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

/** True bila filter pill duduk di baris tab PageHeroCard: ukurannya dibuat lebih slim agar sejajar dengan tab. */
const HeroCompactContext = createContext(false);

/** Jalur segmen pill di dalam Hero Card Terpadu. Highlight tab aktif satu dan bergeser (lihat SlidingTabs). */
export const HeroSegmentedTrack: React.FC<{
  children: React.ReactNode;
  role?: string;
  ariaLabel?: string;
  className?: string;
}> = ({ children, role = 'group', ariaLabel, className = '' }) => {
  const compact = useContext(HeroCompactContext);
  return (
    <SlidingTabsTrack
      role={role}
      ariaLabel={ariaLabel}
      className={`inline-flex items-center max-w-full overflow-x-auto bg-slate-100 dark:bg-[var(--color-surface-elevated)] rounded-full font-semibold border border-[var(--color-border-default)] dark:border-[var(--color-border-subtle)] ${
        compact ? 'p-0.5 text-xs' : 'p-1 text-xs'
      } ${className}`}
    >
      {children}
    </SlidingTabsTrack>
  );
};

/** Tombol tab/opsi di dalam HeroSegmentedTrack */
export const HeroSegmentedButton: React.FC<{
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  role?: string;
  ariaSelected?: boolean;
  ariaPressed?: boolean;
}> = ({ active, onClick, children, role, ariaSelected, ariaPressed }) => {
  const compact = useContext(HeroCompactContext);
  return (
    <SlidingTab
      active={active}
      onClick={() => onClick()}
      role={role}
      ariaSelected={ariaSelected}
      ariaPressed={ariaPressed ?? (role === 'tab' ? undefined : active)}
      className={`rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
        compact ? 'min-h-[44px] sm:min-h-[28px] px-3 py-1 text-xs' : 'min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 text-xs'
      }`}
      activeClassName="text-white"
      inactiveClassName="text-slate-600 dark:text-slate-400 [@media(hover:hover)_and_(pointer:fine)]:hover:text-slate-900 [@media(hover:hover)_and_(pointer:fine)]:hover:dark:text-white"
    >
      {children}
    </SlidingTab>
  );
};

/** Jalur tab halaman (garis bawah). Dipakai lewat prop `tabs` di PageHeroCard. */
export const HeroTabsTrack: React.FC<{
  children: React.ReactNode;
  ariaLabel?: string;
}> = ({ children, ariaLabel }) => (
  <SlidingTabsTrack
    variant="underline"
    role="tablist"
    ariaLabel={ariaLabel}
    className="flex items-center gap-1 sm:gap-2 overflow-x-auto overflow-y-hidden max-w-full"
  >
    {children}
  </SlidingTabsTrack>
);

/** Satu tab halaman di dalam HeroTabsTrack. Garis bawah emerald meluncur ke tab aktif. */
export const HeroTab: React.FC<{
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ active, onClick, children }) => (
  <SlidingTab
    role="tab"
    ariaSelected={active}
    active={active}
    onClick={() => onClick()}
    className="min-h-[44px] px-3 sm:px-4 py-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
    activeClassName="text-slate-900 dark:text-white"
    inactiveClassName="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
  >
    {children}
  </SlidingTab>
);

/**
 * Hero Card Terpadu gaya Dashboard:
 * Bagian atas: eyebrow, judul display h1, deskripsi, dan tombol aksi halaman (kanan atas).
 * Bagian bawah (opsional): jalur tab halaman bergaris bawah menempel di tepi kartu, posisinya
 * sama di semua layar. `filters` (pill) duduk di ujung kanan baris tab; tanpa `tabs`, filter
 * ikut ke area aksi.
 */
export const PageHeroCard: React.FC<{
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  tabs?: React.ReactNode;
  filters?: React.ReactNode;
  actions?: React.ReactNode;
  showSyncStatus?: boolean;
  animated?: boolean;
  className?: string;
}> = ({
  eyebrow,
  title,
  subtitle,
  tabs,
  filters,
  actions,
  showSyncStatus = true,
  animated = false,
  className = '',
}) => {
  const hasBottomRow = Boolean(tabs);
  const topRight = (
    <>
      {!hasBottomRow && filters}
      {actions}
    </>
  );
  const hasTopRight = Boolean(actions) || (!hasBottomRow && Boolean(filters));

  return (
    <div
      {...(animated ? { 'data-anim-card': '' } : {})}
      className={`no-print glass transition-colors ${className}`}
    >
      <div className={`px-5 sm:px-7 pt-5 sm:pt-7 ${hasBottomRow ? 'pb-4 sm:pb-5' : 'pb-5 sm:pb-7'}`}>
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0 lg:flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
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
            {showSyncStatus && <DataSyncStatus variant="hero" className="mt-2.5" />}
          </div>

          {hasTopRight && (
            <div className="flex items-center gap-2 flex-wrap lg:justify-end lg:max-w-[60%] shrink-0">
              {topRight}
            </div>
          )}
        </div>
      </div>

      {hasBottomRow && (
        <div className="border-t border-slate-200/70 dark:border-slate-700/50 px-5 sm:px-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-x-4 gap-y-1">
          {filters && (
            <HeroCompactContext.Provider value={true}>
              <div className="order-first sm:order-last pt-3 sm:pt-0 shrink-0">{filters}</div>
            </HeroCompactContext.Provider>
          )}
          <div className="min-w-0">{tabs}</div>
        </div>
      )}
    </div>
  );
};

/**
 * Kartu Bento KPI terstandar gaya Dashboard:
 * Versi slim (±92px): satu kartu .glass berisi IconCircle di kiri, label + angka CountUp tabular di
 * kanannya, dan keterangan satu baris di bawah. Mendukung mode interaktif (klik-filter) untuk Katalog.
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
  const sharedClassName = `text-left w-full h-full glass px-4 py-3.5 flex flex-col justify-between gap-2 transition-all hover:-translate-y-0.5 ${
    onClick ? 'cursor-pointer ui-card-interactive' : ''
  } ${active ? ACTIVE_KPI_RING[iconTone] : ''}`;

  const body = (
    <>
      <div className="flex items-center gap-3 w-full">
        <IconCircle tone={iconTone}>{icon}</IconCircle>
        <div className="min-w-0 flex-1">
          {/* Baris label dikunci h-5; badge diberi -my-1 agar tinggi pill tidak mendorong angka ke bawah */}
          <div className="flex items-center justify-between gap-2 h-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none truncate">{label}</div>
            {badge && <div className="shrink-0 -my-1">{badge}</div>}
          </div>
          <div className={`h-8 flex items-center text-2xl font-semibold font-display tabular-nums tracking-tight leading-none ${valueClass}`}>
            <span>
              <CountUp value={value} prefix={prefix} />
              {suffix && <span className="text-sm font-medium ml-1 opacity-75">{suffix}</span>}
              {extra && <span className="text-xs font-medium tabular-nums opacity-80 ml-2 align-middle">{extra}</span>}
            </span>
          </div>
        </div>
      </div>

      <div className="text-xs text-slate-500 dark:text-slate-400 font-medium leading-4 h-4 w-full truncate">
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
            i < filled ? SEG_TONE[tone] : 'ui-stripe bg-slate-100 dark:bg-[var(--color-surface-elevated)]'
          }`}
        />
      ))}
    </div>
  );
};
