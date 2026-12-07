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
import { Button, IconButton } from './common/Button';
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
          Akses Laporan &amp; Aktivitas Terbatas
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Akun Anda belum memiliki izin melihat Laporan maupun Log Aktivitas Barang.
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
              <span>Mutasi Barang</span>
              <span aria-hidden="true">·</span>
              <span>Log Permanen</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">Waktu WIB (Asia/Jakarta)</span>
            </>
          )
        }
        title={isReportTab ? 'Laporan Stok Mingguan Teknisi IT' : 'Log Aktivitas Barang Masuk & Keluar'}
        subtitle={
          isReportTab
            ? 'Ringkasan pergerakan stok awal, barang masuk, barang keluar lapangan, dan status produk dari satu sumber katalog.'
            : 'Catatan mutasi terpusat lengkap dengan identitas pelaku, pencatat, dan koreksi audit yang aman.'
        }
        tabs={
          <HeroTabsTrack ariaLabel="Sub-menu Reports & Activity">
            {canViewReports && (
              <HeroTab
                active={reportsSubTab === 'report'}
                onClick={() => setReportsSubTab('report')}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Weekly Report</span>
              </HeroTab>
            )}

            {canViewActivity && (
              <HeroTab
                active={reportsSubTab === 'activity'}
                onClick={() => setReportsSubTab('activity')}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Activity Log</span>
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
              <IconButton
                variant="secondary"
                size="md"
                loading={reportMeta.loadingReport}
                onClick={() => reportRef.current?.refresh()}
                className="w-10 h-10"
                title="Muat ulang laporan dan periksa jam server"
                aria-label="Muat ulang laporan dan periksa jam server"
              >
                <RefreshCw className="w-4 h-4" />
              </IconButton>

              <Button
                variant="emerald-soft"
                size="md"
                leftIcon={<FileSpreadsheet className="w-4 h-4" />}
                onClick={() => reportRef.current?.exportExcel()}
                className="min-h-[40px]"
              >
                <span>Ekspor Excel</span>
              </Button>

              <Button
                variant="secondary"
                size="md"
                leftIcon={<Download className="w-4 h-4" />}
                onClick={() => reportRef.current?.exportCsv()}
                className="min-h-[40px]"
              >
                <span>Ekspor CSV</span>
              </Button>

              <Button
                variant="primary"
                size="md"
                leftIcon={<Printer className="w-4 h-4" />}
                onClick={() => reportRef.current?.openPrint()}
                className="min-h-[40px]"
              >
                <span>Cetak Laporan</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                size="md"
                leftIcon={<Download className="w-4 h-4" />}
                onClick={() => historyRef.current?.exportExcel()}
                className="min-h-[40px]"
                title="Unduh lembar audit mutasi (.xlsx)"
              >
                <span>Ekspor Excel</span>
              </Button>

              {canStockInOut && (
                <>
                  <Button
                    variant="emerald-soft"
                    size="md"
                    leftIcon={<ArrowDownLeft className="w-4 h-4" />}
                    onClick={onOpenStockIn}
                    className="min-h-[40px]"
                  >
                    <span>+ Barang Masuk</span>
                  </Button>

                  <Button
                    variant="primary"
                    size="md"
                    leftIcon={<ArrowUpRight className="w-4 h-4" />}
                    onClick={onOpenStockOut}
                    className="min-h-[40px]"
                  >
                    <span>- Barang Keluar</span>
                  </Button>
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
