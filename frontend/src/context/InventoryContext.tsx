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
import {
  areNavStatesEqual,
  buildNavUrl,
  CatalogDetailTarget,
  CatalogSubTabType,
  ChecklistSubTabType,
  clearStoredNavState,
  DEFAULT_NAV_STATE,
  parseNavStateFromUrl,
  PersistedNavState,
  readInitialNavState,
  ReportsSubTabType,
  saveStoredNavState,
  SettingsSectionId,
  TabType,
  validateNavStatePermissions,
} from '../utils/navigationState';

export const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 menit penuh

export type { ToastMessage };
export type {
  TabType,
  ReportsSubTabType,
  CatalogSubTabType,
  ChecklistSubTabType,
  SettingsSectionId,
  CatalogDetailTarget,
};

export type SyncStatus = 'idle' | 'syncing' | 'updated' | 'error';
export type RefreshSource = 'initial' | 'manual' | 'auto';

export interface CatalogJumpTarget {
  subTab: CatalogSubTabType;
  manageSubTab?: 'catalog' | 'sn-patterns';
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
  catalogSubTab: CatalogSubTabType;
  setCatalogSubTab: (subTab: CatalogSubTabType) => void;
  checklistSubTab: ChecklistSubTabType;
  setChecklistSubTab: (subTab: ChecklistSubTabType) => void;
  catalogDetailTarget: CatalogDetailTarget | null;
  setCatalogDetailTarget: (target: CatalogDetailTarget | null) => void;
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
  syncStatus: SyncStatus;
  lastUpdatedAt: number | null;
  lastRefreshSource: RefreshSource | null;
  lastSyncError: string | null;
  nextAutoRefreshAt: number | null;
  syncRevision: number;
  refreshData: (options?: {
    silent?: boolean;
    showSkeleton?: boolean;
    source?: RefreshSource;
  }) => Promise<boolean>;
  purgeExpiredTrash: () => Promise<void>;
  toasts: ToastMessage[];
  showToast: (message: string, type?: ToastType) => void;
  removeToast: (id: string) => void;
  VERSION: string;
}

const InventoryContext = createContext<InventoryContextType | undefined>(undefined);

function syncBrowserHistory(state: PersistedNavState, mode: 'push' | 'replace'): void {
  saveStoredNavState(state);
  if (typeof window === 'undefined') return;
  const nextUrl = buildNavUrl(state, window.location.search);
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl === currentUrl) return;
  try {
    if (mode === 'push') {
      window.history.pushState({ fieldopsNav: state }, '', nextUrl);
    } else {
      window.history.replaceState({ fieldopsNav: state }, '', nextUrl);
    }
  } catch {
    // Ignore history API restrictions
  }
}

