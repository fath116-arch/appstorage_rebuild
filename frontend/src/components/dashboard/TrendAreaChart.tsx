/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip 
} from 'recharts';
import { Activity, ArrowRight } from 'lucide-react';
import { formatWibDate } from '../../utils/timezone';
import { CardHeader, StatusPill } from '../common/CardKit';

interface TrendAreaChartProps {
  trendData: Array<{
    dateLabel: string;
    fullDate: string;
    inflow: number;
    outflow: number;
    inMeters?: number;
    outMeters?: number;
    net: number;
  }>;
  timeRangeDays: number;
  onViewDetails: () => void;
}

const CustomTrendTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const row = payload[0]?.payload;
    const inVal = payload.find((p: any) => p.dataKey === 'inflow')?.value || 0;
    const outVal = payload.find((p: any) => p.dataKey === 'outflow')?.value || 0;
    const inMeters = Number(row?.inMeters || 0);
    const outMeters = Number(row?.outMeters || 0);
    const fullDate = row?.fullDate;
    const headerLabel = fullDate ? `${formatWibDate(`${fullDate}T12:00:00+07:00`)} (WIB)` : label;
    return (
      <div className="bg-slate-900 dark:bg-[var(--color-surface-toast)] text-white dark:text-slate-100 p-2.5 sm:p-3 rounded-xl ui-shadow-4 border border-slate-700/80 dark:border-slate-500/40 text-xs space-y-1.5 pointer-events-none select-none z-50 max-w-[240px] sm:max-w-[270px]">
        <div className="font-bold font-mono text-slate-200 border-b border-slate-700 dark:border-slate-600/40 pb-1 text-[11px]">
          {headerLabel}
        </div>
        <div className="flex items-center justify-between gap-3 text-[11px]">
          <span className="flex items-center gap-1.5 text-emerald-400 truncate">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
            Masuk:
          </span>
          <span className="font-mono font-bold tabular-nums shrink-0 text-right">
            +{inVal} item{inMeters > 0 ? ` (${inMeters.toLocaleString('id-ID')} m)` : ''}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 text-[11px]">
          <span className="flex items-center gap-1.5 text-blue-400 truncate">
            <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0"></span>
            Keluar:
          </span>
          <span className="font-mono font-bold tabular-nums shrink-0 text-right">
            -{outVal} item{outMeters > 0 ? ` (${outMeters.toLocaleString('id-ID')} m)` : ''}
          </span>
        </div>
        <div className="pt-1 border-t border-slate-700 dark:border-slate-600/40 flex items-center justify-between text-[10px] text-slate-300">
          <span>Net Selisih:</span>
          <span className={`font-mono font-bold ${inVal - outVal >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {inVal - outVal >= 0 ? `+${inVal - outVal}` : inVal - outVal}
          </span>
        </div>
      </div>
    );
  }
  return null;
};

export const TrendAreaChart: React.FC<TrendAreaChartProps> = ({
  trendData,
  timeRangeDays,
  onViewDetails,
}) => {
  return (
    <div data-anim-card className="lg:col-span-7 glass p-5 sm:p-6 flex flex-col justify-between transition-colors">
      <div>
        <CardHeader
          eyebrow="Tren mutasi"
          title={`Arus Barang Masuk vs Keluar (${timeRangeDays} Hari)`}
          subtitle="Visualisasi volume barang masuk vs pemakaian tiket."
          right={
            <div className="flex flex-col items-end gap-1.5">
              <StatusPill tone="emerald">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Masuk
              </StatusPill>
              <StatusPill tone="dark">
                <span className="w-1.5 h-1.5 rounded-full bg-white dark:bg-slate-900"></span>
                Keluar
              </StatusPill>
            </div>
          }
        />

        <div className="h-72 w-full mt-5 select-none outline-none focus:outline-none focus-visible:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={trendData}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              style={{ outline: 'none', border: 'none' }}
              tabIndex={-1}
            >
              <defs>
                <linearGradient id="colorInflow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--chart-inflow)" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="var(--chart-inflow)" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="colorOutflow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--chart-outflow)" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="var(--chart-outflow)" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="2 6" vertical={false} className="stroke-slate-300/70 dark:stroke-slate-600/40" />
              <XAxis 
                dataKey="dateLabel" 
                tickLine={false} 
                axisLine={false}
                tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                interval={timeRangeDays > 14 ? 3 : 1}
              />
              <YAxis 
                tickLine={false} 
                axisLine={false} 
                tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
              />
              <Tooltip 
                content={<CustomTrendTooltip />} 
                isAnimationActive={false} 
                allowEscapeViewBox={{ x: false, y: false }}
                wrapperStyle={{ pointerEvents: 'none', outline: 'none', zIndex: 50 }} 
                cursor={false} 
              />
              <Area
                type="monotone"
                dataKey="inflow"
                stroke="var(--chart-inflow)"
                strokeWidth={2.5}
                strokeLinecap="round"
                dot={false}
                activeDot={{ r: 5, strokeWidth: 3, stroke: 'var(--color-surface-card)' }}
                fillOpacity={1}
                fill="url(#colorInflow)"
                name="Barang Masuk"
              />
              <Area
                type="monotone"
                dataKey="outflow"
                stroke="var(--chart-outflow)"
                strokeWidth={2.5}
                strokeLinecap="round"
                dot={false}
                activeDot={{ r: 5, strokeWidth: 3, stroke: 'var(--color-surface-card)' }}
                fillOpacity={1}
                fill="url(#colorOutflow)"
                name="Barang Keluar"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mt-2">
        <span className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          <span>Aktivitas terekam dari tiket Jira, Zendesk, dan form manual lapangan.</span>
        </span>
        <button
          onClick={onViewDetails}
          className="px-3.5 py-1.5 rounded-full bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 font-semibold flex items-center gap-1.5 transition-opacity ui-shadow-1"
        >
          <span>Lihat Detail Mutasi</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
