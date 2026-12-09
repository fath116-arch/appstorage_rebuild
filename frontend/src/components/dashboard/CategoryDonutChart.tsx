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

const CustomPieTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const entry = payload[0];
    const cat = entry.payload;
    return (
      <div className="bg-slate-900 dark:bg-[var(--color-surface-toast)] text-white dark:text-slate-100 p-2.5 sm:p-3 rounded-xl ui-shadow-4 border border-slate-700/80 dark:border-slate-500/40 text-xs pointer-events-none select-none z-50 max-w-[210px]">
        <div className="flex items-center gap-2 mb-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/30"
            style={{ backgroundColor: cat.color }}
          />
          <span className="font-bold text-slate-100 text-[11px] truncate">{cat.name}</span>
        </div>
        <div className="flex items-center justify-between gap-3 text-[11px] pt-1.5 border-t border-slate-700 dark:border-slate-600/40">
          <span className="text-slate-300">Total Stok Fisik:</span>
          <span className="font-mono font-bold text-emerald-400 tabular-nums">
            {cat.value} item
          </span>
        </div>
      </div>
    );
  }
  return null;
};

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({ categoryData }) => {
  const totalStock = categoryData.reduce((sum, c) => sum + c.value, 0);

  return (
    <Card data-anim-card padding="xl" className="lg:col-span-5 flex flex-col gap-4 transition-colors">
      <CardHeader
        eyebrow="Komposisi stok"
        title="Porsi Kuantitas Fisik per Kategori"
        subtitle="Distribusi total stok barang yang tersimpan di gudang saat ini."
        right={
          <IconCircle tone="dark">
            <Package className="w-4 h-4" />
          </IconCircle>
        }
      />

      <div className="flex flex-col sm:flex-row items-center justify-center gap-5">
        <div className="relative w-44 h-44 shrink-0 select-none outline-none focus:outline-none focus-visible:outline-none">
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
                wrapperStyle={{ pointerEvents: 'none', outline: 'none', zIndex: 50 }}
                cursor={false}
              />
            </PieChart>
          </ResponsiveContainer>

          {/* Total di tengah donut */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-2xl font-semibold font-display tabular-nums text-slate-900 dark:text-white">
              {totalStock}
            </span>
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Total stok</span>
          </div>
        </div>

        <div className="flex-1 space-y-1.5 text-xs w-full">
          {categoryData.map(cat => (
            <CardInset
              key={cat.code}
              padding="none"
              interactive
              className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300 px-3 py-2"
            >
              <div className="flex items-center gap-2 truncate">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }}></span>
                <span className="truncate font-medium">{cat.name}</span>
              </div>
              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">{cat.value}</span>
            </CardInset>
          ))}
        </div>
      </div>
    </Card>
  );
};
