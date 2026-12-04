/**
 * Catalog Summary Cards (Status Stok & Klik-Filter)
 * FieldOps IT v1.4.0 — Produk-Only Model
 * Menghitung status berdasarkan ambang batas WhatsApp Alert (produk > global)
 */

import React from 'react';
import { Package, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { Produk } from '../../services/catalogApi';
import { IconCircle, type Tone } from '../common/CardKit';
import { CountUp } from '../common/CountUp';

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
      activeRing: 'border-slate-900 dark:border-emerald-500 bg-slate-50/80 dark:bg-slate-800/80',
      tone: 'dark' as Tone,
    },
    {
      id: 'aman' as const,
      label: 'Stok Aman',
      count: amanCount,
      sublabel: 'Di atas ambang batas',
      icon: CheckCircle2,
      activeRing: 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/40',
      tone: 'emerald' as Tone,
    },
    {
      id: 'menipis' as const,
      label: 'Stok Menipis',
      count: menipisCount,
      sublabel: 'Mendekati ambang alert',
      icon: AlertTriangle,
      activeRing: 'border-amber-600 dark:border-amber-500 bg-amber-50/60 dark:bg-amber-950/40',
      tone: 'amber' as Tone,
    },
    {
      id: 'habis' as const,
      label: 'Stok Habis',
      count: habisCount,
      sublabel: 'Produk kosong (0 tersedia)',
      icon: XCircle,
      activeRing: 'border-rose-600 dark:border-rose-500 bg-rose-50/60 dark:bg-rose-950/40',
      tone: 'rose' as Tone,
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        const isActive = selectedStatus === card.id;

        return (
          <button
            key={card.id}
            type="button"
            data-anim-card
            onClick={() => onSelectStatus(card.id)}
            aria-pressed={isActive}
            className={`text-left p-4 sm:p-5 rounded-[1.75rem] border transition-all flex flex-col justify-between gap-3 shadow-[var(--shadow-card)] ${
              isActive
                ? `${card.activeRing} ring-2 ring-slate-900/10 dark:ring-emerald-500/30`
                : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:-translate-y-0.5'
            }`}
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</span>
              <IconCircle tone={card.tone} size="sm">
                <Icon className="w-4 h-4" />
              </IconCircle>
            </div>

            <div>
              <div className="text-3xl font-semibold font-display tabular-nums tracking-tight text-slate-900 dark:text-white">
                <CountUp value={card.count} />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{card.sublabel}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
