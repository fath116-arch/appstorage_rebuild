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
  parseDateSafe
} from '../utils/timezone';
import {
  getPeriodFilenameSlug,
  getPeriodReportLabels,
  type DashboardPeriodSelection,
  type ResolvedDashboardPeriod
} from './dashboard/DashboardPeriodFilter';
import { PrintReportModal } from './reports/PrintReportModal';
import { Skeleton } from './common/Skeleton';
import { BentoKpiTile, CardHeader, StatusPill } from './common/CardKit';
import { AlertBanner } from './common/AlertBanner';
import { Button } from './common/Button';
import { Card, CardInset } from './common/Card';
import { Checkbox } from './common/Checkbox';
import { EmptyState } from './common/EmptyState';
import { Input } from './common/FormControls';
import { Table, THead, TBody, Tr, Th, Td } from './common/Table';
import {
  CatalogDisplayToolbar,
  CatalogPaginationFooter,
  paginateBatch,
  useCatalogDisplayState
} from './catalog/CatalogDisplayControls';
import { useStaggerIn } from '../hooks/useStaggerIn';
import { MobileStaggeredGrid } from './common/MobileStaggeredGrid';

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
  periodSelection: DashboardPeriodSelection;
  resolvedPeriod: ResolvedDashboardPeriod;
  onMetaChange?: (meta: { periodLabel: string; loadingReport: boolean }) => void;
}