export const InventoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const { toasts, showToast, removeToast } = useToast();

  const [navState, setNavState] = useState<PersistedNavState>(() => readInitialNavState());
  const navStateRef = useRef<PersistedNavState>(navState);
  navStateRef.current = navState;
  const wasAuthenticatedRef = useRef<boolean>(false);

  const [globalSearchQuery, setGlobalSearchQuery] = useState<string>('');
  const [catalogJumpTarget, setCatalogJumpTarget] = useState<CatalogJumpTarget | null>(null);

  const applyNavChange = useCallback(
    (
      updater: (prev: PersistedNavState) => PersistedNavState,
      historyMode: 'push' | 'replace' = 'push'
    ) => {
      const prev = navStateRef.current;
      const rawNext = updater(prev);
      const next = isAuthenticated ? validateNavStatePermissions(rawNext, user) : rawNext;
      navStateRef.current = next;
      setNavState(next);
      syncBrowserHistory(next, historyMode);
    },
    [isAuthenticated, user]
  );

  // Validasi dan sinkronkan URL kanonik saat user terautentikasi
  useEffect(() => {
    if (isAuthenticated && user) {
      wasAuthenticatedRef.current = true;
      const validated = validateNavStatePermissions(navStateRef.current, user);
      if (!areNavStatesEqual(validated, navStateRef.current)) {
        navStateRef.current = validated;
        setNavState(validated);
      }
      syncBrowserHistory(validated, 'replace');
    } else if (wasAuthenticatedRef.current && !isAuthenticated) {
      wasAuthenticatedRef.current = false;
      clearStoredNavState();
      navStateRef.current = DEFAULT_NAV_STATE;
      setNavState(DEFAULT_NAV_STATE);
      if (typeof window !== 'undefined') {
        try {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
        } catch {
          // Ignore
        }
      }
    }
  }, [isAuthenticated, user]);

  // Dengarkan tombol Back/Forward browser
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const parsed = parseNavStateFromUrl(window.location.search, navStateRef.current) || DEFAULT_NAV_STATE;
      const next = isAuthenticated && user ? validateNavStatePermissions(parsed, user) : parsed;
      navStateRef.current = next;
      setNavState(next);
      saveStoredNavState(next);
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isAuthenticated, user]);

  const setActiveTab = useCallback(
    (tab: TabType) => {
      applyNavChange((prev) => ({
        ...prev,
        tab,
        settingsSection: tab === 'settings' ? prev.settingsSection : null,
        catalogDetail: tab === 'catalog' ? prev.catalogDetail : null,
      }));
    },
    [applyNavChange]
  );

  const setReportsSubTab = useCallback(
    (subTab: ReportsSubTabType) => {
      applyNavChange((prev) => ({
        ...prev,
        reportsSubTab: subTab,
      }));
    },
    [applyNavChange]
  );

  const openReportsActivity = useCallback(
    (subTab: ReportsSubTabType = 'report') => {
      applyNavChange((prev) => ({
        ...prev,
        tab: 'reports-activity',
        reportsSubTab: subTab,
        settingsSection: null,
        catalogDetail: null,
      }));
    },
    [applyNavChange]
  );

  const setCatalogSubTab = useCallback(
    (subTab: CatalogSubTabType) => {
      applyNavChange((prev) => ({
        ...prev,
        tab: 'catalog',
        catalogSubTab: subTab,
        catalogDetail: null,
        settingsSection: null,
      }));
    },
    [applyNavChange]
  );

  const setChecklistSubTab = useCallback(
    (subTab: ChecklistSubTabType) => {
      applyNavChange((prev) => ({
        ...prev,
        tab: 'checklist',
        checklistSubTab: subTab,
        settingsSection: null,
      }));
    },
    [applyNavChange]
  );

  const setCatalogDetailTarget = useCallback(
    (target: CatalogDetailTarget | null) => {
      applyNavChange((prev) => ({
        ...prev,
        tab: 'catalog',
        catalogSubTab: target ? 'produk' : prev.catalogSubTab,
        catalogDetail: target,
        settingsSection: null,
      }));
    },
    [applyNavChange]
  );

  const setActiveSettingsSection = useCallback(
    (section: SettingsSectionId | null) => {
      applyNavChange((prev) => ({
        ...prev,
        tab: 'settings',
        settingsSection: section,
      }));
    },
    [applyNavChange]
  );

  const openSettingsSection = useCallback(
    (section: SettingsSectionId | null) => {
      applyNavChange((prev) => ({
        ...prev,
        tab: 'settings',
        settingsSection: section,
        catalogDetail: null,
      }));
    },
    [applyNavChange]
  );

  const [products, setProducts] = useState<Produk[]>([]);
  const [jenisList, setJenisList] = useState<Jenis[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [transactions, setTransactions] = useState<CanonicalTransactionView[]>([]);
  const [actors, setActors] = useState<ActorOption[]>([]);
  const [trashItems, setTrashItems] = useState<TrashEntry[]>([]);
  const [bags, setBags] = useState<ToolBagRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRefreshingPage, setIsRefreshingPage] = useState<boolean>(false);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [lastRefreshSource, setLastRefreshSource] = useState<RefreshSource | null>(null);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [nextAutoRefreshAt, setNextAutoRefreshAt] = useState<number | null>(null);
  const [syncRevision, setSyncRevision] = useState<number>(0);

  const isRefreshingRef = useRef(false);
  const lastSyncedAtRef = useRef<number>(0);
  const pendingSilentRefreshRef = useRef(false);
  const autoRefreshTimerRef = useRef<number | null>(null);
  const refreshDataRef = useRef<
    (options?: { silent?: boolean; showSkeleton?: boolean; source?: RefreshSource }) => Promise<boolean>
  >(async () => false);

  const VERSION = APP_VERSION;

  const scheduleNextAutoRefresh = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (autoRefreshTimerRef.current !== null) {
      window.clearTimeout(autoRefreshTimerRef.current);
      autoRefreshTimerRef.current = null;
    }
    if (!isAuthenticated) {
      setNextAutoRefreshAt(null);
      return;
    }

    const nextTarget = Date.now() + AUTO_REFRESH_INTERVAL_MS;
    setNextAutoRefreshAt(nextTarget);

    autoRefreshTimerRef.current = window.setTimeout(() => {
      autoRefreshTimerRef.current = null;
      if (typeof document !== 'undefined' && document.hidden) {
        pendingSilentRefreshRef.current = true;
        return;
      }
      void refreshDataRef.current({ silent: true, source: 'auto' });
    }, AUTO_REFRESH_INTERVAL_MS);
  }, [isAuthenticated]);

  const refreshData = useCallback(
    async (options?: { silent?: boolean; showSkeleton?: boolean; source?: RefreshSource }): Promise<boolean> => {
      const silent = Boolean(options?.silent);
      const showSkeleton = !silent && Boolean(options?.showSkeleton);
      const source: RefreshSource = options?.source || (silent ? 'auto' : 'manual');

      if (silent && isRefreshingRef.current) return true;

      isRefreshingRef.current = true;
      setSyncStatus('syncing');
      setLastSyncError(null);

      if (!silent) {
        setIsLoading(true);
      }
      if (showSkeleton) {
        setIsRefreshingPage(true);
      }

      try {
        const canSeeActors = isWarehouseManager(user?.role);
        const canSeeTrash = isAdminOrDev(user?.role);

        const [prodsRes, jenisRes, boxesRes, txsRes, actorsRes, trashRes, bagsRes] = await Promise.all([
          catalogApi.listProduk(),
          catalogApi.listJenis(),
          stockApi.listBoxes(),
          activityApi.getTransactions({ limit: 300 }),
          canSeeActors ? activityApi.getActors().catch(() => []) : Promise.resolve([]),
          canSeeTrash ? api.getTrash().catch(() => []) : Promise.resolve([]),
          api.listBags().catch(() => []),
        ]);

        const completedAt = Date.now();
        setProducts(prodsRes);
        setJenisList(jenisRes);
        setBoxes(boxesRes);
        setTransactions(txsRes);
        setActors(actorsRes);
        setTrashItems(trashRes);
        setBags(bagsRes);

        lastSyncedAtRef.current = completedAt;
        pendingSilentRefreshRef.current = false;
        setLastUpdatedAt(completedAt);
        setLastRefreshSource(source);
        setSyncStatus('updated');
        setSyncRevision((prev) => prev + 1);
        scheduleNextAutoRefresh();
        return true;
      } catch (err: unknown) {
        const errMsg = getErrorMessage(err, 'Gagal menyinkronkan data dengan server.');
        setSyncStatus('error');
        setLastSyncError(errMsg);
        scheduleNextAutoRefresh();
        if (!silent) {
          showToast(errMsg, 'error');
        }
        return false;
      } finally {
        isRefreshingRef.current = false;
        if (!silent) {
          setIsLoading(false);
        }
        if (showSkeleton) {
          setIsRefreshingPage(false);
        }
      }
    },
    [scheduleNextAutoRefresh, showToast, user?.role]
  );

  refreshDataRef.current = refreshData;

  useEffect(() => {
    if (isAuthenticated) {
      void refreshData({ showSkeleton: true, source: 'initial' });
    } else {
      if (autoRefreshTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(autoRefreshTimerRef.current);
        autoRefreshTimerRef.current = null;
      }
      setProducts([]);
      setJenisList([]);
      setBoxes([]);
      setTransactions([]);
      setActors([]);
      setTrashItems([]);
      setBags([]);
      setGlobalSearchQuery('');
      setCatalogJumpTarget(null);
      setSyncStatus('idle');
      setLastUpdatedAt(null);
      setLastRefreshSource(null);
      setLastSyncError(null);
      setNextAutoRefreshAt(null);
      setSyncRevision(0);
      lastSyncedAtRef.current = 0;
      pendingSilentRefreshRef.current = false;
    }
  }, [isAuthenticated, refreshData]);

  // Auto-refresh senyap penuh tiap 5 menit (otomatis tanpa saklar nonaktif, sinkron ulang saat tab kembali aktif)
  useEffect(() => {
    if (!isAuthenticated) return;

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined' || document.hidden) return;
      const elapsed = Date.now() - lastSyncedAtRef.current;
      if (pendingSilentRefreshRef.current || (lastSyncedAtRef.current > 0 && elapsed >= AUTO_REFRESH_INTERVAL_MS)) {
        void refreshData({ silent: true, source: 'auto' });
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      if (autoRefreshTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(autoRefreshTimerRef.current);
        autoRefreshTimerRef.current = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [isAuthenticated, refreshData]);

  const purgeExpiredTrash = async () => {
    try {
      const res = await api.purgeTrash();
      showToast(`Pembersihan selesai: ${res.purgedCount} entri kedaluwarsa dihapus permanen.`, 'info');
      await refreshData({ source: 'manual' });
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
        activeTab: navState.tab,
        setActiveTab,
        reportsSubTab: navState.reportsSubTab,
        setReportsSubTab,
        openReportsActivity,
        catalogSubTab: navState.catalogSubTab,
        setCatalogSubTab,
        checklistSubTab: navState.checklistSubTab,
        setChecklistSubTab,
        catalogDetailTarget: navState.catalogDetail,
        setCatalogDetailTarget,
        activeSettingsSection: navState.settingsSection,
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
        syncStatus,
        lastUpdatedAt,
        lastRefreshSource,
        lastSyncError,
        nextAutoRefreshAt,
        syncRevision,
        refreshData,
        purgeExpiredTrash,
        toasts,
        showToast,
        removeToast,
        VERSION,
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
