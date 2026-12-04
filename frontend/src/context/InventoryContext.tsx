/**
 * Canonical Inventory Context — Single Unified Source of Truth
 * FieldOps IT
 */

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api, ToolBagRecord, TrashEntry } from '../services/api';
import { catalogApi, Jenis, Produk } from '../services/catalogApi';
import { Box, stockApi } from '../services/stockApi';
import { activityApi, ActorOption, CanonicalTransactionView } from '../services/activityApi';
import { useAuth } from './AuthContext';
import { ToastMessage, ToastType, useToast } from './ToastContext';
import { APP_VERSION } from '../constants/version';
import { getErrorMessage } from '../utils/errorUtils';
import { isAdminOrDev, isWarehouseManager } from '../utils/permissions';

const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 menit

export type { ToastMessage };
export type TabType = 'dashboard' | 'catalog' | 'checklist' | 'reports-activity' | 'settings';
export type ReportsSubTabType = 'report' | 'activity';
export type SettingsSectionId =
  | 'check'
  | 'database'
  | 'tunnel'
  | 'whatsapp'
  | 'integration'
  | 'users'
  | 'sn-patterns'
  | 'security';

export interface CatalogJumpTarget {
  subTab: 'produk' | 'kategori' | 'boxes' | 'kelola';
  boxId?: string;
  produkId?: number;
  conditionTab?: 'all' | 'normal' | 'rusak';
}

interface InventoryContextType {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  reportsSubTab: ReportsSubTabType;
  setReportsSubTab: (subTab: ReportsSubTabType) => void;
  openReportsActivity: (subTab?: ReportsSubTabType) => void;
  activeSettingsSection: SettingsSectionId | null;
  setActiveSettingsSection: (section: SettingsSectionId | null) => void;
  openSettingsSection: (section: SettingsSectionId | null) => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (query: string) => void;
  catalogJumpTarget: CatalogJumpTarget | null;
  setCatalogJumpTarget: (target: CatalogJumpTarget | null) => void;
  products: Produk[];
  jenisList: Jenis[];
  boxes: Box[];
  transactions: CanonicalTransactionView[];
  actors: ActorOption[];
  trashItems: TrashEntry[];
  bags: ToolBagRecord[];
  lowOrOutCount: number;
  isLoading: boolean;
  isRefreshingPage: boolean;
  refreshData: (options?: { silent?: boolean; showSkeleton?: boolean }) => Promise<void>;
  purgeExpiredTrash: () => Promise<void>;
  toasts: ToastMessage[];
  showToast: (message: string, type?: ToastType) => void;
  removeToast: (id: string) => void;
  VERSION: string;
}

const InventoryContext = createContext<InventoryContextType | undefined>(undefined);

