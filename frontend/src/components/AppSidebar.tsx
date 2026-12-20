/**
 * AppSidebar.tsx
 * Navigasi Sidebar Terpadu FieldOps IT:
 * - Desktop & Tablet (>= 768px): Expanding Sidebar permanen (72px ikon-only <-> 260px melebar)
 *   lengkap dengan tooltip kustom saat hover mouse/fokus keyboard.
 * - Mobile (< 768px): Push Sidebar penuh tinggi dari kiri (276px) yang mendorong bidang utama
 *   dan berkoordinasi dengan animasi slide down / slide up pada MobileBottomNav.
 */

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeftRight,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Home,
  LucideIcon,
  Monitor,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RotateCcw,
  Settings,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import { TabType, useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { FeatureKey, isFeatureEnabled } from '../utils/permissions';
import { runPageTransition, centerOf } from '../utils/pageTransition';
import { getErrorMessage } from '../utils/errorUtils';
import { formatWibTimeWithSeconds } from '../utils/timezone';
import { ThemeSelector } from './ThemeSelector';
import { DataSyncStatus } from './common/DataSyncStatus';
import { Button, IconButton } from './common/Button';

export const DESKTOP_SIDEBAR_EXPANDED_WIDTH = 260;
export const DESKTOP_SIDEBAR_COLLAPSED_WIDTH = 72;
export const MOBILE_SIDEBAR_WIDTH = 276;

export interface AppSidebarProps {
  isDesktopExpanded: boolean;
  onToggleDesktopExpanded: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenDownload: () => void;
  onOpenGoLive: () => void;
  onOpenMobileAccess: () => void;
  onOpenLabelPrint?: () => void;
}

interface SidebarMenuItem {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  iconColorClass: string;
  visible?: boolean;
  tabId?: TabType;
  reportsSubTabTarget?: 'report' | 'activity';
  badgeCount?: number;
  onAction?: () => void;
}

interface SidebarTooltipState {
  id: string;
  label: string;
  description?: string;
  badgeText?: string;
  top: number;
  left: number;
}

const THEME_CYCLE_ORDER: Array<'light' | 'dark' | 'system'> = ['light', 'dark', 'system'];
const THEME_DISPLAY_LABEL: Record<'light' | 'dark' | 'system', string> = {
  light: 'Terang (Light)',
  dark: 'Gelap (Dark)',
  system: 'Ikuti Sistem',
};

export const AppSidebar: React.FC<AppSidebarProps> = ({
  isDesktopExpanded,
  onToggleDesktopExpanded,
  isMobileOpen,
  onCloseMobile,
  onOpenDownload,
  onOpenGoLive,
  onOpenMobileAccess,
  onOpenLabelPrint,
}) => {
  const {
    activeTab,
    setActiveTab,
    reportsSubTab,
    openReportsActivity,
    products,
    lowOrOutCount,
    refreshData,
    syncStatus,
    lastUpdatedAt,
    VERSION,
  } = useInventory();
  const { user } = useAuth();
  const { themeMode, setThemeMode } = useTheme();
  const { showToast } = useToast();
  const reduceMotion = useReducedMotion();

  const [hoveredTooltip, setHoveredTooltip] = useState<SidebarTooltipState | null>(null);
  const mobileCloseBtnRef = useRef<HTMLButtonElement>(null);

  const canViewDashboard = isFeatureEnabled(user, 'dashboard');
  const canViewCatalog = isFeatureEnabled(user, 'catalog_view');
  const canViewHistory = isFeatureEnabled(user, 'history_view') || isFeatureEnabled(user, 'stock_in_out');
  const canViewReports = isFeatureEnabled(user, 'reports_view');
  const canExportReports = isFeatureEnabled(user, 'reports_export');
  const canChecklist = isFeatureEnabled(user, 'checklist');
  const canAccessSettings = (
    [
      'setup_check',
      'setup_database',
      'setup_tunnel',
      'wa_alert_recipients',
      'integration_tickets',
      'users_manage',
      'sn_patterns',
      'security_audit',
    ] as FeatureKey[]
  ).some((fk) => isFeatureEnabled(user, fk));

  const handleExportExcelQuick = useCallback(async () => {
    try {
      const { exportProductsToExcel } = await import('../utils/excelExporter');
      exportProductsToExcel(products);
      showToast('File Excel katalog inventaris (.xlsx) sedang diunduh.', 'success');
    } catch (e: unknown) {
      showToast('Ekspor Excel belum bisa dimuat: ' + getErrorMessage(e), 'error');
    }
  }, [products, showToast]);

  const handleRefresh = useCallback(async () => {
    try {
      const ok = await refreshData({ showSkeleton: false, source: 'manual' });
      if (ok) {
        showToast('Data inventaris berhasil diperbarui.', 'success');
      }
    } catch (e: unknown) {
      showToast('Data belum bisa diperbarui: ' + getErrorMessage(e), 'error');
    }
  }, [refreshData, showToast]);

  const navigateWithReveal = useCallback(
    (e: React.MouseEvent<HTMLElement>, action: () => void) => {
      runPageTransition(action, centerOf(e.currentTarget));
    },
    []
  );

  // Tutup tooltip saat lebar sidebar berubah agar koordinat tidak basi
  useEffect(() => {
    setHoveredTooltip(null);
  }, [isDesktopExpanded]);

  // Tutup sidebar mobile saat Escape ditekan & fokuskan tombol tutup saat terbuka
  useEffect(() => {
    if (!isMobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobile();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileOpen, onCloseMobile]);

  const showDesktopTooltip = useCallback(
    (
      el: HTMLElement,
      payload: { id: string; label: string; description?: string; badgeText?: string },
      source: 'hover' | 'focus' = 'hover'
    ) => {
      if (typeof window === 'undefined' || window.innerWidth < 768) return;
      if (
        source === 'hover' &&
        typeof window.matchMedia === 'function' &&
        !window.matchMedia('(hover: hover) and (pointer: fine)').matches
      ) {
        return;
      }
      if (source === 'focus' && typeof el.matches === 'function' && !el.matches(':focus-visible')) {
        return;
      }
      const rect = el.getBoundingClientRect();
      const rawCenterY = rect.top + rect.height / 2;
      const clampedY = Math.max(36, Math.min(window.innerHeight - 36, rawCenterY));
      setHoveredTooltip({
        id: payload.id,
        label: payload.label,
        description: payload.description,
        badgeText: payload.badgeText,
        top: clampedY,
        left: rect.right + 12,
      });
    },
    []
  );

  const clearDesktopTooltip = useCallback(() => {
    setHoveredTooltip(null);
  }, []);

  const allPrimaryNavItems: SidebarMenuItem[] = [
    {
      id: 'dashboard',
      label: 'Home',
      description: 'Ringkasan stok & aktivitas gudang',
      icon: Home,
      iconColorClass: 'text-fg-muted',
      visible: canViewDashboard,
      tabId: 'dashboard',
    },
    {
      id: 'catalog',
      label: 'Catalog',
      description: 'Daftar produk, kategori, & Storage Box',
      icon: Package,
      iconColorClass: 'text-fg-muted',
      visible: canViewCatalog,
      tabId: 'catalog',
      badgeCount: lowOrOutCount,
    },
    {
      id: 'checklist',
      label: 'Bag Check',
      description: 'Pemeriksaan & audit tas kerja teknisi',
      icon: ClipboardCheck,
      iconColorClass: 'text-fg-muted',
      visible: canChecklist,
      tabId: 'checklist',
    },
    {
      id: 'activity',
      label: 'Reports & Activity',
      description: 'Riwayat transaksi & laporan operasional',
      icon: ArrowLeftRight,
      iconColorClass: 'text-fg-muted',
      visible: canViewHistory || canViewReports,
      tabId: 'reports-activity',
      reportsSubTabTarget: canViewHistory ? 'activity' : 'report',
    },
    {
      id: 'settings',
      label: 'Settings',
      description: 'Pengaturan sistem, database, akun, & integrasi',
      icon: Settings,
      iconColorClass: 'text-fg-muted',
      visible: canAccessSettings,
      tabId: 'settings',
    },
  ];
  const primaryNavItems: SidebarMenuItem[] = allPrimaryNavItems.filter(
    (item) => item.visible !== false
  );

  const allOperationalToolItems: SidebarMenuItem[] = [
    {
      id: 'report',
      label: 'Weekly Reports',
      description: 'Rekap mingguan & cetak laporan A4',
      icon: FileText,
      iconColorClass: 'text-fg-muted',
      visible: canViewReports,
      tabId: 'reports-activity',
      reportsSubTabTarget: 'report',
    },
    {
      id: 'label',
      label: 'Batch QR Labels',
      description: 'Cetak label QR massal ukuran A4',
      icon: Printer,
      iconColorClass: 'text-fg-muted',
      visible: canViewReports,
      onAction: () => onOpenLabelPrint?.(),
    },
    {
      id: 'excel',
      label: 'Catalog Excel Export',
      description: 'Unduh katalog stok ke berkas .xlsx',
      icon: FileSpreadsheet,
      iconColorClass: 'text-fg-muted',
      visible: canExportReports,
      onAction: () => {
        void handleExportExcelQuick();
      },
    },
    {
      id: 'mobile',
      label: 'Mobile Access & PWA',
      description: 'Akses lewat HP & pasang aplikasi PWA',
      icon: Smartphone,
      iconColorClass: 'text-fg-muted',
      onAction: onOpenMobileAccess,
    },
    {
      id: 'download',
      label: 'Download Source Code',
      description: 'Unduh arsip kode sumber aplikasi (.ZIP)',
      icon: Download,
      iconColorClass: 'text-fg-muted',
      onAction: onOpenDownload,
    },
  ];
  const operationalToolItems: SidebarMenuItem[] = allOperationalToolItems.filter(
    (item) => item.visible !== false
  );

  const isItemActive = (item: SidebarMenuItem): boolean => {
    if (!item.tabId) return false;
    if (item.tabId === 'reports-activity') {
      if (item.id === 'report') {
        return activeTab === 'reports-activity' && reportsSubTab === 'report';
      }
      if (item.id === 'activity') {
        return activeTab === 'reports-activity' && (reportsSubTab === 'activity' || !canViewReports);
      }
    }
    return activeTab === item.tabId;
  };

  const handleSelectMenuItem = (
    e: React.MouseEvent<HTMLButtonElement>,
    item: SidebarMenuItem,
    isMobileContext: boolean
  ) => {
    clearDesktopTooltip();
    if (item.tabId) {
      const targetTab = item.tabId;
      const targetSub = item.reportsSubTabTarget;
      if (isMobileContext) {
        onCloseMobile();
      }
      navigateWithReveal(e, () => {
        if (targetTab === 'reports-activity') {
          openReportsActivity(targetSub || 'activity');
        } else {
          setActiveTab(targetTab);
        }
      });
    } else {
      if (isMobileContext) {
        onCloseMobile();
      }
      item.onAction?.();
    }
  };

  const handleCycleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const idx = THEME_CYCLE_ORDER.indexOf(themeMode);
    const nextMode = THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length];
    const rect = e.currentTarget.getBoundingClientRect();
    setThemeMode(nextMode, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    clearDesktopTooltip();
  };

  const CurrentThemeIcon = themeMode === 'dark' ? Moon : themeMode === 'light' ? Sun : Monitor;
  const isSyncing = syncStatus === 'syncing';
  const lastRefreshText = lastUpdatedAt
    ? `Terakhir refresh ${formatWibTimeWithSeconds(lastUpdatedAt)}`
    : 'Auto-refresh tiap 5 menit';

  const renderMenuGroup = (
    groupTitle: string,
    items: SidebarMenuItem[],
    expanded: boolean,
    isMobileContext: boolean
  ) => {
    if (items.length === 0) return null;

    return (
      <div className="space-y-1">
        {expanded && (
          <div className="px-3 pb-1 text-xs font-semibold text-fg-muted select-none whitespace-nowrap overflow-hidden text-ellipsis">
            {groupTitle}
          </div>
        )}

        <div className="space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isItemActive(item);
            const hasAlertBadge = typeof item.badgeCount === 'number' && item.badgeCount > 0;
            const badgeLabel = hasAlertBadge ? `${item.badgeCount} alert` : undefined;

            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={expanded ? undefined : `${item.label}${badgeLabel ? ` (${badgeLabel})` : ''}`}
                onClick={(e) => handleSelectMenuItem(e, item, isMobileContext)}
                onMouseEnter={
                  !isMobileContext
                    ? (e) =>
                        showDesktopTooltip(e.currentTarget, {
                          id: item.id,
                          label: item.label,
                          description: item.description,
                          badgeText: badgeLabel,
                        })
                    : undefined
                }
                onMouseLeave={!isMobileContext ? clearDesktopTooltip : undefined}
                onFocus={
                  !isMobileContext
                    ? (e) =>
                        showDesktopTooltip(
                          e.currentTarget,
                          {
                            id: item.id,
                            label: item.label,
                            description: item.description,
                            badgeText: badgeLabel,
                          },
                          'focus'
                        )
                    : undefined
                }
                onBlur={!isMobileContext ? clearDesktopTooltip : undefined}
                className={`relative w-full flex items-center rounded-2xl text-xs transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  expanded
                    ? 'justify-between gap-2.5 px-3 min-h-[44px] md:min-h-[40px] py-2 text-left'
                    : 'justify-center px-0 min-h-[44px] py-2'
                } ${
                  active
                    ? 'bg-cta text-on-cta ui-shadow-1 font-semibold'
                    : 'text-fg-label [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)] font-medium'
                }`}
              >
                <span className={`flex items-center min-w-0 ${expanded ? 'gap-2.5' : 'justify-center'}`}>
                  <span className="relative inline-flex items-center justify-center shrink-0">
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        active ? 'text-on-cta' : item.iconColorClass
                      }`}
                    />
                    {!expanded && hasAlertBadge && (
                      <span
                        className="absolute -top-1 -right-1.5 w-2.5 h-2.5 rounded-full bg-amber-600 ring-2 ring-[var(--color-surface-card)]"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  {expanded && <span className="truncate whitespace-nowrap">{item.label}</span>}
                </span>

                {expanded && hasAlertBadge && (
                  <span className="text-xs font-mono font-semibold bg-warning-solid text-on-solid px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                    {item.badgeCount} alert
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* ===================================================================== */}
      {/* DESKTOP & TABLET (>= 768px): EXPANDING SIDEBAR PERMANEN               */}
      {/* ===================================================================== */}
      <motion.aside
        id="desktop-expanding-sidebar"
        aria-label="Navigasi Sidebar Utama"
        initial={false}
        animate={{
          width: isDesktopExpanded
            ? DESKTOP_SIDEBAR_EXPANDED_WIDTH
            : DESKTOP_SIDEBAR_COLLAPSED_WIDTH,
        }}
        transition={
          reduceMotion
            ? { duration: 0 }
            : { duration: 0.24, ease: [0.16, 1, 0.3, 1] }
        }
        className="no-print hidden md:flex flex-col sticky top-0 h-[100dvh] shrink-0 z-30 bg-[var(--color-surface-card)] border-r border-[var(--color-border-subtle)] ui-shadow-1 overflow-x-hidden"
      >
        {/* Brand & Expand/Collapse Toggle */}
        <div className="h-16 shrink-0 border-b border-[var(--color-border-subtle)]">
          {isDesktopExpanded ? (
            <button
              type="button"
              onClick={() => {
                clearDesktopTooltip();
                onToggleDesktopExpanded();
              }}
              onMouseEnter={(e) =>
                showDesktopTooltip(e.currentTarget, {
                  id: 'sidebar-collapse',
                  label: 'Ciutkan Sidebar',
                  description: 'Tampilkan mode ikon ringkas',
                })
              }
              onMouseLeave={clearDesktopTooltip}
              onFocus={(e) =>
                showDesktopTooltip(
                  e.currentTarget,
                  {
                    id: 'sidebar-collapse',
                    label: 'Ciutkan Sidebar',
                    description: 'Tampilkan mode ikon ringkas',
                  },
                  'focus'
                )
              }
              onBlur={clearDesktopTooltip}
              aria-label="Ciutkan sidebar menjadi mode ikon"
              aria-expanded={true}
              className="group w-full h-full px-3.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-white dark:bg-slate-100 border border-line/90 dark:border-slate-300/50 shadow-xs flex items-center justify-center p-1 overflow-hidden shrink-0">
                  <img
                    src="/logo-128.webp"
                    alt="FieldOps IT Logo"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-fg tracking-tight leading-tight font-display truncate">
                    FieldOps IT
                  </div>
                  <div className="text-xs text-fg-muted truncate leading-tight mt-0.5">
                    Inventaris Lapangan
                  </div>
                </div>
              </div>

              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-fg-muted group-hover:text-fg transition-colors"
              >
                <PanelLeftClose className="w-4 h-4" />
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                clearDesktopTooltip();
                onToggleDesktopExpanded();
              }}
              onMouseEnter={(e) =>
                showDesktopTooltip(e.currentTarget, {
                  id: 'sidebar-expand',
                  label: 'Lebarkan Sidebar',
                  description: 'Tampilkan label menu lengkap',
                })
              }
              onMouseLeave={clearDesktopTooltip}
              onFocus={(e) =>
                showDesktopTooltip(
                  e.currentTarget,
                  {
                    id: 'sidebar-expand',
                    label: 'Lebarkan Sidebar',
                    description: 'Tampilkan label menu lengkap',
                  },
                  'focus'
                )
              }
              onBlur={clearDesktopTooltip}
              aria-label="Lebarkan sidebar menu"
              aria-expanded={false}
              className="group relative w-full h-full flex items-center justify-center transition-colors cursor-pointer [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
            >
              <div className="w-9 h-9 rounded-full bg-white dark:bg-slate-100 border border-line/90 dark:border-slate-300/50 shadow-xs flex items-center justify-center p-1 overflow-hidden transition-opacity group-hover:opacity-0">
                <img
                  src="/logo-128.webp"
                  alt="FieldOps IT"
                  className="w-full h-full object-contain"
                />
              </div>
              <PanelLeftOpen className="w-4 h-4 text-fg-label absolute opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          )}
        </div>

        {/* Menu Groups (Navigasi Utama + Alat Operasional, tanpa dropdown bersarang) */}
        <nav
          aria-label="Menu Aplikasi Desktop"
          onScroll={clearDesktopTooltip}
          className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3 space-y-4"
        >
          {renderMenuGroup('Navigasi Utama', primaryNavItems, isDesktopExpanded, false)}

          {primaryNavItems.length > 0 && operationalToolItems.length > 0 && (
            <div className="border-t border-[var(--color-border-subtle)] mx-1" aria-hidden="true" />
          )}

          {renderMenuGroup('Alat Operasional', operationalToolItems, isDesktopExpanded, false)}
        </nav>

        {/* Sidebar Footer (Tema, Status Refresh WIB, & Versi) */}
        <div className="shrink-0 border-t border-[var(--color-border-subtle)]">
          {isDesktopExpanded ? (
            <>
              <ThemeSelector variant="default" />
              <div className="bg-inset dark:bg-[var(--color-surface-hover)]/70 px-3 py-2.5 border-t border-[var(--color-border-subtle)] space-y-2 text-xs">
                <DataSyncStatus variant="dropdown" />
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--color-border-subtle)]">
                  <button
                    type="button"
                    onClick={() => {
                      clearDesktopTooltip();
                      onOpenGoLive();
                    }}
                    onMouseEnter={(e) =>
                      showDesktopTooltip(e.currentTarget, {
                        id: 'sidebar-version',
                        label: `FieldOps IT v${VERSION}`,
                        description: 'Buka status uji & kesiapan sistem',
                      })
                    }
                    onMouseLeave={clearDesktopTooltip}
                    className="font-mono text-xs font-semibold text-success bg-success-soft hover:bg-[var(--color-success-hover)] border border-[var(--color-success-border)] px-2 py-0.5 rounded-full transition-colors cursor-pointer tabular-nums"
                  >
                    v{VERSION}
                  </button>

                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      clearDesktopTooltip();
                      void handleRefresh();
                    }}
                    leftIcon={<RotateCcw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />}
                    disabled={isSyncing}
                  >
                    Refresh
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="py-2.5 px-2 flex flex-col items-center gap-1.5 bg-[var(--color-surface-card)]">
              <IconButton
                variant="ghost"
                size="md"
                onClick={handleCycleTheme}
                onMouseEnter={(e) =>
                  showDesktopTooltip(e.currentTarget, {
                    id: 'sidebar-theme-cycle',
                    label: `Tema: ${THEME_DISPLAY_LABEL[themeMode]}`,
                    description: 'Klik untuk ganti mode tampilan',
                  })
                }
                onMouseLeave={clearDesktopTooltip}
                onFocus={(e) =>
                  showDesktopTooltip(
                    e.currentTarget,
                    {
                      id: 'sidebar-theme-cycle',
                      label: `Tema: ${THEME_DISPLAY_LABEL[themeMode]}`,
                      description: 'Klik untuk ganti mode tampilan',
                    },
                    'focus'
                  )
                }
                onBlur={clearDesktopTooltip}
                aria-label={`Ganti tema tampilan (saat ini ${THEME_DISPLAY_LABEL[themeMode]})`}
                className="!min-w-[44px] !min-h-[44px]"
              >
                <CurrentThemeIcon className="w-4 h-4" />
              </IconButton>

              <IconButton
                variant="ghost"
                size="md"
                disabled={isSyncing}
                onClick={() => {
                  clearDesktopTooltip();
                  void handleRefresh();
                }}
                onMouseEnter={(e) =>
                  showDesktopTooltip(e.currentTarget, {
                    id: 'sidebar-refresh',
                    label: isSyncing ? 'Memperbarui Data...' : 'Perbarui Data',
                    description: lastRefreshText,
                  })
                }
                onMouseLeave={clearDesktopTooltip}
                onFocus={(e) =>
                  showDesktopTooltip(
                    e.currentTarget,
                    {
                      id: 'sidebar-refresh',
                      label: isSyncing ? 'Memperbarui Data...' : 'Perbarui Data',
                      description: lastRefreshText,
                    },
                    'focus'
                  )
                }
                onBlur={clearDesktopTooltip}
                aria-label="Perbarui data inventaris sekarang"
                className="!min-w-[44px] !min-h-[44px]"
              >
                <RotateCcw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-warning' : ''}`} />
              </IconButton>

              <button
                type="button"
                onClick={() => {
                  clearDesktopTooltip();
                  onOpenGoLive();
                }}
                onMouseEnter={(e) =>
                  showDesktopTooltip(e.currentTarget, {
                    id: 'sidebar-version-compact',
                    label: `FieldOps IT v${VERSION}`,
                    description: 'Lihat status kesiapan sistem',
                  })
                }
                onMouseLeave={clearDesktopTooltip}
                onFocus={(e) =>
                  showDesktopTooltip(
                    e.currentTarget,
                    {
                      id: 'sidebar-version-compact',
                      label: `FieldOps IT v${VERSION}`,
                      description: 'Lihat status kesiapan sistem',
                    },
                    'focus'
                  )
                }
                onBlur={clearDesktopTooltip}
                aria-label={`Status uji versi v${VERSION}`}
                className="font-mono text-xs font-semibold text-accent-text px-1.5 py-1 rounded-full [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer tabular-nums"
              >
                v{VERSION}
              </button>
            </div>
          )}
        </div>
      </motion.aside>

      {/* ===================================================================== */}
      {/* DESKTOP HOVER TOOLTIP (Layer Atas Terkoordinat, Tidak Terpotong Clip) */}
      {/* ===================================================================== */}
      <AnimatePresence>
        {hoveredTooltip && (
          <motion.div
            key={hoveredTooltip.id}
            role="tooltip"
            initial={reduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -4 }}
            transition={{ duration: reduceMotion ? 0 : 0.12, ease: 'easeOut' }}
            style={{
              top: hoveredTooltip.top,
              left: hoveredTooltip.left,
            }}
            className="no-print hidden md:block fixed -translate-y-1/2 z-[65] pointer-events-none max-w-[240px]"
          >
            <div className="bg-slate-900 text-white dark:bg-[var(--color-surface-dropdown)] dark:text-fg border border-slate-700/60 dark:border-line rounded-xl px-3 py-2 ui-shadow-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold whitespace-nowrap">
                  {hoveredTooltip.label}
                </span>
                {hoveredTooltip.badgeText && (
                  <span className="text-xs font-mono font-semibold bg-warning-solid text-on-solid px-1.5 py-0.5 rounded-full tabular-nums whitespace-nowrap">
                    {hoveredTooltip.badgeText}
                  </span>
                )}
              </div>
              {hoveredTooltip.description && (
                <div className="text-xs text-slate-300 dark:text-fg-muted mt-0.5 leading-snug">
                  {hoveredTooltip.description}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===================================================================== */}
      {/* MOBILE (< 768px): PUSH SIDEBAR PANEL PENUH TINGGI                     */}
      {/* ===================================================================== */}
      <motion.aside
        id="mobile-push-sidebar"
        aria-label="Menu Navigasi Mobile"
        aria-hidden={!isMobileOpen}
        initial={false}
        animate={{ x: isMobileOpen ? 0 : -MOBILE_SIDEBAR_WIDTH }}
        transition={
          reduceMotion
            ? { duration: 0 }
            : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }
        }
        style={{ width: MOBILE_SIDEBAR_WIDTH }}
        className={`no-print md:hidden fixed inset-y-0 left-0 z-50 flex flex-col bg-[var(--color-surface-card)] border-r border-[var(--color-border-subtle)] ui-shadow-4 ${
          isMobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {/* Header Sidebar Mobile: seluruh area termasuk ikon aplikasi menutup sidebar */}
        <button
          ref={mobileCloseBtnRef}
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu navigasi"
          className="h-16 w-full shrink-0 px-3.5 flex items-center justify-between gap-2 text-left bg-slate-900 dark:bg-[var(--color-surface-hover)] text-white border-b border-transparent dark:border-[var(--color-border-subtle)] cursor-pointer transition-colors active:bg-slate-800 dark:active:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-white border border-line/80 flex items-center justify-center p-1 overflow-hidden shrink-0">
              <img
                src="/logo-128.webp"
                alt="FieldOps IT Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-sm font-display leading-tight truncate">
                FieldOps IT
              </div>
              <div className="text-xs text-slate-300 leading-tight truncate mt-0.5">
                Navigasi &amp; Alat
              </div>
            </div>
          </div>

          <span
            aria-hidden="true"
            className="w-11 h-11 rounded-full flex items-center justify-center text-slate-200 shrink-0"
          >
            <X className="w-5 h-5" />
          </span>
        </button>

        {/* Daftar Menu Mobile (Grup Navigasi Utama & Alat Operasional) */}
        <nav
          aria-label="Menu Aplikasi Mobile"
          className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4"
        >
          {renderMenuGroup('Navigasi Utama', primaryNavItems, true, true)}

          {primaryNavItems.length > 0 && operationalToolItems.length > 0 && (
            <div className="border-t border-[var(--color-border-subtle)] mx-1" aria-hidden="true" />
          )}

          {renderMenuGroup('Alat Operasional', operationalToolItems, true, true)}
        </nav>

        {/* Footer Sidebar Mobile */}
        <div
          className="shrink-0 border-t border-[var(--color-border-subtle)]"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <ThemeSelector variant="default" />
          <div className="bg-inset dark:bg-[var(--color-surface-hover)]/70 p-3 border-t border-[var(--color-border-subtle)] space-y-2.5 text-xs">
            <DataSyncStatus variant="dropdown" />
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--color-border-subtle)]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onOpenGoLive();
                  }}
                  className="font-mono text-xs font-semibold text-success bg-success-soft border border-[var(--color-success-border)] px-2 py-0.5 rounded-full tabular-nums"
                >
                  v{VERSION}
                </button>
                <span className="text-xs text-fg-muted font-medium">
                  FieldOps IT
                </span>
              </div>

              <Button
                variant="ghost"
                size="xs"
                disabled={isSyncing}
                onClick={() => {
                  onCloseMobile();
                  void handleRefresh();
                }}
                leftIcon={<RotateCcw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />}
              >
                Refresh
              </Button>
            </div>
          </div>
        </div>
      </motion.aside>
    </>
  );
};
