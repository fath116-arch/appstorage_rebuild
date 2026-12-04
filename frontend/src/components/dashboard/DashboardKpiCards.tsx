/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Activity, AlertTriangle } from 'lucide-react';
import { BentoKpiTile, StatusPill } from '../common/CardKit';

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
      <BentoKpiTile
        label="Barang Masuk"
        value={totalInflow}
        prefix="+"
        valueClass="text-emerald-600 dark:text-emerald-400"
        iconTone="emerald"
        icon={<ArrowDownLeft className="w-4 h-4" />}
        extra={totalInMeters > 0 ? <>+{totalInMeters.toLocaleString('id-ID')} m kabel</> : undefined}
        caption={<>Pengadaan &amp; restock PO ({timeRangeDays} hari)</>}
      />

      <BentoKpiTile
        label="Barang Keluar"
        value={totalOutflow}
        prefix="-"
        iconTone="dark"
        icon={<ArrowUpRight className="w-4 h-4" />}
        extra={totalOutMeters > 0 ? <>-{totalOutMeters.toLocaleString('id-ID')} m kabel</> : undefined}
        caption={<>Terkonsumsi {ticketTransactionsCount} tiket pekerjaan</>}
      />

      <BentoKpiTile
        label="Total Mutasi Barang"
        value={mutationCount}
        iconTone="blue"
        icon={<Activity className="w-4 h-4" />}
        caption={<>Total transaksi mutasi fisik ({timeRangeDays} hari)</>}
      />

      <BentoKpiTile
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
