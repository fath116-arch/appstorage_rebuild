/**
 * Navigation State Persistence & URL Query Sync (FieldOps IT)
 * - Sinkronisasi tab utama, sub-tab, section Settings, dan detail produk ke URL + sessionStorage
 * - Mendukung browser Refresh (F5) dan Back/Forward (popstate) dengan validasi hak akses RBAC
 */

import type { ConditionGroupTab } from '../services/stockApi';
import { FeatureKey, FeaturePermissionsMap, isAdminOrDev, isFeatureEnabled } from './permissions';

export type TabType = 'dashboard' | 'catalog' | 'checklist' | 'reports-activity' | 'settings';
export type ReportsSubTabType = 'report' | 'activity';
export type CatalogSubTabType = 'produk' | 'kategori' | 'boxes' | 'kelola';
export type ChecklistSubTabType = 'INSPECTION' | 'BAGS' | 'HISTORY';
export type SettingsSectionId =
  | 'check'
  | 'database'
  | 'tunnel'
  | 'whatsapp'
  | 'integration'
  | 'users'
  | 'sn-patterns'
  | 'security';

export interface CatalogDetailTarget {
  produkId: number;
  conditionTab: ConditionGroupTab;
}

export interface PersistedNavState {
  tab: TabType;
  reportsSubTab: ReportsSubTabType;
  catalogSubTab: CatalogSubTabType;
  checklistSubTab: ChecklistSubTabType;
  settingsSection: SettingsSectionId | null;
  catalogDetail: CatalogDetailTarget | null;
}

export interface NavAuthUser {
  role?: string | null;
  feature_permissions?: FeaturePermissionsMap | string | null;
}

const NAV_SESSION_STORAGE_KEY = 'fieldops_nav_state_v1';

const VALID_SETTINGS_SECTIONS: ReadonlySet<SettingsSectionId> = new Set<SettingsSectionId>([
  'check',
  'database',
  'tunnel',
  'whatsapp',
  'integration',
  'users',
  'sn-patterns',
  'security',
]);

const SETTINGS_SECTION_FEATURE: Record<SettingsSectionId, FeatureKey> = {
  check: 'setup_check',
  database: 'setup_database',
  tunnel: 'setup_tunnel',
  whatsapp: 'wa_alert_recipients',
  integration: 'integration_tickets',
  users: 'users_manage',
  'sn-patterns': 'sn_patterns',
  security: 'security_audit',
};

const ALL_SETTINGS_FEATURES: FeatureKey[] = [
  'setup_check',
  'setup_database',
  'setup_tunnel',
  'wa_alert_recipients',
  'integration_tickets',
  'users_manage',
  'security_audit',
];

export const DEFAULT_NAV_STATE: PersistedNavState = {
  tab: 'dashboard',
  reportsSubTab: 'report',
  catalogSubTab: 'produk',
  checklistSubTab: 'INSPECTION',
  settingsSection: null,
  catalogDetail: null,
};

function parseTab(raw: string | null): TabType | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'dashboard' || clean === 'home') return 'dashboard';
  if (clean === 'catalog') return 'catalog';
  if (clean === 'checklist' || clean === 'bag-check') return 'checklist';
  if (clean === 'reports-activity' || clean === 'reports' || clean === 'activity') return 'reports-activity';
  if (clean === 'settings' || clean === 'setting') return 'settings';
  return null;
}

function parseCatalogSubTab(raw: string | null): CatalogSubTabType | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'produk' || clean === 'kategori' || clean === 'boxes' || clean === 'kelola') {
    return clean;
  }
  return null;
}

function parseReportsSubTab(raw: string | null): ReportsSubTabType | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'report' || clean === 'activity') return clean;
  return null;
}

function parseChecklistSubTab(raw: string | null): ChecklistSubTabType | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();
  if (clean === 'INSPECTION' || clean === 'BAGS' || clean === 'HISTORY') {
    return clean;
  }
  return null;
}

function parseConditionTab(raw: string | null): ConditionGroupTab {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'normal' || clean === 'rusak' || clean === 'all') {
    return clean;
  }
  return 'all';
}

function parseSettingsSection(raw: string | null): SettingsSectionId | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase() as SettingsSectionId;
  return VALID_SETTINGS_SECTIONS.has(clean) ? clean : null;
}

