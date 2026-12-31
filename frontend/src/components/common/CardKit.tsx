/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CountUp } from './CountUp';
import { DataSyncStatus } from './DataSyncStatus';
import { SlidingTab, SlidingTabsTrack } from './SlidingTabs';
import { useRevealState } from './Reveal';

/**
 * Kit komponen terpadu bergaya Dashboard referensi:
 * Hero banner terpadu (PageHeroCard + HeroSegmentedTrack), Bento KPI card (BentoKpiTile),
 * label kecil di atas judul besar (CardHeader), ikon dalam lingkaran (IconCircle),
 * badge pill (StatusPill), dan bar progres bersegmen (SegmentBar).
 */

export type Tone = 'inverse' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export type StatusPillTone = Tone;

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
  inverse: 'bg-inverse text-on-inverse',
  accent: 'bg-accent-soft text-accent',
  success: 'bg-accent-soft text-accent',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  neutral: 'bg-inset text-fg-sub',
};

const BADGE_TONE: Record<StatusPillTone, string> = {
  inverse: 'bg-inverse text-on-inverse',
  accent: 'bg-accent-soft text-accent-text',
  neutral: 'bg-inset text-fg-muted',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

const BADGE_BORDER_TONE: Record<StatusPillTone, string> = {
  inverse: 'border border-slate-800 dark:border-slate-300/40',
  accent: 'border border-success-line',
  neutral: 'border border-line',
  success: 'border border-success-line',
  warning: 'border border-warning-line',
  danger: 'border border-danger-line',
  info: 'border border-info-line',
};

const PILL_SIZE: Record<StatusPillSize, string> = {
  xs: 'px-2 py-0.5 text-[10px] leading-4',
  sm: 'px-2.5 py-0.5 text-[10px] leading-4',
  md: 'px-2.5 py-0.5 text-[11px] leading-4',
};

const SEG_TONE: Record<Tone, string> = {
  inverse: 'bg-inverse',
  accent: 'bg-accent',
  success: 'bg-accent',
  warning: 'bg-amber-500',
  info: 'bg-info-solid',
  danger: 'bg-rose-500',
  neutral: 'bg-slate-400',
};

const ACTIVE_KPI_RING: Record<Tone, string> = {
  inverse: 'border-inverse dark:border-accent-strong ring-2 ring-inverse/10 dark:ring-accent-strong/30',
  accent: 'border-accent-strong ring-2 ring-accent-strong/15 dark:ring-accent-strong/30',
  success: 'border-accent-strong ring-2 ring-accent-strong/15 dark:ring-accent-strong/30',
  warning: 'border-amber-600 dark:border-amber-500 ring-2 ring-amber-500/15 dark:ring-amber-500/30',
  info: 'border-accent-strong ring-2 ring-accent-strong/15 dark:ring-accent-strong/30',
  danger: 'border-danger-solid dark:border-rose-500 ring-2 ring-rose-500/15 dark:ring-rose-500/30',
  neutral: 'border-slate-700 dark:border-slate-400 ring-2 ring-slate-500/15',
};

/** Ikon di dalam lingkaran */
export const IconCircle: React.FC<{
  tone?: Tone;
  size?: 'sm' | 'md';
  className?: string;
  children: React.ReactNode;
}> = ({ tone = 'inverse', size = 'md', className = '', children }) => (
  <div
    className={`rounded-full flex items-center justify-center shrink-0 ${
      size === 'sm' ? 'w-8 h-8' : 'w-10 h-10'
    } ${ICON_TONE[tone]} ${className}`}
  >
    {children}
  </div>
);

/** Badge status kecil berbentuk pill */
export const StatusPill: React.FC<StatusPillProps> = ({
  tone = 'success',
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
      <div className="text-xs font-medium text-fg-muted">{eyebrow}</div>
      <h2 className="text-lg sm:text-xl font-semibold text-fg font-display tracking-tight leading-snug mt-0.5">
        {title}
      </h2>
      {subtitle && (
        <p className="text-xs text-fg-muted mt-1 leading-relaxed">{subtitle}</p>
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
      className={`inline-flex items-center max-w-full overflow-x-auto bg-track rounded-full font-semibold border border-line dark:border-line-subtle ${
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
      activeClassName="text-on-cta"
      inactiveClassName="text-fg-sub [@media(hover:hover)_and_(pointer:fine)]:hover:text-fg"
    >
      {children}
    </SlidingTab>
  );
};

/** Jalur tab halaman (garis bawah). Dipakai lewat prop `tabs` di PageHeroCard. */
export const HeroTabsTrack: React.FC<{
  children: React.ReactNode;
  ariaLabel?: string;
  fullWidthMobile?: boolean;
}> = ({ children, ariaLabel, fullWidthMobile = false }) => (
  <SlidingTabsTrack
    variant="underline"
    role="tablist"
    ariaLabel={ariaLabel}
    className={
      fullWidthMobile
        ? 'grid grid-cols-3 w-full md:flex md:items-center md:gap-2 md:overflow-x-auto md:overflow-y-hidden max-w-full'
        : 'flex items-center gap-1 sm:gap-2 overflow-x-auto overflow-y-hidden max-w-full'
    }
  >
    {children}
  </SlidingTabsTrack>
);

/** Satu tab halaman di dalam HeroTabsTrack. Garis bawah emerald meluncur ke tab aktif. */
export const HeroTab: React.FC<{
  active: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}> = ({ active, onClick, className = '', children }) => (
  <SlidingTab
    role="tab"
    ariaSelected={active}
    active={active}
    onClick={() => onClick()}
    className={
      className ||
      'min-h-[44px] px-3 sm:px-4 py-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0'
    }
    activeClassName="text-fg"
    inactiveClassName="text-fg-muted hover:text-fg"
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
  mobileCompact?: boolean;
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
  mobileCompact = false,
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
      className={`no-print glass shadow-soft transition-colors ${className}`}
    >
      <div className={`px-5 sm:px-7 pt-5 sm:pt-7 ${hasBottomRow ? 'pb-4 sm:pb-5' : 'pb-5 sm:pb-7'}`}>
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0 lg:flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-fg-muted">
              {eyebrow}
            </div>
            <h1 className="text-[22px] sm:text-2xl md:text-3xl font-bold md:font-semibold text-fg tracking-tight mt-2 font-display leading-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="text-sm text-fg-sub mt-1 max-w-2xl leading-relaxed">
                {subtitle}
              </p>
            )}
            {showSyncStatus && (
              <DataSyncStatus variant="hero" compactMobile={mobileCompact} className="mt-2.5" />
            )}
          </div>

          {hasTopRight && (
            <div className="flex items-center gap-2 flex-wrap lg:justify-end lg:max-w-[60%] shrink-0">
              {topRight}
            </div>
          )}
        </div>
      </div>

      {hasBottomRow && (
        <div
          className={`border-t border-line/70 dark:border-line/50 ${
            mobileCompact ? 'px-2 md:px-7' : 'px-5 sm:px-7'
          } flex flex-col sm:flex-row sm:items-center sm:justify-between gap-x-4 gap-y-1`}
        >
          {filters && (
            <HeroCompactContext.Provider value={true}>
              <div className="order-first sm:order-last pt-3 sm:pt-0 shrink-0">{filters}</div>
            </HeroCompactContext.Provider>
          )}
          <div className={mobileCompact ? 'min-w-0 w-full md:w-auto' : 'min-w-0'}>{tabs}</div>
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
  soft?: boolean;
  className?: string;
}> = ({
  label,
  value,
  prefix,
  suffix,
  caption,
  icon,
  iconTone,
  valueClass = 'text-fg',
  badge,
  extra,
  onClick,
  active = false,
  animated = true,
  soft = false,
  className = '',
}) => {
  const sharedClassName = soft
    ? `text-left w-full sm:h-full glass p-3.5 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-2.5 sm:gap-2 transition hover:-translate-y-0.5 ${
        onClick
          ? `cursor-pointer active:shadow-soft-pressed dark:hover:bg-elevated dark:hover:border-line ${
              active ? 'shadow-soft-pressed' : 'shadow-soft'
            }`
          : 'shadow-soft'
      } ${active ? ACTIVE_KPI_RING[iconTone] : ''} ${className}`
    : `text-left w-full sm:h-full glass p-3.5 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-2.5 sm:gap-2 transition-all hover:-translate-y-0.5 ${
        onClick ? 'cursor-pointer ui-card-interactive' : ''
      } ${active ? ACTIVE_KPI_RING[iconTone] : ''} ${className}`;

  const body = (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 w-full">
        <div className="flex items-center justify-between gap-2 sm:contents">
          <IconCircle tone={iconTone} size="sm" className="sm:w-10 sm:h-10">
            {icon}
          </IconCircle>
          {badge && <div className="sm:hidden shrink-0">{badge}</div>}
        </div>

        <div className="min-w-0 flex-1">
          {/* Baris label dikunci h-5 di sm+; di mobile boleh 2 baris rapi tanpa terpotong */}
          <div className="flex items-center justify-between gap-2 sm:h-5">
            <div className="text-xs font-medium text-fg-muted leading-snug sm:leading-none line-clamp-2 sm:truncate">
              {label}
            </div>
            {badge && <div className="hidden sm:block shrink-0 -my-1">{badge}</div>}
          </div>
          <div
            className={`mt-1 sm:mt-0 sm:h-8 flex flex-wrap items-baseline sm:items-center gap-x-1.5 text-xl sm:text-2xl font-semibold font-display tabular-nums tracking-tight leading-tight sm:leading-none ${valueClass}`}
          >
            <span>
              <CountUp value={value} prefix={prefix} />
              {suffix && <span className="text-xs sm:text-sm font-medium ml-1 opacity-75">{suffix}</span>}
            </span>
            {extra && (
              <span className="block w-full sm:w-auto sm:inline text-xs font-medium tabular-nums opacity-80 sm:ml-1 mt-0.5 sm:mt-0 leading-snug">
                {extra}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="text-xs text-fg-muted font-medium leading-snug sm:leading-4 sm:h-4 w-full line-clamp-2 sm:truncate">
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
 * Bila berada di dalam `Reveal`, segmen terisi baru memanjang setelah kartunya terlihat.
 */
export const SegmentBar: React.FC<{
  value: number;
  max: number;
  segments?: number;
  tone?: Tone;
  className?: string;
}> = ({ value, max, segments = 10, tone = 'success', className = '' }) => {
  const { insideReveal, visible } = useRevealState();
  const reduce = useReducedMotion();
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  // Nilai > 0 selalu menampilkan minimal satu segmen supaya tidak tampak kosong.
  const filled = value > 0 ? Math.max(1, Math.round(ratio * segments)) : 0;
  return (
    <div
      className={`flex gap-1 ${className}`}
      role="img"
      aria-label={`${Math.round(ratio * 100)} persen`}
    >
      {Array.from({ length: segments }).map((_, i) => {
        const isFilled = i < filled;
        if (insideReveal && isFilled) {
          return (
            <motion.span
              key={i}
              className={`h-2.5 flex-1 rounded-full origin-left ${SEG_TONE[tone]}`}
              initial={reduce ? false : { opacity: 0, scaleX: 0 }}
              animate={visible ? { opacity: 1, scaleX: 1 } : { opacity: 0, scaleX: 0 }}
              transition={
                reduce
                  ? { duration: 0 }
                  : { duration: 0.4, ease: 'easeOut', delay: 0.15 + i * 0.03 }
              }
            />
          );
        }
        return (
          <span
            key={i}
            data-anim-seg={!insideReveal && isFilled ? '' : undefined}
            className={`h-2.5 flex-1 rounded-full ${
              isFilled ? SEG_TONE[tone] : 'ui-stripe bg-track'
            }`}
          />
        );
      })}
    </div>
  );
};
