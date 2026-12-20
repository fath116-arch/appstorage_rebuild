/**
 * Dashboard Period Filter Popover (Mingguan / Bulanan / Tahunan, zona waktu WIB)
 * Menggunakan token semantik Slate Charcoal dan animasi motion sesuai prefers-reduced-motion.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
} from 'lucide-react';
import { getWibDateKey, getWibParts, WIB_OFFSET_MS } from '../../utils/timezone';
import { Button, IconButton } from '../common/Button';
import { Input, Select } from '../common/FormControls';
import { SlidingTab, SlidingTabsTrack } from '../common/SlidingTabs';

export type DashboardPeriodMode = 'week' | 'month' | 'year' | 'all';

export interface DashboardPeriodSelection {
  mode: DashboardPeriodMode;
  year: number;
  month: number; // 0..11 (Jan=0, Des=11)
  weekStartKey: string; // 'YYYY-MM-DD' Senin WIB
}

export interface ResolvedDashboardPeriod {
  mode: DashboardPeriodMode;
  isAllTime: boolean;
  startUtcIso: string;
  endUtcIso: string;
  label: string;
  shortLabel: string;
  granularity: 'day' | 'month';
  bucketKeys: string[];
}

const MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function parseDateKeyParts(dateKey: string): { year: number; month: number; day: number } {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    const p = getWibParts(new Date());
    return { year: p.year, month: p.month - 1, day: p.day };
  }
  return {
    year: Number(match[1]),
    month: Math.max(0, Math.min(11, Number(match[2]) - 1)),
    day: Math.max(1, Math.min(31, Number(match[3]))),
  };
}

function formatDateKey(year: number, monthZeroIdx: number, day: number): string {
  const dt = new Date(Date.UTC(year, monthZeroIdx, day));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKeyParts(dateKey);
  return formatDateKey(year, month, day + deltaDays);
}

export function getWibMondayKey(input?: string | Date | number): string {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const { year, month, day } = parseDateKeyParts(input);
    const weekday = new Date(Date.UTC(year, month, day)).getUTCDay();
    const daysFromMonday = (weekday + 6) % 7;
    return formatDateKey(year, month, day - daysFromMonday);
  }
  const p = getWibParts(input ?? new Date());
  const daysFromMonday = (p.weekday + 6) % 7;
  return formatDateKey(p.year, p.month - 1, p.day - daysFromMonday);
}

export function getDefaultDashboardPeriod(reference: Date = new Date()): DashboardPeriodSelection {
  const p = getWibParts(reference);
  return {
    mode: 'month',
    year: p.year,
    month: p.month - 1,
    weekStartKey: getWibMondayKey(reference),
  };
}

export function getPeriodFilenameSlug(selection: DashboardPeriodSelection): string {
  if (selection.mode === 'all') return 'semua-waktu';
  if (selection.mode === 'year') return `tahun-${selection.year}`;
  if (selection.mode === 'week') return `minggu-${getWibMondayKey(selection.weekStartKey)}`;
  return `bulan-${selection.year}-${String(selection.month + 1).padStart(2, '0')}`;
}

export interface PeriodReportLabels {
  scopeLabel: string;
  heroTitle: string;
  matrixTitle: string;
  printTitle: string;
  excelTitle: string;
}

export function getPeriodReportLabels(mode: DashboardPeriodMode): PeriodReportLabels {
  switch (mode) {
    case 'week':
      return {
        scopeLabel: 'Pekan Senin–Minggu (WIB)',
        heroTitle: 'Laporan Stok Mingguan Teknisi IT',
        matrixTitle: 'Matriks Pergerakan Stok Produk Mingguan',
        printTitle: 'LAPORAN AUDIT & MUTASI STOK MINGGUAN IT',
        excelTitle: 'LAPORAN MUTASI BARANG MINGGUAN IT LAPANGAN',
      };
    case 'month':
      return {
        scopeLabel: 'Rekap Bulanan (WIB)',
        heroTitle: 'Laporan Stok Bulanan Teknisi IT',
        matrixTitle: 'Matriks Pergerakan Stok Produk Bulanan',
        printTitle: 'LAPORAN AUDIT & MUTASI STOK BULANAN IT',
        excelTitle: 'LAPORAN MUTASI BARANG BULANAN IT LAPANGAN',
      };
    case 'year':
      return {
        scopeLabel: 'Rekap Tahunan (WIB)',
        heroTitle: 'Laporan Stok Tahunan Teknisi IT',
        matrixTitle: 'Matriks Pergerakan Stok Produk Tahunan',
        printTitle: 'LAPORAN AUDIT & MUTASI STOK TAHUNAN IT',
        excelTitle: 'LAPORAN MUTASI BARANG TAHUNAN IT LAPANGAN',
      };
    case 'all':
    default:
      return {
        scopeLabel: 'Semua Waktu (WIB)',
        heroTitle: 'Laporan Stok Menyeluruh Teknisi IT',
        matrixTitle: 'Matriks Pergerakan Stok Produk Menyeluruh',
        printTitle: 'LAPORAN AUDIT & MUTASI STOK MENYELURUH IT',
        excelTitle: 'LAPORAN MUTASI BARANG MENYELURUH IT LAPANGAN',
      };
  }
}

export function resolveDashboardPeriod(selection: DashboardPeriodSelection): ResolvedDashboardPeriod {
  if (selection.mode === 'all') {
    return {
      mode: 'all',
      isAllTime: true,
      startUtcIso: '',
      endUtcIso: '',
      label: 'Seluruh Riwayat Waktu (WIB)',
      shortLabel: 'Semua',
      granularity: 'month',
      bucketKeys: [],
    };
  }

  if (selection.mode === 'year') {
    const y = selection.year;
    const startMs = Date.UTC(y, 0, 1, 0, 0, 0, 0) - WIB_OFFSET_MS;
    const endMs = Date.UTC(y, 11, 31, 23, 59, 59, 999) - WIB_OFFSET_MS;
    const bucketKeys = Array.from({ length: 12 }, (_, idx) => `${y}-${String(idx + 1).padStart(2, '0')}`);
    return {
      mode: 'year',
      isAllTime: false,
      startUtcIso: new Date(startMs).toISOString(),
      endUtcIso: new Date(endMs).toISOString(),
      label: `Tahun ${y}`,
      shortLabel: String(y),
      granularity: 'month',
      bucketKeys,
    };
  }

  if (selection.mode === 'week') {
    const startKey = getWibMondayKey(selection.weekStartKey);
    const endKey = shiftDateKey(startKey, 6);
    const s = parseDateKeyParts(startKey);
    const e = parseDateKeyParts(endKey);

    const startMs = Date.UTC(s.year, s.month, s.day, 0, 0, 0, 0) - WIB_OFFSET_MS;
    const endMs = Date.UTC(e.year, e.month, e.day, 23, 59, 59, 999) - WIB_OFFSET_MS;
    const bucketKeys = Array.from({ length: 7 }, (_, idx) => shiftDateKey(startKey, idx));

    let label: string;
    let shortLabel: string;
    if (s.year !== e.year) {
      label = `${s.day} ${MONTH_SHORT_ID[s.month]} ${s.year} – ${e.day} ${MONTH_SHORT_ID[e.month]} ${e.year}`;
      shortLabel = `${s.day} ${MONTH_SHORT_ID[s.month]}–${e.day} ${MONTH_SHORT_ID[e.month]}`;
    } else if (s.month !== e.month) {
      label = `${s.day} ${MONTH_SHORT_ID[s.month]} – ${e.day} ${MONTH_SHORT_ID[e.month]} ${e.year}`;
      shortLabel = `${s.day} ${MONTH_SHORT_ID[s.month]}–${e.day} ${MONTH_SHORT_ID[e.month]}`;
    } else {
      label = `${s.day}–${e.day} ${MONTH_SHORT_ID[e.month]} ${e.year}`;
      shortLabel = `${s.day}–${e.day} ${MONTH_SHORT_ID[e.month]}`;
    }

    return {
      mode: 'week',
      isAllTime: false,
      startUtcIso: new Date(startMs).toISOString(),
      endUtcIso: new Date(endMs).toISOString(),
      label,
      shortLabel,
      granularity: 'day',
      bucketKeys,
    };
  }

  // Default: mode === 'month'
  const y = selection.year;
  const m = Math.max(0, Math.min(11, selection.month));
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const startMs = Date.UTC(y, m, 1, 0, 0, 0, 0) - WIB_OFFSET_MS;
  const endMs = Date.UTC(y, m, daysInMonth, 23, 59, 59, 999) - WIB_OFFSET_MS;
  const bucketKeys = Array.from({ length: daysInMonth }, (_, idx) =>
    `${y}-${String(m + 1).padStart(2, '0')}-${String(idx + 1).padStart(2, '0')}`
  );
  const label = `${MONTH_SHORT_ID[m]} ${y}`;

  return {
    mode: 'month',
    isAllTime: false,
    startUtcIso: new Date(startMs).toISOString(),
    endUtcIso: new Date(endMs).toISOString(),
    label,
    shortLabel: label,
    granularity: 'day',
    bucketKeys,
  };
}

export function formatMonthBucketLabel(ymKey: string, full = false): string {
  const match = ymKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) return ymKey;
  const year = Number(match[1]);
  const idx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return full ? `${MONTH_FULL_ID[idx]} ${year}` : MONTH_SHORT_ID[idx];
}

export function formatDayBucketLabel(dateKey: string): string {
  const { month, day } = parseDateKeyParts(dateKey);
  return `${String(day).padStart(2, '0')} ${MONTH_SHORT_ID[month]}`;
}

interface DashboardPeriodFilterProps {
  value: DashboardPeriodSelection;
  resolved: ResolvedDashboardPeriod;
  isLoading?: boolean;
  allowAll?: boolean;
  dialogLabel?: string;
  onChange: (next: DashboardPeriodSelection) => void;
}

export const DashboardPeriodFilter: React.FC<DashboardPeriodFilterProps> = ({
  value,
  resolved,
  isLoading = false,
  allowAll = false,
  dialogLabel = 'Filter periode ringkasan Home',
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<DashboardPeriodSelection>(value);
  const containerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  const currentWib = useMemo(() => getWibParts(new Date()), []);
  const yearOptions = useMemo(() => {
    const startYear = Math.min(currentWib.year - 4, value.year, draft.year);
    const endYear = Math.max(currentWib.year + 1, value.year, draft.year);
    const list: number[] = [];
    for (let y = endYear; y >= startYear; y--) {
      list.push(y);
    }
    return list;
  }, [currentWib.year, value.year, draft.year]);

  const draftWeekPreview = useMemo(() => {
    return resolveDashboardPeriod({ ...draft, mode: 'week' });
  }, [draft]);

  useEffect(() => {
    if (isOpen) {
      setDraft(value);
    }
  }, [isOpen, value]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleApply = () => {
    onChange(draft);
    setIsOpen(false);
  };

  const handleReset = () => {
    const def = getDefaultDashboardPeriod();
    setDraft(def);
    onChange(def);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="outline"
        size="md"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        leftIcon={
          isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-fg-muted" />
          ) : (
            <CalendarRange className="w-4 h-4 text-fg-muted" />
          )
        }
        rightIcon={
          <ChevronDown
            className={`w-3.5 h-3.5 text-fg-muted transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        }
        className="min-h-[40px] pl-3.5 pr-3 ui-shadow-1"
      >
        <span className="font-semibold">Filter:</span>
        <span className="font-mono tabular-nums text-fg-sub">{resolved.shortLabel}</span>
      </Button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-label={dialogLabel}
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 z-40 w-[min(340px,calc(100vw-2.5rem))] rounded-3xl bg-card dark:bg-elevated border border-line ui-shadow-4 p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-fg">Filter Periode</div>
                <div className="text-xs text-fg-muted">Zona waktu WIB (Asia/Jakarta)</div>
              </div>
              <IconButton
                variant="ghost"
                size="sm"
                aria-label="Tutup filter periode"
                onClick={() => setIsOpen(false)}
              >
                <X className="w-4 h-4" />
              </IconButton>
            </div>

            <SlidingTabsTrack
              role="radiogroup"
              ariaLabel="Mode filter periode"
              className={`grid ${allowAll ? 'grid-cols-4' : 'grid-cols-3'} gap-1 p-1 rounded-full bg-inset text-xs font-medium`}
            >
              {(allowAll
                ? ([
                    { id: 'week', label: 'Mingguan' },
                    { id: 'month', label: 'Bulanan' },
                    { id: 'year', label: 'Tahunan' },
                    { id: 'all', label: 'Semua' },
                  ] as const)
                : ([
                    { id: 'week', label: 'Mingguan' },
                    { id: 'month', label: 'Bulanan' },
                    { id: 'year', label: 'Tahunan' },
                  ] as const)
              ).map((tab) => {
                const active = draft.mode === tab.id;
                return (
                  <SlidingTab
                    key={tab.id}
                    active={active}
                    ariaPressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, mode: tab.id }))}
                    highlightClassName="bg-cta ui-shadow-1"
                    activeClassName="text-on-cta font-semibold"
                    inactiveClassName="text-fg-sub hover:text-fg"
                    className={`py-1.5 ${allowAll ? 'px-1.5' : 'px-2'} rounded-full text-center whitespace-nowrap`}
                  >
                    {tab.label}
                  </SlidingTab>
                );
              })}
            </SlidingTabsTrack>

            {draft.mode === 'week' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2 p-2 rounded-[var(--radius-inner)] bg-inset border border-line-subtle">
                  <IconButton
                    variant="ghost"
                    size="sm"
                    aria-label="Minggu sebelumnya"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        weekStartKey: shiftDateKey(prev.weekStartKey, -7),
                      }))
                    }
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </IconButton>
                  <div className="text-center min-w-0">
                    <div className="font-semibold font-mono tabular-nums text-fg truncate">
                      {draftWeekPreview.label}
                    </div>
                    <div className="text-[11px] text-fg-muted">Senin – Minggu</div>
                  </div>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    aria-label="Minggu berikutnya"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        weekStartKey: shiftDateKey(prev.weekStartKey, 7),
                      }))
                    }
                  >
                    <ChevronRight className="w-4 h-4" />
                  </IconButton>
                </div>

                <div>
                  <label
                    htmlFor="home-filter-week-date"
                    className="block font-semibold text-fg-label mb-1"
                  >
                    Pilih tanggal dalam minggu
                  </label>
                  <Input
                    id="home-filter-week-date"
                    type="date"
                    mono
                    value={draft.weekStartKey}
                    onChange={(e) => {
                      const picked = e.target.value;
                      if (!picked) return;
                      setDraft((prev) => ({
                        ...prev,
                        weekStartKey: getWibMondayKey(picked),
                      }));
                    }}
                  />
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      weekStartKey: getWibMondayKey(getWibDateKey(new Date())),
                    }))
                  }
                >
                  Lompat ke Minggu Ini
                </Button>
              </div>
            )}

            {draft.mode === 'month' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="home-filter-month"
                      className="block font-semibold text-fg-label mb-1"
                    >
                      Bulan
                    </label>
                    <Select
                      id="home-filter-month"
                      value={draft.month}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          month: Number(e.target.value),
                        }))
                      }
                    >
                      {MONTH_FULL_ID.map((name, idx) => (
                        <option key={name} value={idx}>
                          {name}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <label
                      htmlFor="home-filter-month-year"
                      className="block font-semibold text-fg-label mb-1"
                    >
                      Tahun
                    </label>
                    <Select
                      id="home-filter-month-year"
                      value={draft.year}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          year: Number(e.target.value),
                        }))
                      }
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      year: currentWib.year,
                      month: currentWib.month - 1,
                    }))
                  }
                >
                  Lompat ke Bulan Ini
                </Button>
              </div>
            )}

            {draft.mode === 'year' && (
              <div className="space-y-3 text-xs">
                <div>
                  <label
                    htmlFor="home-filter-year"
                    className="block font-semibold text-fg-label mb-1"
                  >
                    Tahun
                  </label>
                  <Select
                    id="home-filter-year"
                    value={draft.year}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        year: Number(e.target.value),
                      }))
                    }
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="p-2.5 rounded-[var(--radius-inner)] bg-inset border border-line-subtle text-fg-sub">
                  Grafik tren otomatis dikelompokkan per bulan (Januari – Desember).
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      year: currentWib.year,
                    }))
                  }
                >
                  Lompat ke Tahun Ini
                </Button>
              </div>
            )}

            {draft.mode === 'all' && allowAll && (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-[var(--radius-inner)] bg-inset border border-line-subtle text-fg-sub leading-relaxed">
                  Menampilkan seluruh riwayat transaksi dan laporan stok tanpa batas tanggal. Untuk pemeriksaan lebih cepat, gunakan filter Mingguan atau Bulanan.
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-line-subtle flex items-center justify-between gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
                Reset
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={handleApply}>
                Terapkan Filter
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
