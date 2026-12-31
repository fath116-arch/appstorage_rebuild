/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ClipboardCheck,
  FileText,
  Home,
  LucideIcon,
  Package,
  QrCode,
} from 'lucide-react';
import { installGlobalFormValidation } from './utils/formValidation';
import { InventoryProvider, TabType, useInventory } from './context/InventoryContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppSidebar, MOBILE_SIDEBAR_WIDTH } from './components/AppSidebar';
import { Navbar } from './components/Navbar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { LoginScreen } from './components/LoginScreen';
import { ToastContainer } from './components/ToastContainer';
import { PageSkeleton, AppShellSkeleton, ModalSkeleton } from './components/common/Skeleton';
import { TabSlideView } from './components/common/TabSlideView';
import { StatusPill } from './components/common/CardKit';
import { isFeatureEnabled } from './utils/permissions';
import { getMenuDirection, MAIN_TAB_ORDER, runPageTransition } from './utils/pageTransition';
import { LOGIN_ANIM_EASE } from './components/login/LoginSubmitButton';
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
const GoLiveModal = lazy(() => import('./components/GoLiveModal').then(m => ({ default: m.GoLiveModal })));
const MobileAccessModal = lazy(() => import('./components/MobileAccessModal').then(m => ({ default: m.MobileAccessModal })));
const BatchLabelPrintModal = lazy(() => import('./components/BatchLabelPrintModal').then(m => ({ default: m.BatchLabelPrintModal })));
const SnLabelPrintModal = lazy(() => import('./components/SnLabelPrintModal').then(m => ({ default: m.SnLabelPrintModal })));
const ExportMenuModal = lazy(() => import('./components/ExportMenuModal').then(m => ({ default: m.ExportMenuModal })));

const SIDEBAR_STORAGE_KEY = 'fieldops_sidebar_expanded';

interface MobileTabDef {
  id: TabType;
  mobileLabel: string;
  icon: LucideIcon;
}

const MOBILE_PRIMARY_TABS: MobileTabDef[] = [
  { id: 'dashboard', mobileLabel: 'Home', icon: Home },
  { id: 'catalog', mobileLabel: 'Catalog', icon: Package },
  { id: 'checklist', mobileLabel: 'Bag Check', icon: ClipboardCheck },
  { id: 'reports-activity', mobileLabel: 'Reports', icon: FileText },
];

const TabLoadingFallback: React.FC = () => <PageSkeleton />;

