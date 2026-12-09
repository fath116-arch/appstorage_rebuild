/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';
import { Card } from './Card';
import { Select } from './FormControls';

export interface PaginationProps {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (size: number) => void;
  totalLabel?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  pageCount,
  onPageChange,
  pageSize,
  pageSizeOptions = [10, 25, 50, 100],
  onPageSizeChange,
  totalLabel,
  compact = false,
  className = '',
}) => {
  const safePageCount = Math.max(1, Math.floor(pageCount) || 1);
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), safePageCount);

  if (safePageCount <= 1 && !totalLabel && !onPageSizeChange) {
    return null;
  }

  const pageNumbers: Array<number | 'ellipsis'> = [];
  if (safePageCount <= 7) {
    for (let i = 1; i <= safePageCount; i++) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (safePage > 3) pageNumbers.push('ellipsis');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(safePageCount - 1, safePage + 1);
    for (let i = start; i <= end; i++) pageNumbers.push(i);
    if (safePage < safePageCount - 2) pageNumbers.push('ellipsis');
    pageNumbers.push(safePageCount);
  }

  const content = (
    <>
      <div className="flex flex-wrap items-center gap-2.5 text-[var(--color-text-muted)] tabular-nums">
        <span>
          {totalLabel ?? (
            <>
              Halaman <strong className="text-[var(--color-text-main)]">{safePage}</strong> dari{' '}
              <strong className="text-[var(--color-text-main)]">{safePageCount}</strong>
            </>
          )}
        </span>

        {onPageSizeChange && pageSize !== undefined && (
          <Select
            size="sm"
            mono
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Jumlah data per halaman"
            className="!w-auto !py-1 !px-3 tabular-nums"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} per halaman
              </option>
            ))}
          </Select>
        )}
      </div>

      {safePageCount > 1 && (
        <nav aria-label="Navigasi halaman" className="flex items-center gap-1 flex-wrap">
          <Button
            variant="outline"
            size="xs"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
            aria-label="Halaman sebelumnya"
            className="!py-1.5"
          >
            Sebelumnya
          </Button>

          {pageNumbers.map((p, idx) =>
            p === 'ellipsis' ? (
              <span
                key={`el-${idx}`}
                aria-hidden="true"
                className="px-1.5 text-[var(--color-text-muted)] select-none"
              >
                …
              </span>
            ) : (
              <Button
                key={p}
                variant={p === safePage ? 'primary' : 'outline'}
                size="xs"
                onClick={() => onPageChange(p)}
                aria-label={`Halaman ${p}`}
                aria-current={p === safePage ? 'page' : undefined}
                className="min-w-[32px] tabular-nums !px-2 !py-1.5"
              >
                {p}
              </Button>
            )
          )}

          <Button
            variant="outline"
            size="xs"
            disabled={safePage >= safePageCount}
            onClick={() => onPageChange(Math.min(safePageCount, safePage + 1))}
            rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
            aria-label="Halaman berikutnya"
            className="!py-1.5"
          >
            Berikutnya
          </Button>
        </nav>
      )}
    </>
  );

  if (compact) {
    return (
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs pt-2.5 border-t border-[var(--color-border-subtle)] ${className}`.trim()}
      >
        {content}
      </div>
    );
  }

  return (
    <Card
      padding="none"
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs px-3.5 py-2.5 ${className}`.trim()}
    >
      {content}
    </Card>
  );
};
