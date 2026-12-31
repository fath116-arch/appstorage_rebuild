/**
 * Catalog Summary Cards (Status Stok & Klik-Filter)
 * FieldOps IT v1.4.0 — Produk-Only Model
 * Menghitung status berdasarkan ambang batas WhatsApp Alert (produk > global)
 */

import React from 'react';
import { Package, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { Produk } from '../../services/catalogApi';
import { BentoKpiTile, StatusPill, type Tone } from '../common/CardKit';
import { MobileStaggeredGrid } from '../common/MobileStaggeredGrid';

interface CatalogSummaryCardsProps {
  products: Produk[];
  selectedStatus: 'ALL' | 'aman' | 'menipis' | 'habis';
  onSelectStatus: (status: 'ALL' | 'aman' | 'menipis' | 'habis') => void;
}

export const CatalogSummaryCards: React.FC<CatalogSummaryCardsProps> = ({
  products,
  selectedStatus,
  onSelectStatus,
}) => {
  const { totalCount, amanCount, menipisCount, habisCount, totalUnits } = React.useMemo(() => {
    let aman = 0;
    let menipis = 0;
    let habis = 0;
    let units = 0;

    for (const p of products) {
      units += Number(p.stok_tersedia ?? p.total_stok ?? 0);
      const s = p.status_stok || 'aman';
      if (s === 'habis') {
        habis++;
      } else if (s === 'menipis') {
        menipis++;
      } else {
        aman++;
      }
    }

    return {
      totalCount: products.length,
      amanCount: aman,
      menipisCount: menipis,
      habisCount: habis,
      totalUnits: units,
    };
  }, [products]);

  const cards = [
    {
      id: 'ALL' as const,
      label: 'Semua Produk',
      count: totalCount,
      sublabel: `${totalUnits.toLocaleString('id-ID')} total stok`,
      icon: Package,
      tone: 'inverse' as Tone,
      valueClass: 'text-fg',
    },
    {
      id: 'aman' as const,
      label: 'Stok Aman',
      count: amanCount,
      sublabel: 'Di atas ambang batas',
      icon: CheckCircle2,
      tone: 'success' as Tone,
      valueClass: 'text-success',
    },
    {
      id: 'menipis' as const,
      label: 'Stok Menipis',
      count: menipisCount,
      sublabel: 'Mendekati ambang alert',
      icon: AlertTriangle,
      tone: 'warning' as Tone,
      valueClass: 'text-warning',
    },
    {
      id: 'habis' as const,
      label: 'Stok Habis',
      count: habisCount,
      sublabel: 'Produk kosong (0 tersedia)',
      icon: XCircle,
      tone: 'danger' as Tone,
      valueClass: 'text-danger',
    },
  ];

  return (
    <MobileStaggeredGrid
      breakpoint="sm"
      desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        const isActive = selectedStatus === card.id;

        return (
          <BentoKpiTile
            key={card.id}
            label={card.label}
            value={card.count}
            valueClass={card.valueClass}
            iconTone={card.tone}
            icon={<Icon className="w-4 h-4" />}
            badge={isActive ? <StatusPill tone={card.tone}>Filter aktif</StatusPill> : undefined}
            caption={card.sublabel}
            active={isActive}
            soft
            onClick={() => onSelectStatus(card.id)}
          />
        );
      })}
    </MobileStaggeredGrid>
  );
};
