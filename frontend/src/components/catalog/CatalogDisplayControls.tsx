/**
 * CatalogDisplayControls
 * Kontrol bersama Mode Data Display (Kartu, Tabel Padat, Daftar Ringkas) & Batch Data (10, 25, 50, 100)
 * FieldOps IT — Katalog & Integrasi
 */

import React, { useState, useEffect, useCallback } from 'react';
import { SlidingTab, SlidingTabsTrack } from '../common/SlidingTabs';
import {
  LayoutGrid,
  Table2,
  List,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

export type CatalogDisplayMode = 'card' | 'table' | 'list';
export type CatalogBatchSize = 10 | 25 | 50 | 100;

export const CATALOG_BATCH_OPTIONS: CatalogBatchSize[] = [10, 25, 50, 100];

export interface PaginationSlice<T> {
  pagedItems: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  startIndex: number;
  endIndex: number;
}

export function paginateBatch<T>(
  items: T[],
  page: number,
  batchSize: CatalogBatchSize
): PaginationSlice<T> {
  const totalItems = items.length;
  const safeBatch: CatalogBatchSize = CATALOG_BATCH_OPTIONS.includes(batchSize) ? batchSize : 25;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeBatch));
  const currentPage = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const startIndex = totalItems === 0 ? 0 : (currentPage - 1) * safeBatch;
  const endIndex = Math.min(startIndex + safeBatch, totalItems);
  const pagedItems = items.slice(startIndex, endIndex);

  return {
    pagedItems,
    totalItems,
    totalPages,
    currentPage,
    startIndex,
    endIndex,
  };
}

export function useCatalogDisplayState(
  storageKey: string,
  defaultMode: CatalogDisplayMode = 'card',
  defaultBatchSize: CatalogBatchSize = 25
) {
  const [displayMode, setDisplayModeState] = useState<CatalogDisplayMode>(() => {
    try {
      const saved = window.localStorage.getItem(`fieldops_mode_${storageKey}`);
      if (saved === 'card' || saved === 'table' || saved === 'list') return saved;
    } catch {
      // Abaikan error storage
    }
    return defaultMode;
  });

  const [batchSize, setBatchSizeState] = useState<CatalogBatchSize>(() => {
    try {
      const saved = Number(window.localStorage.getItem(`fieldops_batch_${storageKey}`));
      if (saved === 10 || saved === 25 || saved === 50 || saved === 100) return saved;
    } catch {
      // Abaikan error storage
    }
    return defaultBatchSize;
  });

  const [page, setPage] = useState<number>(1);

  const setDisplayMode = useCallback(
    (mode: CatalogDisplayMode) => {
      setDisplayModeState(mode);
      try {
        window.localStorage.setItem(`fieldops_mode_${storageKey}`, mode);
      } catch {
        // Abaikan error storage
      }
    },
    [storageKey]
  );

  const setBatchSize = useCallback(
    (nextSize: CatalogBatchSize) => {
      setBatchSizeState(nextSize);
      setPage(1);
      try {
        window.localStorage.setItem(`fieldops_batch_${storageKey}`, String(nextSize));
      } catch {
        // Abaikan error storage
      }
    },
    [storageKey]
  );

  const resetPage = useCallback(() => {
    setPage(1);
  }, []);

  return {
    displayMode,
    setDisplayMode,
    batchSize,
    setBatchSize,
    page,
    setPage,
    resetPage,
  };
}

interface CatalogDisplayToolbarProps {
  displayMode: CatalogDisplayMode;
  onChangeDisplayMode: (mode: CatalogDisplayMode) => void;
  batchSize: CatalogBatchSize;
  onChangeBatchSize: (size: CatalogBatchSize) => void;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  itemLabel?: string;
  hideModeSwitch?: boolean;
  compact?: boolean;
}

