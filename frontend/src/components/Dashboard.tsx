/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { animate, stagger } from 'motion';
import { orderStaggerTargets } from '../hooks/useStaggerIn';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { stockApi, CableDeficitAlert } from '../services/stockApi';
import { activityApi, type CanonicalTransactionView } from '../services/activityApi';
import { isFeatureEnabled } from '../utils/permissions';
import { ArrowDownLeft, ArrowUpRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DashboardKpiCards } from './dashboard/DashboardKpiCards';
import { TrendAreaChart } from './dashboard/TrendAreaChart';
import { TopMovingBarChart } from './dashboard/TopMovingBarChart';
import { CategoryDonutChart } from './dashboard/CategoryDonutChart';
import {
  DashboardPeriodFilter,
  DashboardPeriodSelection,
  formatDayBucketLabel,
  formatMonthBucketLabel,
  getDefaultDashboardPeriod,
  resolveDashboardPeriod,
} from './dashboard/DashboardPeriodFilter';
import {
  formatWibDateTime,
  formatWibShortDate,
  getWibDateKey,
  parseDateSafe
} from '../utils/timezone';
import { getErrorMessage } from '../utils/errorUtils';
import { PageSkeleton } from './common/Skeleton';
import {
  CardHeader,
  PageHeroCard
} from './common/CardKit';
import { Button } from './common/Button';
import { Card, CardInset } from './common/Card';
import { EmptyState } from './common/EmptyState';

