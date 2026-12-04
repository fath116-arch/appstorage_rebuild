/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { animate, stagger } from 'motion';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { stockApi, CableDeficitAlert } from '../services/stockApi';
import { ArrowUpRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DashboardKpiCards } from './dashboard/DashboardKpiCards';
import { TrendAreaChart } from './dashboard/TrendAreaChart';
import { TopMovingBarChart } from './dashboard/TopMovingBarChart';
import { CategoryDonutChart } from './dashboard/CategoryDonutChart';
import {
  formatWibDateTime,
  formatWibShortDate,
  getWibDateKey,
  getWibDaysRange,
  parseDateSafe
} from '../utils/timezone';
import { getErrorMessage } from '../utils/errorUtils';
import { PageSkeleton } from './common/Skeleton';

interface DashboardProps {
  onOpenStockIn: () => void;
  onOpenStockOut: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  onOpenStockOut,
}) => {
  const { user } = useAuth();
  const { products, jenisList, transactions, setActiveTab, openReportsActivity, refreshData, showToast, isLoading } = useInventory();

  const [timeRangeDays, setTimeRangeDays] = useState<30 | 14 | 7>(30);
  const [deficitAlerts, setDeficitAlerts] = useState<CableDeficitAlert[]>([]);
  const [resolvingTxId, setResolvingTxId] = useState<string | null>(null);

  const canResolveDeficit = user?.role === 'admin' || user?.role === 'developer';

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
  }, [loadDeficitAlerts, transactions.length]);

  const handleResolveDeficit = async (txId: string) => {
    setResolvingTxId(txId);
    try {
      const res = await stockApi.resolveCableDeficitAlert(txId);
      showToast(res.message || 'Alert defisit kabel ditandai selesai.', 'success');
      await Promise.all([loadDeficitAlerts(), refreshData()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setResolvingTxId(null);
    }
  };

  const daysRange = useMemo(() => getWibDaysRange(timeRangeDays), [timeRangeDays]);

  const rangeTransactions = useMemo(() => {
    const startMs = new Date(daysRange.startUtcIso).getTime();
    const endMs = new Date(daysRange.endUtcIso).getTime();
    return transactions.filter((tx) => {
      const txMs = parseDateSafe(tx.occurred_at || tx.waktu).getTime();
      return txMs >= startMs && txMs <= endMs;
    });
  }, [transactions, daysRange]);

  // Daily WIB inflow & outflow trends over selected range (unit/roll counts separated from raw meters)
  const trendData = useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const daysMap: Record<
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

    for (const dateKey of daysRange.dayKeys) {
      const [, mm, dd] = dateKey.split('-');
      const monthIdx = Math.max(0, Math.min(11, Number(mm) - 1));
      daysMap[dateKey] = {
        dateLabel: `${dd} ${monthNames[monthIdx]}`,
        fullDate: dateKey,
        inflow: 0,
        outflow: 0,
        inMeters: 0,
        outMeters: 0,
        net: 0
      };
    }

    for (const tx of rangeTransactions) {
      const key = getWibDateKey(tx.occurred_at || tx.waktu);
      const bucket = daysMap[key];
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

    return Object.values(daysMap);
  }, [rangeTransactions, daysRange]);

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

  // Stock volume breakdown by canonical Jenis
  const categoryData = useMemo(() => {
    const colors = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#14b8a6'];
    return jenisList
      .map((jenis, idx) => {
        const prods = products.filter(p => p.jenis_id === jenis.id);
        const totalQuantity = prods.reduce((sum, p) => sum + Number(p.total_stok || 0), 0);
        return {
          name: jenis.nama,
          code: `JNS-${jenis.id}`,
          value: totalQuantity,
          itemCount: prods.length,
          color: colors[idx % colors.length]
        };
      })
      .filter(c => c.value > 0);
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

    const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-anim-card]'));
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
      <div data-anim-card className="glass p-5 sm:p-7 transition-all">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Ringkasan</span>
              <span aria-hidden="true">·</span>
              <span>{timeRangeDays} hari terakhir (WIB)</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight mt-2 font-display">
              Ringkasan Inventaris Lapangan
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Pantau arus barang masuk dan keluar, pemakaian tiket lapangan, serta barang yang paling sering dipakai.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <div className="flex items-center bg-slate-100 dark:bg-slate-900/60 p-1 rounded-full text-xs font-semibold border border-slate-200/70 dark:border-slate-700/50">
              {([7, 14, 30] as const).map(days => (
                <button
                  key={days}
                  onClick={() => setTimeRangeDays(days)}
                  className={`px-3.5 py-1.5 rounded-full transition-all ${
                    timeRangeDays === days
                      ? 'bg-slate-900 text-white dark:bg-emerald-600 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {days} Hari
                </button>
              ))}
            </div>

            <button
              onClick={onOpenStockOut}
              className="pl-3 pr-4.5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-full transition-all flex items-center gap-1.5 shadow-sm active:scale-95 whitespace-nowrap"
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>Keluarkan Barang</span>
            </button>
          </div>
        </div>
      </div>

      {/* Deficit Cable Correction Alert (Admin / Developer Only) */}
      {canResolveDeficit && deficitAlerts.length > 0 && (
        <div data-anim-card className="bg-white dark:bg-slate-900 rounded-[1.75rem] border border-amber-300 dark:border-amber-800/80 p-5 sm:p-6 space-y-4 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Perlu Koreksi Stok Kabel (Defisit) — {deficitAlerts.length} transaksi
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Pemakaian kabel melebihi sisa meter tercatat. Lakukan input roll masuk atau koreksi roll lalu tandai selesai.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              Buka Katalog Roll Kabel
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-[1.25rem] overflow-hidden">
            {deficitAlerts.map((alert) => (
              <div
                key={alert.id}
                className="p-3 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                    <span>
                      {alert.cable_produk_nama || `Kabel PROD-${alert.cable_produk_id ?? ''}`}
                    </span>
                    <span className="font-mono text-rose-600 dark:text-rose-400 tabular-nums">
                      Defisit -{Number(alert.deficit_meters).toLocaleString('id-ID')} m (Diminta {Number(alert.requested_meters).toLocaleString('id-ID')} m)
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    {alert.id_aktivitas}
                    {alert.external_ref ? ` · Ref: ${alert.external_ref}` : ''}
                    {alert.actor_nama ? ` · Teknisi: ${alert.actor_nama}` : ''}
                    {' · '}
                    {formatWibDateTime(alert.occurred_at)} WIB
                  </div>
                </div>
                <button
                  type="button"
                  disabled={resolvingTxId === alert.id}
                  onClick={() => handleResolveDeficit(alert.id)}
                  className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 self-start sm:self-auto shrink-0 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{resolvingTxId === alert.id ? 'Menyimpan...' : 'Selesaikan'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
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
        timeRangeDays={timeRangeDays}
      />

      {/* Main Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <TrendAreaChart
          trendData={trendData}
          timeRangeDays={timeRangeDays}
          onViewDetails={() => openReportsActivity('activity')}
        />

        <TopMovingBarChart
          topMovingItems={topMovingItems}
          timeRangeDays={timeRangeDays}
          onViewReport={() => openReportsActivity('report')}
        />
      </div>

      {/* Secondary Row: Category Volume Breakdown & Quick Action Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <CategoryDonutChart categoryData={categoryData} />

        <div data-anim-card className="lg:col-span-7 glass p-5 sm:p-6 flex flex-col justify-between transition-colors">
          <div>
            <div className="flex items-start justify-between mb-3 gap-3 flex-wrap">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Aktivitas lapangan</div>
                <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white font-display tracking-tight leading-snug mt-0.5">
                  Barang Keluar Terbaru
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Pemakaian data barang dan peminjaman alat terkini di lapangan.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('checklist')}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700/80 rounded-full transition-colors flex items-center gap-1.5 border border-slate-200/50 dark:border-slate-700/50"
                >
                  <span>Cek Tas Lapangan</span>
                </button>
              </div>
            </div>

            <div className="space-y-2 mt-3">
              {rangeTransactions.filter(t => t.type === 'OUT').length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40 rounded-[1.25rem] border border-dashed border-slate-200 dark:border-slate-800">
                  Belum ada aktivitas barang keluar dalam {timeRangeDays} hari terakhir.
                </div>
              ) : (
                rangeTransactions
                  .filter(t => t.type === 'OUT')
                  .slice(0, 4)
                  .map(tx => (
                    <div
                      key={tx.id_aktivitas}
                      className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-[1.25rem] border border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs hover:bg-slate-100/70 dark:hover:bg-slate-900/80 transition-all"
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
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5 font-mono">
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
                        <div className="text-[10px] text-slate-400 font-mono tabular-nums mt-0.5">
                          {formatWibShortDate(tx.occurred_at || tx.waktu)} WIB
                        </div>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>

          <div className="pt-4 mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="text-[11px]">Data diperbarui otomatis dari katalog dan log aktivitas.</span>
            <button
              onClick={() => openReportsActivity('activity')}
              className="px-3.5 py-1.5 rounded-full bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 font-semibold transition-opacity"
            >
              Semua Riwayat &rarr;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