const AppContent: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    refreshData,
    isRefreshingPage,
    lowOrOutCount,
    VERSION,
  } = useInventory();
  const { isAuthenticated, isLoading, user } = useAuth();
  const reduceMotion = useReducedMotion();

  // State orkestrasi animasi login (terpisah dari state sesi AuthContext).
  const [loginTransitionPhase, setLoginTransitionPhase] = useState<'idle' | 'hold' | 'fly' | 'reveal'>('idle');
  const [flyOriginRect, setFlyOriginRect] = useState<DOMRect | null>(null);
  const [showFlyingLogo, setShowFlyingLogo] = useState(false);
  const revealShellRef = useRef<HTMLDivElement>(null);
  const flyingLogoRef = useRef<HTMLDivElement>(null);
  const loginTimersRef = useRef<Set<number>>(new Set());
  const loginAnimationsRef = useRef<Animation[]>([]);
  const loginRafRef = useRef<number | null>(null);

  const clearLoginTransitionArtifacts = useCallback(() => {
    loginTimersRef.current.forEach((id) => window.clearTimeout(id));
    loginTimersRef.current.clear();
    if (loginRafRef.current !== null) {
      window.cancelAnimationFrame(loginRafRef.current);
      loginRafRef.current = null;
    }
    loginAnimationsRef.current.forEach((anim) => {
      try {
        anim.cancel();
      } catch {
        // Abaikan bila animasi sudah berhenti
      }
    });
    loginAnimationsRef.current = [];
    document.documentElement.removeAttribute('data-login-logo-hidden');
    document.documentElement.removeAttribute('data-page-reveal');
  }, []);

  const finishLoginTransition = useCallback(() => {
    clearLoginTransitionArtifacts();
    if (revealShellRef.current) {
      revealShellRef.current.style.clipPath = '';
    }
    setShowFlyingLogo(false);
    setFlyOriginRect(null);
    setLoginTransitionPhase('idle');
  }, [clearLoginTransitionArtifacts]);

  const handleBeginLoginTransition = useCallback(() => {
    clearLoginTransitionArtifacts();
    setLoginTransitionPhase('hold');
  }, [clearLoginTransitionArtifacts]);

  const handleCancelLoginTransition = useCallback(() => {
    clearLoginTransitionArtifacts();
    setShowFlyingLogo(false);
    setFlyOriginRect(null);
    setLoginTransitionPhase('idle');
  }, [clearLoginTransitionArtifacts]);

  const handleStartLogoFly = useCallback((originRect: DOMRect) => {
    setFlyOriginRect(originRect);
    setShowFlyingLogo(true);
    setLoginTransitionPhase('fly');
  }, []);

  // Bersihkan seluruh timer & animasi bila komponen dilepas atau pengguna logout.
  useEffect(() => {
    return () => clearLoginTransitionArtifacts();
  }, [clearLoginTransitionArtifacts]);

  const wasAuthenticatedRef = useRef(isAuthenticated);
  useEffect(() => {
    if (wasAuthenticatedRef.current && !isAuthenticated && loginTransitionPhase !== 'idle') {
      finishLoginTransition();
    }
    wasAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated, loginTransitionPhase, finishLoginTransition]);

  // Tahap `fly` (180 ms + 650 ms) lalu `reveal` circle (750 ms) dari pusat logo tujuan.
  useEffect(() => {
    if (loginTransitionPhase !== 'fly' || !flyOriginRect) return;

    const scheduleTimer = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        loginTimersRef.current.delete(id);
        fn();
      }, ms);
      loginTimersRef.current.add(id);
      return id;
    };

    const easeCss = `cubic-bezier(${LOGIN_ANIM_EASE.join(', ')})`;

    loginRafRef.current = window.requestAnimationFrame(() => {
      loginRafRef.current = null;
      const flyingEl = flyingLogoRef.current;
      const shellEl = revealShellRef.current;

      const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-login-logo-target]'));
      const targetEl = targets.find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });

      if (!flyingEl || !shellEl || !targetEl) {
        finishLoginTransition();
        return;
      }

      const targetRect = targetEl.getBoundingClientRect();
      const targetCx = Math.round(targetRect.left + targetRect.width / 2);
      const targetCy = Math.round(targetRect.top + targetRect.height / 2);

      // Sembunyikan logo tujuan sampai logo lapisan terbang mendarat.
      document.documentElement.setAttribute('data-login-logo-hidden', 'true');
      shellEl.style.clipPath = `circle(0px at ${targetCx}px ${targetCy}px)`;

      try {
        const popAnim = flyingEl.animate(
          [
            { transform: 'scale(1)' },
            { transform: 'scale(1.15)' },
          ],
          {
            duration: 180,
            easing: easeCss,
            fill: 'forwards',
          }
        );
        loginAnimationsRef.current.push(popAnim);

        popAnim.finished
          .then(() => {
            const moveAnim = flyingEl.animate(
              [
                {
                  left: `${flyOriginRect.left}px`,
                  top: `${flyOriginRect.top}px`,
                  width: `${flyOriginRect.width}px`,
                  height: `${flyOriginRect.height}px`,
                  padding: '12px',
                  transform: 'scale(1.15)',
                },
                {
                  left: `${targetRect.left}px`,
                  top: `${targetRect.top}px`,
                  width: `${targetRect.width}px`,
                  height: `${targetRect.height}px`,
                  padding: '4px',
                  transform: 'scale(1)',
                },
              ],
              {
                duration: 650,
                easing: easeCss,
                fill: 'forwards',
              }
            );
            loginAnimationsRef.current.push(moveAnim);

            return moveAnim.finished;
          })
          .then(() => {
            // Mulai circle reveal aplikasi dari pusat logo tujuan.
            document.documentElement.setAttribute('data-page-reveal', '');
            document.documentElement.removeAttribute('data-login-logo-hidden');
            setLoginTransitionPhase('reveal');

            // Biarkan logo lapisan tampil sesaat (60 ms) hingga lingkaran menutupi logo tujuan agar tanpa kedip.
            scheduleTimer(() => {
              setShowFlyingLogo(false);
            }, 60);

            const revealAnim = shellEl.animate(
              [
                { clipPath: `circle(0px at ${targetCx}px ${targetCy}px)` },
                { clipPath: `circle(150vmax at ${targetCx}px ${targetCy}px)` },
              ],
              {
                duration: 750,
                easing: easeCss,
                fill: 'forwards',
              }
            );
            loginAnimationsRef.current.push(revealAnim);

            return revealAnim.finished;
          })
          .then(() => {
            finishLoginTransition();
          })
          .catch(() => {
            finishLoginTransition();
          });
      } catch {
        finishLoginTransition();
      }
    });
  }, [loginTransitionPhase, flyOriginRect, finishLoginTransition]);

  // Desktop/Tablet Expanding Sidebar state (tersimpan di localStorage)
  const [isDesktopSidebarExpanded, setIsDesktopSidebarExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch {
      // Abaikan error storage
    }
    return window.innerWidth >= 1024;
  });

  // Mobile Push Sidebar state (< 768px)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isMobilePushTransformActive, setIsMobilePushTransformActive] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const [isStockInputOpen, setIsStockInputOpen] = useState(false);
  const [isStockOutOpen, setIsStockOutOpen] = useState(false);
  const [isMobileInputSheetOpen, setIsMobileInputSheetOpen] = useState(false);
  const [selectedItemForStockOut, setSelectedItemForStockOut] = useState<{ kode_id?: string; produk_id?: number } | null>(null);

  const [isUserRoleOpen, setIsUserRoleOpen] = useState(false);
  const [userRoleInitialTab, setUserRoleInitialTab] = useState<'matrix' | 'sessions'>('matrix');
  const [isGoLiveOpen, setIsGoLiveOpen] = useState(false);
  const [isMobileAccessOpen, setIsMobileAccessOpen] = useState(false);
  const [isLabelPrintOpen, setIsLabelPrintOpen] = useState(false);
  const [isSnLabelPrintOpen, setIsSnLabelPrintOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [printData, setPrintData] = useState<PrintDocumentData | null>(null);

  const handleToggleDesktopSidebar = () => {
    setIsDesktopSidebarExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Abaikan error storage
      }
      return next;
    });
  };

  const handleOpenMobileSidebar = () => {
    setIsMobilePushTransformActive(true);
    setIsMobileSidebarOpen(true);
  };

  const handleCloseMobileSidebar = () => {
    setIsMobileSidebarOpen(false);
    if (reduceMotion) {
      setIsMobilePushTransformActive(false);
    }
  };

  const handleToggleMobileSidebar = () => {
    if (isMobileSidebarOpen) {
      handleCloseMobileSidebar();
    } else {
      handleOpenMobileSidebar();
    }
  };

  // Sinkronkan status viewport (< 768px vs >= 768px) dan tutup push sidebar mobile saat layar melebar
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const syncViewport = () => {
      const mobile = mq.matches;
      setIsMobileViewport(mobile);
      if (!mobile) {
        setIsMobileSidebarOpen(false);
        setIsMobilePushTransformActive(false);
      }
    };
    syncViewport();
    mq.addEventListener('change', syncViewport);
    return () => mq.removeEventListener('change', syncViewport);
  }, []);

  // Kunci gulir body saat push sidebar mobile terbuka
  useEffect(() => {
    if (!isMobileViewport || !isMobileSidebarOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isMobileViewport, isMobileSidebarOpen]);

  const mobileNavItems = useMemo(() => {
    const canViewDashboard = isFeatureEnabled(user, 'dashboard');
    const canViewCatalog = isFeatureEnabled(user, 'catalog_view');
    const canViewHistory = isFeatureEnabled(user, 'history_view') || isFeatureEnabled(user, 'stock_in_out');
    const canViewReports = isFeatureEnabled(user, 'reports_view');
    const canChecklist = isFeatureEnabled(user, 'checklist');

    const visibleTabs = MOBILE_PRIMARY_TABS.filter((tab) => {
      if (tab.id === 'dashboard') return canViewDashboard;
      if (tab.id === 'catalog') return canViewCatalog;
      if (tab.id === 'checklist') return canChecklist;
      if (tab.id === 'reports-activity') return canViewReports || canViewHistory;
      return true;
    });

    const splitIdx = Math.ceil(visibleTabs.length / 2);
    const leftTabs = visibleTabs.slice(0, splitIdx);
    const rightTabs = visibleTabs.slice(splitIdx);

    return [
      ...leftTabs.map((tab) => ({
        kind: 'tab' as const,
        id: tab.id,
        icon: tab.icon,
        mobileLabel: tab.mobileLabel,
      })),
      {
        kind: 'action' as const,
        key: 'input-scan',
        icon: QrCode,
        ariaLabel: 'Menu Input dan Scan Cepat',
        onClick: () => {
          setIsMobileSidebarOpen(false);
          setIsMobilePushTransformActive(false);
          setIsMobileInputSheetOpen(true);
        },
      },
      ...rightTabs.map((tab) => ({
        kind: 'tab' as const,
        id: tab.id,
        icon: tab.icon,
        mobileLabel: tab.mobileLabel,
      })),
    ];
  }, [user]);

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

  const showAppShell = isAuthenticated && loginTransitionPhase !== 'hold';
  const isRevealingApp = isAuthenticated && (loginTransitionPhase === 'fly' || loginTransitionPhase === 'reveal');

  if (!showAppShell) {
    return (
      <>
        <LoginScreen
          onBeginLoginTransition={handleBeginLoginTransition}
          onCancelLoginTransition={handleCancelLoginTransition}
          onStartLogoFly={handleStartLogoFly}
          onFinishImmediately={finishLoginTransition}
          hideInlineLogo={showFlyingLogo}
        />
        <ToastContainer />
      </>
    );
  }

  const shouldApplyMobilePush = isMobileViewport && isMobilePushTransformActive;

  const appShellNode = (
    <div className="min-h-[100dvh] w-full overflow-x-clip flex bg-transparent text-fg transition-colors duration-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-4 focus:py-2 focus:rounded-full focus:bg-cta focus:text-on-cta focus:text-xs focus:font-semibold ui-shadow-3"
      >
        Lewati ke konten utama
      </a>

      {/* Sidebar Terpadu: Expanding Permanen (md+) & Push Panel (< md) */}
      <AppSidebar
        isDesktopExpanded={isDesktopSidebarExpanded}
        onToggleDesktopExpanded={handleToggleDesktopSidebar}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={handleCloseMobileSidebar}
        onOpenGoLive={() => setIsGoLiveOpen(true)}
        onOpenMobileAccess={() => setIsMobileAccessOpen(true)}
        onOpenLabelPrint={() => setIsLabelPrintOpen(true)}
        onOpenSnLabelPrint={() => setIsSnLabelPrintOpen(true)}
        onOpenExportMenu={() => setIsExportMenuOpen(true)}
      />

      {/* Bidang Utama: di Desktop/Tablet tanpa transform; di Mobile didorong ke kanan (push) saat sidebar terbuka */}
      <motion.div
        initial={false}
        animate={
          shouldApplyMobilePush
            ? { x: isMobileSidebarOpen ? MOBILE_SIDEBAR_WIDTH : 0 }
            : undefined
        }
        transition={
          reduceMotion
            ? { duration: 0 }
            : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }
        }
        onAnimationComplete={() => {
          if (!isMobileSidebarOpen) {
            setIsMobilePushTransformActive(false);
          }
        }}
        style={shouldApplyMobilePush ? undefined : { transform: 'none' }}
        className="relative flex-1 min-w-0 min-h-[100dvh] flex flex-col"
      >
        {/* Scrim klik-tutup di atas konten yang terdorong pada mode Mobile */}
        <AnimatePresence>
          {isMobileViewport && isMobileSidebarOpen && (
            <motion.button
              type="button"
              aria-label="Tutup menu navigasi"
              initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.2 }}
              onClick={handleCloseMobileSidebar}
              className="md:hidden absolute inset-0 z-40 bg-slate-950/35 dark:bg-slate-950/55 cursor-pointer"
            />
          )}
        </AnimatePresence>

        <Navbar
          isMobileSidebarOpen={isMobileSidebarOpen}
          onToggleMobileSidebar={handleToggleMobileSidebar}
          onCloseMobileSidebar={handleCloseMobileSidebar}
          onOpenUserModal={() => {
            setUserRoleInitialTab('matrix');
            setIsUserRoleOpen(true);
          }}
          onOpenActiveSessions={() => {
            setUserRoleInitialTab('sessions');
            setIsUserRoleOpen(true);
          }}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full px-4 sm:px-5 lg:px-6 py-4 sm:py-6 pb-[calc(env(safe-area-inset-bottom,0px)+6.5rem)] md:pb-6 focus:outline-none"
        >
          {isRefreshingPage ? (
            <PageSkeleton />
          ) : (
            <TabSlideView
              tabKey={activeTab}
              order={MAIN_TAB_ORDER}
              contentClassName="min-w-0"
            >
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
            </TabSlideView>
          )}
        </main>

        <footer className="no-print relative z-10 border-t border-line/60 dark:border-line/40 glass py-4 pb-28 md:pb-6 mt-12 text-xs text-fg-muted">
          <div className="w-full px-4 sm:px-5 lg:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-md border ui-logo-tile flex items-center justify-center p-0.5 shrink-0">
                <img src="/logo-128.webp" alt="FieldOps IT" className="w-full h-full object-contain" />
              </div>
              <span className="font-semibold text-fg">FieldOps IT</span>
              <span className="font-medium text-fg-sub">· Manajemen Inventaris Barang Lapangan</span>
              <StatusPill tone="accent" size="xs" mono bordered>
                v{VERSION}
              </StatusPill>
            </div>
            <div className="flex items-center gap-4 text-xs text-fg-muted font-mono">
              <span>WIB (Asia/Jakarta)</span>
            </div>
          </div>
        </footer>
      </motion.div>

      {/* Bar Navigasi Bawah Mobile: slide down saat push sidebar mobile terbuka, slide up saat ditutup */}
      <MobileBottomNav
        items={mobileNavItems}
        activeTab={activeTab}
        lowOrOutCount={lowOrOutCount}
        hidden={isMobileSidebarOpen}
        onSelectTab={(id) => runPageTransition(() => setActiveTab(id), getMenuDirection(activeTab, id))}
      />

      {/* Layer Modal & Sheet Global (di luar wadah push agar position: fixed selalu relatif terhadap viewport) */}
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
            initialTab={userRoleInitialTab}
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

      {isSnLabelPrintOpen && isFeatureEnabled(user, 'catalog_view') && (
        <Suspense fallback={<ModalSkeleton />}>
          <SnLabelPrintModal
            isOpen={isSnLabelPrintOpen}
            onClose={() => setIsSnLabelPrintOpen(false)}
          />
        </Suspense>
      )}

      {isExportMenuOpen && isFeatureEnabled(user, 'reports_export') && (
        <Suspense fallback={<ModalSkeleton />}>
          <ExportMenuModal
            isOpen={isExportMenuOpen}
            onClose={() => setIsExportMenuOpen(false)}
          />
        </Suspense>
      )}

      <ToastContainer />
    </div>
  );

  return (
    <>
      <div
        ref={revealShellRef}
        inert={isRevealingApp ? true : undefined}
        className={isRevealingApp ? 'fixed inset-0 z-[75] overflow-hidden bg-page' : undefined}
        style={isRevealingApp ? { clipPath: 'circle(0px at 0px 0px)' } : undefined}
      >
        {appShellNode}
      </div>

      {isRevealingApp && showFlyingLogo && flyOriginRect && (
        <div
          ref={flyingLogoRef}
          aria-hidden="true"
          className="fixed z-[90] pointer-events-none rounded-full border ui-logo-tile ui-shadow-2 overflow-hidden flex items-center justify-center"
          style={{
            left: `${flyOriginRect.left}px`,
            top: `${flyOriginRect.top}px`,
            width: `${flyOriginRect.width}px`,
            height: `${flyOriginRect.height}px`,
            padding: '12px',
          }}
        >
          <img
            src="/logo-128.webp"
            alt=""
            className="w-full h-full object-contain"
          />
        </div>
      )}
    </>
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