interface DashboardProps {
  onOpenStockIn: () => void;
  onOpenStockOut: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  onOpenStockIn,
  onOpenStockOut,
}) => {
  const { user } = useAuth();
  const { products, jenisList, transactions, setActiveTab, openReportsActivity, refreshData, showToast, isLoading, syncRevision } = useInventory();

  const [periodSelection, setPeriodSelection] = useState<DashboardPeriodSelection>(() =>
    getDefaultDashboardPeriod()
  );
  const [fetchedPeriodTx, setFetchedPeriodTx] = useState<CanonicalTransactionView[] | null>(null);
  const [isLoadingPeriod, setIsLoadingPeriod] = useState(false);
  const [deficitAlerts, setDeficitAlerts] = useState<CableDeficitAlert[]>([]);
  const [resolvingTxId, setResolvingTxId] = useState<string | null>(null);

  const canResolveDeficit = user?.role === 'admin' || user?.role === 'developer';
  const canInputStock = isFeatureEnabled(user, 'stock_in_out');

  const loadDeficitAlerts = useCallback(async () => {
    if (!canResolveDeficit) {
      setDeficitAlerts([]);
      return;
    }
    try {
      const list = await stockApi.getCableDeficitAlerts();
      setDeficitAlerts(list);
    } catch {
      // Non-blocking dashboard widget
    }
  }, [canResolveDeficit]);

  useEffect(() => {
    void loadDeficitAlerts();
  }, [loadDeficitAlerts, transactions.length, syncRevision]);

  const handleResolveDeficit = async (txId: string) => {
    setResolvingTxId(txId);
    try {
      const res = await stockApi.resolveCableDeficitAlert(txId);
      showToast(res.message || 'Peringatan defisit kabel ditandai selesai.', 'success');
      await Promise.all([loadDeficitAlerts(), refreshData()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setResolvingTxId(null);
    }
  };

  const resolvedPeriod = useMemo(
    () => resolveDashboardPeriod(periodSelection),
    [periodSelection]
  );

  // Tarik transaksi sesuai rentang WIB dari server agar periode lama/tahunan tidak terpotong batas 300 baris awal.
  useEffect(() => {
    let cancelled = false;
    setIsLoadingPeriod(true);
    activityApi
      .getTransactions({
        dateFrom: resolvedPeriod.startUtcIso,
        dateTo: resolvedPeriod.endUtcIso,
        limit: 500,
      })
      .then((list) => {
        if (!cancelled) {
          setFetchedPeriodTx(list);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedPeriodTx(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingPeriod(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedPeriod.startUtcIso, resolvedPeriod.endUtcIso, syncRevision, transactions.length]);

  const rangeTransactions = useMemo(() => {
    const startMs = new Date(resolvedPeriod.startUtcIso).getTime();
    const endMs = new Date(resolvedPeriod.endUtcIso).getTime();
    const source = fetchedPeriodTx ?? transactions;
    return source.filter((tx) => {
      const txMs = parseDateSafe(tx.occurred_at || tx.waktu).getTime();
      return txMs >= startMs && txMs <= endMs;
    });
  }, [fetchedPeriodTx, transactions, resolvedPeriod]);

  const isPeriodCapped = (fetchedPeriodTx?.length ?? 0) >= 500;

  // Agregasi tren WIB: per bulan untuk mode Tahun, per hari untuk mode Bulan dan Mingguan.
  const trendData = useMemo(() => {
    const bucketsMap: Record<
      string,
      {
        dateLabel: string;
        fullDate: string;
        inflow: number;
        outflow: number;
        inMeters: number;
        outMeters: number;
        net: number;
      }
    > = {};

    for (const key of resolvedPeriod.bucketKeys) {
      bucketsMap[key] = {
        dateLabel:
          resolvedPeriod.granularity === 'month'
            ? formatMonthBucketLabel(key)
            : formatDayBucketLabel(key),
        fullDate: key,
        inflow: 0,
        outflow: 0,
        inMeters: 0,
        outMeters: 0,
        net: 0
      };
    }

    for (const tx of rangeTransactions) {
      const dayKey = getWibDateKey(tx.occurred_at || tx.waktu);
      const bucketKey = resolvedPeriod.granularity === 'month' ? dayKey.slice(0, 7) : dayKey;
      const bucket = bucketsMap[bucketKey];
      if (!bucket) continue;
      const isMeterTx = tx.item_unit === 'meter';
      if (tx.type === 'IN') {
        if (!isMeterTx) bucket.inflow += Number(tx.quantity || 0);
        if (tx.meter_total) bucket.inMeters += Number(tx.meter_total || 0);
      } else if (tx.type === 'OUT') {
        if (isMeterTx) {
          bucket.outMeters += Number(tx.meter_total ?? tx.quantity ?? 0);
        } else {
          bucket.outflow += Number(tx.quantity || 0);
          if (tx.meter_total) bucket.outMeters += Number(tx.meter_total || 0);
        }
      }
      bucket.net = bucket.inflow - bucket.outflow;
    }

    return Object.values(bucketsMap);
  }, [rangeTransactions, resolvedPeriod]);

  // Top moving items from canonical OUT transactions + live product stock
  const topMovingItems = useMemo(() => {
    const produkMap = new Map<
      number,
      {
        name: string;
        sku: string;
        stock: number;
        unit: string;
        stockUnit: string;
        subInfo?: string;
        isLow: boolean;
      }
    >();
    for (const p of products) {
      const isCable = p.mode_stok === 'roll_meter';
      const cs = p.cable_summary;
      const subInfo =
        isCable && cs
          ? `${Number(cs.total_meter || 0).toLocaleString('id-ID')} m${
              p.roll_length_default ? ` · ${Number(p.roll_length_default).toLocaleString('id-ID')} m/roll` : ''
            }`
          : undefined;
      produkMap.set(p.id, {
        name: p.nama,
        sku: p.prefix_id || `PROD-${p.id}`,
        stock: Number(p.total_stok || 0),
        unit: isCable ? 'meter' : (p.tipe_stok || 'unit'),
        stockUnit: isCable ? 'roll' : (p.tipe_stok || 'unit'),
        subInfo,
        isLow: p.status_stok === 'menipis' || p.status_stok === 'habis'
      });
    }

    const agg = new Map<
      string,
      {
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
    >();

    for (const tx of rangeTransactions) {
      if (tx.type !== 'OUT') continue;
      const details = tx.details && tx.details.length > 0
        ? tx.details
        : [
            {
              produk_id: tx.produk_id,
              kode_id: tx.item_sku,
              nama_snapshot: tx.item_name,
              jumlah: tx.quantity
            }
          ];

      for (const d of details) {
        const produkInfo = d.produk_id ? produkMap.get(d.produk_id) : undefined;
        const fullName = produkInfo?.name || d.nama_snapshot || tx.item_name || 'Barang';
        const key = d.produk_id ? `prod-${d.produk_id}` : fullName;

        const existing = agg.get(key) || {
          name: fullName.length > 24 ? `${fullName.slice(0, 22)}...` : fullName,
          fullName,
          sku: produkInfo?.sku || d.kode_id || tx.item_sku || '-',
          consumed: 0,
          unit: produkInfo?.unit || tx.item_unit || 'unit',
          stockUnit: produkInfo?.stockUnit || produkInfo?.unit || tx.item_unit || 'unit',
          subInfo: produkInfo?.subInfo,
          tickets: 0,
          stock: produkInfo?.stock ?? 0,
          isLow: produkInfo?.isLow ?? false
        };

        existing.consumed += Number(d.jumlah || 1);
        existing.tickets += 1;
        agg.set(key, existing);
      }
    }

    return Array.from(agg.values())
      .sort((a, b) => b.consumed - a.consumed)
      .slice(0, 7);
  }, [rangeTransactions, products]);

  // Stock volume breakdown by canonical Jenis (maksimal 6 irisan + Lainnya, token slot Bagian 13)
  const categoryData = useMemo(() => {
    const slotVars = [
      'var(--chart-slot-1)',
      'var(--chart-slot-2)',
      'var(--chart-slot-3)',
      'var(--chart-slot-4)',
      'var(--chart-slot-5)',
      'var(--chart-slot-6)',
    ];
    const sorted = jenisList
      .map((jenis) => {
        const prods = products.filter(p => p.jenis_id === jenis.id);
        const totalQuantity = prods.reduce((sum, p) => sum + Number(p.total_stok || 0), 0);
        return {
          name: jenis.nama,
          code: `JNS-${jenis.id}`,
          value: totalQuantity,
          itemCount: prods.length,
        };
      })
      .filter(c => c.value > 0)
      .sort((a, b) => b.value - a.value);

    const topSix = sorted.slice(0, 6).map((item, idx) => ({
      ...item,
      color: slotVars[idx],
    }));

    if (sorted.length <= 6) {
      return topSix;
    }

    const rest = sorted.slice(6);
    const otherValue = rest.reduce((sum, item) => sum + item.value, 0);
    const otherItemCount = rest.reduce((sum, item) => sum + item.itemCount, 0);

    return [
      ...topSix,
      {
        name: 'Lainnya',
        code: 'JNS-OTHER',
        value: otherValue,
        itemCount: otherItemCount,
        color: 'var(--chart-slot-other)',
      },
    ];
  }, [jenisList, products]);

  const totalInflow = useMemo(
    () =>
      rangeTransactions
        .filter(t => t.type === 'IN' && t.item_unit !== 'meter')
        .reduce((acc, t) => acc + Number(t.quantity || 0), 0),
    [rangeTransactions]
  );

  const totalInMeters = useMemo(
    () =>
      rangeTransactions
        .filter(t => t.type === 'IN')
        .reduce((acc, t) => acc + Number(t.meter_total || 0), 0),
    [rangeTransactions]
  );

  const totalOutflow = useMemo(
    () =>
      rangeTransactions
        .filter(t => t.type === 'OUT' && t.item_unit !== 'meter')
        .reduce((acc, t) => acc + Number(t.quantity || 0), 0),
    [rangeTransactions]
  );

  const totalOutMeters = useMemo(
    () =>
      rangeTransactions
        .filter(t => t.type === 'OUT')
        .reduce(
          (acc, t) =>
            acc + (t.item_unit === 'meter' ? Number(t.meter_total ?? t.quantity ?? 0) : Number(t.meter_total || 0)),
          0
        ),
    [rangeTransactions]
  );

  const ticketTransactionsCount = useMemo(
    () =>
      rangeTransactions.filter(
        t =>
          t.type === 'OUT' &&
          (t.reference_type === 'TICKET_EXTERNAL' ||
            t.reference_type === 'EXTERNAL_TICKET' ||
            t.reference_type === 'TICKET_CABLE')
      ).length,
    [rangeTransactions]
  );

  const criticalItemsCount = useMemo(() => {
    let count = 0;
    for (const p of products) {
      if (p.status_stok === 'menipis' || p.status_stok === 'habis') count++;
    }
    return count;
  }, [products]);

  const showSkeleton = isLoading && products.length === 0;
  const rootRef = useRef<HTMLDivElement>(null);

  // Animasi masuk dashboard: kartu muncul bertahap, lalu bar bersegmen terisi.
  // Dilewati otomatis bila pengguna memilih "kurangi gerakan".
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (showSkeleton || !root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const cards = orderStaggerTargets(Array.from(root.querySelectorAll<HTMLElement>('[data-anim-card]')));
    const segs = Array.from(root.querySelectorAll<HTMLElement>('[data-anim-seg]'));
    // Bila halaman datang lewat lingkaran melebar, beri jeda agar kartu tidak muncul di balik lingkaran kecil.
    const base = document.documentElement.hasAttribute('data-page-reveal') ? 0.3 : 0.05;

    // Selama animasi, transisi CSS pada kartu dimatikan agar tidak berebut dengan Motion.
    root.classList.add('anim-busy');
    cards.forEach((el) => {
      el.style.opacity = '0';
    });
    segs.forEach((el) => {
      el.style.opacity = '0';
      el.style.transformOrigin = '0% 50%';
    });

    const runs: ReturnType<typeof animate>[] = [];
    if (cards.length > 0) {
      runs.push(
        animate(
          cards,
          { opacity: [0, 1], y: [24, 0], scale: [0.98, 1] },
          { duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: stagger(0.07, { startDelay: base }) }
        )
      );
    }
    if (segs.length > 0) {
      runs.push(
        animate(
          segs,
          { opacity: [0, 1], scaleX: [0, 1] },
          { duration: 0.4, ease: 'easeOut', delay: stagger(0.03, { startDelay: base + 0.55 }) }
        )
      );
    }

    const cleanup = () => {
      root.classList.remove('anim-busy');
      cards.forEach((el) => {
        el.style.removeProperty('opacity');
        el.style.removeProperty('transform');
      });
      segs.forEach((el) => {
        el.style.removeProperty('opacity');
        el.style.removeProperty('transform');
        el.style.removeProperty('transform-origin');
      });
    };
    Promise.all(runs).then(cleanup);

    return () => {
      runs.forEach((r) => r.stop());
      cleanup();
    };
  }, [showSkeleton]);

  // Muat pertama kali: tampilkan kerangka sampai data barang tiba
  if (showSkeleton) {
    return <PageSkeleton />;
  }

  return (
    <div ref={rootRef} className="space-y-5">
      {/* Hero Banner */}
      <PageHeroCard
        animated
        className="relative z-20"
        eyebrow={
          <>
            <span>Home</span>
            <span aria-hidden="true">·</span>
            <span>{resolvedPeriod.label} (WIB)</span>
          </>
        }
        title="Ringkasan Inventaris Lapangan"
        subtitle="Pantau arus barang masuk dan keluar, pemakaian tiket lapangan, serta barang yang paling sering dipakai."
        filters={
          <DashboardPeriodFilter
            value={periodSelection}
            resolved={resolvedPeriod}
            isLoading={isLoadingPeriod}
            onChange={setPeriodSelection}
          />
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {canInputStock && (
              <Button
                variant="emerald-soft"
                onClick={onOpenStockIn}
                leftIcon={<ArrowDownLeft className="w-4 h-4" />}
                className="min-h-[40px] pl-3.5 pr-4.5 active:scale-95"
              >
                Barang Masuk
              </Button>
            )}
            <Button
              variant="primary"
              onClick={onOpenStockOut}
              leftIcon={<ArrowUpRight className="w-4 h-4" />}
              className="min-h-[40px] pl-3.5 pr-4.5 active:scale-95"
            >
              Keluarkan Barang
            </Button>
          </div>
        }
      />

      {/* Deficit Cable Correction Alert (Admin / Developer Only) */}
      {canResolveDeficit && deficitAlerts.length > 0 && (
        <Card data-anim-card padding="xl" className="border-amber-300 dark:border-amber-400/35 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Perlu Koreksi Stok Kabel (Defisit) · {deficitAlerts.length} transaksi
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Pemakaian kabel melebihi sisa meter tercatat. Catat roll masuk atau koreksi roll lalu tandai selesai.
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setActiveTab('catalog')}
              className="ui-shadow-1"
            >
              Buka Katalog Roll Kabel
            </Button>
          </div>

          <CardInset padding="none" className="divide-y divide-slate-200/70 dark:divide-slate-600/35 !border-slate-200 dark:!border-slate-600/35 overflow-hidden">
            {deficitAlerts.map((alert) => (
              <div
                key={alert.id}
                className="p-3 bg-slate-50/70 dark:bg-[var(--color-surface-inset)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                    <span>
                      {alert.cable_produk_nama || `Kabel PROD-${alert.cable_produk_id ?? ''}`}
                    </span>
                    <span className="font-mono text-rose-700 dark:text-rose-400 tabular-nums">
                      Defisit -{Number(alert.deficit_meters).toLocaleString('id-ID')} m (Diminta {Number(alert.requested_meters).toLocaleString('id-ID')} m)
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {alert.id_aktivitas}
                    {alert.external_ref ? ` · Ref: ${alert.external_ref}` : ''}
                    {alert.actor_nama ? ` · Teknisi: ${alert.actor_nama}` : ''}
                    {' · '}
                    {formatWibDateTime(alert.occurred_at)} WIB
                  </div>
                </div>
                <Button
                  variant="emerald"
                  size="sm"
                  loading={resolvingTxId === alert.id}
                  onClick={() => handleResolveDeficit(alert.id)}
                  leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  className="self-start sm:self-auto"
                >
                  {resolvingTxId === alert.id ? 'Menyimpan...' : 'Selesaikan'}
                </Button>
              </div>
            ))}
          </CardInset>
        </Card>
      )}

      {/* 4 KPI Summary Cards */}
      <DashboardKpiCards
        totalInflow={totalInflow}
        totalOutflow={totalOutflow}
        totalInMeters={totalInMeters}
        totalOutMeters={totalOutMeters}
        ticketTransactionsCount={ticketTransactionsCount}
        mutationCount={rangeTransactions.length}
        criticalItemsCount={criticalItemsCount}
        periodLabel={resolvedPeriod.label}
      />

      {/* Main Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <TrendAreaChart
          trendData={trendData}
          periodLabel={resolvedPeriod.label}
          granularity={resolvedPeriod.granularity}
          isCapped={isPeriodCapped}
          onViewDetails={() => openReportsActivity('activity')}
        />

        <TopMovingBarChart
          topMovingItems={topMovingItems}
          periodLabel={resolvedPeriod.label}
          onViewReport={() => openReportsActivity('report')}
        />
      </div>

      {/* Secondary Row: Category Volume Breakdown & Quick Action Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <CategoryDonutChart categoryData={categoryData} />

        <Card data-anim-card padding="xl" className="lg:col-span-7 flex flex-col justify-between transition-colors">
          <div>
            <div className="mb-3">
              <CardHeader
                eyebrow="Aktivitas lapangan"
                title="Barang Keluar Terbaru"
                subtitle="Pemakaian barang dan peminjaman alat terkini di lapangan."
                right={
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveTab('checklist')}
                      className="ui-shadow-1"
                    >
                      Buka Bag Check
                    </Button>
                  }
                />
              </div>

              <div className="space-y-2 mt-3">
                {rangeTransactions.filter(t => t.type === 'OUT').length === 0 ? (
                  <EmptyState
                    size="sm"
                    className="ui-inset !border-dashed !border-slate-200 dark:!border-slate-600/40 p-6"
                    description={`Belum ada aktivitas barang keluar pada ${resolvedPeriod.label}.`}
                  />
                ) : (
                  rangeTransactions
                    .filter(t => t.type === 'OUT')
                    .slice(0, 4)
                    .map(tx => (
                      <CardInset
                        key={tx.id_aktivitas}
                        padding="xs"
                        interactive
                        className="flex items-center justify-between text-xs hover:bg-slate-100/70"
                      >
                      <div className="flex items-center gap-3 truncate">
                        <div className="min-w-10 h-10 px-2 rounded-full bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 flex items-center justify-center font-semibold tabular-nums text-xs shrink-0">
                          {tx.quantity}
                          {tx.item_unit === 'meter' ? 'm' : tx.item_unit === 'roll' ? ' rl' : 'x'}
                        </div>
                        <div className="truncate">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {tx.item_name || '-'}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5 font-mono">
                            <span className="text-slate-700 dark:text-slate-300 font-semibold">
                              {tx.reference_number || tx.id_aktivitas}
                            </span>
                            {tx.sub_info && (
                              <>
                                <span>&middot;</span>
                                <span className="text-slate-600 dark:text-slate-300">{tx.sub_info}</span>
                              </>
                            )}
                            <span>&middot;</span>
                            <span className="font-sans text-slate-500 dark:text-slate-400 truncate">
                              {tx.recipient_destination || tx.box_asal || '-'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 ml-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {tx.actor_nama || tx.performed_by || '-'}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {formatWibShortDate(tx.occurred_at || tx.waktu)} WIB
                        </div>
                      </div>
                    </CardInset>
                  ))
              )}
            </div>
          </div>

          <div className="pt-4 mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="text-xs">Data diperbarui otomatis dari katalog dan log aktivitas.</span>
            <Button
              variant="primary"
              size="sm"
              onClick={() => openReportsActivity('activity')}
            >
              Semua Riwayat &rarr;
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
};
