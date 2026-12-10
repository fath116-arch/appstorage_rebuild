/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { runPageTransition, centerOf } from '../utils/pageTransition';
import { MobileBottomNav } from './MobileBottomNav';
import { SlidingTab, SlidingTabsTrack } from './common/SlidingTabs';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { TabType, useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  Package,
  ArrowLeftRight,
  FileText,
  ChevronDown,
  RotateCcw,
  Download,
  Home,
  Smartphone,
  ShieldCheck,
  FileSpreadsheet,
  LogOut,
  Printer,
  ClipboardCheck,
  Settings,
  Search,
  X,
  Box as BoxIcon,
  QrCode,
  LucideIcon
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeSelector } from './ThemeSelector';
import {
  FeatureKey,
  getRoleDisplayLabel,
  isFeatureEnabled
} from '../utils/permissions';
import { getErrorMessage } from '../utils/errorUtils';
import { Button, IconButton } from './common/Button';
import { StatusPill } from './common/CardKit';
import { DataSyncStatus } from './common/DataSyncStatus';
import { EmptyState } from './common/EmptyState';

interface NavbarProps {
  onOpenUserModal: () => void;
  onOpenDownload: () => void;
  onOpenGoLive: () => void;
  onOpenMobileAccess: () => void;
  onOpenMobileInputSheet?: () => void;
  onOpenWhatsApp?: () => void;
  onOpenSecurityReport?: () => void;
  onOpenRestore?: () => void;
  onOpenLabelPrint?: () => void;
  onOpenSNPatterns?: () => void;
}

interface NavTabConfig {
  id: TabType;
  label: string;
  mobileLabel: string;
  icon: LucideIcon;
  showOnDesktop: boolean;
  showOnMobile: boolean;
}

interface MainMenuItemConfig {
  id: string;
  label: string;
  icon: LucideIcon;
  iconColorClass: string;
  visible?: boolean;
  tabId?: TabType;
  reportsSubTabTarget?: 'report' | 'activity';
  badgeCount?: number;
  onAction?: () => void;
}

const PRIMARY_TABS: NavTabConfig[] = [
  { id: 'dashboard', label: 'Home', mobileLabel: 'Home', icon: Home, showOnDesktop: true, showOnMobile: true },
  { id: 'catalog', label: 'Catalog', mobileLabel: 'Catalog', icon: Package, showOnDesktop: true, showOnMobile: true },
  { id: 'checklist', label: 'Bag Check', mobileLabel: 'Bag Check', icon: ClipboardCheck, showOnDesktop: true, showOnMobile: true },
  { id: 'reports-activity', label: 'Reports & Activity', mobileLabel: 'Reports', icon: FileText, showOnDesktop: true, showOnMobile: true },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings, showOnDesktop: true, showOnMobile: false },
];