export const CatalogDisplayToolbar: React.FC<CatalogDisplayToolbarProps> = ({
  displayMode,
  onChangeDisplayMode,
  batchSize,
  onChangeBatchSize,
  totalItems,
  startIndex,
  endIndex,
  itemLabel = 'data',
  hideModeSwitch = false,
  compact = false,
}) => {
  const modeOptions: Array<{ id: CatalogDisplayMode; label: string; icon: React.ReactNode }> = [
    { id: 'card', label: 'Kartu', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'table', label: 'Tabel Padat', icon: <Table2 className="w-3.5 h-3.5" /> },
    { id: 'list', label: 'Daftar Ringkas', icon: <List className="w-3.5 h-3.5" /> },
  ];

  const showingFrom = totalItems === 0 ? 0 : startIndex + 1;

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
        compact
          ? 'py-2 px-1'
          : 'bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 shadow-xs'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        {!hideModeSwitch && (
          <SlidingTabsTrack
            role="group"
            ariaLabel="Mode Tampilan Data"
            highlightClassName="bg-white dark:bg-slate-900 shadow-xs"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-full"
          >
            {modeOptions.map((opt) => {
              const active = displayMode === opt.id;
              return (
                <SlidingTab
                  key={opt.id}
                  active={active}
                  ariaPressed={active}
                  onClick={() => onChangeDisplayMode(opt.id)}
                  className="px-2.5 py-1.5 rounded-full font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  activeClassName="text-slate-900 dark:text-white font-semibold"
                  inactiveClassName="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </SlidingTab>
              );
            })}
          </SlidingTabsTrack>
        )}

        <span className="text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
          Menampilkan <strong className="text-slate-900 dark:text-slate-100">{showingFrom}–{endIndex}</strong> dari{' '}
          <strong className="text-slate-900 dark:text-slate-100">{totalItems}</strong> {itemLabel}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <label
          htmlFor={`batch-${itemLabel}`}
          className="text-slate-500 dark:text-slate-400 whitespace-nowrap"
        >
          Batch Tampil:
        </label>
        <select
          id={`batch-${itemLabel}`}
          value={batchSize}
          onChange={(e) => onChangeBatchSize(Number(e.target.value) as CatalogBatchSize)}
          className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full text-slate-900 dark:text-slate-100 tabular-nums font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
        >
          {CATALOG_BATCH_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt} per halaman
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};

interface CatalogPaginationFooterProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
  compact?: boolean;
}

export const CatalogPaginationFooter: React.FC<CatalogPaginationFooterProps> = ({
  currentPage,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  onPageChange,
  itemLabel = 'data',
  compact = false,
}) => {
  useEffect(() => {
    if (currentPage > totalPages) {
      onPageChange(totalPages);
    }
  }, [currentPage, totalPages, onPageChange]);

  if (totalItems === 0) return null;

  const pageNumbers: Array<number | 'ellipsis'> = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (currentPage > 3) pageNumbers.push('ellipsis');
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let i = start; i <= end; i++) pageNumbers.push(i);
    if (currentPage < totalPages - 2) pageNumbers.push('ellipsis');
    pageNumbers.push(totalPages);
  }

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
        compact
          ? 'pt-2.5 border-t border-slate-100 dark:border-slate-800'
          : 'bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 shadow-xs'
      }`}
    >
      <div className="text-slate-500 dark:text-slate-400 tabular-nums">
        Halaman <strong className="text-slate-900 dark:text-slate-100">{currentPage}</strong> / {totalPages}{' '}
        <span aria-hidden="true">·</span> {startIndex + 1}–{endIndex} dari {totalItems} {itemLabel}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="px-2.5 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Sebelumnya</span>
          </button>

          {pageNumbers.map((p, idx) =>
            p === 'ellipsis' ? (
              <span key={`el-${idx}`} className="px-1.5 text-slate-400 select-none">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                className={`min-w-[32px] px-2 py-1.5 rounded-full tabular-nums font-semibold transition-colors whitespace-nowrap ${
                  p === currentPage
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {p}
              </button>
            )
          )}

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="px-2.5 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 whitespace-nowrap"
          >
            <span>Berikutnya</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
