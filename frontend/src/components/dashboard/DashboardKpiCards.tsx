/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Activity, AlertTriangle } from 'lucide-react';
import { BentoKpiTile, StatusPill } from '../common/CardKit';
import { MobileStaggeredGrid } from '../common/MobileStaggeredGrid';
import { Reveal } from '../common/Reveal';

interface DashboardKpiCardsProps {
  totalInflow: number;
  totalOutflow: number;
  totalInMeters?: number;
  totalOutMeters?: number;
  ticketTransactionsCount: number;
  mutationCount: number;
  criticalItemsCount: number;
  periodLabel: string;
}

export const DashboardKpiCards: React.FC<DashboardKpiCardsProps> = ({
  totalInflow,
  totalOutflow,
  totalInMeters = 0,
  totalOutMeters = 0,
  ticketTransactionsCount,
  mutationCount,
  criticalItemsCount,
  periodLabel,
}) => {
  return (
    <MobileStaggeredGrid
      breakpoint="sm"
      desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      <Reveal className="min-w-0 sm:h-full">
        <BentoKpiTile
          animated={false}
          soft
          label="Barang Masuk"
          value={totalInflow}
          prefix="+"
          valueClass="text-inflow"
          iconTone="success"
          icon={<ArrowDownLeft className="w-4 h-4" />}
          extra={totalInMeters > 0 ? <>+{totalInMeters.toLocaleString('id-ID')} m kabel</> : undefined}
          caption={<>Pengadaan &amp; restock PO ({periodLabel})</>}
        />
      </Reveal>

      <Reveal className="min-w-0 sm:h-full">
        <BentoKpiTile
          animated={false}
          soft
          label="Barang Keluar"
          value={totalOutflow}
          prefix="-"
          valueClass="text-outflow"
          iconTone="inverse"
          icon={<ArrowUpRight className="w-4 h-4" />}
          extra={totalOutMeters > 0 ? <>-{totalOutMeters.toLocaleString('id-ID')} m kabel</> : undefined}
          caption={<>Terkonsumsi {ticketTransactionsCount} tiket pekerjaan</>}
        />
      </Reveal>

      <Reveal className="min-w-0 sm:h-full">
        <BentoKpiTile
          animated={false}
          soft
          label="Total Mutasi Barang"
          value={mutationCount}
          iconTone="accent"
          icon={<Activity className="w-4 h-4" />}
          caption={<>Total transaksi mutasi fisik ({periodLabel})</>}
        />
      </Reveal>

      <Reveal className="min-w-0 sm:h-full">
        <BentoKpiTile
          animated={false}
          soft
          label="Item Perlu Restock"
          value={criticalItemsCount}
          iconTone="warning"
          icon={<AlertTriangle className="w-4 h-4" />}
          badge={criticalItemsCount > 0 ? <StatusPill tone="warning">Perlu tindakan</StatusPill> : undefined}
          caption={<>Stok saat ini &le; batas minimum alert</>}
        />
      </Reveal>
    </MobileStaggeredGrid>
  );
};
