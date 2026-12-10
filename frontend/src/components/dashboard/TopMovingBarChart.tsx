/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ArrowRight } from 'lucide-react';
import { CardHeader, SegmentBar, StatusPill } from '../common/CardKit';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';

interface TopMovingItem {
  name: string;
  fullName: string;
  sku: string;
  consumed: number;
  unit: string;
  stockUnit?: string;
  subInfo?: string;
  tickets: number;
  stock: number;
  isLow: boolean;
}

interface TopMovingBarChartProps {
  topMovingItems: TopMovingItem[];
  timeRangeDays: number;
  onViewReport: () => void;
}

/**
 * Peringkat barang paling banyak terpakai, ditampilkan sebagai daftar
 * dengan bar bersegmen (menggantikan bar chart horizontal sebelumnya).
 * Data dan props tidak berubah.
 */
export const TopMovingBarChart: React.FC<TopMovingBarChartProps> = ({
  topMovingItems,
  timeRangeDays,
  onViewReport,
}) => {
  const maxConsumed = topMovingItems.reduce((m, it) => Math.max(m, it.consumed), 0);

  return (
    <Card data-anim-card padding="xl" className="lg:col-span-5 flex flex-col justify-between gap-4 transition-colors">
      <div className="space-y-4">
        <CardHeader
          eyebrow="Top-moving"
          title="Barang Paling Banyak Terpakai"
          subtitle={`Peringkat volume penggunaan tertinggi ${timeRangeDays} hari terakhir.`}
          right={<StatusPill tone="slate">Paling aktif</StatusPill>}
        />

        {topMovingItems.length === 0 ? (
          <EmptyState
            size="sm"
            className="ui-inset !border-dashed p-6"
            description={`Belum ada barang yang terpakai dalam ${timeRangeDays} hari terakhir.`}
          />
        ) : (
          <ol className="space-y-3">
            {topMovingItems.map((item, idx) => (
              <li key={`${item.sku}-${idx}`} className="space-y-1.5" title={`${item.fullName} (${item.sku})`}>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-slate-900/5 dark:bg-[var(--color-surface-dropdown)] text-xs font-semibold text-slate-600 dark:text-slate-200 flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{item.name}</span>
                    {item.isLow && <StatusPill tone="amber">Menipis</StatusPill>}
                  </div>
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {item.consumed}
                    <span className="ml-1 font-medium text-slate-500 dark:text-slate-400">{item.unit}</span>
                  </span>
                </div>
                <SegmentBar
                  value={item.consumed}
                  max={maxConsumed}
                  tone={item.isLow ? 'amber' : 'emerald'}
                />
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {item.tickets} pekerjaan &middot; stok saat ini {item.stock} {item.stockUnit || item.unit}
                  {item.subInfo ? ` (${item.subInfo})` : ''}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="text-xs">
          <span className="text-amber-700 dark:text-amber-400 font-semibold">Kuning</span> = stok &le; batas minimum
        </span>
        <Button
          variant="primary"
          size="sm"
          onClick={onViewReport}
          rightIcon={<ArrowRight className="w-3 h-3" />}
        >
          Laporan Lengkap
        </Button>
      </div>
    </Card>
  );
};
