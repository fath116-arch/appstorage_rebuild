/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, lazy, Suspense } from 'react';
import { installGlobalFormValidation } from './utils/formValidation';
import { InventoryProvider, useInventory } from './context/InventoryContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { Navbar } from './components/Navbar';
import { LoginScreen } from './components/LoginScreen';
import { ToastContainer } from './components/ToastContainer';
import { PageSkeleton, AppShellSkeleton, ModalSkeleton } from './components/common/Skeleton';
import { PageEnter } from './components/common/PageEnter';
import { Button } from './components/common/Button';
import { StatusPill } from './components/common/CardKit';
import type { PrintDocumentData } from './components/PrintDocumentModal';
import type { CanonicalTransactionView } from './services/activityApi';

const Dashboard = lazy(() => import('./components/Dashboard').then(m => ({ default: m.Dashboard })));
const InventoryCatalog = lazy(() => import('./components/InventoryCatalog').then(m => ({ default: m.InventoryCatalog })));
const StockInputModal = lazy(() => import('./components/stock/StockInputModal').then(m => ({ default: m.StockInputModal })));
const StockInOutModal = lazy(() => import('./components/StockInOutModal').then(m => ({ default: m.StockInOutModal })));
const MobileInputScanSheet = lazy(() => import('./components/MobileInputScanSheet').then(m => ({ default: m.MobileInputScanSheet })));
const ReportsAndActivityView = lazy(() => import('./components/ReportsAndActivityView').then(m => ({ default: m.ReportsAndActivityView })));
const SettingsHub = lazy(() => import('./components/SettingsHub').then(m => ({ default: m.SettingsHub })));
const ChecklistView = lazy(() => import('./components/ChecklistView').then(m => ({ default: m.ChecklistView })));
const PrintDocumentModal = lazy(() => import('./components/PrintDocumentModal').then(m => ({ default: m.PrintDocumentModal })));
const UserRoleSwitcher = lazy(() => import('./components/UserRoleSwitcher').then(m => ({ default: m.UserRoleSwitcher })));
const DownloadModal = lazy(() => import('./components/DownloadModal').then(m => ({ default: m.DownloadModal })));
const GoLiveModal = lazy(() => import('./components/GoLiveModal').then(m => ({ default: m.GoLiveModal })));
const MobileAccessModal = lazy(() => import('./components/MobileAccessModal').then(m => ({ default: m.MobileAccessModal })));
const BatchLabelPrintModal = lazy(() => import('./components/BatchLabelPrintModal').then(m => ({ default: m.BatchLabelPrintModal })));

const TabLoadingFallback: React.FC = () => <PageSkeleton />;

