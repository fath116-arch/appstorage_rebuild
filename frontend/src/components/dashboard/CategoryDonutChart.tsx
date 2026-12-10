/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell, 
  Tooltip 
} from 'recharts';
import { Package } from 'lucide-react';
import { CardHeader, IconCircle } from '../common/CardKit';
import { Card, CardInset } from '../common/Card';

interface CategoryVolumeItem {
  name: string;
  code: string;
  value: number;
  itemCount: number;
  color: string;
}

interface CategoryDonutChartProps {
  categoryData: CategoryVolumeItem[];
}

interface PieTooltipPayloadItem {
  payload?: CategoryVolumeItem;
}

interface CustomPieTooltipProps {
  active?: boolean;
  payload?: PieTooltipPayloadItem[];
}

const CustomPieTooltip: React.FC<CustomPieTooltipProps> = ({ active, payload }) => {
  const cat = active && payload && payload.length ? payload[0]?.payload : undefined;
  if (!cat) return null;
  return (
    <div className="bg-slate-900 dark:bg-[var(--color-surface-toast)] text-white dark:text-slate-100 p-2.5 sm:p-3 rounded-xl ui-shadow-4 border border-slate-700/80 dark:border-[var(--color-border-default)] text-xs pointer-events-none select-none z-20 max-w-[210px]">
      <div className="flex items-center gap-2 mb-1.5">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/30"
          style={{ backgroundColor: cat.color }}
        />
        <span className="font-semibold text-slate-100 text-xs truncate">{cat.name}</span>
      </div>
      <div className="flex items-center justify-between gap-3 text-xs pt-1.5 border-t border-slate-700 dark:border-slate-600/40">
        <span className="text-slate-300">Total Stok Fisik:</span>
        <span className="font-mono font-semibold text-emerald-400 tabular-nums">
          {cat.value} item
        </span>
      </div>
    </div>
  );
};

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({ categoryData }) => {
  const totalStock = categoryData.reduce((sum, c) => sum + c.value, 0);

  return (
    <Card
      data-anim-card
      padding="xl"
      role="region"
      aria-label="Grafik komposisi stok fisik per kategori"
      className="lg:col-span-5 flex flex-col gap-4 transition-colors"
    >
      <CardHeader
        eyebrow="Komposisi stok"
        title="Porsi Kuantitas Fisik per Kategori"
        subtitle="Distribusi total stok barang yang tersimpan di gudang saat ini."
        right={
          <IconCircle tone="dark">
            <Package className="w-4 h-4" aria-hidden="true" />
          </IconCircle>
        }
      />

      <div className="sr-only">
        {categoryData.length === 0
          ? 'Belum ada stok fisik tercatat per kategori.'
          : `Total stok fisik ${totalStock} item terbagi atas: ${categoryData
              .map((c) => `${c.name} ${c.value} item`)
              .join(', ')}.`}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-5">
        <div
          aria-hidden="true"
          className="relative w-44 h-44 shrink-0 select-none outline-none focus:outline-none focus-visible:outline-none"
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart style={{ outline: 'none', border: 'none' }} tabIndex={-1}>
              <Pie
                data={categoryData}
                cx="50%"
                cy="50%"
                innerRadius={54}
                outerRadius={74}
                paddingAngle={4}
                cornerRadius={8}
                stroke="none"
                dataKey="value"
              >
                {categoryData.map((entry, index) => (
                  <Cell key={`cat-cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                content={<CustomPieTooltip />}
                isAnimationActive={false}
                allowEscapeViewBox={{ x: false, y: false }}
                wrapperStyle={{ pointerEvents: 'none', outline: 'none', zIndex: 20 }}
                cursor={false}
              />
            </PieChart>
          </ResponsiveContainer>

          {/* Total di tengah donut */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-2xl font-semibold font-display tabular-nums text-slate-900 dark:text-white">
              {totalStock}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total stok</span>
          </div>
        </div>

        <ul className="flex-1 space-y-1.5 text-xs w-full" aria-label="Rincian kategori stok">
          {categoryData.map(cat => (
            <li key={cat.code}>
              <CardInset
                padding="none"
                interactive
                className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300 px-3 py-2"
              >
                <div className="flex items-center gap-2 truncate">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="truncate font-medium">{cat.name}</span>
                </div>
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">{cat.value}</span>
              </CardInset>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
};