export const Navbar: React.FC<NavbarProps> = ({
  onOpenUserModal,
  onOpenDownload,
  onOpenGoLive,
  onOpenMobileAccess,
  onOpenMobileInputSheet,
  onOpenLabelPrint,
}) => {
  const {
    activeTab,
    setActiveTab,
    reportsSubTab,
    openReportsActivity,
    openSettingsSection,
    globalSearchQuery,
    setGlobalSearchQuery,
    setCatalogJumpTarget,
    products,
    boxes,
    transactions,
    lowOrOutCount,
    refreshData,
    VERSION
  } = useInventory();

  // Pindah halaman dengan lingkaran melebar dari elemen navbar yang diklik.
  const navigateWithReveal = (e: React.MouseEvent<HTMLElement>, action: () => void) => {
    runPageTransition(action, centerOf(e.currentTarget));
  };
  const { showToast } = useToast();
  const { user, logout } = useAuth();

  const canManageUsers = isFeatureEnabled(user, 'users_manage');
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

  const isTabVisible = (tabId: TabType): boolean => {
    if (tabId === 'dashboard') return canViewDashboard;
    if (tabId === 'catalog') return canViewCatalog;
    if (tabId === 'checklist') return canChecklist;
    if (tabId === 'reports-activity') return canViewReports || canViewHistory;
    if (tabId === 'settings') return canAccessSettings;
    return true;
  };

  // Tab untuk bar bawah mobile: dibagi dua, slot tengah diisi tombol Input & Scan.
  const mobileTabs = PRIMARY_TABS.filter((tab) => tab.showOnMobile && isTabVisible(tab.id));
  const mobileSplitIdx = Math.ceil(mobileTabs.length / 2);
  const mobileLeftTabs = mobileTabs.slice(0, mobileSplitIdx);
  const mobileRightTabs = mobileTabs.slice(mobileSplitIdx);

  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const closeAllDropdowns = () => {
    setAppMenuOpen(false);
    setUserDropdownOpen(false);
    setSearchFocused(false);
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const quickResults = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) {
      return { products: [], boxes: [], transactions: [], reports: [] };
    }

    const matchedProducts = canViewCatalog
      ? products
          .filter(
            (p) =>
              p.nama.toLowerCase().includes(q) ||
              (p.jenis_nama || '').toLowerCase().includes(q) ||
              (p.prefix_id || '').toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];

    const matchedBoxes = canViewCatalog
      ? boxes
          .filter(
            (b) =>
              String(b.kode || '').toLowerCase().includes(q) ||
              String(b.keterangan || '').toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];

    const matchedTransactions = canViewHistory
      ? transactions
          .filter((tx) => {
            const ref = (tx.reference_number || '').toLowerCase();
            const itemName = (tx.item_name || '').toLowerCase();
            const sku = (tx.item_sku || '').toLowerCase();
            const actor = (tx.actor_nama || tx.performed_by || '').toLowerCase();
            const dest = (tx.recipient_destination || '').toLowerCase();
            const notes = (tx.notes || '').toLowerCase();
            return (
              ref.includes(q) ||
              itemName.includes(q) ||
              sku.includes(q) ||
              actor.includes(q) ||
              dest.includes(q) ||
              notes.includes(q)
            );
          })
          .slice(0, 4)
      : [];

    const matchedReports: Array<{ key: string; name: string; sku: string; stok: number; unit: string }> = [];
    if (canViewReports) {
      for (const p of products) {
        const sku = p.prefix_id || `PROD-${p.id}`;
        if (
          p.nama.toLowerCase().includes(q) ||
          sku.toLowerCase().includes(q) ||
          (p.jenis_nama || '').toLowerCase().includes(q)
        ) {
          matchedReports.push({
            key: `p-${p.id}`,
            name: p.nama,
            sku,
            stok: Number(p.total_stok || 0),
            unit: p.mode_stok === 'roll_meter' ? 'roll' : (p.tipe_stok || 'unit')
          });
        }
        if (matchedReports.length >= 4) break;
      }
    }

    return {
      products: matchedProducts,
      boxes: matchedBoxes,
      transactions: matchedTransactions,
      reports: matchedReports
    };
  }, [globalSearchQuery, products, boxes, transactions, canViewCatalog, canViewHistory, canViewReports]);

  const totalQuickMatches =
    quickResults.products.length +
    quickResults.boxes.length +
    quickResults.transactions.length +
    quickResults.reports.length;

  const showQuickDropdown = searchFocused && globalSearchQuery.trim().length > 0;

  const handleExportExcelQuick = async () => {
    try {
      const { exportProductsToExcel } = await import('../utils/excelExporter');
      exportProductsToExcel(products);
      showToast('File Excel katalog inventaris (.xlsx) sedang diunduh.', 'success');
    } catch (e: unknown) {
      showToast('Ekspor Excel belum bisa dimuat: ' + getErrorMessage(e), 'error');
    }
  };

  const handleRefresh = async () => {
    try {
      const ok = await refreshData({ showSkeleton: false, source: 'manual' });
      if (ok) {
        showToast('Data inventaris berhasil diperbarui.', 'success');
      }
    } catch (e: unknown) {
      showToast('Data belum bisa diperbarui: ' + getErrorMessage(e), 'error');
    }
  };

  // Daftar datar dropdown utama terurut dari yang paling sering hingga paling jarang diakses
  const mainMenuItems: MainMenuItemConfig[] = [
    {
      id: 'dashboard',
      label: 'Home',
      icon: Home,
      iconColorClass: 'text-slate-700 dark:text-slate-300',
      visible: canViewDashboard,
      tabId: 'dashboard',
    },
    {
      id: 'catalog',
      label: 'Catalog',
      icon: Package,
      iconColorClass: 'text-blue-600 dark:text-blue-400',
      visible: canViewCatalog,
      tabId: 'catalog',
      badgeCount: lowOrOutCount,
    },
    {
      id: 'activity',
      label: 'Reports & Activity',
      icon: ArrowLeftRight,
      iconColorClass: 'text-emerald-600 dark:text-emerald-400',
      visible: canViewHistory,
      tabId: 'reports-activity',
      reportsSubTabTarget: 'activity',
    },
    {
      id: 'checklist',
      label: 'Bag Check',
      icon: ClipboardCheck,
      iconColorClass: 'text-amber-600 dark:text-amber-400',
      visible: canChecklist,
      tabId: 'checklist',
    },
    {
      id: 'report',
      label: 'Weekly Reports',
      icon: FileText,
      iconColorClass: 'text-indigo-600 dark:text-indigo-400',
      visible: canViewReports,
      tabId: 'reports-activity',
      reportsSubTabTarget: 'report',
    },
    {
      id: 'label',
      label: 'Batch QR Labels',
      icon: Printer,
      iconColorClass: 'text-indigo-600 dark:text-indigo-400',
      visible: canViewReports,
      onAction: () => onOpenLabelPrint?.(),
    },
    {
      id: 'excel',
      label: 'Catalog Excel Export',
      icon: FileSpreadsheet,
      iconColorClass: 'text-emerald-600 dark:text-emerald-400',
      visible: canExportReports,
      onAction: () => { void handleExportExcelQuick(); },
    },
    {
      id: 'mobile',
      label: 'Mobile Access & PWA',
      icon: Smartphone,
      iconColorClass: 'text-teal-600 dark:text-teal-400',
      onAction: onOpenMobileAccess,
    },
    {
      id: 'download',
      label: 'Download Source Code',
      icon: Download,
      iconColorClass: 'text-blue-600 dark:text-blue-400',
      onAction: onOpenDownload,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
      iconColorClass: 'text-teal-600 dark:text-teal-400',
      visible: canAccessSettings,
      tabId: 'settings',
    },
  ];

  const visibleMainMenuItems = mainMenuItems.filter(item => item.visible !== false);

  const renderQuickResultsDropdown = () => (
    <div className="absolute left-0 right-0 sm:w-96 mt-2 ui-surface-dropdown rounded-3xl border z-[65] overflow-hidden max-h-[65vh] overflow-y-auto">
      <div className="px-3 py-2 bg-slate-50 dark:bg-[var(--color-surface-hover)]/80 border-b border-slate-100 dark:border-slate-600/40 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Hasil cepat untuk &ldquo;<strong className="text-slate-800 dark:text-slate-200">{globalSearchQuery.trim()}</strong>&rdquo;</span>
        <span className="font-mono tabular-nums">{totalQuickMatches} item</span>
      </div>

      {totalQuickMatches === 0 ? (
        <EmptyState
          size="md"
          className="p-6"
          description="Tidak ada data yang cocok di Katalog, Box, Log Aktivitas, atau Laporan. Ubah kata kunci pencarian Anda."
        />
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-600/40 text-xs">
          {quickResults.products.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Package className="w-3 h-3 text-blue-500" />
                <span>Katalog Produk</span>
              </div>
              {quickResults.products.map((p) => (
                <button
                  key={`qs-prod-${p.id}`}
                  type="button"
                  onClick={() => {
                    setCatalogJumpTarget({ subTab: 'produk', produkId: p.id });
                    setActiveTab('catalog');
                    setSearchFocused(false);
                    setMobileSearchOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-2xl hover:bg-slate-50 dark:hover:bg-[var(--color-surface-hover)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{p.nama}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {p.jenis_nama || 'Umum'} · {p.mode_stok === 'roll_meter' && p.cable_summary
                        ? `${p.cable_summary.total_meter.toLocaleString('id-ID')} m`
                        : p.prefix_id || p.tipe_stok || 'unit'}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                    {p.total_stok ?? 0} {p.mode_stok === 'roll_meter' ? 'roll' : (p.tipe_stok || 'unit')}
                  </span>
                </button>
              ))}
            </div>
          )}

          {quickResults.boxes.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <BoxIcon className="w-3 h-3 text-emerald-500" />
                <span>Storage Box</span>
              </div>
              {quickResults.boxes.map((b) => (
                <button
                  key={`qs-box-${b.id}`}
                  type="button"
                  onClick={() => {
                    setCatalogJumpTarget({ subTab: 'boxes', boxId: b.id });
                    setActiveTab('catalog');
                    setSearchFocused(false);
                    setMobileSearchOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-2xl hover:bg-slate-50 dark:hover:bg-[var(--color-surface-hover)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-slate-900 dark:text-white truncate">{b.kode}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {b.keterangan || 'Lokasi penyimpanan'}
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                    {b.total_item ?? 0} item
                  </span>
                </button>
              ))}
            </div>
          )}

          {quickResults.transactions.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <ArrowLeftRight className="w-3 h-3 text-emerald-500" />
                <span>Log Aktivitas</span>
              </div>
              {quickResults.transactions.map((tx) => (
                <button
                  key={`qs-tx-${tx.id_aktivitas}`}
                  type="button"
                  onClick={() => {
                    openReportsActivity('activity');
                    setSearchFocused(false);
                    setMobileSearchOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-2xl hover:bg-slate-50 dark:hover:bg-[var(--color-surface-hover)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {tx.item_name || tx.reference_number || tx.id_aktivitas}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                      {tx.reference_number || tx.id_aktivitas} · {tx.actor_nama || tx.performed_by || '-'}
                    </div>
                  </div>
                  <span className={`font-mono text-xs font-semibold shrink-0 tabular-nums ${
                    tx.type === 'IN' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'
                  }`}>
                    {tx.type === 'IN' ? `+${tx.quantity}` : tx.type === 'OUT' ? `-${tx.quantity}` : tx.quantity}
                  </span>
                </button>
              ))}
            </div>
          )}

          {quickResults.reports.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FileText className="w-3 h-3 text-indigo-500" />
                <span>Laporan Mingguan</span>
              </div>
              {quickResults.reports.map((rep) => (
                <button
                  key={`qs-rep-${rep.key}`}
                  type="button"
                  onClick={() => {
                    openReportsActivity('report');
                    setSearchFocused(false);
                    setMobileSearchOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-2xl hover:bg-slate-50 dark:hover:bg-[var(--color-surface-hover)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{rep.name}</div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">{rep.sku}</div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0 tabular-nums">
                    {rep.stok} {rep.unit}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Top Header */}
      <header className="no-print sticky top-0 z-30 glass transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-2 sm:gap-3">

            {/* Zone 1: Brand Logo & Master Dropdown Menu */}
            <div className="relative shrink-0">
              <button
                onClick={() => {
                  const nextState = !appMenuOpen;
                  closeAllDropdowns();
                  setAppMenuOpen(nextState);
                }}
                className="flex items-center gap-2 p-1 sm:pl-1.5 sm:pr-3 sm:py-1 rounded-full hover:bg-slate-900/5 dark:hover:bg-slate-800/60 transition-all group border border-transparent focus:outline-hidden"
                aria-label="Buka Menu Dropdown Aplikasi FieldOps IT"
                title="Klik untuk membuka Menu Navigasi & Alat"
              >
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white dark:bg-slate-100 border border-slate-200/90 dark:border-slate-300/50 shadow-xs flex items-center justify-center p-1 overflow-hidden shrink-0 group-hover:scale-105 transition-transform">
                  <img
                    src="/logo-128.webp"
                    alt="FieldOps IT Logo"
                    className="w-full h-full object-contain"
                  />
                </div>

                <span className="hidden sm:inline-block font-semibold text-base text-slate-900 dark:text-white tracking-tight leading-none font-display whitespace-nowrap">
                  FieldOps IT
                </span>

                <ChevronDown className={`w-4 h-4 text-slate-500 dark:text-slate-400 transition-transform duration-200 ${appMenuOpen ? 'rotate-180 text-slate-900 dark:text-white' : 'group-hover:text-slate-700 dark:group-hover:text-slate-300'}`} />
              </button>

              {/* Master Dropdown Menu (Daftar Datar Tanpa Pengelompokan) */}
              {appMenuOpen && (
                <>
                  <div className="fixed inset-0 z-[64]" onClick={closeAllDropdowns} />
                  <div className="absolute left-0 mt-2 w-80 sm:w-88 ui-surface-dropdown rounded-3xl border z-[65] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 transition-colors">

                    {/* Header Banner inside Dropdown */}
                    <div className="bg-slate-900 dark:bg-[var(--color-surface-hover)] text-white p-3.5 flex items-center justify-between gap-2 border-b border-transparent dark:border-slate-600/40">
                      <div>
                        <div className="font-semibold text-sm flex items-center gap-2 font-display">
                          <Package className="w-4 h-4 text-emerald-400" />
                          <span>FieldOps IT</span>
                        </div>
                        <p className="text-xs text-slate-300 mt-0.5">
                          Navigasi &amp; Alat Operasional
                        </p>
                      </div>
                      <span className="text-xs font-mono font-semibold text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded tabular-nums">
                        v{VERSION}
                      </span>
                    </div>

                    {/* Flat Menu List Ordered by Access Frequency */}
                    <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
                      {visibleMainMenuItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = item.tabId
                          ? item.tabId === 'reports-activity'
                            ? activeTab === 'reports-activity' && reportsSubTab === item.reportsSubTabTarget
                            : activeTab === item.tabId
                          : false;

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={(e) => {
                              if (item.tabId) {
                                navigateWithReveal(e, () => {
                                  if (item.tabId === 'reports-activity') {
                                    openReportsActivity(item.reportsSubTabTarget || 'report');
                                  } else if (item.tabId) {
                                    setActiveTab(item.tabId);
                                  }
                                  closeAllDropdowns();
                                });
                              } else {
                                closeAllDropdowns();
                                item.onAction?.();
                              }
                            }}
                            className={`w-full text-left px-3 py-2.5 rounded-2xl text-xs flex items-center justify-between gap-2.5 transition-colors whitespace-nowrap ${
                              isActive
                                ? 'bg-slate-900 text-white dark:bg-emerald-700 ui-shadow-1 font-semibold'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[var(--color-surface-hover)] font-medium'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : item.iconColorClass}`} />
                              <span className="truncate">{item.label}</span>
                            </div>
                            {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                              <span className="text-xs font-mono font-semibold bg-amber-700 text-white px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                                {item.badgeCount} alert
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Theme Selector Section inside Dropdown */}
                    <ThemeSelector variant="default" />

                    {/* Sub Dropdown Footer Area */}
                    <div className="bg-slate-50 dark:bg-[var(--color-surface-hover)]/70 p-3 border-t border-slate-200 dark:border-slate-600/40 space-y-2.5 text-xs">
                      <DataSyncStatus variant="dropdown" />
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-600/30">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => { closeAllDropdowns(); onOpenGoLive(); }}
                            className="font-mono text-xs font-semibold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 px-2 py-0.5 rounded transition-colors flex items-center gap-1.5"
                            title={`Klik untuk membuka Status Uji Versi v${VERSION}`}
                          >
                            <span>v{VERSION}</span>
                          </button>
                          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">FieldOps IT</span>
                        </div>

                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => { closeAllDropdowns(); void handleRefresh(); }}
                          leftIcon={<RotateCcw className="w-3 h-3" />}
                          title="Perbarui Data Sekarang"
                        >
                          Refresh
                        </Button>
                      </div>
                    </div>

                  </div>
                </>
              )}
            </div>

            {/* Zone 2A: Global Search Bar (Desktop & Tablet md+) */}
            <div ref={searchContainerRef} className="hidden md:block relative flex-1 max-w-xs lg:max-w-sm">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={globalSearchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setGlobalSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Cari produk, box, nomor seri (SN), transaksi..."
                  aria-label="Pencarian Global FieldOps IT"
                  className="w-full pl-9 pr-8 py-1.5 min-h-[36px] text-base md:text-xs bg-slate-100/90 dark:bg-[var(--color-surface-elevated)] border border-slate-200 dark:border-slate-600/50 rounded-full text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-400 focus:bg-white dark:focus:bg-[var(--color-surface-hover)] focus:outline-hidden focus:border-emerald-600 dark:focus:border-emerald-400 transition-colors ui-shadow-1"
                />
                {globalSearchQuery && (
                  <IconButton
                    size="xs"
                    onClick={() => {
                      setGlobalSearchQuery('');
                      setSearchFocused(false);
                    }}
                    aria-label="Hapus pencarian global"
                    className="absolute right-2 top-1/2 -translate-y-1/2"
                  >
                    <X className="w-3.5 h-3.5" />
                  </IconButton>
                )}
              </div>

              {showQuickDropdown && renderQuickResultsDropdown()}
            </div>

            {/* Zone 2B: Quick Desktop Nav Links */}
            <nav className="hidden xl:flex items-center text-xs font-semibold shrink-0" aria-label="Halaman utama">
              <SlidingTabsTrack className="flex items-center gap-0.5 p-1 rounded-full bg-slate-100/80 dark:bg-[var(--color-surface-elevated)] border border-slate-200/70 dark:border-slate-600/40 ui-shadow-1">
                {PRIMARY_TABS.filter(tab => tab.showOnDesktop && isTabVisible(tab.id)).map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <SlidingTab
                      key={tab.id}
                      active={isActive}
                      onClick={(e) => navigateWithReveal(e, () => { setActiveTab(tab.id); closeAllDropdowns(); })}
                      className="px-3 py-1.5 rounded-full flex items-center gap-1.5 whitespace-nowrap"
                      activeClassName="text-white font-semibold"
                      inactiveClassName="text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                      {tab.id === 'catalog' && lowOrOutCount > 0 && (
                        <span className="text-xs font-mono font-semibold bg-amber-700 text-white px-1.5 py-0.5 rounded-full tabular-nums">
                          {lowOrOutCount}
                        </span>
                      )}
                    </SlidingTab>
                  );
                })}
              </SlidingTabsTrack>
            </nav>

            {/* Zone 3: Mobile Search Trigger + PWA + User Profile */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Mobile Search Toggle (< md) */}
              <IconButton
                variant={mobileSearchOpen || globalSearchQuery ? 'emerald-soft' : 'secondary'}
                onClick={() => {
                  const next = !mobileSearchOpen;
                  setMobileSearchOpen(next);
                  setSearchFocused(next);
                }}
                aria-label="Cari di aplikasi"
                className="md:hidden min-w-[44px] min-h-[44px] ui-shadow-1"
              >
                {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </IconButton>

              {/* Status Last Refresh + Trigger Refresh Cepat (md+) */}
              <DataSyncStatus variant="topbar" />

              {/* PWA In-App Install Prompt */}
              <PWAInstallButton />

              {/* User Profile & Role Quick Badge */}
              {user && (
                <div className="relative">
                  <button
                    onClick={() => {
                      const next = !userDropdownOpen;
                      closeAllDropdowns();
                      setUserDropdownOpen(next);
                    }}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-slate-900/5 dark:bg-[var(--color-surface-elevated)] hover:bg-slate-900/10 dark:hover:bg-[var(--color-surface-hover)] border border-slate-900/10 dark:border-slate-600/50 rounded-full transition-all whitespace-nowrap shrink-0 ui-shadow-1"
                  >
                    <div className="text-right hidden lg:block">
                      <div className="font-semibold text-slate-900 dark:text-white text-xs truncate max-w-[90px]">
                        {user.name}
                      </div>
                      <div className="text-xs opacity-70 text-slate-600 dark:text-slate-300 truncate max-w-[90px]">
                        {getRoleDisplayLabel(user.role)}
                      </div>
                    </div>
                    <div className={`w-7 h-7 rounded-full text-white flex items-center justify-center text-xs font-semibold shrink-0 ${
                      user.role === 'technician' ? 'bg-blue-600' : user.role === 'admin' ? 'bg-emerald-700' : 'bg-cyan-700'
                    }`}>
                      {user.name ? user.name.charAt(0) : 'U'}
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>

                  {userDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[64]"
                        onClick={closeAllDropdowns}
                      />
                      <div className="absolute right-0 mt-2 w-72 ui-surface-dropdown rounded-3xl border py-2 z-[65] animate-in fade-in slide-in-from-top-1 duration-150 transition-colors">
                        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-600/40 flex items-center justify-between">
                          <div>
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">{user.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{user.department}</p>
                          </div>
                          <StatusPill tone="emerald" size="xs" mono bordered>
                            <ShieldCheck className="w-3 h-3" />
                            <span>PBKDF2</span>
                          </StatusPill>
                        </div>

                        <div className="px-3 py-2 bg-slate-50 dark:bg-[var(--color-surface-hover)]/70 text-xs border-b border-slate-200 dark:border-slate-600/40 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 dark:text-slate-400 font-medium">Peran Server:</span>
                            <StatusPill tone="slate" size="xs" mono>
                              {getRoleDisplayLabel(user.role)}
                            </StatusPill>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 dark:text-slate-400 font-medium">Status Akun:</span>
                            <StatusPill
                              tone={user.status === 'ACTIVE' ? 'emerald' : user.status === 'PENDING_APPROVAL' ? 'amber' : 'slate'}
                              size="xs"
                              mono
                            >
                              {user.status}
                            </StatusPill>
                          </div>
                        </div>

                        {/* Theme Selector inside User Dropdown */}
                        <ThemeSelector variant="compact" />

                        <div className="py-1.5 px-2 space-y-1">
                          <button
                            onClick={() => {
                              closeAllDropdowns();
                              if (canManageUsers) {
                                openSettingsSection('users');
                              } else {
                                onOpenUserModal();
                              }
                            }}
                            className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-[var(--color-surface-hover)] rounded-2xl transition-colors font-medium text-slate-800 dark:text-slate-200"
                          >
                            <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                            <span>{canManageUsers ? 'Account Management' : 'Role Permissions'}</span>
                          </button>

                          <div className="border-t border-slate-200 dark:border-slate-600/40 pt-1.5 mt-1">
                            <button
                              onClick={() => {
                                closeAllDropdowns();
                                logout();
                              }}
                              className="w-full text-left py-2 px-3 text-xs text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-2xl font-semibold flex items-center justify-between transition-colors"
                            >
                              <div className="flex items-center gap-2">
                                <LogOut className="w-3.5 h-3.5 text-rose-500" />
                                <span>Logout</span>
                              </div>
                              <span className="text-xs text-rose-500 dark:text-rose-400 font-normal">Akhiri sesi</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

          </div>

          {/* Mobile Expandable Global Search Bar */}
          {mobileSearchOpen && (
            <div className="md:hidden pb-3 pt-1 relative">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={globalSearchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setGlobalSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Cari produk, box, nomor seri (SN), atau aktivitas..."
                  className="w-full pl-9 pr-9 py-2.5 min-h-[44px] text-base bg-white dark:bg-[var(--color-surface-elevated)] border border-slate-200 dark:border-slate-600/50 rounded-full text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-400 focus:outline-hidden focus:border-emerald-600 dark:focus:border-emerald-400 ui-shadow-1"
                />
                {globalSearchQuery && (
                  <IconButton
                    size="xs"
                    onClick={() => setGlobalSearchQuery('')}
                    aria-label="Hapus kata kunci pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2"
                  >
                    <X className="w-4 h-4" />
                  </IconButton>
                )}
              </div>
              {globalSearchQuery.trim().length > 0 && renderQuickResultsDropdown()}
            </div>
          )}
        </div>
      </header>

      {/* BAR NAVIGASI BAWAH MOBILE: floating dengan notch; slot tengah = Input & Scan */}
      <MobileBottomNav
        items={[
          ...mobileLeftTabs.map((tab) => ({ kind: 'tab' as const, id: tab.id, icon: tab.icon, mobileLabel: tab.mobileLabel })),
          {
            kind: 'action' as const,
            key: 'input-scan',
            icon: QrCode,
            ariaLabel: 'Menu Input dan Scan Cepat',
            onClick: () => {
              closeAllDropdowns();
              onOpenMobileInputSheet?.();
            },
          },
          ...mobileRightTabs.map((tab) => ({ kind: 'tab' as const, id: tab.id, icon: tab.icon, mobileLabel: tab.mobileLabel })),
        ]}
        activeTab={activeTab}
        lowOrOutCount={lowOrOutCount}
        onSelectTab={(id, e) => navigateWithReveal(e, () => setActiveTab(id))}
      />
    </>
  );
};
