/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import {
  activityApi,
  CanonicalTransactionView,
  DebugClockResponse,
  DEFAULT_REPORT_APPROVAL_CONFIG,
  ReportApprovalConfig,
  ReportSignerConfig,
  WeeklyReportResponse
} from '../services/activityApi';
import {
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  XCircle,
  Clock,
  SlidersHorizontal,
  Save
} from 'lucide-react';
import { sanitizeFormulaInput } from '../utils/security';
import { isWarehouseManager } from '../utils/permissions';
import { getErrorMessage } from '../utils/errorUtils';
import {
  APP_TIMEZONE,
  formatWibDateTime,
  getWibDateKey,
  getWibWeekRange,
  parseDateSafe
} from '../utils/timezone';
import { PrintReportModal } from './reports/PrintReportModal';
import { Skeleton } from './common/Skeleton';
import { BentoKpiTile, CardHeader, StatusPill } from './common/CardKit';
import { useStaggerIn } from '../hooks/useStaggerIn';

interface WeeklyRow {
  rowKey: string;
  sku: string;
  name: string;
  categoryName: string;
  location: string;
  startStock: number;
  totalIn: number;
  totalOut: number;
  endStock: number;
  reservedStock: number;
  unit: string;
  status: 'AMAN' | 'MENIPIS' | 'HABIS';
  lowThreshold: number;
}

export interface WeeklyReportHandle {
  refresh: () => void;
  exportExcel: () => void;
  exportCsv: () => void;
  openPrint: () => void;
}

interface WeeklyReportProps {
  selectedWeek: 'current' | 'previous' | 'all';
  onMetaChange?: (meta: { periodLabel: string; loadingReport: boolean }) => void;
}

