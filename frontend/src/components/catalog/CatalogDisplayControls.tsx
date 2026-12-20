/**
 * CatalogDisplayControls
 * Kontrol bersama Tabel Catalog: ringkasan jumlah data & Batch Tampil (10, 25, 50, 100 per halaman)
 * FieldOps IT — Katalog (mode tampilan Tabel tunggal)
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../common/Card';
import { Select } from '../common/FormControls';
import { Pagination } from '../common/Pagination';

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
  defaultBatchSize: CatalogBatchSize = 25
) {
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
    batchSize,
    setBatchSize,
    page,
    setPage,
    resetPage,
  };
}

interface CatalogDisplayToolbarProps {
  batchSize: CatalogBatchSize;
  onChangeBatchSize: (size: CatalogBatchSize) => void;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  itemLabel?: string;
  compact?: boolean;
}

export const CatalogDisplayToolbar: React.FC<CatalogDisplayToolbarProps> = ({
  batchSize,
  onChangeBatchSize,
  totalItems,
  startIndex,
  endIndex,
  itemLabel = 'data',
  compact = false,
}) => {
  const showingFrom = totalItems === 0 ? 0 : startIndex + 1;

  const content = (
    <>
      <span className="text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
        Menampilkan <strong className="text-slate-900 dark:text-slate-100">{showingFrom}–{endIndex}</strong> dari{' '}
        <strong className="text-slate-900 dark:text-slate-100">{totalItems}</strong> {itemLabel}
      </span>

      <div className="flex items-center gap-2 shrink-0">
        <label
          htmlFor={`batch-${itemLabel}`}
          className="text-slate-500 dark:text-slate-400 whitespace-nowrap"
        >
          Batch Tampil:
        </label>
        <Select
          id={`batch-${itemLabel}`}
          size="sm"
          mono
          value={batchSize}
          onChange={(e) => onChangeBatchSize(Number(e.target.value) as CatalogBatchSize)}
          className="!w-auto !py-1.5 !px-3 tabular-nums font-semibold"
        >
          {CATALOG_BATCH_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt} per halaman
            </option>
          ))}
        </Select>
      </div>
    </>
  );

  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs py-2 px-1">
        {content}
      </div>
    );
  }

  return (
    <Card
      padding="none"
      className="flex flex-wrap items-center justify-between gap-2.5 text-xs px-3.5 py-2.5"
    >
      {content}
    </Card>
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

  return (
    <Pagination
      page={currentPage}
      pageCount={totalPages}
      onPageChange={onPageChange}
      compact={compact}
      totalLabel={
        <>
          Halaman <strong className="text-slate-900 dark:text-slate-100">{currentPage}</strong> / {totalPages}{' '}
          <span aria-hidden="true">·</span> {startIndex + 1}–{endIndex} dari {totalItems} {itemLabel}
        </>
      }
    />
  );
};