export function parseNavStateFromUrl(search: string, base: PersistedNavState = DEFAULT_NAV_STATE): PersistedNavState | null {
  const params = new URLSearchParams(search);
  const parsedTab = parseTab(params.get('tab'));
  const rawSection = parseSettingsSection(params.get('section'));
  const hasNavParams = Boolean(
    parsedTab || params.has('sub') || rawSection || params.has('product')
  );

  if (!hasNavParams) {
    return null;
  }

  const tab: TabType = parsedTab || (rawSection ? 'settings' : base.tab);
  const rawSub = params.get('sub');

  let catalogSubTab = base.catalogSubTab;
  let reportsSubTab = base.reportsSubTab;
  let checklistSubTab = base.checklistSubTab;
  let settingsSection: SettingsSectionId | null = null;
  let catalogDetail: CatalogDetailTarget | null = null;

  if (tab === 'catalog') {
    catalogSubTab = parseCatalogSubTab(rawSub) || 'produk';
    const rawProductId = params.get('product');
    if (catalogSubTab === 'produk' && rawProductId) {
      const parsedId = Number.parseInt(rawProductId, 10);
      if (Number.isInteger(parsedId) && parsedId > 0) {
        catalogDetail = {
          produkId: parsedId,
          conditionTab: parseConditionTab(params.get('cond')),
        };
      }
    }
  } else if (tab === 'reports-activity') {
    reportsSubTab = parseReportsSubTab(rawSub) || (params.get('tab')?.toLowerCase() === 'activity' ? 'activity' : 'report');
  } else if (tab === 'checklist') {
    checklistSubTab = parseChecklistSubTab(rawSub) || 'INSPECTION';
  } else if (tab === 'settings') {
    if (rawSection === 'sn-patterns') {
      return {
        tab: 'catalog',
        reportsSubTab,
        catalogSubTab: 'kelola',
        checklistSubTab,
        settingsSection: null,
        catalogDetail: null,
      };
    }
    settingsSection = rawSection;
  }

  return {
    tab,
    reportsSubTab,
    catalogSubTab,
    checklistSubTab,
    settingsSection,
    catalogDetail,
  };
}

function readStoredNavState(): PersistedNavState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(NAV_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedNavState> | null;
    if (!parsed || typeof parsed !== 'object') return null;

    const tab = parseTab(typeof parsed.tab === 'string' ? parsed.tab : null) || 'dashboard';
    const reportsSubTab = parseReportsSubTab(typeof parsed.reportsSubTab === 'string' ? parsed.reportsSubTab : null) || 'report';
    const catalogSubTab = parseCatalogSubTab(typeof parsed.catalogSubTab === 'string' ? parsed.catalogSubTab : null) || 'produk';
    const checklistSubTab = parseChecklistSubTab(typeof parsed.checklistSubTab === 'string' ? parsed.checklistSubTab : null) || 'INSPECTION';
    const settingsSection = tab === 'settings' && typeof parsed.settingsSection === 'string'
      ? parseSettingsSection(parsed.settingsSection)
      : null;

    let catalogDetail: CatalogDetailTarget | null = null;
    if (
      tab === 'catalog' &&
      catalogSubTab === 'produk' &&
      parsed.catalogDetail &&
      typeof parsed.catalogDetail === 'object'
    ) {
      const pid = Number(parsed.catalogDetail.produkId);
      if (Number.isInteger(pid) && pid > 0) {
        catalogDetail = {
          produkId: pid,
          conditionTab: parseConditionTab(
            typeof parsed.catalogDetail.conditionTab === 'string' ? parsed.catalogDetail.conditionTab : null
          ),
        };
      }
    }

    return {
      tab,
      reportsSubTab,
      catalogSubTab,
      checklistSubTab,
      settingsSection,
      catalogDetail,
    };
  } catch {
    return null;
  }
}

export function readInitialNavState(): PersistedNavState {
  if (typeof window === 'undefined') return DEFAULT_NAV_STATE;
  const stored = readStoredNavState();
  const fromUrl = parseNavStateFromUrl(window.location.search, stored || DEFAULT_NAV_STATE);
  return fromUrl || stored || DEFAULT_NAV_STATE;
}