export const WeeklyReport = forwardRef<WeeklyReportHandle, WeeklyReportProps>(({
  selectedWeek,
  onMetaChange
}, ref) => {
  const { user } = useAuth();
  const { products, transactions, globalSearchQuery, setGlobalSearchQuery, showToast } = useInventory();

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [reportData, setReportData] = useState<WeeklyReportResponse | null>(null);
  const [clockInfo, setClockInfo] = useState<DebugClockResponse | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const canSaveApprovalConfig = isWarehouseManager(user?.role);
  const [approvalConfig, setApprovalConfig] = useState<ReportApprovalConfig>(DEFAULT_REPORT_APPROVAL_CONFIG);
  const [isEditingApproval, setIsEditingApproval] = useState(false);
  const [savingApprovalConfig, setSavingApprovalConfig] = useState(false);

  useEffect(() => {
    let active = true;
    activityApi
      .getReportApprovalConfig()
      .then((cfg) => {
        if (active && cfg) setApprovalConfig(cfg);
      })
      .catch(() => {
        // Fallback default config tetap aktif
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSignerChange = (idx: 0 | 1 | 2, patch: Partial<ReportSignerConfig>) => {
    setApprovalConfig((prev) => {
      const nextSigners = [...prev.signers] as [ReportSignerConfig, ReportSignerConfig, ReportSignerConfig];
      nextSigners[idx] = { ...nextSigners[idx], ...patch };
      return { ...prev, signers: nextSigners };
    });
  };

  const handleSaveApprovalConfig = async () => {
    if (!canSaveApprovalConfig) return;
    setSavingApprovalConfig(true);
    try {
      const res = await activityApi.updateReportApprovalConfig(approvalConfig);
      setApprovalConfig(res.config);
      showToast(res.message || 'Konfigurasi Kop & Lembar Pengesahan berhasil disimpan.', 'success');
      setIsEditingApproval(false);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Pengaturan pengesahan belum tersimpan. Coba lagi.'), 'error');
    } finally {
      setSavingApprovalConfig(false);
    }
  };

  const loadReportAndClock = async (weekMode: 'current' | 'previous' | 'all') => {
    setLoadingReport(true);
    try {
      const [rep, clk] = await Promise.all([
        activityApi.getWeeklyReport(weekMode),
        activityApi.getDebugClock()
      ]);
      setReportData(rep);
      setClockInfo(clk);
    } catch {
      // Fallback ke komputasi client jika endpoint sementara gagal
    } finally {
      setLoadingReport(false);
    }
  };

  useEffect(() => {
    let active = true;
    setLoadingReport(true);
    Promise.all([
      activityApi.getWeeklyReport(selectedWeek),
      activityApi.getDebugClock()
    ])
      .then(([rep, clk]) => {
        if (!active) return;
        setReportData(rep);
        setClockInfo(clk);
      })
      .catch(() => {
        // Fallback client-side range tetap aktif
      })
      .finally(() => {
        if (active) setLoadingReport(false);
      });
    return () => {
      active = false;
    };
  }, [selectedWeek, transactions.length, products.length]);

  const fallbackRange = useMemo(() => {
    if (selectedWeek === 'all') {
      return {
        label: 'Seluruh Riwayat Waktu (WIB)',
        startUtcIso: '2020-01-01T00:00:00.000Z',
        endUtcIso: new Date().toISOString()
      };
    }
    return getWibWeekRange(selectedWeek === 'previous' ? -1 : 0);
  }, [selectedWeek]);

  const periodLabel = reportData?.reportPeriod?.label || fallbackRange.label;

  useEffect(() => {
    onMetaChange?.({ periodLabel, loadingReport });
  }, [periodLabel, loadingReport, onMetaChange]);

  const weekTransactions: CanonicalTransactionView[] = useMemo(() => {
    if (reportData?.transactions) return reportData.transactions;
    if (selectedWeek === 'all') return transactions;
    const startMs = new Date(fallbackRange.startUtcIso).getTime();
    const endMs = new Date(fallbackRange.endUtcIso).getTime();
    return transactions.filter((tx) => {
      const ms = parseDateSafe(tx.occurred_at || tx.waktu).getTime();
      return ms >= startMs && ms <= endMs;
    });
  }, [reportData, transactions, selectedWeek, fallbackRange]);

  const itemWeeklyStats: WeeklyRow[] = useMemo(() => {
    const inByProduk = new Map<number, number>();
    const outByProduk = new Map<number, number>();

    for (const tx of weekTransactions) {
      if (tx.type !== 'IN' && tx.type !== 'OUT') continue;
      const details = tx.details || [];
      if (details.length > 0) {
        for (const d of details) {
          if (!d.produk_id) continue;
          const qty = Number(d.jumlah || 1);
          if (tx.type === 'IN') {
            inByProduk.set(d.produk_id, (inByProduk.get(d.produk_id) || 0) + qty);
          } else {
            outByProduk.set(d.produk_id, (outByProduk.get(d.produk_id) || 0) + qty);
          }
        }
      } else if (tx.produk_id) {
        const qty = Number(tx.quantity || 0);
        if (tx.type === 'IN') {
          inByProduk.set(tx.produk_id, (inByProduk.get(tx.produk_id) || 0) + qty);
        } else {
          outByProduk.set(tx.produk_id, (outByProduk.get(tx.produk_id) || 0) + qty);
        }
      }
    }

    const rows: WeeklyRow[] = [];
    for (const p of products) {
      const totalIn = inByProduk.get(p.id) || 0;
      const totalOut = outByProduk.get(p.id) || 0;
      const endStock = Number(p.total_stok || 0);
      const startStock = Math.max(0, endStock - totalIn + totalOut);
      const statusUpper = String(p.status_stok || (endStock === 0 ? 'habis' : 'aman')).toUpperCase();
      const locationText = (p.sebaran_box || []).map(b => `${b.box_kode}:${b.jumlah}`).join(', ') || '-';

      rows.push({
        rowKey: `prod-${p.id}`,
        sku: p.prefix_id || `PROD-${p.id}`,
        name: p.nama,
        categoryName: p.jenis_nama || '-',
        location: locationText,
        startStock,
        totalIn,
        totalOut,
        endStock,
        reservedStock: Number(p.stok_dipesan || 0),
        unit: p.mode_stok === 'roll_meter' ? 'roll' : (p.tipe_stok || 'unit'),
        status: statusUpper === 'HABIS' ? 'HABIS' : statusUpper === 'MENIPIS' ? 'MENIPIS' : 'AMAN',
        lowThreshold: Number(p.threshold?.lowStockThreshold ?? 2)
      });
    }
    return rows;
  }, [products, weekTransactions]);

  const filteredWeeklyStats: WeeklyRow[] = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) return itemWeeklyStats;
    return itemWeeklyStats.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.categoryName.toLowerCase().includes(q) ||
        i.location.toLowerCase().includes(q) ||
        i.status.toLowerCase().includes(q)
    );
  }, [itemWeeklyStats, globalSearchQuery]);

  const totalInflow = reportData?.summary?.totalInQty ?? weekTransactions.filter(t => t.type === 'IN').reduce((s, t) => s + Number(t.quantity || 0), 0);
  const totalOutflow = reportData?.summary?.totalOutQty ?? weekTransactions.filter(t => t.type === 'OUT').reduce((s, t) => s + Number(t.quantity || 0), 0);
  const criticalItems = itemWeeklyStats.filter(i => i.status === 'MENIPIS');
  const outOfStockItems = itemWeeklyStats.filter(i => i.status === 'HABIS');

  const topConsumedItems = useMemo(() => {
    return [...itemWeeklyStats]
      .filter(i => i.totalOut > 0)
      .sort((a, b) => b.totalOut - a.totalOut)
      .slice(0, 5);
  }, [itemWeeklyStats]);

  const handleExportCSV = () => {
    const headers = [
      'SKU / Kode',
      'Nama Produk',
      'Jenis',
      'Stok Awal (Est.)',
      'Masuk (+)',
      'Keluar (-)',
      'Stok Akhir Tersedia',
      'Dipesan',
      'Satuan',
      'Status Stok',
      'Sebaran Box'
    ];

    const sanitizeCsvVal = (val: string | number | undefined) => {
      const sanitized = sanitizeFormulaInput(String(val ?? ''));
      return `"${sanitized.replace(/"/g, '""')}"`;
    };

    const rows = filteredWeeklyStats.map(i => [
      sanitizeCsvVal(i.sku),
      sanitizeCsvVal(i.name),
      sanitizeCsvVal(i.categoryName),
      i.startStock,
      i.totalIn,
      i.totalOut,
      i.endStock,
      i.reservedStock,
      sanitizeCsvVal(i.unit),
      i.status,
      sanitizeCsvVal(i.location)
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Laporan_Stok_Mingguan_${selectedWeek}_${getWibDateKey(new Date())}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('File CSV laporan mingguan berhasil diunduh.', 'success');
  };

  const handleExportExcel = async () => {
    try {
      const { exportWeeklyReportToExcel } = await import('../utils/excelExporter');
      exportWeeklyReportToExcel(
        weekTransactions,
        `Laporan_Mutasi_Stok_${selectedWeek}_${getWibDateKey(new Date())}.xlsx`
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Ekspor Excel belum bisa dimuat. Coba lagi.'), 'error');
    }
  };

  useImperativeHandle(ref, () => ({
    refresh: () => void loadReportAndClock(selectedWeek),
    exportExcel: () => { void handleExportExcel(); },
    exportCsv: handleExportCSV,
    openPrint: () => setIsPrintModalOpen(true),
  }));

  const browserTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
    } catch {
      return 'unknown';
    }
  }, []);

  const rootRef = useRef<HTMLDivElement>(null);
  useStaggerIn(rootRef, '[data-anim-card]', [selectedWeek, loadingReport]);

  if (loadingReport) {
    return (
      <div className="space-y-5" role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Memuat laporan mingguan...</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="glass p-5 flex flex-col justify-between gap-4">
              <Skeleton className="h-3 w-24 !rounded-full" />
              <div className="ui-inset p-3.5 flex items-center gap-3">
                <Skeleton className="w-10 h-10 !rounded-full shrink-0" />
                <Skeleton className="h-7 w-20 ui-skeleton-nested" />
              </div>
              <Skeleton className="h-2.5 w-32 !rounded-full" />
            </div>
          ))}
        </div>
        <div className="glass p-5 sm:p-6 space-y-3">
          <Skeleton className="h-5 w-48 !rounded-full" />
          <Skeleton className="h-48 w-full ui-skeleton-nested" />
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="space-y-5">
      {/* 4 Bento KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <BentoKpiTile
          label="Barang Keluar (Periode)"
          value={totalOutflow}
          prefix="-"
          iconTone="dark"
          icon={<TrendingDown className="w-4 h-4" />}
          caption={`${reportData?.summary?.totalOutTxCount ?? weekTransactions.filter(t => t.type === 'OUT').length} transaksi keluar`}
        />

        <BentoKpiTile
          label="Barang Masuk (Periode)"
          value={totalInflow}
          prefix="+"
          valueClass="text-emerald-600 dark:text-emerald-400"
          iconTone="emerald"
          icon={<TrendingUp className="w-4 h-4" />}
          caption={`${reportData?.summary?.totalInTxCount ?? weekTransactions.filter(t => t.type === 'IN').length} transaksi masuk`}
        />

        <BentoKpiTile
          label="Produk Stok Menipis"
          value={criticalItems.length}
          valueClass="text-amber-600 dark:text-amber-400"
          iconTone="amber"
          icon={<AlertTriangle className="w-4 h-4" />}
          badge={criticalItems.length > 0 ? <StatusPill tone="amber">Restock</StatusPill> : undefined}
          caption="Perlu pengajuan restock"
        />

        <BentoKpiTile
          label="Produk Kosong / Habis"
          value={outOfStockItems.length}
          valueClass="text-rose-600 dark:text-rose-400"
          iconTone="rose"
          icon={<XCircle className="w-4 h-4" />}
          badge={outOfStockItems.length > 0 ? <StatusPill tone="rose">Mendesak</StatusPill> : undefined}
          caption="Prioritas restock mendesak"
        />
      </div>

      {/* Server Clock Verification Panel (UTC vs WIB vs Browser) */}
      <div data-anim-card className="glass p-5 sm:p-6 space-y-4 text-xs">
        <CardHeader
          eyebrow="Sinkronisasi Zona Waktu"
          title={
            <span className="inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Verifikasi Jam Server &amp; Zona Waktu Laporan ({APP_TIMEZONE})</span>
            </span>
          }
          right={
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              TZ Env Server: {clockInfo?.processTzEnv || '-'}
            </span>
          }
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-[11px]">
          <div className="ui-inset p-3.5">
            <div className="text-slate-500 dark:text-slate-400 font-sans">Waktu Server (UTC Penyimpanan):</div>
            <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
              {clockInfo?.serverUtcIso || new Date().toISOString()}
            </div>
          </div>
          <div className="ui-inset p-3.5">
            <div className="text-slate-500 dark:text-slate-400 font-sans">Waktu Server (WIB Tampilan):</div>
            <div className="font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
              {clockInfo?.serverWibFormatted || formatWibDateTime(new Date())}
            </div>
          </div>
          <div className="ui-inset p-3.5">
            <div className="text-slate-500 dark:text-slate-400 font-sans">Browser Lokal ({browserTz}) -&gt; WIB:</div>
            <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
              {formatWibDateTime(new Date())}
            </div>
          </div>
        </div>
      </div>

      {/* Top Consumed Items Panel */}
      {topConsumedItems.length > 0 && (
        <div data-anim-card className="glass p-5 sm:p-6 space-y-4">
          <CardHeader
            eyebrow="Permintaan Tertinggi"
            title={`5 Produk Paling Banyak Keluar (${periodLabel})`}
            subtitle="Peringkat produk dengan volume keluar tertinggi oleh teknisi."
            right={<span className="text-xs text-slate-500 dark:text-slate-400 font-mono">High Demand</span>}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {topConsumedItems.map((top, idx) => (
              <div
                key={top.rowKey}
                className="ui-inset p-3.5 text-xs flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                    <span className="font-mono text-[11px] font-bold">#0{idx + 1}</span>
                    <span className="text-[10px] uppercase font-mono">{top.categoryName.split(' ')[0]}</span>
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate" title={top.name}>
                    {top.name}
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline justify-between pt-2 border-t border-slate-200/60 dark:border-slate-600/50">
                    <span className="text-slate-500 dark:text-slate-400 text-[11px]">Keluar:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {top.totalOut} {top.unit}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 text-right font-mono tabular-nums">
                    Sisa: {top.endStock} {top.unit}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Comprehensive Movement Table */}
      <div data-anim-card className="glass overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-700">
          <CardHeader
            eyebrow="Rekapitulasi Pergerakan"
            title="Matriks Pergerakan Stok Produk Mingguan"
            subtitle="Komparasi estimasi stok awal vs mutasi masuk/keluar vs stok fisik tersedia akhir."
            right={
              <div className="flex items-center gap-2 flex-wrap">
                {globalSearchQuery.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setGlobalSearchQuery('')}
                    className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                  >
                    Reset filter &ldquo;{globalSearchQuery}&rdquo;
                  </button>
                )}
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {globalSearchQuery.trim() !== ''
                    ? `${filteredWeeklyStats.length} dari ${itemWeeklyStats.length} produk`
                    : `Total ${itemWeeklyStats.length} produk aktif`}
                </span>
              </div>
            }
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#252e3c] border-b border-slate-200 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 font-medium">
              <tr>
                <th className="py-3 px-4">SKU / Kode</th>
                <th className="py-3 px-4">Produk</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4 text-right">Stok Awal</th>
                <th className="py-3 px-4 text-right text-emerald-700 dark:text-emerald-400">Masuk (+)</th>
                <th className="py-3 px-4 text-right text-slate-900 dark:text-slate-100">Keluar (-)</th>
                <th className="py-3 px-4 text-right font-bold">Stok Akhir</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Rekomendasi Restock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
              {filteredWeeklyStats.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    {globalSearchQuery.trim() !== ''
                      ? `Tidak ada produk yang cocok dengan pencarian "${globalSearchQuery}". Ubah kata kunci atau reset filter.`
                      : 'Belum ada produk aktif pada katalog. Tambahkan produk di menu Catalog.'}
                  </td>
                </tr>
              ) : (
                filteredWeeklyStats.map((item) => {
                  const isOutOfStock = item.status === 'HABIS';
                  const isLowStock = item.status === 'MENIPIS';
                  const suggestedOrder = isOutOfStock || isLowStock ? Math.max(item.lowThreshold * 2 - item.endStock, 5) : 0;

                  return (
                    <tr key={item.rowKey} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {item.sku}
                      </td>
                      <td className="py-3 px-4 max-w-xs font-medium text-slate-900 dark:text-slate-100">
                        <div className="truncate" title={item.name}>{item.name}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-normal truncate">
                          Box: {item.location}
                          {item.reservedStock > 0 ? ` · Dipesan: ${item.reservedStock}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {item.categoryName}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {item.startStock}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                        {item.totalIn > 0 ? `+${item.totalIn}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                        {item.totalOut > 0 ? `-${item.totalOut}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                        <span
                          className={
                            isOutOfStock
                              ? 'text-red-600 dark:text-red-400'
                              : isLowStock
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }
                        >
                          {item.endStock}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal ml-1">
                          {item.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            isOutOfStock
                              ? 'text-red-700 dark:text-red-400'
                              : isLowStock
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-mono tabular-nums">
                        {suggestedOrder > 0 ? (
                          <span className="text-amber-800 dark:text-amber-300 font-semibold text-[11px]">
                            Pesan +{suggestedOrder} {item.unit}
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400 text-[11px]">Tercukupi</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Printable & On-Screen Formal Approval Block */}
        <div className="p-5 sm:p-6 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/70 dark:bg-[#252e3c]/70 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-700/60 text-xs text-slate-500 dark:text-slate-400">
            <div className="font-mono space-y-0.5">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                Lembar Pengesahan Audit Inventaris IT · {approvalConfig.companyName}
              </div>
              <div className="text-[11px]">
                Waktu Laporan: {formatWibDateTime(new Date())}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsEditingApproval((v) => !v)}
              className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-600/70 bg-white dark:bg-[#2c3648] hover:bg-slate-100 dark:hover:bg-[#354053] text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1.5 self-start sm:self-center shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isEditingApproval ? 'Tutup Pengaturan Pengesahan' : 'Sesuaikan Kop & Penandatangan'}</span>
            </button>
          </div>

          {isEditingApproval && (
            <div className="ui-inset p-4 space-y-4 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white">
                    Kustomisasi Kop Surat &amp; Penandatangan (Aktif di Pratinjau &amp; Cetak Resmi)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Perubahan langsung terlihat pada pratinjau dan dokumen cetak. {canSaveApprovalConfig ? 'Klik Simpan Permanen agar tersimpan untuk seluruh sesi.' : 'Anda dapat menyesuaikan sementara sebelum mencetak laporan.'}
                  </p>
                </div>
                {canSaveApprovalConfig && (
                  <button
                    type="button"
                    disabled={savingApprovalConfig}
                    onClick={handleSaveApprovalConfig}
                    className="px-3.5 py-2 rounded-full bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white ui-shadow-1 font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingApprovalConfig ? 'Menyimpan...' : 'Simpan Permanen'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Perusahaan (Kop Surat)
                  </label>
                  <input
                    type="text"
                    value={approvalConfig.companyName}
                    onChange={(e) => setApprovalConfig((prev) => ({ ...prev, companyName: e.target.value }))}
                    className="w-full px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/70 rounded-full text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Divisi / Unit Operasional
                  </label>
                  <input
                    type="text"
                    value={approvalConfig.divisionName}
                    onChange={(e) => setApprovalConfig((prev) => ({ ...prev, divisionName: e.target.value }))}
                    className="w-full px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/70 rounded-full text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Alamat &amp; Kontak Kop
                  </label>
                  <input
                    type="text"
                    value={approvalConfig.companyAddress}
                    onChange={(e) => setApprovalConfig((prev) => ({ ...prev, companyAddress: e.target.value }))}
                    className="w-full px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/70 rounded-full text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-600/50">
                {approvalConfig.signers.map((signer, idx) => {
                  const slotIdx = idx as 0 | 1 | 2;
                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-[0.5rem] border border-slate-200 dark:border-slate-600/50 bg-white dark:bg-[#2c3648] space-y-2"
                    >
                      <div className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Penandatangan {idx + 1}
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                          Label Peran
                        </label>
                        <input
                          type="text"
                          value={signer.roleLabel}
                          onChange={(e) => handleSignerChange(slotIdx, { roleLabel: e.target.value })}
                          className="w-full px-4 py-1.5 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/70 rounded-full text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                          Nama Penandatangan
                        </label>
                        <input
                          type="text"
                          value={signer.name}
                          disabled={signer.useCurrentUser}
                          onChange={(e) => handleSignerChange(slotIdx, { name: e.target.value })}
                          placeholder={signer.useCurrentUser ? (user?.name || 'Mengikuti akun login') : 'Nama lengkap...'}
                          className="w-full px-4 py-1.5 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/70 rounded-full text-slate-900 dark:text-slate-100 disabled:opacity-60"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                          Jabatan
                        </label>
                        <input
                          type="text"
                          value={signer.title}
                          onChange={(e) => handleSignerChange(slotIdx, { title: e.target.value })}
                          className="w-full px-4 py-1.5 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/70 rounded-full text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={signer.useCurrentUser}
                          onChange={(e) => handleSignerChange(slotIdx, { useCurrentUser: e.target.checked })}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>Gunakan nama akun login ({user?.name || 'User'})</span>
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-xs text-slate-700 dark:text-slate-300">
            {approvalConfig.signers.map((signer, idx) => {
              const resolvedName = signer.useCurrentUser
                ? (user?.name || signer.name)
                : signer.name;
              return (
                <div
                  key={idx}
                  className="ui-inset p-4"
                >
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    {idx + 1}. {signer.roleLabel}:
                  </p>
                  <div className="h-16 flex items-center justify-center">
                    <span className="text-slate-500 dark:text-slate-400 font-mono text-[11px] font-bold tracking-widest">
                      ( Tanda Tangan )
                    </span>
                  </div>
                  <p className="font-bold text-slate-900 dark:text-slate-100 underline">{resolvedName}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{signer.title}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Formal A4 Print Report Modal */}
      <PrintReportModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        periodLabel={periodLabel}
        approvalConfig={approvalConfig}
        itemsData={filteredWeeklyStats.map(i => ({
          sku: i.sku,
          name: i.name,
          categoryName: i.categoryName,
          location: i.location,
          startStock: i.startStock,
          totalIn: i.totalIn,
          totalOut: i.totalOut,
          endStock: i.endStock,
          unit: i.unit,
          status: i.status
        }))}
        totalInflow={totalInflow}
        totalOutflow={totalOutflow}
        criticalCount={criticalItems.length}
        outOfStockCount={outOfStockItems.length}
      />
    </div>
  );
});

WeeklyReport.displayName = 'WeeklyReport';
