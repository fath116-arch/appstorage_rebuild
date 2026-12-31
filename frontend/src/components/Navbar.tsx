/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { TabType, useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import {
  Package,
  ArrowLeftRight,
  FileText,
  ChevronDown,
  Home,
  ShieldCheck,
  LogOut,
  ClipboardCheck,
  Settings,
  Search,
  ScanBarcode,
  X,
  Box as BoxIcon,
  Menu,
  PanelLeftClose,
  Laptop,
  LucideIcon,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeSelector } from './ThemeSelector';
import {
  getRoleBadgeTone,
  getRoleDisplayLabel,
  isFeatureEnabled,
} from '../utils/permissions';
import { IconButton } from './common/Button';
import { StatusPill } from './common/CardKit';
import { DataSyncStatus } from './common/DataSyncStatus';
import { EmptyState } from './common/EmptyState';
import { QuickBarcodeScanModal } from './common/QuickBarcodeScanModal';

export interface NavbarProps {
  isMobileSidebarOpen: boolean;
  onToggleMobileSidebar: () => void;
  onCloseMobileSidebar: () => void;
  onOpenUserModal: () => void;
  onOpenActiveSessions?: () => void;
}

interface PageMetaConfig {
  label: string;
  icon: LucideIcon;
  iconColorClass: string;
}

const ACTIVE_PAGE_META: Record<TabType, PageMetaConfig> = {
  dashboard: {
    label: 'Home',
    icon: Home,
    iconColorClass: 'text-fg-muted',
  },
  catalog: {
    label: 'Catalog',
    icon: Package,
    iconColorClass: 'text-fg-muted',
  },
  checklist: {
    label: 'Bag Check',
    icon: ClipboardCheck,
    iconColorClass: 'text-fg-muted',
  },
  'reports-activity': {
    label: 'Reports & Activity',
    icon: FileText,
    iconColorClass: 'text-fg-muted',
  },
  settings: {
    label: 'Settings',
    icon: Settings,
    iconColorClass: 'text-fg-muted',
  },
};

export const Navbar: React.FC<NavbarProps> = ({
  isMobileSidebarOpen,
  onToggleMobileSidebar,
  onCloseMobileSidebar,
  onOpenUserModal,
  onOpenActiveSessions,
}) => {
  const {
    activeTab,
    setActiveTab,
    openReportsActivity,
    openSettingsSection,
    globalSearchQuery,
    setGlobalSearchQuery,
    setCatalogJumpTarget,
    products,
    boxes,
    transactions,
    showToast,
  } = useInventory();

  const { user, logout } = useAuth();

  const canManageUsers = isFeatureEnabled(user, 'users_manage');
  const canViewCatalog = isFeatureEnabled(user, 'catalog_view');
  const canViewHistory = isFeatureEnabled(user, 'history_view') || isFeatureEnabled(user, 'stock_in_out');
  const canViewReports = isFeatureEnabled(user, 'reports_view');

  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [isQuickScanOpen, setIsQuickScanOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const handleGlobalScanDetected = (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    setGlobalSearchQuery(clean);
    const matchedBox = boxes.find(
      (b) =>
        String(b.kode || '').toLowerCase() === clean.toLowerCase() ||
        String(b.id || '').toLowerCase() === clean.toLowerCase()
    );
    if (matchedBox) {
      setCatalogJumpTarget({ subTab: 'boxes', boxId: matchedBox.id });
      showToast(`Box ${matchedBox.kode} ditemukan. Membuka Catalog...`, 'success');
    } else {
      setCatalogJumpTarget({ subTab: 'produk' });
      showToast(`Barcode "${clean}" diterapkan ke pencarian Catalog.`, 'success');
    }
    setActiveTab('catalog');
    setSearchFocused(false);
    setMobileSearchOpen(false);
  };

  const closeAllDropdowns = () => {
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
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (isMobileSidebarOpen) {
      setUserDropdownOpen(false);
      setSearchFocused(false);
      setMobileSearchOpen(false);
    }
  }, [isMobileSidebarOpen]);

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
            unit: p.mode_stok === 'roll_meter' ? 'roll' : (p.tipe_stok || 'unit'),
          });
        }
        if (matchedReports.length >= 4) break;
      }
    }

    return {
      products: matchedProducts,
      boxes: matchedBoxes,
      transactions: matchedTransactions,
      reports: matchedReports,
    };
  }, [globalSearchQuery, products, boxes, transactions, canViewCatalog, canViewHistory, canViewReports]);

  const totalQuickMatches =
    quickResults.products.length +
    quickResults.boxes.length +
    quickResults.transactions.length +
    quickResults.reports.length;

  const showQuickDropdown = searchFocused && globalSearchQuery.trim().length > 0;
  const activeMeta = ACTIVE_PAGE_META[activeTab];
  const ActivePageIcon = activeMeta.icon;

  const renderQuickResultsDropdown = () => (
    <div className="absolute left-0 right-0 sm:w-96 mt-2 ui-surface-dropdown rounded-3xl border z-[65] overflow-hidden max-h-[65vh] overflow-y-auto">
      <div className="px-3 py-2 bg-inset dark:bg-hover/80 border-b border-line/60 flex items-center justify-between text-xs text-fg-muted">
        <span>
          Hasil cepat untuk &ldquo;<strong className="text-fg-label">{globalSearchQuery.trim()}</strong>&rdquo;
        </span>
        <span className="font-mono tabular-nums">{totalQuickMatches} item</span>
      </div>

      {totalQuickMatches === 0 ? (
        <EmptyState
          size="md"
          className="p-6"
          description="Tidak ada data yang cocok di Katalog, Box, Log Aktivitas, atau Laporan. Ubah kata kunci pencarian Anda."
        />
      ) : (
        <div className="divide-y divide-line/60 text-xs">
          {quickResults.products.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-xs font-semibold text-fg-muted flex items-center gap-1.5">
                <Package className="w-3 h-3 text-fg-muted" />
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
                  className="w-full text-left px-2.5 py-2 rounded-2xl hover:bg-inset dark:hover:bg-hover flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-fg truncate">{p.nama}</div>
                    <div className="text-xs text-fg-muted truncate">
                      {p.jenis_nama || 'Umum'} ·{' '}
                      {p.mode_stok === 'roll_meter' && p.cable_summary
                        ? `${p.cable_summary.total_meter.toLocaleString('id-ID')} m`
                        : p.prefix_id || p.tipe_stok || 'unit'}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-accent-text shrink-0 tabular-nums">
                    {p.total_stok ?? 0} {p.mode_stok === 'roll_meter' ? 'roll' : (p.tipe_stok || 'unit')}
                  </span>
                </button>
              ))}
            </div>
          )}

          {quickResults.boxes.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-xs font-semibold text-fg-muted flex items-center gap-1.5">
                <BoxIcon className="w-3 h-3 text-fg-muted" />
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
                  className="w-full text-left px-2.5 py-2 rounded-2xl hover:bg-inset dark:hover:bg-hover flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-fg truncate">{b.kode}</div>
                    <div className="text-xs text-fg-muted truncate">
                      {b.keterangan || 'Lokasi penyimpanan'}
                    </div>
                  </div>
                  <span className="text-xs font-mono text-fg-muted shrink-0 tabular-nums">
                    {b.total_item ?? 0} item
                  </span>
                </button>
              ))}
            </div>
          )}

          {quickResults.transactions.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-xs font-semibold text-fg-muted flex items-center gap-1.5">
                <ArrowLeftRight className="w-3 h-3 text-fg-muted" />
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
                  className="w-full text-left px-2.5 py-2 rounded-2xl hover:bg-inset dark:hover:bg-hover flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-fg truncate">
                      {tx.item_name || tx.reference_number || tx.id_aktivitas}
                    </div>
                    <div className="text-xs text-fg-muted font-mono truncate">
                      {tx.reference_number || tx.id_aktivitas} · {tx.actor_nama || tx.performed_by || '-'}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold shrink-0 tabular-nums ${
                      tx.type === 'IN'
                        ? 'text-accent-text'
                        : 'text-fg-label'
                    }`}
                  >
                    {tx.type === 'IN' ? `+${tx.quantity}` : tx.type === 'OUT' ? `-${tx.quantity}` : tx.quantity}
                  </span>
                </button>
              ))}
            </div>
          )}

          {quickResults.reports.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-xs font-semibold text-fg-muted flex items-center gap-1.5">
                <FileText className="w-3 h-3 text-fg-muted" />
                <span>Period Report</span>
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
                  className="w-full text-left px-2.5 py-2 rounded-2xl hover:bg-inset dark:hover:bg-hover flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-fg truncate">{rep.name}</div>
                    <div className="text-xs font-mono text-fg-muted truncate">{rep.sku}</div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-fg-label shrink-0 tabular-nums">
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
    <header className="no-print sticky top-0 z-30 glass transition-colors duration-200">
      <div className="w-full px-4 sm:px-5 lg:px-6">
        <div className="flex items-center justify-between h-16 gap-2 sm:gap-3">
          {/* Zone 1: Mobile Push Sidebar Trigger (< md) & Active Page Context (md+) */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                closeAllDropdowns();
                onToggleMobileSidebar();
              }}
              aria-expanded={isMobileSidebarOpen}
              aria-controls="mobile-push-sidebar"
              aria-label={isMobileSidebarOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              className="md:hidden flex items-center gap-2 p-1 pr-2.5 min-h-[44px] rounded-full hover:bg-slate-900/5 dark:hover:bg-elevated/60 transition duration-150 enabled:active:shadow-soft-pressed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <div
                data-login-logo-target
                className="w-9 h-9 rounded-full border ui-logo-tile shadow-xs flex items-center justify-center p-1 overflow-hidden shrink-0"
              >
                <img
                  src="/logo-128.webp"
                  alt="FieldOps IT Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              {isMobileSidebarOpen ? (
                <PanelLeftClose className="w-4 h-4 text-fg-label shrink-0" />
              ) : (
                <Menu className="w-4 h-4 text-fg-label shrink-0" />
              )}
              <span className="hidden sm:inline-block font-semibold text-sm text-fg tracking-tight leading-none font-display whitespace-nowrap">
                FieldOps IT
              </span>
            </button>

            <div className="hidden md:flex items-center gap-2 min-w-0">
              <ActivePageIcon className={`w-4 h-4 shrink-0 ${activeMeta.iconColorClass}`} aria-hidden="true" />
              <span className="font-semibold text-sm text-fg tracking-tight font-display whitespace-nowrap truncate">
                {activeMeta.label}
              </span>
            </div>
          </div>

          {/* Zone 2: Global Search Bar (Desktop & Tablet md+) */}
          <div ref={searchContainerRef} className="hidden md:block relative flex-1 max-w-md lg:max-w-xl">
            <div className="relative">
              <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className="w-full pl-9 pr-16 py-1.5 min-h-[36px] text-base md:text-xs bg-track/90 border border-line dark:border-line/50 rounded-full text-fg placeholder:text-fg-muted focus:bg-card dark:focus:bg-hover focus:outline-hidden focus:border-accent-strong dark:focus:border-accent transition-colors ui-shadow-1"
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {globalSearchQuery && (
                  <IconButton
                    size="xs"
                    onClick={() => {
                      setGlobalSearchQuery('');
                      setSearchFocused(false);
                    }}
                    aria-label="Hapus pencarian global"
                  >
                    <X className="w-3.5 h-3.5" />
                  </IconButton>
                )}
                <IconButton
                  size="xs"
                  variant="ghost"
                  onClick={() => setIsQuickScanOpen(true)}
                  aria-label="Scan barcode di pencarian Catalog"
                  title="Scan Barcode / QR"
                  className="text-accent-text hover:bg-accent-soft"
                >
                  <ScanBarcode className="w-4 h-4" />
                </IconButton>
              </div>
            </div>

            {showQuickDropdown && renderQuickResultsDropdown()}
          </div>

          {/* Zone 3: Mobile Search Trigger + Sync Status + PWA + User Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Mobile Search Toggle (< md) */}
            <IconButton
              variant={mobileSearchOpen || globalSearchQuery ? 'accent-soft' : 'secondary'}
              onClick={() => {
                onCloseMobileSidebar();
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
                  type="button"
                  onClick={() => {
                    const next = !userDropdownOpen;
                    closeAllDropdowns();
                    onCloseMobileSidebar();
                    setUserDropdownOpen(next);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-fg-label bg-slate-900/5 dark:bg-elevated hover:bg-slate-900/10 dark:hover:bg-hover border border-line/60 dark:border-line/50 rounded-full transition duration-150 enabled:active:shadow-soft-pressed whitespace-nowrap shrink-0 ui-shadow-1"
                >
                  <div className="text-right hidden lg:block">
                    <div className="font-semibold text-fg text-xs truncate max-w-[90px]">
                      {user.name}
                    </div>
                    <div className="text-xs opacity-70 text-fg-sub truncate max-w-[90px]">
                      {getRoleDisplayLabel(user.role)}
                    </div>
                  </div>
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                      user.role === 'technician'
                        ? 'bg-inset text-fg-muted border border-line'
                        : user.role === 'admin'
                        ? 'bg-accent-soft text-accent-text'
                        : 'bg-info-soft text-info'
                    }`}
                  >
                    {user.name ? user.name.charAt(0) : 'U'}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-fg-muted shrink-0" />
                </button>

                {userDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-[64]" onClick={closeAllDropdowns} />
                    <div className="absolute right-0 mt-2 w-72 ui-surface-dropdown rounded-3xl border py-2 z-[65] animate-in fade-in slide-in-from-top-1 duration-150 transition-colors">
                      <div className="px-3 py-2 border-b border-line/60 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-semibold text-fg">{user.name}</p>
                          <p className="text-xs text-fg-muted">{user.department}</p>
                        </div>
                        <StatusPill tone="success" size="xs" mono bordered>
                          <ShieldCheck className="w-3 h-3" />
                          <span>PBKDF2</span>
                        </StatusPill>
                      </div>

                      <div className="px-3 py-2 bg-inset dark:bg-hover/70 text-xs border-b border-line/60 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-fg-muted font-medium">Peran Server:</span>
                          <StatusPill tone={getRoleBadgeTone(user.role)} size="xs" mono bordered>
                            {getRoleDisplayLabel(user.role)}
                          </StatusPill>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-fg-muted font-medium">Status Akun:</span>
                          <StatusPill
                            tone={
                              user.status === 'ACTIVE'
                                ? 'success'
                                : user.status === 'PENDING_APPROVAL'
                                ? 'warning'
                                : 'neutral'
                            }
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
                          type="button"
                          onClick={() => {
                            closeAllDropdowns();
                            if (canManageUsers) {
                              openSettingsSection('users');
                            } else {
                              onOpenUserModal();
                            }
                          }}
                          className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-inset dark:hover:bg-hover rounded-2xl transition-colors font-medium text-fg-label"
                        >
                          <ShieldCheck className="w-4 h-4 text-fg-muted" />
                          <span>{canManageUsers ? 'Account Management' : 'Role Permissions'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            closeAllDropdowns();
                            if (onOpenActiveSessions) {
                              onOpenActiveSessions();
                            } else {
                              onOpenUserModal();
                            }
                          }}
                          className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-inset dark:hover:bg-hover rounded-2xl transition-colors font-medium text-fg-label"
                        >
                          <Laptop className="w-4 h-4 text-fg-muted" />
                          <span>Active Sessions</span>
                        </button>

                        <div className="border-t border-line/60 pt-1.5 mt-1">
                          <button
                            type="button"
                            onClick={() => {
                              closeAllDropdowns();
                              logout();
                            }}
                            className="w-full text-left py-2 px-3 text-xs text-danger hover:bg-danger-soft rounded-2xl font-semibold flex items-center justify-between transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <LogOut className="w-3.5 h-3.5 text-danger" />
                              <span>Logout</span>
                            </div>
                            <span className="text-xs text-danger font-normal">
                              Akhiri sesi
                            </span>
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
              <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className="w-full pl-9 pr-20 py-2.5 min-h-[44px] text-base bg-control border border-line dark:border-line/50 rounded-full text-fg placeholder:text-fg-muted focus:outline-hidden focus:border-accent-strong dark:focus:border-accent ui-shadow-1"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {globalSearchQuery && (
                  <IconButton
                    size="xs"
                    onClick={() => setGlobalSearchQuery('')}
                    aria-label="Hapus kata kunci pencarian"
                  >
                    <X className="w-4 h-4" />
                  </IconButton>
                )}
                <IconButton
                  size="xs"
                  variant="ghost"
                  onClick={() => setIsQuickScanOpen(true)}
                  aria-label="Scan barcode di pencarian Catalog"
                  title="Scan Barcode / QR"
                  className="text-accent-text hover:bg-accent-soft min-w-[36px] min-h-[36px]"
                >
                  <ScanBarcode className="w-4 h-4" />
                </IconButton>
              </div>
            </div>
            {globalSearchQuery.trim().length > 0 && renderQuickResultsDropdown()}
          </div>
        )}
      </div>

      <QuickBarcodeScanModal
        isOpen={isQuickScanOpen}
        onClose={() => setIsQuickScanOpen(false)}
        onDetected={handleGlobalScanDetected}
      />
    </header>
  );
};