export function saveStoredNavState(state: PersistedNavState): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(NAV_SESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredNavState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(NAV_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function buildNavUrl(state: PersistedNavState, currentSearch: string = ''): string {
  const params = new URLSearchParams(currentSearch);
  params.delete('tab');
  params.delete('sub');
  params.delete('section');
  params.delete('product');
  params.delete('cond');

  params.set('tab', state.tab);

  if (state.tab === 'catalog') {
    params.set('sub', state.catalogSubTab);
    if (state.catalogSubTab === 'produk' && state.catalogDetail) {
      params.set('product', String(state.catalogDetail.produkId));
      params.set('cond', state.catalogDetail.conditionTab);
    }
  } else if (state.tab === 'reports-activity') {
    params.set('sub', state.reportsSubTab);
  } else if (state.tab === 'checklist') {
    params.set('sub', state.checklistSubTab.toLowerCase());
  } else if (state.tab === 'settings' && state.settingsSection) {
    params.set('section', state.settingsSection);
  }

  const query = params.toString();
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const hash = typeof window !== 'undefined' ? window.location.hash : '';
  return `${pathname}${query ? `?${query}` : ''}${hash}`;
}

export function isMainTabAllowed(user: NavAuthUser | null | undefined, tab: TabType): boolean {
  if (!user) return true;
  if (tab === 'dashboard') return isFeatureEnabled(user, 'dashboard');
  if (tab === 'catalog') return isFeatureEnabled(user, 'catalog_view');
  if (tab === 'checklist') return isFeatureEnabled(user, 'checklist');
  if (tab === 'reports-activity') {
    return (
      isFeatureEnabled(user, 'reports_view') ||
      isFeatureEnabled(user, 'history_view') ||
      isFeatureEnabled(user, 'stock_in_out')
    );
  }
  if (tab === 'settings') {
    return ALL_SETTINGS_FEATURES.some((fk) => isFeatureEnabled(user, fk));
  }
  return false;
}

export function validateNavStatePermissions(
  state: PersistedNavState,
  user: NavAuthUser | null | undefined
): PersistedNavState {
  if (!user) return state;

  const allowedOrder: TabType[] = ['dashboard', 'catalog', 'checklist', 'reports-activity', 'settings'];
  const tab = isMainTabAllowed(user, state.tab)
    ? state.tab
    : allowedOrder.find((t) => isMainTabAllowed(user, t)) || 'dashboard';

  const canManageCatalog = isFeatureEnabled(user, 'catalog_manage');
  const canManageSnPatterns = isFeatureEnabled(user, 'sn_patterns');
  const catalogSubTab: CatalogSubTabType =
    state.catalogSubTab === 'kelola' && !canManageCatalog && !canManageSnPatterns
      ? 'produk'
      : state.catalogSubTab;

  const canViewReports = isFeatureEnabled(user, 'reports_view');
  const canViewActivity = isFeatureEnabled(user, 'history_view') || isFeatureEnabled(user, 'stock_in_out');
  let reportsSubTab = state.reportsSubTab;
  if (reportsSubTab === 'report' && !canViewReports && canViewActivity) {
    reportsSubTab = 'activity';
  } else if (reportsSubTab === 'activity' && !canViewActivity && canViewReports) {
    reportsSubTab = 'report';
  }

  let settingsSection = tab === 'settings' ? state.settingsSection : null;
  if (settingsSection === 'sn-patterns') {
    settingsSection = null;
  } else if (settingsSection) {
    const allowed =
      isFeatureEnabled(user, SETTINGS_SECTION_FEATURE[settingsSection]) ||
      (settingsSection === 'integration' && isAdminOrDev(user.role));
    if (!allowed) {
      settingsSection = null;
    }
  }

  const catalogDetail =
    tab === 'catalog' && catalogSubTab === 'produk' ? state.catalogDetail : null;

  return {
    tab,
    reportsSubTab,
    catalogSubTab,
    checklistSubTab: state.checklistSubTab,
    settingsSection,
    catalogDetail,
  };
}

export function areNavStatesEqual(a: PersistedNavState, b: PersistedNavState): boolean {
  if (
    a.tab !== b.tab ||
    a.reportsSubTab !== b.reportsSubTab ||
    a.catalogSubTab !== b.catalogSubTab ||
    a.checklistSubTab !== b.checklistSubTab ||
    a.settingsSection !== b.settingsSection
  ) {
    return false;
  }
  if (!a.catalogDetail && !b.catalogDetail) return true;
  if (!a.catalogDetail || !b.catalogDetail) return false;
  return (
    a.catalogDetail.produkId === b.catalogDetail.produkId &&
    a.catalogDetail.conditionTab === b.catalogDetail.conditionTab
  );
}
