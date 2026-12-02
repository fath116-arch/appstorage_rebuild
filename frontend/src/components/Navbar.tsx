/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { TabType, useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  Package,
  ArrowLeftRight,
  FileText,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Download,
  LayoutDashboard,
  Smartphone,
  ShieldCheck,
  FileSpreadsheet,
  UserCheck,
  Wrench,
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
import { exportProductsToExcel } from '../utils/excelExporter';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeSelector } from './ThemeSelector';
import {
  FeatureKey,
  getRoleDisplayLabel,
  isFeatureEnabled
} from '../utils/permissions';
import { getErrorMessage } from '../utils/errorUtils';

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

interface ToolsItemConfig {
  id: string;
  label: string;
  masterLabel?: string;
  icon: LucideIcon;
  iconColorClass: string;
  masterTextClass: string;
  adminOnly?: boolean;
  onClick: () => void;
  visible?: boolean;
}

const PRIMARY_TABS: NavTabConfig[] = [
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Dashboard', icon: LayoutDashboard, showOnDesktop: true, showOnMobile: true },
  { id: 'catalog', label: 'Katalog', mobileLabel: 'Katalog', icon: Package, showOnDesktop: true, showOnMobile: true },
  { id: 'checklist', label: 'Checklist Tas', mobileLabel: 'Cek Tas', icon: ClipboardCheck, showOnDesktop: true, showOnMobile: true },
  { id: 'reports-activity', label: 'Laporan & Aktifitas', mobileLabel: 'Laporan', icon: FileText, showOnDesktop: true, showOnMobile: true },
  { id: 'settings', label: 'Setting', mobileLabel: 'Setting', icon: Settings, showOnDesktop: true, showOnMobile: false },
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

  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const [expandedSections, setExpandedSections] = useState<{ [key: string]: boolean }>({
    stok: true,
    laporan: true,
    alat: false,
    akun: false,
  });

  const toggleSection = (sectionKey: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [sectionKey]: !prev[sectionKey]
    }));
  };

  const closeAllDropdowns = () => {
    setAppMenuOpen(false);
    setUserDropdownOpen(false);
    setToolsMenuOpen(false);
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
              (p.tipes || []).some(
                (t) =>
                  t.nama_tipe.toLowerCase().includes(q) ||
                  (t.prefix_id || '').toLowerCase().includes(q)
              )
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
        const tipes = p.tipes || [];
        if (tipes.length === 0) {
          if (p.nama.toLowerCase().includes(q) || (p.jenis_nama || '').toLowerCase().includes(q)) {
            matchedReports.push({
              key: `p-${p.id}`,
              name: p.nama,
              sku: `PROD-${p.id}`,
              stok: Number(p.total_stok || 0),
              unit: p.tipe_stok || 'unit'
            });
          }
        } else {
          for (const t of tipes) {
            const fullName = `${p.nama} — ${t.nama_tipe}`;
            const sku = t.prefix_id || `TIPE-${t.id}`;
            if (
              fullName.toLowerCase().includes(q) ||
              sku.toLowerCase().includes(q) ||
              (p.jenis_nama || '').toLowerCase().includes(q)
            ) {
              matchedReports.push({
                key: `t-${t.id}`,
                name: fullName,
                sku,
                stok: Number(t.stok_tersedia || 0),
                unit: p.tipe_stok || 'unit'
              });
            }
            if (matchedReports.length >= 4) break;
          }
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

  const handleExportExcelQuick = () => {
    exportProductsToExcel(products);
    showToast('File Excel katalog inventori (.xlsx) sedang diunduh!', 'success');
  };

  const handleRefresh = async () => {
    try {
      await refreshData();
      showToast('Data inventori berhasil disinkronkan.', 'success');
    } catch (e: unknown) {
      showToast('Gagal menyinkronkan data: ' + getErrorMessage(e), 'error');
    }
  };

  const stockGroupLinks: Array<{ id: TabType; label: string; icon: LucideIcon; iconClass: string; showBadge?: boolean; visible?: boolean }> = [
    { id: 'catalog', label: 'Katalog Inventaris', icon: Package, iconClass: 'text-blue-600 dark:text-blue-400', showBadge: true, visible: canViewCatalog },
    { id: 'checklist', label: 'Checklist Isi Tas Kerja', icon: ClipboardCheck, iconClass: 'text-amber-600 dark:text-amber-400', visible: canChecklist },
  ];

  const reportGroupLinks: Array<{
    key: string;
    id: TabType;
    subTab?: 'report' | 'activity';
    label: string;
    icon: LucideIcon;
    iconClass: string;
    visible?: boolean;
  }> = [
    { key: 'report', id: 'reports-activity', subTab: 'report', label: 'Laporan Pergerakan Mingguan', icon: FileText, iconClass: 'text-indigo-600 dark:text-indigo-400', visible: canViewReports },
    { key: 'activity', id: 'reports-activity', subTab: 'activity', label: 'Log Aktifitas Masuk / Keluar', icon: ArrowLeftRight, iconClass: 'text-emerald-600 dark:text-emerald-400', visible: canViewHistory },
    { key: 'settings', id: 'settings', label: 'Setting Sistem & Pengaturan', icon: Settings, iconClass: 'text-teal-600 dark:text-teal-400', visible: canAccessSettings },
  ];

  // Menu Tools hanya berisi alat harian operasional (pengaturan sistem dipindahkan ke tab Setting)
  const toolsItems: ToolsItemConfig[] = [
    {
      id: 'mobile',
      label: 'Akses HP & QR Code',
      masterLabel: 'Akses HP & QR Code PWA',
      icon: Smartphone,
      iconColorClass: 'text-teal-600 dark:text-teal-400',
      masterTextClass: 'text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-slate-700/60',
      onClick: onOpenMobileAccess
    },
    {
      id: 'excel',
      label: 'Ekspor Katalog Excel (.xlsx)',
      icon: FileSpreadsheet,
      iconColorClass: 'text-emerald-600 dark:text-emerald-400',
      masterTextClass: 'text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-700/60',
      visible: canExportReports,
      onClick: handleExportExcelQuick
    },
    {
      id: 'label',
      label: 'Cetak Label Batch A4',
      icon: Printer,
      iconColorClass: 'text-indigo-600 dark:text-indigo-400',
      masterTextClass: 'text-indigo-800 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-700/60',
      visible: canViewReports,
      onClick: () => onOpenLabelPrint?.()
    }
  ];

  const visibleToolsItems = toolsItems.filter(item => item.visible !== false);

  const masterAlatItems = [
    ...visibleToolsItems,
    {
      id: 'download',
      label: 'Download Source Code (.ZIP)',
      masterLabel: 'Download Source Code (.ZIP)',
      icon: Download,
      iconColorClass: 'text-blue-600 dark:text-blue-400',
      masterTextClass: 'text-blue-800 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-slate-700/60',
      onClick: onOpenDownload
    }
  ];

  const renderQuickResultsDropdown = () => (
    <div className="absolute left-0 right-0 sm:w-96 mt-2 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 z-50 overflow-hidden max-h-[65vh] overflow-y-auto">
      <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>Hasil cepat untuk &ldquo;<strong className="text-slate-800 dark:text-slate-200">{globalSearchQuery.trim()}</strong>&rdquo;</span>
        <span className="font-mono tabular-nums">{totalQuickMatches} item</span>
      </div>

      {totalQuickMatches === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Tidak ada data cocok pada Katalog, Box, Riwayat, atau Laporan.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {quickResults.products.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                <Package className="w-3 h-3 text-blue-500" />
                <span>Katalog Produk &amp; Varian</span>
              </div>
              {quickResults.products.map((p) => (
                <button
                  key={`qs-prod-${p.id}`}
                  type="button"
                  onClick={() => {
                    setCatalogJumpTarget({ subTab: 'produk' });
                    setActiveTab('catalog');
                    setSearchFocused(false);
                    setMobileSearchOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{p.nama}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {p.jenis_nama || 'Umum'} · {(p.tipes || []).length} varian
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                    {p.total_stok ?? 0} {p.tipe_stok || 'unit'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {quickResults.boxes.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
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
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-slate-900 dark:text-white truncate">{b.kode}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {b.keterangan || 'Lokasi penyimpanan'}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                    {b.total_item ?? 0} item
                  </span>
                </button>
              ))}
            </div>
          )}

          {quickResults.transactions.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                <ArrowLeftRight className="w-3 h-3 text-emerald-500" />
                <span>Riwayat Masuk / Keluar</span>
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
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {tx.item_name || tx.reference_number || tx.id_aktivitas}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                      {tx.reference_number || tx.id_aktivitas} · {tx.actor_nama || tx.performed_by || '-'}
                    </div>
                  </div>
                  <span className={`font-mono text-[11px] font-bold shrink-0 tabular-nums ${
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
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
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
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{rep.name}</div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">{rep.sku}</div>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300 shrink-0 tabular-nums">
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
      <header className="no-print sticky top-0 z-30 glass border-b border-slate-200/60 dark:border-slate-800/80 shadow-xs transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-2 sm:gap-3">

            {/* Zone 1: Brand Logo & Master Dropdown Menu */}
            <div className="relative shrink-0">
              <button
                onClick={() => {
                  const nextState = !appMenuOpen;
                  closeAllDropdowns();
                  setAppMenuOpen(nextState);
                }}
                className="flex items-center gap-2 p-1 sm:px-2 sm:py-1.5 rounded-xl hover:bg-slate-900/5 dark:hover:bg-slate-800/60 transition-all group border border-transparent focus:outline-hidden"
                aria-label="Buka Menu Dropdown Aplikasi FieldOps IT"
                title="Klik untuk membuka Menu Navigasi & Kelompok Fitur"
              >
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-slate-100 border border-slate-200/90 dark:border-slate-300/50 shadow-xs flex items-center justify-center p-1 overflow-hidden shrink-0 group-hover:scale-105 transition-transform">
                  <img
                    src="/logo.webp"
                    alt="FieldOps IT Logo"
                    className="w-full h-full object-contain"
                  />
                </div>

                <span className="hidden sm:inline-block font-extrabold text-base text-slate-900 dark:text-white tracking-tight leading-none font-display whitespace-nowrap">
                  FieldOps IT
                </span>

                <ChevronDown className={`w-4 h-4 text-slate-400 dark:text-slate-500 transition-transform duration-200 ${appMenuOpen ? 'rotate-180 text-slate-900 dark:text-white' : 'group-hover:text-slate-700 dark:group-hover:text-slate-300'}`} />
              </button>

              {/* Master Dropdown Menu with Sub-Dropdowns */}
              {appMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={closeAllDropdowns} />
                  <div className="absolute left-0 mt-2 w-80 sm:w-88 bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 transition-colors">

                    {/* Header Banner inside Dropdown */}
                    <div className="bg-slate-900 text-white p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm flex items-center gap-2 font-display">
                          <Package className="w-4 h-4 text-emerald-400" />
                          <span>FieldOps IT</span>
                        </div>
                        <p className="text-[11px] text-slate-300 mt-0.5">
                          Navigasi Cepat Inventori &amp; Lapangan
                        </p>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded">
                        v{VERSION}
                      </span>
                    </div>

                    {/* Scrollable Sub-dropdown List */}
                    <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1 divide-y divide-slate-200 dark:divide-slate-700/60">

                      {/* Direct Link: Dashboard Utama */}
                      {canViewDashboard && (
                        <div className="pb-1">
                          <button
                            onClick={() => {
                              setActiveTab('dashboard');
                              closeAllDropdowns();
                            }}
                            className={`w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors ${
                              activeTab === 'dashboard'
                                ? 'bg-slate-900 text-white dark:bg-slate-700 font-semibold'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              activeTab === 'dashboard' ? 'bg-white/10 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                            }`}>
                              <LayoutDashboard className="w-4 h-4" />
                            </div>
                            <div className="flex-1">
                              <div className="text-xs font-bold">Dashboard Utama</div>
                              <div className={`text-[10px] ${activeTab === 'dashboard' ? 'text-slate-300' : 'text-slate-400 dark:text-slate-400'}`}>
                                Ringkasan stok &amp; aktivitas terkini
                              </div>
                            </div>
                          </button>
                        </div>
                      )}

                      {/* Kelompok Sub-Dropdown 1: Stok & Mutasi Inventaris */}
                      <div className="pt-1.5 pb-1">
                        <button
                          onClick={() => toggleSection('stok')}
                          className="w-full p-2 rounded-lg flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                            <span className="uppercase tracking-wider text-[11px]">Kelompok Stok &amp; Tas</span>
                          </div>
                          {expandedSections.stok ? (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          )}
                        </button>

                        {expandedSections.stok && (
                          <div className="mt-1 ml-2 pl-2 border-l-2 border-slate-300 dark:border-slate-700 space-y-1 animate-in fade-in duration-150">
                            {stockGroupLinks.filter(link => link.visible !== false).map((link) => {
                              const Icon = link.icon;
                              const isActive = activeTab === link.id;
                              return (
                                <button
                                  key={link.id}
                                  onClick={() => { setActiveTab(link.id); closeAllDropdowns(); }}
                                  className={`w-full text-left p-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                                    isActive ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-800' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <Icon className={`w-3.5 h-3.5 ${link.iconClass}`} />
                                    <span>{link.label}</span>
                                  </div>
                                  {link.showBadge && lowOrOutCount > 0 && (
                                    <span className="text-[10px] font-mono font-bold bg-amber-500 text-white px-1.5 py-0.2 rounded-full">
                                      {lowOrOutCount} alert
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Kelompok Sub-Dropdown 2: Laporan & Pengaturan */}
                      <div className="pt-1.5 pb-1">
                        <button
                          onClick={() => toggleSection('laporan')}
                          className="w-full p-2 rounded-lg flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                            <span className="uppercase tracking-wider text-[11px]">Kelompok Laporan &amp; Setting</span>
                          </div>
                          {expandedSections.laporan ? (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          )}
                        </button>

                        {expandedSections.laporan && (
                          <div className="mt-1 ml-2 pl-2 border-l-2 border-slate-300 dark:border-slate-700 space-y-1 animate-in fade-in duration-150">
                            {reportGroupLinks.filter(link => link.visible !== false).map((link) => {
                              const Icon = link.icon;
                              const isActive =
                                link.id === 'reports-activity'
                                  ? activeTab === 'reports-activity' && reportsSubTab === link.subTab
                                  : activeTab === link.id;
                              return (
                                <button
                                  key={link.key}
                                  onClick={() => {
                                    if (link.id === 'reports-activity') {
                                      openReportsActivity(link.subTab || 'report');
                                    } else {
                                      setActiveTab(link.id);
                                    }
                                    closeAllDropdowns();
                                  }}
                                  className={`w-full text-left p-2 rounded-lg text-xs flex items-center gap-2 transition-colors ${
                                    isActive ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                                  }`}
                                >
                                  <Icon className={`w-3.5 h-3.5 ${link.iconClass}`} />
                                  <span>{link.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Kelompok Sub-Dropdown 3: Alat & Ekspor Data */}
                      <div className="pt-1.5 pb-1">
                        <button
                          onClick={() => toggleSection('alat')}
                          className="w-full p-2 rounded-lg flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <Wrench className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            <span className="uppercase tracking-wider text-[11px]">Kelompok Alat &amp; Ekspor</span>
                          </div>
                          {expandedSections.alat ? (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          )}
                        </button>

                        {expandedSections.alat && (
                          <div className="mt-1 ml-2 pl-2 border-l-2 border-slate-300 dark:border-slate-700 space-y-1 animate-in fade-in duration-150">
                            {masterAlatItems.map((item) => {
                              const Icon = item.icon;
                              return (
                                <button
                                  key={item.id}
                                  onClick={() => { closeAllDropdowns(); item.onClick(); }}
                                  className={`w-full text-left p-2 rounded-lg text-xs flex items-center gap-2 font-medium ${item.masterTextClass}`}
                                >
                                  <Icon className={`w-3.5 h-3.5 ${item.iconColorClass}`} />
                                  <span>{item.masterLabel || item.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Kelompok Sub-Dropdown 4: Informasi Akun & Hak Akses */}
                      {user && (
                        <div className="pt-1.5 pb-1">
                          <button
                            onClick={() => toggleSection('akun')}
                            className="w-full p-2 rounded-lg flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <UserCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                              <span className="uppercase tracking-wider text-[11px]">Akun &amp; Keamanan Sesi</span>
                            </div>
                            {expandedSections.akun ? (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400" />
                            )}
                          </button>

                          {expandedSections.akun && (
                            <div className="mt-1 ml-2 pl-2 border-l-2 border-slate-300 dark:border-slate-700 space-y-1.5 animate-in fade-in duration-150">
                              <div className="p-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
                                <div className="font-bold text-slate-900 dark:text-white">{user.name}</div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">{getRoleDisplayLabel(user.role)} ({user.department})</div>
                                <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">@{user.username}</div>
                                <div className="mt-1 flex items-center justify-between">
                                  <span className="text-[9px] font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.5 rounded">
                                    Status: {user.status}
                                  </span>
                                  {user.is_master_admin && (
                                    <span className="text-[9px] font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950 px-1.5 py-0.5 rounded">
                                      Master Admin
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                onClick={() => {
                                  closeAllDropdowns();
                                  if (canManageUsers) {
                                    openSettingsSection('users');
                                  } else {
                                    onOpenUserModal();
                                  }
                                }}
                                className="w-full text-left p-1.5 rounded-lg text-xs text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-slate-700/60 font-medium flex items-center gap-1.5"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                                <span>{canManageUsers ? 'Kelola Akun (Setting)' : 'Matriks Hak Akses'}</span>
                              </button>

                              <button
                                onClick={() => { closeAllDropdowns(); logout(); }}
                                className="w-full text-left p-1.5 rounded-lg text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium flex items-center gap-1.5"
                              >
                                <LogOut className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                                <span>Keluar (Logout Sesi)</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                    </div>

                    {/* Theme Selector Section inside Dropdown */}
                    <ThemeSelector variant="default" />

                    {/* Sub Dropdown Footer Area */}
                    <div className="bg-slate-50 dark:bg-slate-900 p-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => { closeAllDropdowns(); onOpenGoLive(); }}
                          className="font-mono text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 px-2 py-0.5 rounded transition-colors flex items-center gap-1.5"
                          title={`Klik untuk membuka Status Uji Versi v${VERSION}`}
                        >
                          <span>v{VERSION}</span>
                        </button>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">FieldOps IT</span>
                      </div>

                      <button
                        onClick={() => { closeAllDropdowns(); handleRefresh(); }}
                        className="text-[10px] text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center gap-1"
                        title="Muat Ulang Data Server"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Refresh</span>
                      </button>
                    </div>

                  </div>
                </>
              )}
            </div>

            {/* Zone 2A: Global Search Bar (Desktop & Tablet md+) */}
            <div ref={searchContainerRef} className="hidden md:block relative flex-1 max-w-xs lg:max-w-sm">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={globalSearchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setGlobalSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Cari produk, box, SN, transaksi..."
                  aria-label="Pencarian Global FieldOps IT"
                  className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 transition-colors"
                />
                {globalSearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setGlobalSearchQuery('');
                      setSearchFocused(false);
                    }}
                    aria-label="Hapus pencarian global"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {showQuickDropdown && renderQuickResultsDropdown()}
            </div>

            {/* Zone 2B: Quick Desktop Nav Links */}
            <nav className="hidden xl:flex items-center gap-1 text-xs font-semibold shrink-0">
              {PRIMARY_TABS.filter(tab => tab.showOnDesktop && isTabVisible(tab.id)).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => { setActiveTab(tab.id); closeAllDropdowns(); }}
                    className={`px-2.5 py-2 rounded-xl flex items-center gap-1.5 transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-emerald-600 shadow-sm font-bold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {tab.id === 'catalog' && lowOrOutCount > 0 && (
                      <span className="text-[10px] font-mono font-bold bg-amber-500 text-white px-1.5 py-0.5 rounded-full">
                        {lowOrOutCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Mobile Search Trigger + Tools + User Profile */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Mobile Search Toggle (< md) */}
              <button
                type="button"
                onClick={() => {
                  const next = !mobileSearchOpen;
                  setMobileSearchOpen(next);
                  setSearchFocused(next);
                }}
                aria-label="Cari di aplikasi"
                className={`md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border transition-colors ${
                  mobileSearchOpen || globalSearchQuery
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>

              {/* PWA In-App Install Prompt */}
              <PWAInstallButton />

              {/* Dedicated Tools Dropdown Menu for All Roles */}
              <div className="relative">
                <button
                  onClick={() => {
                    const next = !toolsMenuOpen;
                    closeAllDropdowns();
                    setToolsMenuOpen(next);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg transition-colors shrink-0 shadow-2xs"
                  title="Menu Peralatan & Tools System"
                >
                  <Wrench className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span className="hidden sm:inline">Tools</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${toolsMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {toolsMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={closeAllDropdowns} />
                    <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                      <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-700">
                        Menu Tools &amp; Utilitas
                      </div>

                      {visibleToolsItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            onClick={() => { closeAllDropdowns(); item.onClick(); }}
                            className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors font-medium text-slate-800 dark:text-slate-200"
                          >
                            <Icon className={`w-3.5 h-3.5 ${item.iconColorClass}`} />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* User Profile & Role Quick Badge */}
              {user && (
                <div className="relative">
                  <button
                    onClick={() => {
                      const next = !userDropdownOpen;
                      closeAllDropdowns();
                      setUserDropdownOpen(next);
                    }}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-slate-900/5 dark:bg-slate-800/80 hover:bg-slate-900/10 dark:hover:bg-slate-700/80 border border-slate-900/10 dark:border-slate-700/60 rounded-full transition-all whitespace-nowrap shrink-0 shadow-2xs"
                  >
                    <div className="text-right hidden lg:block">
                      <div className="font-bold text-slate-900 dark:text-white text-xs truncate max-w-[90px]">
                        {user.name}
                      </div>
                      <div className="text-[10px] opacity-70 text-slate-600 dark:text-slate-300 truncate max-w-[90px]">
                        {getRoleDisplayLabel(user.role)}
                      </div>
                    </div>
                    <div className={`w-7 h-7 rounded-full text-white flex items-center justify-center text-xs font-bold shrink-0 ${
                      user.role === 'technician' ? 'bg-blue-600' : user.role === 'admin' ? 'bg-emerald-600' : 'bg-cyan-600'
                    }`}>
                      {user.name ? user.name.charAt(0) : 'U'}
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>

                  {userDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={closeAllDropdowns}
                      />
                      <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 py-2 z-50 animate-in fade-in slide-in-from-top-1 duration-150 transition-colors">
                        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                          <div>
                            <p className="text-[11px] font-bold text-slate-900 dark:text-white">{user.name}</p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">{user.department}</p>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>PBKDF2</span>
                          </span>
                        </div>

                        <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/60 text-[11px] border-b border-slate-200 dark:border-slate-700 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 dark:text-slate-400 font-medium">Peran Server:</span>
                            <span className="font-bold text-slate-900 dark:text-white font-mono text-[10px] bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 rounded">{getRoleDisplayLabel(user.role)}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 dark:text-slate-400 font-medium">Status Akun:</span>
                            <span className="text-emerald-700 dark:text-emerald-300 font-bold font-mono bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.2 rounded text-[10px]">
                              {user.status}
                            </span>
                          </div>
                        </div>

                        {/* Theme Selector inside User Dropdown */}
                        <ThemeSelector variant="compact" />

                        <div className="py-1 px-1 space-y-0.5">
                          {canAccessSettings && (
                            <button
                              onClick={() => {
                                closeAllDropdowns();
                                setActiveTab('settings');
                              }}
                              className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700/60 rounded-lg transition-colors font-medium text-slate-800 dark:text-slate-200"
                            >
                              <Settings className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                              <span>Setting Sistem &amp; Pengaturan</span>
                            </button>
                          )}
                          <button
                            onClick={() => {
                              closeAllDropdowns();
                              if (canManageUsers) {
                                openSettingsSection('users');
                              } else {
                                onOpenUserModal();
                              }
                            }}
                            className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700/60 rounded-lg transition-colors font-medium text-slate-800 dark:text-slate-200"
                          >
                            <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                            <span>{canManageUsers ? 'Kelola Akun (Tab Setting)' : 'Matriks Wewenang Akun'}</span>
                          </button>
                        </div>

                        <div className="border-t border-slate-100 dark:border-slate-700 pt-1.5 px-3 py-1.5 space-y-1">
                          {canExportReports && (
                            <button
                              onClick={() => {
                                closeAllDropdowns();
                                handleExportExcelQuick();
                              }}
                              className="w-full text-left py-1 text-xs text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-300 font-semibold flex items-center gap-1.5"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              <span>Ekspor Katalog ke Excel (.xlsx)</span>
                            </button>
                          )}
                          <button
                            onClick={() => {
                              closeAllDropdowns();
                              onOpenDownload();
                            }}
                            className="w-full text-left py-1 text-xs text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 font-semibold flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download ZIP Project</span>
                          </button>

                          <div className="border-t border-slate-200 dark:border-slate-700 pt-1.5 mt-1">
                            <button
                              onClick={() => {
                                closeAllDropdowns();
                                logout();
                              }}
                              className="w-full text-left py-1.5 px-2 text-xs text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg font-semibold flex items-center justify-between transition-colors"
                            >
                              <div className="flex items-center gap-2">
                                <LogOut className="w-3.5 h-3.5 text-rose-500" />
                                <span>Keluar (Logout)</span>
                              </div>
                              <span className="text-[10px] text-rose-400 font-normal">Akhiri Sesi</span>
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
                <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={globalSearchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setGlobalSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Cari produk, box, SN, atau riwayat..."
                  className="w-full pl-9 pr-9 py-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
                {globalSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setGlobalSearchQuery('')}
                    aria-label="Hapus kata kunci pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {globalSearchQuery.trim().length > 0 && renderQuickResultsDropdown()}
            </div>
          )}
        </div>
      </header>

      {/* NATIVE MOBILE BOTTOM NAVIGATION BAR — Setting dipindah ke Dropdown, slot tengah diisi Input & Scan */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex items-center justify-around py-1 px-1 shadow-lg no-print transition-colors"
        aria-label="Navigasi Bawah Smartphone"
      >
        {(() => {
          const mobileTabs = PRIMARY_TABS.filter((tab) => tab.showOnMobile && isTabVisible(tab.id));
          const splitIdx = Math.ceil(mobileTabs.length / 2);
          const leftTabs = mobileTabs.slice(0, splitIdx);
          const rightTabs = mobileTabs.slice(splitIdx);

          const renderMobileTabButton = (tab: NavTabConfig) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-h-[48px] flex flex-col items-center justify-center py-1 px-1 text-[11px] font-medium transition-colors ${
                  tab.id === 'catalog' ? 'relative ' : ''
                }${
                  isActive
                    ? 'text-slate-900 dark:text-white font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`w-5 h-5 mb-0.5 ${
                    isActive ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="whitespace-nowrap leading-tight">{tab.mobileLabel}</span>
                {tab.id === 'catalog' && lowOrOutCount > 0 && (
                  <span className="absolute top-1.5 right-3.5 w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>
            );
          };

          return (
            <>
              {leftTabs.map(renderMobileTabButton)}

              {/* Center Slot: Menu Input & Scan (replaces Setting slot on mobile) */}
              <button
                type="button"
                onClick={() => {
                  closeAllDropdowns();
                  onOpenMobileInputSheet?.();
                }}
                aria-label="Menu Input dan Scan Cepat"
                className="flex-1 min-h-[48px] flex flex-col items-center justify-center py-1 px-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 transition-transform active:scale-95"
              >
                <span className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white flex items-center justify-center shadow-xs mb-0.5">
                  <QrCode className="w-4 h-4" />
                </span>
                <span className="whitespace-nowrap leading-tight">Input</span>
              </button>

              {rightTabs.map(renderMobileTabButton)}
            </>
          );
        })()}
      </nav>
    </>
  );
};
