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
import { formatMonthBucketLabel } from './DashboardPeriodFilter';
import { CardHeader, StatusPill } from '../common/CardKit';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { Reveal } from '../common/Reveal';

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
  periodLabel: string;
  granularity: 'day' | 'month';
  isCapped?: boolean;
  onViewDetails: () => void;
}

interface TrendTooltipEntry {
  dataKey?: string;
  value?: number;
  payload?: TrendAreaChartProps['trendData'][number];
}

interface CustomTrendTooltipProps {
  active?: boolean;
  payload?: TrendTooltipEntry[];
  label?: string;
}

const CustomTrendTooltip: React.FC<CustomTrendTooltipProps & { granularity: 'day' | 'month' }> = ({
  active,
  payload,
  label,
  granularity,
}) => {
  if (active && payload && payload.length) {
    const row = payload[0]?.payload;
    const inVal = payload.find((p) => p.dataKey === 'inflow')?.value || 0;
    const outVal = payload.find((p) => p.dataKey === 'outflow')?.value || 0;
    const inMeters = Number(row?.inMeters || 0);
    const outMeters = Number(row?.outMeters || 0);
    const fullDate = row?.fullDate;
    const headerLabel = fullDate
      ? granularity === 'month'
        ? `${formatMonthBucketLabel(fullDate, true)} (WIB)`
        : `${formatWibDate(`${fullDate}T12:00:00+07:00`)} (WIB)`
      : label;
    return (
      <div className="bg-toast text-fg p-2.5 sm:p-3 rounded-xl ui-shadow-4 border border-line text-xs space-y-1.5 pointer-events-none select-none z-20 max-w-[240px] sm:max-w-[270px]">
        <div className="font-semibold font-mono text-fg-label border-b border-line-subtle pb-1 text-xs">
          {headerLabel}
        </div>
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-1.5 text-inflow truncate">
            <span className="w-2 h-2 rounded-full bg-chart-inflow shrink-0"></span>
            Masuk:
          </span>
          <span className="font-mono font-semibold tabular-nums shrink-0 text-right">
            +{inVal} item{inMeters > 0 ? ` (${inMeters.toLocaleString('id-ID')} m)` : ''}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-1.5 text-outflow truncate">
            <span className="w-2 h-2 rounded-full bg-chart-outflow shrink-0"></span>
            Keluar:
          </span>
          <span className="font-mono font-semibold tabular-nums shrink-0 text-right">
            -{outVal} item{outMeters > 0 ? ` (${outMeters.toLocaleString('id-ID')} m)` : ''}
          </span>
        </div>
        <div className="pt-1 border-t border-line-subtle flex items-center justify-between text-xs text-fg-sub">
          <span>Net Selisih:</span>
          <span className={`font-mono font-semibold ${inVal - outVal >= 0 ? 'text-success' : 'text-warning'}`}>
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
  periodLabel,
  granularity,
  isCapped = false,
  onViewDetails,
}) => {
  const totalIn = trendData.reduce((sum, d) => sum + d.inflow, 0);
  const totalOut = trendData.reduce((sum, d) => sum + d.outflow, 0);
  const xInterval =
    granularity === 'month' ? 0 : trendData.length <= 7 ? 0 : trendData.length > 20 ? 3 : 1;

  return (
    <Reveal className="lg:col-span-7" amount={0.1}>
      <Card
        padding="xl"
        role="region"
        aria-label={`Grafik tren barang masuk dan keluar ${periodLabel}`}
        className="h-full flex flex-col justify-between shadow-soft transition-colors"
      >
      <div>
        <CardHeader
          eyebrow={granularity === 'month' ? 'Tren mutasi bulanan' : 'Tren mutasi harian'}
          title={`Arus Barang Masuk vs Keluar (${periodLabel})`}
          subtitle={
            granularity === 'month'
              ? 'Agregasi bulanan (Jan–Des) volume barang masuk vs pemakaian tiket.'
              : 'Visualisasi harian volume barang masuk vs pemakaian tiket.'
          }
          right={
            <div className="flex flex-col items-end gap-1.5">
              <StatusPill tone="success">
                <span className="w-1.5 h-1.5 rounded-full bg-chart-inflow"></span>
                Masuk
              </StatusPill>
              <StatusPill tone="inverse">
                <span className="w-1.5 h-1.5 rounded-full bg-chart-outflow"></span>
                Keluar
              </StatusPill>
            </div>
          }
        />

        <p className="sr-only">
          Pada periode {periodLabel} tercatat total {totalIn} barang masuk dan {totalOut} barang keluar.
        </p>

        <div aria-hidden="true" className="h-72 w-full mt-5 select-none outline-none focus:outline-none focus-visible:outline-none">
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
              <CartesianGrid strokeDasharray="2 6" vertical={false} className="stroke-line" />
              <XAxis 
                dataKey="dateLabel" 
                tickLine={false} 
                axisLine={false}
                tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                interval={xInterval}
              />
              <YAxis 
                tickLine={false} 
                axisLine={false} 
                tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
              />
              <Tooltip 
                content={<CustomTrendTooltip granularity={granularity} />} 
                isAnimationActive={false} 
                allowEscapeViewBox={{ x: false, y: false }}
                wrapperStyle={{ pointerEvents: 'none', outline: 'none', zIndex: 20 }} 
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

      <div className="pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted mt-2">
        <span className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-fg-muted shrink-0" />
          <span>
            {isCapped
              ? 'Menampilkan 500 transaksi terbaru pada periode ini; buka Reports & Activity untuk rincian lengkap.'
              : 'Aktivitas terekam dari tiket Jira, Zendesk, dan form manual lapangan.'}
          </span>
        </span>
        <Button
          variant="primary"
          size="sm"
          onClick={onViewDetails}
          rightIcon={<ArrowRight className="w-3 h-3" />}
        >
          Lihat Detail Mutasi
        </Button>
      </div>
      </Card>
    </Reveal>
  );
};