const AppContent: React.FC = () => {
  const { activeTab, setActiveTab, openSettingsSection, refreshData, isRefreshingPage, VERSION } = useInventory();
  const { isAuthenticated, isLoading } = useAuth();

  const [isStockInputOpen, setIsStockInputOpen] = useState(false);
  const [isStockOutOpen, setIsStockOutOpen] = useState(false);
  const [isMobileInputSheetOpen, setIsMobileInputSheetOpen] = useState(false);
  const [selectedItemForStockOut, setSelectedItemForStockOut] = useState<{ kode_id?: string; produk_id?: number } | null>(null);

  const [isUserRoleOpen, setIsUserRoleOpen] = useState(false);
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const [isGoLiveOpen, setIsGoLiveOpen] = useState(false);
  const [isMobileAccessOpen, setIsMobileAccessOpen] = useState(false);
  const [isLabelPrintOpen, setIsLabelPrintOpen] = useState(false);

  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [printData, setPrintData] = useState<PrintDocumentData | null>(null);

  const handleOpenStockIn = () => {
    setIsStockInputOpen(true);
  };

  const handleOpenStockOut = (item?: { kode_id?: string; produk_id?: number }) => {
    setSelectedItemForStockOut(item || null);
    setIsStockOutOpen(true);
  };

  const handlePrintTransaction = (tx: CanonicalTransactionView) => {
    setPrintData({
      type: tx.type === 'OUT' ? 'OUT' : 'IN',
      itemName: tx.item_name || '-',
      itemSku: tx.item_sku || '-',
      quantity: tx.quantity,
      unit: tx.item_unit || 'unit',
      subInfo: tx.sub_info ?? null,
      referenceNumber: tx.reference_number || tx.id_aktivitas,
      recipientOrDestination: tx.recipient_destination || '-',
      performedBy: tx.is_on_behalf
        ? `${tx.actor_nama} (dicatat ${tx.recorded_by_nama})`
        : tx.actor_nama || tx.performed_by || '-',
      notes: tx.notes || '',
      date: tx.occurred_at || tx.waktu || new Date().toISOString(),
    });
    setIsPrintOpen(true);
  };

  useEffect(() => {
    if (isAuthenticated) {
      void import('./components/Dashboard');
      void import('./components/InventoryCatalog');
    }
  }, [isAuthenticated]);

  if (isLoading) {
    return <AppShellSkeleton />;
  }

  if (!isAuthenticated) {
    return (
      <>
        <LoginScreen />
        <ToastContainer />
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden flex flex-col bg-transparent text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-4 focus:py-2 focus:rounded-full focus:bg-slate-900 focus:text-white dark:focus:bg-emerald-700 focus:text-xs focus:font-semibold ui-shadow-3"
      >
        Lewati ke konten utama
      </a>
      <Navbar
        onOpenUserModal={() => setIsUserRoleOpen(true)}
        onOpenDownload={() => setIsDownloadOpen(true)}
        onOpenGoLive={() => setIsGoLiveOpen(true)}
        onOpenMobileAccess={() => setIsMobileAccessOpen(true)}
        onOpenMobileInputSheet={() => setIsMobileInputSheetOpen(true)}
        onOpenLabelPrint={() => setIsLabelPrintOpen(true)}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-20 md:pb-6 focus:outline-none"
      >
        {isRefreshingPage ? (
          <PageSkeleton />
        ) : (
          <PageEnter key={activeTab}>
            {activeTab === 'dashboard' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <Dashboard
                  onOpenStockIn={() => handleOpenStockIn()}
                  onOpenStockOut={() => handleOpenStockOut()}
                />
              </Suspense>
            )}

            {activeTab === 'catalog' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <InventoryCatalog
                  onOpenStockIn={() => handleOpenStockIn()}
                  onOpenStockOut={(it) => handleOpenStockOut(it)}
                  onOpenRestore={() => openSettingsSection('database')}
                />
              </Suspense>
            )}

            {activeTab === 'checklist' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <ChecklistView />
              </Suspense>
            )}

            {activeTab === 'reports-activity' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <ReportsAndActivityView
                  onOpenStockIn={() => handleOpenStockIn()}
                  onOpenStockOut={() => handleOpenStockOut()}
                  onPrintTransaction={handlePrintTransaction}
                />
              </Suspense>
            )}

            {activeTab === 'settings' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <SettingsHub />
              </Suspense>
            )}
          </PageEnter>
        )}
      </main>

      <footer className="no-print border-t border-slate-200/60 dark:border-slate-700/40 glass py-4 pb-28 md:pb-6 mt-12 text-xs text-slate-600 dark:text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-md bg-white dark:bg-slate-100 border border-slate-200 dark:border-slate-300/50 flex items-center justify-center p-0.5 shrink-0">
              <img src="/logo-128.webp" alt="FieldOps IT" className="w-full h-full object-contain" />
            </div>
            <span className="font-semibold text-slate-900 dark:text-slate-100">FieldOps IT</span>
            <span className="font-medium text-slate-600 dark:text-slate-400">· Manajemen Inventaris Barang Lapangan</span>
            <StatusPill tone="emerald" size="xs" mono bordered>
              v{VERSION}
            </StatusPill>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 font-mono">
            <Button
              variant="link"
              size="xs"
              onClick={() => setIsDownloadOpen(true)}
              className="!text-slate-700 dark:!text-slate-300 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-400 underline font-sans font-medium"
            >
              Unduh Berkas Aplikasi (.ZIP)
            </Button>
            <span>·</span>
            <span>WIB (Asia/Jakarta)</span>
          </div>
        </div>
      </footer>

      {isMobileInputSheetOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <MobileInputScanSheet
            isOpen={isMobileInputSheetOpen}
            onClose={() => setIsMobileInputSheetOpen(false)}
            onOpenStockIn={() => handleOpenStockIn()}
            onOpenStockOut={() => handleOpenStockOut()}
          />
        </Suspense>
      )}

      {isStockInputOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <StockInputModal
            isOpen={isStockInputOpen}
            onClose={() => setIsStockInputOpen(false)}
            onSuccess={() => refreshData()}
          />
        </Suspense>
      )}

      {isStockOutOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <StockInOutModal
            isOpen={isStockOutOpen}
            onClose={() => setIsStockOutOpen(false)}
            initialItem={selectedItemForStockOut}
            onSuccessPrint={(data) => {
              setPrintData(data);
              setIsPrintOpen(true);
            }}
          />
        </Suspense>
      )}

      {isUserRoleOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <UserRoleSwitcher
            isOpen={isUserRoleOpen}
            onClose={() => setIsUserRoleOpen(false)}
          />
        </Suspense>
      )}

      {isPrintOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <PrintDocumentModal
            isOpen={isPrintOpen}
            onClose={() => setIsPrintOpen(false)}
            data={printData}
          />
        </Suspense>
      )}

      {isDownloadOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <DownloadModal
            isOpen={isDownloadOpen}
            onClose={() => setIsDownloadOpen(false)}
          />
        </Suspense>
      )}

      {isGoLiveOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <GoLiveModal
            isOpen={isGoLiveOpen}
            onClose={() => setIsGoLiveOpen(false)}
            onNavigateTab={(tab) => {
              setIsGoLiveOpen(false);
              setActiveTab(tab);
            }}
          />
        </Suspense>
      )}

      {isMobileAccessOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <MobileAccessModal
            isOpen={isMobileAccessOpen}
            onClose={() => setIsMobileAccessOpen(false)}
          />
        </Suspense>
      )}

      {isLabelPrintOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <BatchLabelPrintModal
            isOpen={isLabelPrintOpen}
            onClose={() => setIsLabelPrintOpen(false)}
          />
        </Suspense>
      )}

      <ToastContainer />
    </div>
  );
};

export default function App() {
  useEffect(() => {
    return installGlobalFormValidation();
  }, []);

  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <InventoryProvider>
            <AppContent />
          </InventoryProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
