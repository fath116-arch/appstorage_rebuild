/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { FileText, ArrowLeftRight } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { isFeatureEnabled } from '../utils/permissions';
import { WeeklyReport } from './WeeklyReport';
import { TransactionHistory } from './TransactionHistory';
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

  useEffect(() => {
    if (reportsSubTab === 'report' && !canViewReports && canViewActivity) {
      setReportsSubTab('activity');
    } else if (reportsSubTab === 'activity' && !canViewActivity && canViewReports) {
      setReportsSubTab('report');
    }
  }, [reportsSubTab, canViewReports, canViewActivity, setReportsSubTab]);

  if (!canViewReports && !canViewActivity) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Akses Laporan &amp; Aktifitas Terbatas
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Akun Anda belum memiliki izin melihat Laporan maupun Log Aktifitas Barang.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Unified Header Strip & Segmented Sub-Tab Switcher */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span>Pusat Pelaporan &amp; Jejak Stok</span>
            <span aria-hidden="true">&middot;</span>
            <span>Sumber Katalog Tunggal</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight font-display mt-0.5">
            Laporan &amp; Aktifitas
          </h2>
        </div>

        <div
          className="inline-flex items-center p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl self-start sm:self-auto"
          role="tablist"
          aria-label="Sub-menu Laporan dan Aktifitas"
        >
          {canViewReports && (
            <button
              type="button"
              role="tab"
              aria-selected={reportsSubTab === 'report'}
              onClick={() => setReportsSubTab('report')}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                reportsSubTab === 'report'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Laporan</span>
            </button>
          )}

          {canViewActivity && (
            <button
              type="button"
              role="tab"
              aria-selected={reportsSubTab === 'activity'}
              onClick={() => setReportsSubTab('activity')}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                reportsSubTab === 'activity'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Log Aktifitas</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab Content Panel */}
      {reportsSubTab === 'report' && canViewReports && <WeeklyReport />}

      {reportsSubTab === 'activity' && canViewActivity && (
        <TransactionHistory
          onOpenStockIn={onOpenStockIn}
          onOpenStockOut={onOpenStockOut}
          onPrintTransaction={onPrintTransaction}
        />
      )}
    </div>
  );
};