export const InventoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const { toasts, showToast, removeToast } = useToast();
  const [activeTab, setActiveTabState] = useState<TabType>('dashboard');
  const [reportsSubTab, setReportsSubTab] = useState<ReportsSubTabType>('report');
  const [activeSettingsSection, setActiveSettingsSection] = useState<SettingsSectionId | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState<string>('');
  const [catalogJumpTarget, setCatalogJumpTarget] = useState<CatalogJumpTarget | null>(null);

  const setActiveTab = useCallback((tab: TabType) => {
    setActiveTabState(tab);
    if (tab !== 'settings') {
      setActiveSettingsSection(null);
    }
  }, []);

  const openReportsActivity = useCallback((subTab: ReportsSubTabType = 'report') => {
    setReportsSubTab(subTab);
    setActiveTabState('reports-activity');
    setActiveSettingsSection(null);
  }, []);

  const openSettingsSection = useCallback((section: SettingsSectionId | null) => {
    setActiveSettingsSection(section);
    setActiveTabState('settings');
  }, []);

  const [products, setProducts] = useState<Produk[]>([]);
  const [jenisList, setJenisList] = useState<Jenis[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [transactions, setTransactions] = useState<CanonicalTransactionView[]>([]);
  const [actors, setActors] = useState<ActorOption[]>([]);
  const [trashItems, setTrashItems] = useState<TrashEntry[]>([]);
  const [bags, setBags] = useState<ToolBagRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRefreshingPage, setIsRefreshingPage] = useState<boolean>(false);

  const isRefreshingRef = useRef(false);
  const lastSyncedAtRef = useRef<number>(0);
  const pendingSilentRefreshRef = useRef(false);

  const VERSION = APP_VERSION;

  const refreshData = useCallback(async (options?: { silent?: boolean; showSkeleton?: boolean }) => {
    const silent = Boolean(options?.silent);
    const showSkeleton = !silent && Boolean(options?.showSkeleton);
    if (silent && isRefreshingRef.current) return;

    isRefreshingRef.current = true;
    if (!silent) {
      setIsLoading(true);
    }
    if (showSkeleton) {
      setIsRefreshingPage(true);
    }
    try {
      const canSeeActors = isWarehouseManager(user?.role);
      const canSeeTrash = isAdminOrDev(user?.role);

      const [
        prodsRes,
        jenisRes,
        boxesRes,
        txsRes,
        actorsRes,
        trashRes,
        bagsRes
      ] = await Promise.all([
        catalogApi.listProduk(),
        catalogApi.listJenis(),
        stockApi.listBoxes(),
        activityApi.getTransactions({ limit: 300 }),
        canSeeActors ? activityApi.getActors().catch(() => []) : Promise.resolve([]),
        canSeeTrash ? api.getTrash().catch(() => []) : Promise.resolve([]),
        api.listBags().catch(() => [])
      ]);

      setProducts(prodsRes);
      setJenisList(jenisRes);
      setBoxes(boxesRes);
      setTransactions(txsRes);
      setActors(actorsRes);
      setTrashItems(trashRes);
      setBags(bagsRes);
      lastSyncedAtRef.current = Date.now();
      pendingSilentRefreshRef.current = false;
    } catch (err: unknown) {
      if (!silent) {
        showToast(getErrorMessage(err, 'Gagal menyinkronkan data dengan server.'), 'error');
      }
    } finally {
      isRefreshingRef.current = false;
      if (!silent) {
        setIsLoading(false);
      }
      if (showSkeleton) {
        setIsRefreshingPage(false);
      }
    }
  }, [showToast, user?.role]);

  useEffect(() => {
    if (isAuthenticated) {
      refreshData({ showSkeleton: true });
    } else {
      setProducts([]);
      setJenisList([]);
      setBoxes([]);
      setTransactions([]);
      setActors([]);
      setTrashItems([]);
      setBags([]);
      setGlobalSearchQuery('');
      setCatalogJumpTarget(null);
      lastSyncedAtRef.current = 0;
      pendingSilentRefreshRef.current = false;
    }
  }, [isAuthenticated, refreshData]);

  // Auto-refresh senyap setiap 5 menit (menghormati visibilitas tab agar hemat jaringan)
  useEffect(() => {
    if (!isAuthenticated) return;

    const intervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        pendingSilentRefreshRef.current = true;
        return;
      }
      refreshData({ silent: true });
    }, AUTO_REFRESH_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined' || document.hidden) return;
      const elapsed = Date.now() - lastSyncedAtRef.current;
      if (pendingSilentRefreshRef.current || elapsed >= AUTO_REFRESH_INTERVAL_MS) {
        refreshData({ silent: true });
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      window.clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [isAuthenticated, refreshData]);

  const purgeExpiredTrash = async () => {
    try {
      const res = await api.purgeTrash();
      showToast(`Pembersihan selesai: ${res.purgedCount} entri kedaluwarsa dihapus permanen.`, 'info');
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
      throw err;
    }
  };

  const lowOrOutCount = useMemo(() => {
    let count = 0;
    for (const p of products) {
      if (p.status_stok === 'menipis' || p.status_stok === 'habis') {
        count++;
      }
    }
    return count;
  }, [products]);

  return (
    <InventoryContext.Provider
      value={{
        activeTab,
        setActiveTab,
        reportsSubTab,
        setReportsSubTab,
        openReportsActivity,
        activeSettingsSection,
        setActiveSettingsSection,
        openSettingsSection,
        globalSearchQuery,
        setGlobalSearchQuery,
        catalogJumpTarget,
        setCatalogJumpTarget,
        products,
        jenisList,
        boxes,
        transactions,
        actors,
        trashItems,
        bags,
        lowOrOutCount,
        isLoading,
        isRefreshingPage,
        refreshData,
        purgeExpiredTrash,
        toasts,
        showToast,
        removeToast,
        VERSION
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
};

export const useInventory = () => {
  const ctx = useContext(InventoryContext);
  if (!ctx) throw new Error('useInventory must be used within an InventoryProvider');
  return ctx;
};
