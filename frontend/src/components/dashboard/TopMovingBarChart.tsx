/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ArrowRight } from 'lucide-react';
import { CardHeader, SegmentBar, StatusPill } from '../common/CardKit';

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
    <div data-anim-card className="lg:col-span-5 glass p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors">
      <div className="space-y-4">
        <CardHeader
          eyebrow="Top-moving"
          title="Barang Paling Banyak Terpakai"
          subtitle={`Peringkat volume penggunaan tertinggi ${timeRangeDays} hari terakhir.`}
          right={<StatusPill tone="slate">Paling aktif</StatusPill>}
        />

        {topMovingItems.length === 0 ? (
          <div className="ui-inset p-6 text-center text-xs text-slate-500 dark:text-slate-400 border-dashed">
            Belum ada barang yang terpakai dalam {timeRangeDays} hari terakhir.
          </div>
        ) : (
          <ol className="space-y-3">
            {topMovingItems.map((item, idx) => (
              <li key={`${item.sku}-${idx}`} className="space-y-1.5" title={`${item.fullName} (${item.sku})`}>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-slate-900/5 dark:bg-[#2d3748] text-[10px] font-bold text-slate-600 dark:text-slate-200 flex items-center justify-center shrink-0 tabular-nums">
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
                <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {item.tickets} pekerjaan &middot; stok saat ini {item.stock} {item.stockUnit || item.unit}
                  {item.subInfo ? ` (${item.subInfo})` : ''}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="text-[11px]">
          <span className="text-amber-600 dark:text-amber-400 font-bold">Kuning</span> = stok &le; batas minimum
        </span>
        <button
          onClick={onViewReport}
          className="px-3.5 py-1.5 rounded-full bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 font-semibold flex items-center gap-1.5 transition-opacity ui-shadow-1"
        >
          <span>Laporan Lengkap</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
