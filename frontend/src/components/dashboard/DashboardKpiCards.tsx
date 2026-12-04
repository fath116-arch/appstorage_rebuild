/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Activity, AlertTriangle } from 'lucide-react';
import { IconCircle, StatusPill, type Tone } from '../common/CardKit';
import { CountUp } from '../common/CountUp';

interface DashboardKpiCardsProps {
  totalInflow: number;
  totalOutflow: number;
  totalInMeters?: number;
  totalOutMeters?: number;
  ticketTransactionsCount: number;
  mutationCount: number;
  criticalItemsCount: number;
  timeRangeDays: number;
}

interface KpiTileProps {
  label: string;
  value: number;
  prefix?: string;
  caption: React.ReactNode;
  icon: React.ReactNode;
  iconTone: Tone;
  valueClass?: string;
  badge?: React.ReactNode;
  /** Baris tambahan di bawah angka, mis. total meter kabel */
  extra?: React.ReactNode;
}

const KpiTile: React.FC<KpiTileProps> = ({
  label,
  value,
  prefix,
  caption,
  icon,
  iconTone,
  valueClass = 'text-slate-900 dark:text-white',
  badge,
  extra,
}) => (
  <div data-anim-card className="glass p-5 flex flex-col justify-between gap-4 transition-all hover:-translate-y-0.5">
    <div className="flex items-start justify-between gap-2">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">{label}</div>
      {badge}
    </div>

    <div className="ui-inset p-3.5 flex items-center gap-3">
      <IconCircle tone={iconTone}>{icon}</IconCircle>
      <div className={`text-3xl font-semibold font-display tabular-nums tracking-tight ${valueClass}`}>
        <CountUp value={value} prefix={prefix} />
        {extra && <div className="text-[11px] font-medium tabular-nums opacity-80 mt-0.5">{extra}</div>}
      </div>
    </div>

    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-snug">{caption}</div>
  </div>
);

export const DashboardKpiCards: React.FC<DashboardKpiCardsProps> = ({
  totalInflow,
  totalOutflow,
  totalInMeters = 0,
  totalOutMeters = 0,
  ticketTransactionsCount,
  mutationCount,
  criticalItemsCount,
  timeRangeDays,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <KpiTile
        label="Barang Masuk"
        value={totalInflow}
        prefix="+"
        valueClass="text-emerald-600 dark:text-emerald-400"
        iconTone="emerald"
        icon={<ArrowDownLeft className="w-4 h-4" />}
        extra={totalInMeters > 0 ? <>+{totalInMeters.toLocaleString('id-ID')} m kabel</> : undefined}
        caption={<>Pengadaan &amp; restock PO ({timeRangeDays} hari)</>}
      />

      <KpiTile
        label="Barang Keluar"
        value={totalOutflow}
        prefix="-"
        iconTone="dark"
        icon={<ArrowUpRight className="w-4 h-4" />}
        extra={totalOutMeters > 0 ? <>-{totalOutMeters.toLocaleString('id-ID')} m kabel</> : undefined}
        caption={<>Terkonsumsi {ticketTransactionsCount} tiket pekerjaan</>}
      />

      <KpiTile
        label="Total Mutasi Barang"
        value={mutationCount}
        iconTone="blue"
        icon={<Activity className="w-4 h-4" />}
        caption={<>Total transaksi mutasi fisik ({timeRangeDays}d)</>}
      />

      <KpiTile
        label="Item Perlu Restock"
        value={criticalItemsCount}
        valueClass="text-amber-600 dark:text-amber-400"
        iconTone="amber"
        icon={<AlertTriangle className="w-4 h-4" />}
        badge={criticalItemsCount > 0 ? <StatusPill tone="amber">Perlu tindakan</StatusPill> : undefined}
        caption={<>Stok saat ini &le; batas minimum alert</>}
      />
    </div>
  );
};
