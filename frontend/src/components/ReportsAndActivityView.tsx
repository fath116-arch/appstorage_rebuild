/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { TabSlideView } from './common/TabSlideView';
import {
  FileText,
  ArrowLeftRight,
  RefreshCw,
  FileSpreadsheet,
  Download,
  Printer,
  ArrowDownLeft,
  ArrowUpRight
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { isFeatureEnabled } from '../utils/permissions';
import { getWibWeekRange } from '../utils/timezone';
import { WeeklyReport, type WeeklyReportHandle } from './WeeklyReport';
import { TransactionHistory, type TransactionHistoryHandle } from './TransactionHistory';
import {
  HeroSegmentedButton,
  HeroSegmentedTrack,
  HeroTab,
  HeroTabsTrack,
  PageHeroCard
} from './common/CardKit';
import type { CanonicalTransactionView } from '../services/activityApi';

interface ReportsAndActivityViewProps {
  onOpenStockIn: () => void;
  onOpenStockOut: () => void;
  onPrintTransaction: (tx: CanonicalTransactionView) => void;
}

export const ReportsAndActivityView: React.FC<ReportsAndActivityViewProps> = ({
  onOpenStockIn,
  onOpenStockOut,
  onPrintTransaction
}) => {
  const { user } = useAuth();
  const { reportsSubTab, setReportsSubTab } = useInventory();

  const canViewReports = isFeatureEnabled(user, 'reports_view');
  const canViewActivity =
    isFeatureEnabled(user, 'history_view') || isFeatureEnabled(user, 'stock_in_out');
  const canStockInOut =
    isFeatureEnabled(user, 'stock_in_out') || isFeatureEnabled(user, 'catalog_manage');

  const [selectedWeek, setSelectedWeek] = useState<'current' | 'previous' | 'all'>('current');
  const [reportMeta, setReportMeta] = useState(() => ({
    periodLabel: getWibWeekRange(0).label,
    loadingReport: false
  }));

  const reportRef = useRef<WeeklyReportHandle>(null);
  const historyRef = useRef<TransactionHistoryHandle>(null);

  const handleReportMetaChange = useCallback(
    (meta: { periodLabel: string; loadingReport: boolean }) => {
      setReportMeta(meta);
    },
    []
  );

  useEffect(() => {
    if (reportsSubTab === 'report' && !canViewReports && canViewActivity) {
      setReportsSubTab('activity');
    } else if (reportsSubTab === 'activity' && !canViewActivity && canViewReports) {
      setReportsSubTab('report');
    }
  }, [reportsSubTab, canViewReports, canViewActivity, setReportsSubTab]);

  if (!canViewReports && !canViewActivity) {
    return (
      <div className="glass p-8 text-center">
        <h2 className="text-base font-bold text-slate-900 dark:text-white font-display">
          Akses Laporan &amp; Aktifitas Terbatas
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Akun Anda belum memiliki izin melihat Laporan maupun Log Aktifitas Barang.
        </p>
      </div>
    );
  }

  const isReportTab = reportsSubTab === 'report' && canViewReports;

  return (
    <div className="space-y-5">
      {/* Single Unified Hero Banner (Judul + Sub-Tab + Aksi Kontekstual) */}
      <PageHeroCard
        eyebrow={
          isReportTab ? (
            <>
              <span>Laporan Berkala</span>
              <span aria-hidden="true">·</span>
              <span>Batas Pekan Senin–Minggu (WIB)</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">{reportMeta.periodLabel}</span>
            </>
          ) : (
            <>
              <span>Mutasi Data Barang</span>
              <span aria-hidden="true">·</span>
              <span>Log Permanen (Append-Only Ledger)</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">Waktu WIB (Asia/Jakarta)</span>
            </>
          )
        }
        title={isReportTab ? 'Laporan Stok Mingguan Teknisi IT' : 'Log Aktifitas Barang Masuk & Keluar'}
        subtitle={
          isReportTab
            ? 'Ringkasan pergerakan stok awal, penerimaan, pengeluaran lapangan, dan status varian dari sumber katalog tunggal.'
            : 'Catatan mutasi terpusat lengkap dengan identitas pelaku (actor), pencatat (recorded-by), dan koreksi audit non-destruktif.'
        }
        tabs={
          <HeroTabsTrack ariaLabel="Sub-menu Laporan dan Aktifitas">
            {canViewReports && (
              <HeroTab
                active={reportsSubTab === 'report'}
                onClick={() => setReportsSubTab('report')}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Laporan</span>
              </HeroTab>
            )}

            {canViewActivity && (
              <HeroTab
                active={reportsSubTab === 'activity'}
                onClick={() => setReportsSubTab('activity')}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Log Aktifitas</span>
              </HeroTab>
            )}
          </HeroTabsTrack>
        }
        filters={
          isReportTab ? (
              <HeroSegmentedTrack ariaLabel="Pilih periode laporan">
                <HeroSegmentedButton
                  active={selectedWeek === 'current'}
                  onClick={() => setSelectedWeek('current')}
                >
                  Pekan Ini
                </HeroSegmentedButton>
                <HeroSegmentedButton
                  active={selectedWeek === 'previous'}
                  onClick={() => setSelectedWeek('previous')}
                >
                  Pekan Lalu
                </HeroSegmentedButton>
                <HeroSegmentedButton
                  active={selectedWeek === 'all'}
                  onClick={() => setSelectedWeek('all')}
                >
                  Semua
                </HeroSegmentedButton>
              </HeroSegmentedTrack>
          ) : undefined
        }
        actions={
          isReportTab ? (
            <>
              <button
                type="button"
                onClick={() => reportRef.current?.refresh()}
                disabled={reportMeta.loadingReport}
                className="min-h-[40px] w-10 h-10 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors flex items-center justify-center shrink-0"
                title="Muat ulang laporan & verifikasi jam server"
              >
                <RefreshCw className={`w-4 h-4 ${reportMeta.loadingReport ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => reportRef.current?.exportExcel()}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800/80 rounded-full transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Export Excel</span>
              </button>

              <button
                type="button"
                onClick={() => reportRef.current?.exportCsv()}
                className="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={() => reportRef.current?.openPrint()}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-full transition-all flex items-center gap-1.5 shadow-sm active:scale-95 whitespace-nowrap shrink-0"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Laporan</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => historyRef.current?.exportExcel()}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                title="Unduh Lembar Audit Mutasi (.xlsx)"
              >
                <Download className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>Ekspor Excel</span>
              </button>

              {canStockInOut && (
                <>
                  <button
                    type="button"
                    onClick={onOpenStockIn}
                    className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-full transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <ArrowDownLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>+ Input Masuk</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenStockOut}
                    className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-full transition-all flex items-center gap-1.5 shadow-sm active:scale-95 whitespace-nowrap shrink-0"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                    <span>- Output Keluar</span>
                  </button>
                </>
              )}
            </>
          )
        }
      />

      <TabSlideView tabKey={reportsSubTab} order={['report', 'activity']}>
      {/* Tab Content Panel */}
      {reportsSubTab === 'report' && canViewReports && (
        <WeeklyReport
          ref={reportRef}
          selectedWeek={selectedWeek}
          onMetaChange={handleReportMetaChange}
        />
      )}

      {reportsSubTab === 'activity' && canViewActivity && (
        <TransactionHistory
          ref={historyRef}
          onOpenStockIn={onOpenStockIn}
          onOpenStockOut={onOpenStockOut}
          onPrintTransaction={onPrintTransaction}
        />
      )}
      </TabSlideView>
    </div>
  );
};