export const WeeklyReport = forwardRef<WeeklyReportHandle, WeeklyReportProps>(({
  periodSelection,
  resolvedPeriod,
  onMetaChange
}, ref) => {
  const { user } = useAuth();
  const { products, transactions, globalSearchQuery, setGlobalSearchQuery, showToast, syncRevision } = useInventory();

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [reportData, setReportData] = useState<WeeklyReportResponse | null>(null);
  const [clockInfo, setClockInfo] = useState<DebugClockResponse | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const reportDisplay = useCatalogDisplayState('reports_weekly', 25);
  const periodLabels = getPeriodReportLabels(periodSelection.mode);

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

  const loadReportAndClock = async (period: ResolvedDashboardPeriod) => {
    setLoadingReport(true);
    try {
      const requestArg = period.isAllTime
        ? { week: 'all' as const }
        : {
            dateFrom: period.startUtcIso,
            dateTo: period.endUtcIso,
            label: period.label
          };
      const [rep, clk] = await Promise.all([
        activityApi.getWeeklyReport(requestArg),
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
    const requestArg = resolvedPeriod.isAllTime
      ? { week: 'all' as const }
      : {
          dateFrom: resolvedPeriod.startUtcIso,
          dateTo: resolvedPeriod.endUtcIso,
          label: resolvedPeriod.label
        };
    Promise.all([
      activityApi.getWeeklyReport(requestArg),
      activityApi.getDebugClock()
    ])
      .then(([rep, clk]) => {
        if (!active) return;
        setReportData(rep);
        setClockInfo(clk);
      })
      .catch(() => {
        // Fallback client-side range tetap aktif
        if (active) setReportData(null);
      })
      .finally(() => {
        if (active) setLoadingReport(false);
      });
    return () => {
      active = false;
      onMetaChange?.({ periodLabel: resolvedPeriod.label, loadingReport: false });
    };
  }, [
    resolvedPeriod.isAllTime,
    resolvedPeriod.startUtcIso,
    resolvedPeriod.endUtcIso,
    resolvedPeriod.label,
    transactions.length,
    products.length,
    syncRevision,
    onMetaChange
  ]);

  const periodLabel = resolvedPeriod.label || reportData?.reportPeriod?.label || '';
  const isReportCapped = Boolean(reportData?.reportPeriod?.isCapped);

  useEffect(() => {
    onMetaChange?.({ periodLabel, loadingReport });
  }, [periodLabel, loadingReport, onMetaChange]);

  const weekTransactions: CanonicalTransactionView[] = useMemo(() => {
    if (reportData?.transactions) return reportData.transactions;
    if (resolvedPeriod.isAllTime) return transactions;
    const startMs = new Date(resolvedPeriod.startUtcIso).getTime();
    const endMs = new Date(resolvedPeriod.endUtcIso).getTime();
    return transactions.filter((tx) => {
      const ms = parseDateSafe(tx.occurred_at || tx.waktu).getTime();
      return ms >= startMs && ms <= endMs;
    });
  }, [reportData, transactions, resolvedPeriod]);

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

  const weeklyPagination = useMemo(
    () => paginateBatch(filteredWeeklyStats, reportDisplay.page, reportDisplay.batchSize),
    [filteredWeeklyStats, reportDisplay.page, reportDisplay.batchSize]
  );

  useEffect(() => {
    reportDisplay.resetPage();
  }, [globalSearchQuery, resolvedPeriod.mode, resolvedPeriod.startUtcIso, reportDisplay.resetPage]);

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
    const periodSlug = getPeriodFilenameSlug(periodSelection);
    link.setAttribute('download', `Laporan_Stok_${periodSlug}_${getWibDateKey(new Date())}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('File CSV laporan stok berhasil diunduh.', 'success');
  };

  const handleExportExcel = async () => {
    try {
      const { exportWeeklyReportToExcel } = await import('../utils/multiFormatExporter');
      const periodSlug = getPeriodFilenameSlug(periodSelection);
      exportWeeklyReportToExcel(
        weekTransactions,
        `Laporan_Mutasi_Stok_${periodSlug}_${getWibDateKey(new Date())}.xlsx`,
        {
          title: periodLabels.excelTitle,
          periodLabel
        }
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Ekspor Excel belum bisa dimuat. Coba lagi.'), 'error');
    }
  };

  useImperativeHandle(ref, () => ({
    refresh: () => void loadReportAndClock(resolvedPeriod),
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
  const periodAnimKey = `${resolvedPeriod.mode}:${resolvedPeriod.startUtcIso}`;
  useStaggerIn(rootRef, '[data-anim-card]', [periodAnimKey, loadingReport]);

  if (loadingReport) {
    return (
      <div className="space-y-5" role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Memuat laporan periode...</span>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="glass shadow-soft p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4">
              <Skeleton className="h-3 w-20 sm:w-24 !rounded-full" />
              <div className="ui-inset p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
                <Skeleton className="w-8 h-8 sm:w-10 sm:h-10 !rounded-full shrink-0" />
                <Skeleton className="h-6 sm:h-7 w-16 sm:w-20 ui-skeleton-nested" />
              </div>
              <Skeleton className="h-2.5 w-24 sm:w-32 !rounded-full" />
            </div>
          ))}
        </div>
        <div className="glass shadow-soft p-5 sm:p-6 space-y-3">
          <Skeleton className="h-5 w-48 !rounded-full" />
          <Skeleton className="h-48 w-full ui-skeleton-nested" />
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="space-y-5">
      {isReportCapped && (
        <AlertBanner variant="warning" role="status">
          Laporan menampilkan 1.000 transaksi terbaru pada periode <strong>{periodLabel}</strong>. Persempit filter ke Bulanan atau Mingguan agar seluruh transaksi tercakup.
        </AlertBanner>
      )}

      {/* 4 Bento KPI Cards */}
      <MobileStaggeredGrid
        breakpoint="sm"
        desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <BentoKpiTile
          soft
          label="Barang Keluar (Periode)"
          value={totalOutflow}
          prefix="-"
          valueClass="text-outflow"
          iconTone="inverse"
          icon={<TrendingDown className="w-4 h-4" />}
          caption={`${reportData?.summary?.totalOutTxCount ?? weekTransactions.filter(t => t.type === 'OUT').length} transaksi keluar`}
        />

        <BentoKpiTile
          soft
          label="Barang Masuk (Periode)"
          value={totalInflow}
          prefix="+"
          valueClass="text-inflow"
          iconTone="success"
          icon={<TrendingUp className="w-4 h-4" />}
          caption={`${reportData?.summary?.totalInTxCount ?? weekTransactions.filter(t => t.type === 'IN').length} transaksi masuk`}
        />

        <BentoKpiTile
          soft
          label="Produk Stok Menipis"
          value={criticalItems.length}
          valueClass="text-warning"
          iconTone="warning"
          icon={<AlertTriangle className="w-4 h-4" />}
          badge={criticalItems.length > 0 ? <StatusPill tone="warning">Restock</StatusPill> : undefined}
          caption="Perlu pengajuan restock"
        />

        <BentoKpiTile
          soft
          label="Produk Kosong / Habis"
          value={outOfStockItems.length}
          valueClass="text-danger"
          iconTone="danger"
          icon={<XCircle className="w-4 h-4" />}
          badge={outOfStockItems.length > 0 ? <StatusPill tone="danger">Mendesak</StatusPill> : undefined}
          caption="Prioritas restock mendesak"
        />
      </MobileStaggeredGrid>

      {/* Server Clock Verification Panel (UTC vs WIB vs Browser) */}
      <Card data-anim-card padding="xl" className="space-y-4 text-xs shadow-soft">
        <CardHeader
          eyebrow="Sinkronisasi Zona Waktu"
          title={
            <span className="inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-fg-muted" />
              <span>Verifikasi Jam Server &amp; Zona Waktu Laporan ({APP_TIMEZONE})</span>
            </span>
          }
          right={
            <span className="font-mono text-xs text-fg-muted tabular-nums">
              TZ Env Server: {clockInfo?.processTzEnv || '-'}
            </span>
          }
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs">
          <CardInset padding="sm">
            <div className="text-fg-muted font-sans">Waktu Server (UTC Penyimpanan):</div>
            <div className="font-semibold text-fg mt-0.5 tabular-nums">
              {clockInfo?.serverUtcIso || new Date().toISOString()}
            </div>
          </CardInset>
          <CardInset padding="sm">
            <div className="text-fg-muted font-sans">Waktu Server (WIB Tampilan):</div>
            <div className="font-semibold text-fg mt-0.5 tabular-nums">
              {clockInfo?.serverWibFormatted || formatWibDateTime(new Date())}
            </div>
          </CardInset>
          <CardInset padding="sm">
            <div className="text-fg-muted font-sans">Browser Lokal ({browserTz}) -&gt; WIB:</div>
            <div className="font-semibold text-fg mt-0.5 tabular-nums">
              {formatWibDateTime(new Date())}
            </div>
          </CardInset>
        </div>
      </Card>

      {/* Top Consumed Items Panel */}
      {topConsumedItems.length > 0 && (
        <Card data-anim-card padding="xl" className="space-y-4 shadow-soft">
          <CardHeader
            eyebrow="Permintaan Tertinggi"
            title={`5 Produk Paling Banyak Keluar (${periodLabel})`}
            subtitle="Peringkat produk dengan volume keluar tertinggi oleh teknisi."
            right={<span className="text-xs text-fg-muted font-mono">High Demand</span>}
          />

          <MobileStaggeredGrid
            breakpoint="sm"
            desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
          >
            {topConsumedItems.map((top, idx) => (
              <CardInset
                key={top.rowKey}
                padding="sm"
                className="text-xs flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 text-fg-muted mb-1">
                    <span className="font-mono text-xs font-semibold">#0{idx + 1}</span>
                    <span className="text-xs font-mono truncate">{top.categoryName.split(' ')[0]}</span>
                  </div>
                  <div className="font-semibold text-fg line-clamp-2 sm:truncate" title={top.name}>
                    {top.name}
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline justify-between gap-1 pt-2 border-t border-line-subtle">
                    <span className="text-fg-muted text-xs">Keluar:</span>
                    <span className="font-mono font-semibold text-outflow tabular-nums">
                      {top.totalOut} {top.unit}
                    </span>
                  </div>
                  <div className="text-xs text-fg-muted mt-0.5 text-right font-mono tabular-nums">
                    Sisa: {top.endStock} {top.unit}
                  </div>
                </div>
              </CardInset>
            ))}
          </MobileStaggeredGrid>
        </Card>
      )}

      {/* Comprehensive Movement Table */}
      <Card data-anim-card padding="none" className="overflow-hidden shadow-soft">
        <div className="p-5 sm:p-6 border-b border-line">
          <CardHeader
            eyebrow="Rekapitulasi Pergerakan"
            title={periodLabels.matrixTitle}
            subtitle="Komparasi estimasi stok awal vs mutasi masuk/keluar vs stok fisik tersedia akhir."
            right={
              <div className="flex items-center gap-2 flex-wrap">
                {globalSearchQuery.trim() !== '' && (
                  <Button
                    variant="link"
                    size="xs"
                    onClick={() => setGlobalSearchQuery('')}
                    className="no-print"
                  >
                    Reset filter &ldquo;{globalSearchQuery}&rdquo;
                  </Button>
                )}
                <span className="text-xs font-mono text-fg-muted tabular-nums">
                  {globalSearchQuery.trim() !== ''
                    ? `${filteredWeeklyStats.length} dari ${itemWeeklyStats.length} produk`
                    : `Total ${itemWeeklyStats.length} produk aktif`}
                </span>
              </div>
            }
          />
        </div>

        <div className="px-5 sm:px-6 py-2.5 border-b border-line-subtle bg-inset/40 no-print">
          <CatalogDisplayToolbar
            compact
            batchSize={reportDisplay.batchSize}
            onChangeBatchSize={reportDisplay.setBatchSize}
            totalItems={weeklyPagination.totalItems}
            startIndex={weeklyPagination.startIndex}
            endIndex={weeklyPagination.endIndex}
            itemLabel="produk"
          />
        </div>

        <Table scrollClassName="print:overflow-visible">
          <THead>
            <Tr hoverable={false}>
              <Th>SKU / Kode</Th>
              <Th>Produk</Th>
              <Th>Jenis</Th>
              <Th align="right">Stok Awal</Th>
              <Th align="right" className="text-success">Masuk (+)</Th>
              <Th align="right" className="text-fg">Keluar (-)</Th>
              <Th align="right" className="font-semibold">Stok Akhir</Th>
              <Th align="center">Status</Th>
              <Th align="right">Rekomendasi Restock</Th>
            </Tr>
          </THead>
          <TBody>
            {filteredWeeklyStats.length === 0 ? (
              <Tr hoverable={false}>
                <Td colSpan={9} className="!p-0">
                  <EmptyState
                    size="lg"
                    className="py-10"
                    description={
                      globalSearchQuery.trim() !== ''
                        ? `Tidak ada produk yang cocok dengan pencarian "${globalSearchQuery}". Ubah kata kunci atau reset filter.`
                        : 'Belum ada produk aktif pada katalog. Tambahkan produk di menu Catalog.'
                    }
                  />
                </Td>
              </Tr>
            ) : (
              weeklyPagination.pagedItems.map((item) => {
                const isOutOfStock = item.status === 'HABIS';
                const isLowStock = item.status === 'MENIPIS';
                const suggestedOrder = isOutOfStock || isLowStock ? Math.max(item.lowThreshold * 2 - item.endStock, 5) : 0;

                return (
                  <Tr key={item.rowKey}>
                    <Td mono nowrap className="font-medium text-fg-sub">
                      {item.sku}
                    </Td>
                    <Td className="max-w-xs font-medium text-fg">
                      <div className="truncate" title={item.name}>{item.name}</div>
                      <div className="text-xs text-fg-muted font-normal truncate">
                        Box: {item.location}
                        {item.reservedStock > 0 ? ` · Dipesan: ${item.reservedStock}` : ''}
                      </div>
                    </Td>
                    <Td nowrap className="text-fg-sub">
                      {item.categoryName}
                    </Td>
                    <Td align="right" mono className="text-fg-sub">
                      {item.startStock}
                    </Td>
                    <Td align="right" mono className="text-inflow font-medium">
                      {item.totalIn > 0 ? `+${item.totalIn}` : '-'}
                    </Td>
                    <Td align="right" mono className="text-outflow font-medium">
                      {item.totalOut > 0 ? `-${item.totalOut}` : '-'}
                    </Td>
                    <Td align="right" mono className="font-semibold">
                      <span
                        className={
                          isOutOfStock
                            ? 'text-danger'
                            : isLowStock
                            ? 'text-warning'
                            : 'text-fg'
                        }
                      >
                        {item.endStock}
                      </span>
                      <span className="text-xs text-fg-muted font-sans font-normal ml-1">
                        {item.unit}
                      </span>
                    </Td>
                    <Td align="center" nowrap>
                      <span
                        className={`text-xs font-semibold ${
                          isOutOfStock
                            ? 'text-danger'
                            : isLowStock
                            ? 'text-warning'
                            : 'text-success'
                        }`}
                      >
                        {item.status}
                      </span>
                    </Td>
                    <Td align="right" mono nowrap>
                      {suggestedOrder > 0 ? (
                        <span className="text-warning font-semibold text-xs">
                          Pesan +{suggestedOrder} {item.unit}
                        </span>
                      ) : (
                        <span className="text-fg-muted text-xs">Tercukupi</span>
                      )}
                    </Td>
                  </Tr>
                );
              })
            )}
          </TBody>
        </Table>

        {weeklyPagination.totalItems > 0 && (
          <div className="px-5 sm:px-6 pb-3.5 no-print">
            <CatalogPaginationFooter
              compact
              currentPage={weeklyPagination.currentPage}
              totalPages={weeklyPagination.totalPages}
              totalItems={weeklyPagination.totalItems}
              startIndex={weeklyPagination.startIndex}
              endIndex={weeklyPagination.endIndex}
              onPageChange={reportDisplay.setPage}
              itemLabel="produk"
            />
          </div>
        )}

        {/* Printable & On-Screen Formal Approval Block */}
        <div className="p-5 sm:p-6 border-t border-line bg-inset/70 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-line text-xs text-fg-muted">
            <div className="font-mono space-y-0.5">
              <div className="font-semibold text-fg-label">
                Lembar Pengesahan Audit Inventaris IT · {approvalConfig.companyName}
              </div>
              <div className="text-xs">
                Waktu Laporan: {formatWibDateTime(new Date())}
              </div>
            </div>

            <Button
              variant="outline"
              size="md"
              leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
              onClick={() => setIsEditingApproval((v) => !v)}
              className="self-start sm:self-center no-print"
            >
              <span>{isEditingApproval ? 'Tutup Pengaturan Pengesahan' : 'Sesuaikan Kop & Penandatangan'}</span>
            </Button>
          </div>

          {isEditingApproval && (
            <CardInset padding="md" className="space-y-4 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-fg">
                    Kustomisasi Kop Surat &amp; Penandatangan (Aktif di Pratinjau &amp; Cetak Resmi)
                  </h3>
                  <p className="text-xs text-fg-muted">
                    Perubahan langsung terlihat pada pratinjau dan dokumen cetak. {canSaveApprovalConfig ? 'Klik Simpan Permanen agar tersimpan untuk seluruh sesi.' : 'Anda dapat menyesuaikan sementara sebelum mencetak laporan.'}
                  </p>
                </div>
                {canSaveApprovalConfig && (
                  <Button
                    variant="primary"
                    size="md"
                    loading={savingApprovalConfig}
                    leftIcon={<Save className="w-3.5 h-3.5" />}
                    onClick={handleSaveApprovalConfig}
                    className="no-print"
                  >
                    <span>{savingApprovalConfig ? 'Menyimpan...' : 'Simpan Permanen'}</span>
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Nama Perusahaan (Kop Surat)
                  </label>
                  <Input
                    size="sm"
                    type="text"
                    value={approvalConfig.companyName}
                    onChange={(e) => setApprovalConfig((prev) => ({ ...prev, companyName: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Divisi / Unit Operasional
                  </label>
                  <Input
                    size="sm"
                    type="text"
                    value={approvalConfig.divisionName}
                    onChange={(e) => setApprovalConfig((prev) => ({ ...prev, divisionName: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Alamat &amp; Kontak Kop
                  </label>
                  <Input
                    size="sm"
                    type="text"
                    value={approvalConfig.companyAddress}
                    onChange={(e) => setApprovalConfig((prev) => ({ ...prev, companyAddress: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-line-subtle">
                {approvalConfig.signers.map((signer, idx) => {
                  const slotIdx = idx as 0 | 1 | 2;
                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-[0.5rem] border border-line bg-control space-y-2"
                    >
                      <div className="font-mono text-xs font-semibold text-fg-sub">
                        Penandatangan {idx + 1}
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-fg-muted mb-0.5">
                          Label Peran
                        </label>
                        <Input
                          size="sm"
                          type="text"
                          value={signer.roleLabel}
                          onChange={(e) => handleSignerChange(slotIdx, { roleLabel: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-fg-muted mb-0.5">
                          Nama Penandatangan
                        </label>
                        <Input
                          size="sm"
                          type="text"
                          value={signer.name}
                          disabled={signer.useCurrentUser}
                          onChange={(e) => handleSignerChange(slotIdx, { name: e.target.value })}
                          placeholder={signer.useCurrentUser ? (user?.name || 'Mengikuti akun login') : 'Nama lengkap...'}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-fg-muted mb-0.5">
                          Jabatan
                        </label>
                        <Input
                          size="sm"
                          type="text"
                          value={signer.title}
                          onChange={(e) => handleSignerChange(slotIdx, { title: e.target.value })}
                        />
                      </div>
                      <Checkbox
                        size="sm"
                        checked={signer.useCurrentUser}
                        onChange={(e) => handleSignerChange(slotIdx, { useCurrentUser: e.target.checked })}
                        label={`Gunakan nama akun login (${user?.name || 'User'})`}
                        labelClassName="text-xs text-fg-label"
                        wrapperClassName="pt-1"
                      />
                    </div>
                  );
                })}
              </div>
            </CardInset>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-xs text-fg-sub">
            {approvalConfig.signers.map((signer, idx) => {
              const resolvedName = signer.useCurrentUser
                ? (user?.name || signer.name)
                : signer.name;
              return (
                <CardInset
                  key={idx}
                  padding="md"
                >
                  <p className="font-semibold text-fg-label">
                    {idx + 1}. {signer.roleLabel}:
                  </p>
                  <div className="h-16 flex items-center justify-center">
                    <span className="text-fg-muted font-mono text-xs font-semibold tracking-widest">
                      ( Tanda Tangan )
                    </span>
                  </div>
                  <p className="font-semibold text-fg underline">{resolvedName}</p>
                  <p className="text-xs text-fg-muted">{signer.title}</p>
                </CardInset>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Formal A4 Print Report Modal */}
      <PrintReportModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        periodLabel={periodLabel}
        reportTitle={periodLabels.printTitle}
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
