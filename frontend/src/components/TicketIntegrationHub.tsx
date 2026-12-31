/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { TabSlideView } from './common/TabSlideView';
import { AlertBanner } from './common/AlertBanner';
import { Button, IconButton } from './common/Button';
import { Card, CardInset } from './common/Card';
import { Checkbox } from './common/Checkbox';
import { EmptyState } from './common/EmptyState';
import { Input, Select } from './common/FormControls';
import { Segmented } from './common/Tabs';
import { HeroTab, HeroTabsTrack, PageHeroCard, StatusPill } from './common/CardKit';
import { Table, THead, TBody, Tr, Th, Td } from './common/Table';
import { Modal, ModalBody, ModalFooter, ModalHeader } from './common/Modal';
import { useInventory } from '../context/InventoryContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { isAdminOrDev, isFeatureEnabled } from '../utils/permissions';
import { apiFetch, requestJson } from '../services/httpClient';
import { stockApi } from '../services/stockApi';
import { getErrorMessage } from '../utils/errorUtils';
import { shakeFormInvalidFields } from '../utils/formValidation';
import { formatWibDate, formatWibDateTime, getCurrentWibYear, parseDateSafe } from '../utils/timezone';
import { APP_VERSION } from '../constants/version';
import {
  CATALOG_BATCH_OPTIONS,
  CatalogBatchSize,
  CatalogPaginationFooter,
  paginateBatch,
} from './catalog/CatalogDisplayControls';
import {
  Send,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Plus,
  Trash2,
  Server,
  RefreshCw,
  Search,
  KeyRound,
  Terminal,
  ShieldCheck,
  Pencil,
  Download,
  Eye,
  Database,
} from 'lucide-react';

interface TicketApiKey {
  id: string;
  name: string;
  system: string;
  key: string;
  allowedActions: string[];
  expiresAt: string | null;
  rateLimitPerMin: number;
  createdAt: string;
  lastUsedAt?: string;
  isActive: boolean;
}

interface BackendApiKeyRow {
  id: string;
  name: string;
  system_name: string;
  allowed_actions?: string[] | string | null;
  expires_at?: string | null;
  rate_limit_per_min?: number | null;
  is_active: boolean | number;
  created_at: string;
  last_used_at?: string | null;
}

type TicketLogLevel = 'INFO' | 'WARN' | 'ERROR';
type TicketLogSource = 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI' | 'API' | 'SYSTEM';

type TicketLogEventType =
  | 'CONSUME_SUCCESS'
  | 'CONSUME_FAILED'
  | 'CONSUME_IDEMPOTENT'
  | 'REFUND_SUCCESS'
  | 'REFUND_FAILED'
  | 'REFUND_IDEMPOTENT'
  | 'STOCK_READ'
  | 'API_REQUEST'
  | 'API_KEY_CREATED'
  | 'API_KEY_TOGGLED'
  | 'API_KEY_UPDATED'
  | 'API_KEY_DELETED'
  | 'AUTH_FAILED'
  | 'RATE_LIMITED'
  | 'NOT_FOUND'
  | 'INVALID_JSON'
  | 'VALIDATION_FAILED'
  | 'SERVER_ERROR'
  | 'DB_ERROR'
  | 'DB_FALLBACK';

interface TicketIntegrationLogEntry {
  id: string;
  requestId: string | null;
  level: TicketLogLevel;
  eventType: TicketLogEventType | string;
  source: TicketLogSource;
  httpStatus: number;
  method: string | null;
  path: string | null;
  query: Record<string, unknown> | null;
  clientInfo: string | null;
  durationMs: number | null;
  dataSource: string | null;
  emptyReason: string | null;
  debugInfo: Record<string, unknown> | null;
  errorStack: string | null;
  ticketId: string | null;
  ticketTitle: string | null;
  systemName: string | null;
  technicianName: string | null;
  apiKeyId: string | null;
  apiKeyName: string | null;
  actorName: string | null;
  activityId: string | null;
  items: Array<{
    sku?: string;
    name?: string;
    quantity: number;
    remainingQty?: number;
    unit?: string;
    boxKode?: string | null;
  }>;
  message: string;
  createdAt: string;
}

interface SimResponseState {
  status: 'SUCCESS' | 'FAILED';
  code: number;
  mode: 'consume' | 'refund';
  message: string;
  payload: Record<string, unknown>;
}

type ExpiryPreset = 'never' | '30d' | '90d' | '180d' | '365d' | 'custom';
type ItemCondition = 'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak';

interface SimLineItem {
  sku: string;
  serialCode: string;
  customSku: string;
  useCustomSku: boolean;
  quantity: number;
  boxKode: string;
  condition: ItemCondition;
}

interface SerialOptionItem {
  id: string;
  kode_id: string;
  box_kode?: string;
  kondisi?: string;
}

interface SerialOptionsState {
  loading: boolean;
  error?: string;
  items: SerialOptionItem[];
}

const SOURCE_LABELS: Record<TicketLogSource, string> = {
  WEBHOOK: 'Webhook Eksternal',
  SIMULATOR: 'Simulator UI',
  ADMIN_UI: 'Kelola API Key',
  API: 'API Aplikasi',
  SYSTEM: 'Sistem Server',
};

const EVENT_LABELS: Record<string, string> = {
  CONSUME_SUCCESS: 'Potong Stok Sukses',
  CONSUME_FAILED: 'Potong Stok Gagal',
  CONSUME_IDEMPOTENT: 'Retry Idempoten (Potong)',
  REFUND_SUCCESS: 'Refund Stok Sukses',
  REFUND_FAILED: 'Refund Stok Gagal',
  REFUND_IDEMPOTENT: 'Retry Idempoten (Refund)',
  STOCK_READ: 'Cek Stok Eksternal',
  API_REQUEST: 'Permintaan API',
  API_KEY_CREATED: 'Buat API Key',
  API_KEY_TOGGLED: 'Ubah Status Key',
  API_KEY_UPDATED: 'Perbarui Pengaturan Key',
  API_KEY_DELETED: 'Hapus API Key',
  AUTH_FAILED: 'Otentikasi Ditolak',
  RATE_LIMITED: 'Ditolak Rate Limit (429)',
  NOT_FOUND: 'Endpoint Tidak Ditemukan (404)',
  INVALID_JSON: 'Format JSON Tidak Valid (400)',
  VALIDATION_FAILED: 'Validasi Gagal',
  SERVER_ERROR: 'Galat Server (500)',
  DB_ERROR: 'Galat Database',
  DB_FALLBACK: 'Fallback Memori Lokal',
};

const DATA_SOURCE_LABELS: Record<string, string> = {
  mariadb: 'MariaDB',
  postgres: 'PostgreSQL',
  memory: 'Memori Lokal',
};

function getLevelBadgeTone(level: TicketLogLevel): 'danger' | 'warning' | 'neutral' {
  if (level === 'ERROR') return 'danger';
  if (level === 'WARN') return 'warning';
  return 'neutral';
}

function computeExpiryIso(preset: ExpiryPreset, customDate: string): string | null {
  if (preset === 'never') return null;
  if (preset === 'custom') {
    if (!customDate.trim()) return null;
    // Set expiration at end of selected WIB day (23:59:59 WIB = 16:59:59 UTC)
    const match = customDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const [, y, m, d] = match;
    const utcMs = Date.UTC(Number(y), Number(m) - 1, Number(d), 16, 59, 59, 0);
    return new Date(utcMs).toISOString();
  }
  const daysMap: Record<Exclude<ExpiryPreset, 'never' | 'custom'>, number> = {
    '30d': 30,
    '90d': 90,
    '180d': 180,
    '365d': 365,
  };
  const days = daysMap[preset];
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function isKeyExpired(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  return parseDateSafe(expiresAt).getTime() <= Date.now();
}

export const TicketIntegrationHub: React.FC = () => {
  const { user } = useAuth();
  const { products, boxes, refreshData } = useInventory();
  const { showToast } = useToast();
  const canManageKeys = isFeatureEnabled(user, 'integration_tickets');
  const canViewLogs = canManageKeys || isAdminOrDev(user?.role);
  const currentYear = getCurrentWibYear();

  const [apiKeys, setApiKeys] = useState<TicketApiKey[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [confirmDeleteKeyId, setConfirmDeleteKeyId] = useState<string | null>(null);
  const [togglingKeyId, setTogglingKeyId] = useState<string | null>(null);
  const [deletingKeyId, setDeletingKeyId] = useState<string | null>(null);

  // Inline key config edit (expiresAt & rateLimitPerMin)
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [editRateLimit, setEditRateLimit] = useState<number>(60);
  const [editExpiryPreset, setEditExpiryPreset] = useState<ExpiryPreset>('never');
  const [editCustomDate, setEditCustomDate] = useState<string>('');
  const [savingKeyEdit, setSavingKeyEdit] = useState(false);

  const [integrationLogs, setIntegrationLogs] = useState<TicketIntegrationLogEntry[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [activeDataSource, setActiveDataSource] = useState<string>('unknown');
  const [isConfiguredFallback, setIsConfiguredFallback] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [fallbackOccurredAt, setFallbackOccurredAt] = useState<string | null>(null);
  const [logDebugEnabled, setLogDebugEnabled] = useState(false);
  const [logSourceFilter, setLogSourceFilter] = useState<'ALL' | TicketLogSource>('ALL');
  const [logLevelFilter, setLogLevelFilter] = useState<'ALL' | TicketLogLevel>('ALL');
  const [logStatusFilter, setLogStatusFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [logPathFilter, setLogPathFilter] = useState('');
  const [logRequestIdFilter, setLogRequestIdFilter] = useState('');
  const [logDateFrom, setLogDateFrom] = useState('');
  const [logDateTo, setLogDateTo] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [logPage, setLogPage] = useState(1);
  const [logBatchSize, setLogBatchSize] = useState<CatalogBatchSize>(25);
  const [selectedLog, setSelectedLog] = useState<TicketIntegrationLogEntry | null>(null);

  const [integrationTab, setIntegrationTab] = useState<'simulator' | 'keys' | 'docs' | 'logs'>(
    canManageKeys ? 'simulator' : 'logs'
  );

  useEffect(() => {
    if (!canManageKeys && integrationTab !== 'logs') {
      setIntegrationTab('logs');
    }
  }, [canManageKeys, integrationTab]);

  const baseUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://inventory.perusahaan-anda.com';
  }, []);

  const fetchApiKeys = useCallback(async () => {
    if (!canManageKeys) return;
    setKeysLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; keys?: BackendApiKeyRow[] }>('/api/tickets/keys');
      if (res.ok && Array.isArray(res.keys)) {
        const mapped: TicketApiKey[] = res.keys.map((k) => ({
          id: k.id,
          name: k.name,
          system: k.system_name,
          key: 'fops_••••••••••••••••••••••••',
          allowedActions: Array.isArray(k.allowed_actions)
            ? k.allowed_actions
            : ['tickets.consume', 'tickets.refund', 'inventory.read'],
          expiresAt: k.expires_at || null,
          rateLimitPerMin: Number(k.rate_limit_per_min || 60),
          createdAt: k.created_at,
          lastUsedAt: k.last_used_at || undefined,
          isActive: Boolean(k.is_active),
        }));
        setApiKeys(mapped);
      }
    } catch {
      // Abaikan diam-diam saat mount awal
    } finally {
      setKeysLoading(false);
    }
  }, [canManageKeys]);

  const fetchIntegrationLogs = useCallback(async () => {
    if (!canViewLogs) return;
    setLogsLoading(true);
    setLogsError(null);
    try {
      const qs = new URLSearchParams();
      if (logSourceFilter !== 'ALL') qs.set('source', logSourceFilter);
      if (logLevelFilter !== 'ALL') qs.set('level', logLevelFilter);
      if (logStatusFilter !== 'all') qs.set('status', logStatusFilter);
      if (logPathFilter.trim()) qs.set('path', logPathFilter.trim());
      if (logRequestIdFilter.trim()) qs.set('requestId', logRequestIdFilter.trim());
      if (logDateFrom) qs.set('dateFrom', logDateFrom);
      if (logDateTo) qs.set('dateTo', logDateTo);
      if (logSearch.trim()) qs.set('search', logSearch.trim());
      qs.set('limit', '1000');
      qs.set('offset', '0');

      const res = await apiFetch<{
        ok: boolean;
        total?: number;
        activeDataSource?: string;
        isConfiguredFallback?: boolean;
        fallbackReason?: string | null;
        fallbackOccurredAt?: string | null;
        logDebugEnabled?: boolean;
        logs?: TicketIntegrationLogEntry[];
      }>(`/api/tickets/logs?${qs.toString()}`);

      if (res.ok && Array.isArray(res.logs)) {
        setIntegrationLogs(res.logs);
        setLogsTotal(Number(res.total ?? res.logs.length));
        if (typeof res.activeDataSource === 'string') {
          setActiveDataSource(res.activeDataSource);
        }
        setIsConfiguredFallback(Boolean(res.isConfiguredFallback));
        setFallbackReason(res.fallbackReason || null);
        setFallbackOccurredAt(res.fallbackOccurredAt || null);
        setLogDebugEnabled(Boolean(res.logDebugEnabled));
      }
    } catch (err: unknown) {
      setLogsError(getErrorMessage(err, 'Log aktivitas integrasi tiket belum bisa dimuat. Coba lagi.'));
    } finally {
      setLogsLoading(false);
    }
  }, [
    canViewLogs,
    logDateFrom,
    logDateTo,
    logLevelFilter,
    logPathFilter,
    logRequestIdFilter,
    logSearch,
    logSourceFilter,
    logStatusFilter,
  ]);

  const handleExportLogsJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      activeDataSource,
      isConfiguredFallback,
      fallbackReason,
      logDebugEnabled,
      filters: {
        source: logSourceFilter,
        level: logLevelFilter,
        status: logStatusFilter,
        path: logPathFilter.trim() || null,
        requestId: logRequestIdFilter.trim() || null,
        dateFrom: logDateFrom || null,
        dateTo: logDateTo || null,
        search: logSearch.trim() || null,
      },
      total: integrationLogs.length,
      logs: integrationLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fieldops-integration-logs-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`${integrationLogs.length} baris log diekspor ke JSON.`, 'success');
  }, [
    activeDataSource,
    fallbackReason,
    integrationLogs,
    isConfiguredFallback,
    logDateFrom,
    logDateTo,
    logDebugEnabled,
    logLevelFilter,
    logPathFilter,
    logRequestIdFilter,
    logSearch,
    logSourceFilter,
    logStatusFilter,
    showToast,
  ]);

  useEffect(() => {
    fetchApiKeys();
  }, [fetchApiKeys]);

  useEffect(() => {
    fetchIntegrationLogs();
  }, [fetchIntegrationLogs]);

  // Flatten canonical products available for ticket consumption / refund simulation
  const produkOptions = useMemo(() => {
    const list: Array<{
      sku: string;
      produkId: number;
      name: string;
      avail: number;
      unit: string;
      modeStok: string;
      cableSummary?: typeof products[number]['cable_summary'];
      sebaranBox: Array<{ boxKode: string; jumlah: number }>;
    }> = [];
    for (const p of products) {
      const sku = (p.prefix_id && p.prefix_id.trim()) ? p.prefix_id.trim() : `PROD-${p.id}`;
      const isCable = p.mode_stok === 'roll_meter';
      list.push({
        sku,
        produkId: p.id,
        name: p.nama,
        avail: isCable && p.cable_summary ? Number(p.cable_summary.total_meter || 0) : Number(p.stok_tersedia || 0),
        unit: isCable ? 'meter' : (p.tipe_stok || 'unit'),
        modeStok: p.mode_stok || 'jumlah',
        cableSummary: p.cable_summary,
        sebaranBox: (p.sebaran_box || []).map((sb) => ({
          boxKode: sb.box_kode,
          jumlah: Number(sb.jumlah || 0),
        })),
      });
    }
    return list;
  }, [products]);

  const activeBoxOptions = useMemo(() => {
    return boxes.filter((b) => b.aktif === 1 || b.aktif === true);
  }, [boxes]);

  const [simMode, setSimMode] = useState<'consume' | 'refund'>('consume');
  const [selectedSystem, setSelectedSystem] = useState('Jira Service Management');
  const [simTicketId, setSimTicketId] = useState(
    () => `TCK-${currentYear}-${Math.floor(2000 + Math.random() * 7000)}`
  );
  const [simTicketTitle, setSimTicketTitle] = useState(
    'Perbaikan Jaringan LAN & Penggantian Perangkat di Ruang Operasional'
  );
  const [simRefundReason, setSimRefundReason] = useState(
    'Tiket dibatalkan pelanggan - perangkat dikembalikan ke gudang'
  );
  const [simTechnician, setSimTechnician] = useState(user?.name || 'Teknisi Lapangan');
  const [simSelectedItems, setSimSelectedItems] = useState<SimLineItem[]>([]);
  const [snOptionsByProduk, setSnOptionsByProduk] = useState<Record<number, SerialOptionsState>>({});
  const [keepTicketIdForRetry, setKeepTicketIdForRetry] = useState(false);
  const [simSubmitting, setSimSubmitting] = useState(false);
  const [lastSimResponse, setLastSimResponse] = useState<SimResponseState | null>(null);
  const [lastSubmittedSim, setLastSubmittedSim] = useState<{
    mode: 'consume' | 'refund';
    endpoint: string;
    body: Record<string, unknown>;
  } | null>(null);

  const loadSerialOptionsForProduk = useCallback(async (produkId: number) => {
    setSnOptionsByProduk(prev => {
      if (prev[produkId]?.loading) return prev;
      return {
        ...prev,
        [produkId]: { loading: true, items: prev[produkId]?.items || [] },
      };
    });
    try {
      const res = await stockApi.getItemsByProduk(produkId, {
        excludeRusak: true,
        status: 'aktif',
        limit: 200,
      });
      const activeItems = (res.items || [])
        .filter(item => item.status === 'aktif' && item.kondisi !== 'Rusak')
        .map(item => ({
          id: item.id,
          kode_id: item.kode_id,
          box_kode: item.box_kode,
          kondisi: item.kondisi,
        }));
      setSnOptionsByProduk(prev => ({
        ...prev,
        [produkId]: { loading: false, items: activeItems },
      }));
    } catch (err: unknown) {
      setSnOptionsByProduk(prev => ({
        ...prev,
        [produkId]: {
          loading: false,
          error: getErrorMessage(err, 'SN aktif belum bisa dimuat. Coba lagi.'),
          items: [],
        },
      }));
    }
  }, []);

  useEffect(() => {
    if (simSelectedItems.length === 0 && produkOptions.length > 0) {
      const firstAvail = produkOptions.find(p => p.avail > 0) || produkOptions[0];
      if (firstAvail) {
        setSimSelectedItems([
          {
            sku: firstAvail.sku,
            serialCode: '',
            customSku: '',
            useCustomSku: false,
            quantity: 1,
            boxKode: '',
            condition: 'Baik',
          },
        ]);
      }
    }
  }, [produkOptions, simSelectedItems.length]);

  useEffect(() => {
    for (const item of simSelectedItems) {
      if (item.useCustomSku) continue;
      const prod = produkOptions.find(p => p.sku === item.sku);
      if (!prod || prod.modeStok !== 'per_id') continue;
      if (!snOptionsByProduk[prod.produkId]) {
        void loadSerialOptionsForProduk(prod.produkId);
      }
    }
  }, [simSelectedItems, produkOptions, snOptionsByProduk, loadSerialOptionsForProduk]);

  // Auto-select first active SN on consume when SN options load for a serial product
  useEffect(() => {
    if (simMode !== 'consume') return;
    setSimSelectedItems(prev => {
      let changed = false;
      const next = prev.map(row => {
        if (row.useCustomSku) return row;
        const prod = produkOptions.find(p => p.sku === row.sku);
        if (!prod || prod.modeStok !== 'per_id') return row;
        const snState = snOptionsByProduk[prod.produkId];
        if (!snState || snState.loading) return row;
        const filtered = row.boxKode
          ? snState.items.filter(sn => sn.box_kode === row.boxKode)
          : snState.items;
        if (filtered.length > 0 && !row.serialCode) {
          changed = true;
          return { ...row, serialCode: filtered[0].kode_id, quantity: 1 };
        }
        return row;
      });
      return changed ? next : prev;
    });
  }, [simMode, produkOptions, snOptionsByProduk]);

  const [isAddingKey, setIsAddingKey] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeySystem, setNewKeySystem] = useState('Zendesk IT Helpdesk');
  const [newKeyPermConsume, setNewKeyPermConsume] = useState(true);
  const [newKeyPermRefund, setNewKeyPermRefund] = useState(true);
  const [newKeyPermRead, setNewKeyPermRead] = useState(true);
  const [newKeyExpiryPreset, setNewKeyExpiryPreset] = useState<ExpiryPreset>('never');
  const [newKeyCustomExpiryDate, setNewKeyCustomExpiryDate] = useState('');
  const [newKeyRateLimit, setNewKeyRateLimit] = useState<number>(60);
  const [creatingKey, setCreatingKey] = useState(false);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [activeCodeLang, setActiveCodeLang] = useState<'curl' | 'javascript' | 'python' | 'php'>('curl');

  const pagedLogs = useMemo(
    () => paginateBatch(integrationLogs, logPage, logBatchSize),
    [integrationLogs, logPage, logBatchSize]
  );

  const handleCreateApiKey = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canManageKeys) return;
    if (!newKeyName.trim()) {
      shakeFormInvalidFields(e.currentTarget);
      return;
    }
    const allowedActions: string[] = [];
    if (newKeyPermConsume) allowedActions.push('tickets.consume');
    if (newKeyPermRefund) allowedActions.push('tickets.refund');
    if (newKeyPermRead) allowedActions.push('inventory.read');
    if (allowedActions.length === 0) {
      showToast('Pilih minimal 1 izin akses untuk API Key.', 'warning');
      return;
    }

    if (newKeyExpiryPreset === 'custom' && !newKeyCustomExpiryDate.trim()) {
      shakeFormInvalidFields(e.currentTarget);
      showToast('Pilih tanggal kedaluwarsa terlebih dahulu.', 'warning');
      return;
    }

    const parsedRate = Math.floor(Number(newKeyRateLimit));
    if (!Number.isFinite(parsedRate) || parsedRate < 1 || parsedRate > 5000) {
      shakeFormInvalidFields(e.currentTarget);
      showToast('Batas permintaan harus antara 1 dan 5.000 per menit.', 'warning');
      return;
    }

    const expiresAt = computeExpiryIso(newKeyExpiryPreset, newKeyCustomExpiryDate);

    setCreatingKey(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        apiKey?: string;
        keyId?: string;
        allowedActions?: string[];
      }>('/api/tickets/keys', {
        method: 'POST',
        body: JSON.stringify({
          name: newKeyName.trim(),
          systemName: newKeySystem,
          allowedActions,
          expiresAt,
          rateLimitPerMin: parsedRate,
        }),
      });

      if (res.ok && res.apiKey) {
        setNewlyCreatedKey(res.apiKey);
        setNewKeyName('');
        setNewKeyPermConsume(true);
        setNewKeyPermRefund(true);
        setNewKeyPermRead(true);
        setNewKeyExpiryPreset('never');
        setNewKeyCustomExpiryDate('');
        setNewKeyRateLimit(60);
        setIsAddingKey(false);
        await fetchApiKeys();
        await fetchIntegrationLogs();
        showToast('API Key server berhasil dibuat. Salin token sekarang.', 'success');
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'API Key belum berhasil dibuat. Coba lagi.'), 'error');
    } finally {
      setCreatingKey(false);
    }
  };

  const toggleApiKey = async (key: TicketApiKey) => {
    if (!canManageKeys || togglingKeyId) return;
    setTogglingKeyId(key.id);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message?: string;
        key?: BackendApiKeyRow;
      }>(`/api/tickets/keys/${encodeURIComponent(key.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !key.isActive }),
      });

      if (res.ok) {
        setApiKeys(prev =>
          prev.map(k => (k.id === key.id ? { ...k, isActive: !key.isActive } : k))
        );
        await fetchIntegrationLogs();
        showToast(
          res.message || `API Key "${key.name}" berhasil ${!key.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`,
          'success'
        );
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Status API Key belum berubah. Coba lagi.'), 'error');
    } finally {
      setTogglingKeyId(null);
    }
  };

  const openEditKeyConfig = (key: TicketApiKey) => {
    if (editingKeyId === key.id) {
      setEditingKeyId(null);
      return;
    }
    setEditingKeyId(key.id);
    setEditRateLimit(key.rateLimitPerMin || 60);
    if (key.expiresAt) {
      setEditExpiryPreset('custom');
      const d = parseDateSafe(key.expiresAt);
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      setEditCustomDate(`${yyyy}-${mm}-${dd}`);
    } else {
      setEditExpiryPreset('never');
      setEditCustomDate('');
    }
  };

  const handleSaveKeyConfig = async (key: TicketApiKey) => {
    if (!canManageKeys || savingKeyEdit) return;
    const parsedRate = Math.floor(Number(editRateLimit));
    if (!Number.isFinite(parsedRate) || parsedRate < 1 || parsedRate > 5000) {
      showToast('Batas permintaan harus antara 1 dan 5.000 per menit.', 'warning');
      return;
    }
    if (editExpiryPreset === 'custom' && !editCustomDate.trim()) {
      showToast('Pilih tanggal kedaluwarsa terlebih dahulu.', 'warning');
      return;
    }
    const nextExpiresAt = computeExpiryIso(editExpiryPreset, editCustomDate);

    setSavingKeyEdit(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message?: string;
        key?: BackendApiKeyRow;
      }>(`/api/tickets/keys/${encodeURIComponent(key.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          expiresAt: nextExpiresAt,
          rateLimitPerMin: parsedRate,
        }),
      });
      if (res.ok) {
        setApiKeys(prev =>
          prev.map(k =>
            k.id === key.id
              ? {
                  ...k,
                  expiresAt: res.key?.expires_at ?? nextExpiresAt,
                  rateLimitPerMin: Number(res.key?.rate_limit_per_min ?? parsedRate),
                }
              : k
          )
        );
        setEditingKeyId(null);
        await fetchIntegrationLogs();
        showToast(res.message || `Pengaturan API Key "${key.name}" berhasil diperbarui.`, 'success');
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Pengaturan API Key belum tersimpan. Coba lagi.'), 'error');
    } finally {
      setSavingKeyEdit(false);
    }
  };

  const confirmDeleteApiKey = async (key: TicketApiKey) => {
    if (!canManageKeys || deletingKeyId) return;
    setDeletingKeyId(key.id);
    try {
      const res = await apiFetch<{ ok: boolean; message?: string }>(
        `/api/tickets/keys/${encodeURIComponent(key.id)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setApiKeys(prev => prev.filter(k => k.id !== key.id));
        setConfirmDeleteKeyId(null);
        if (editingKeyId === key.id) setEditingKeyId(null);
        await fetchIntegrationLogs();
        showToast(res.message || `API Key "${key.name}" dihapus permanen.`, 'success');
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'API Key belum terhapus. Coba lagi.'), 'error');
    } finally {
      setDeletingKeyId(null);
    }
  };

  const handleAddItemToSim = () => {
    const unused = produkOptions.find(p => !simSelectedItems.some(s => s.sku === p.sku)) || produkOptions[0];
    if (unused) {
      setSimSelectedItems(prev => [
        ...prev,
        {
          sku: unused.sku,
          serialCode: '',
          customSku: '',
          useCustomSku: false,
          quantity: 1,
          boxKode: '',
          condition: 'Baik',
        },
      ]);
    }
  };

  const handleRemoveItemFromSim = (index: number) => {
    setSimSelectedItems(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateSimItem = <K extends keyof SimLineItem>(
    index: number,
    field: K,
    val: SimLineItem[K]
  ) => {
    setSimSelectedItems(prev => {
      const copy = [...prev];
      const current = copy[index];
      const activeProduk = produkOptions.find(p => p.sku === current.sku);
      const isCable = activeProduk?.modeStok === 'roll_meter';
      const updated: SimLineItem = {
        ...current,
        [field]:
          field === 'quantity'
            ? isCable
              ? Math.max(0.01, Math.round((Number(val) || 0.01) * 100) / 100)
              : Math.max(1, Number(val) || 1)
            : val,
      };
      if (field === 'sku') {
        const nextProduk = produkOptions.find(p => p.sku === String(val));
        updated.serialCode = '';
        if (nextProduk && nextProduk.modeStok === 'per_id') {
          updated.quantity = 1;
        } else if (nextProduk && nextProduk.modeStok === 'roll_meter' && updated.quantity < 0.01) {
          updated.quantity = 10;
        }
      }
      if (field === 'boxKode') {
        const currentProduk = produkOptions.find(p => p.sku === updated.sku);
        const snItems = currentProduk ? snOptionsByProduk[currentProduk.produkId]?.items || [] : [];
        const selectedSnObj = snItems.find(sn => sn.kode_id === updated.serialCode);
        if (val && selectedSnObj && selectedSnObj.box_kode !== val) {
          const replacement = snItems.find(sn => sn.box_kode === val);
          updated.serialCode = replacement ? replacement.kode_id : '';
        }
      }
      if (field === 'serialCode' && String(val).trim()) {
        updated.quantity = 1;
      }
      if (field === 'useCustomSku' && val === false) {
        const currentProduk = produkOptions.find(p => p.sku === updated.sku);
        if (currentProduk && currentProduk.modeStok === 'per_id') {
          updated.quantity = 1;
        }
      }
      copy[index] = updated;
      return copy;
    });
  };

  const executeSimulationRequest = async (
    mode: 'consume' | 'refund',
    endpoint: string,
    bodyPayload: Record<string, unknown>,
    isRetryAction = false
  ) => {
    setSimSubmitting(true);
    try {
      const { ok, status, data } = await requestJson<{
        ok?: boolean;
        duplicate?: boolean;
        code?: string;
        retryable?: boolean;
        message?: string;
        ticketId?: string;
        [key: string]: unknown;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(bodyPayload),
      });

      if (ok && data?.ok) {
        setLastSimResponse({
          status: 'SUCCESS',
          code: status || 200,
          mode,
          message: data.message || `Simulasi tiket ${String(bodyPayload.ticketId || '')} berhasil.`,
          payload: data as Record<string, unknown>,
        });
        setLastSubmittedSim({ mode, endpoint, body: bodyPayload });
        if (!isRetryAction && !keepTicketIdForRetry && mode === 'consume') {
          setSimTicketId(`TCK-${currentYear}-${Math.floor(2000 + Math.random() * 7000)}`);
        }
        showToast(
          data.duplicate
            ? 'Retry idempoten (duplicate: true) mengembalikan hasil asal tanpa memotong/menambah stok ulang.'
            : mode === 'refund'
              ? 'Simulasi pengembalian stok tiket berhasil & tercatat di Log Aktivitas.'
              : 'Simulasi potong stok tiket berhasil & tercatat di Log Aktivitas.',
          'success'
        );
      } else {
        const errMsg = data?.message || 'Permintaan simulasi tiket gagal diproses.';
        setLastSimResponse({
          status: 'FAILED',
          code: status || 400,
          mode,
          message: errMsg,
          payload: (data && Object.keys(data).length > 0
            ? data
            : { ok: false, code: 'BAD_REQUEST', message: errMsg, retryable: false }) as Record<
            string,
            unknown
          >,
        });
        showToast(errMsg, 'error');
      }

      setSnOptionsByProduk({});
      await refreshData();
      await fetchIntegrationLogs();
    } catch (err: unknown) {
      const errMsg = getErrorMessage(err, 'Gagal menghubungi server simulator tiket.');
      setLastSimResponse({
        status: 'FAILED',
        code: 500,
        mode,
        message: errMsg,
        payload: { ok: false, code: 'INTERNAL_ERROR', message: errMsg, retryable: true },
      });
      showToast(errMsg, 'error');
    } finally {
      setSimSubmitting(false);
    }
  };

  const handleRunSimulation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (simSelectedItems.length === 0) {
      showToast('Pilih minimal 1 produk data barang yang digunakan untuk tiket ini.', 'warning');
      return;
    }

    const mappedItems = simSelectedItems.map((it) => {
      const prod = produkOptions.find(p => p.sku === it.sku);
      const isSerialProduct = prod ? prod.modeStok === 'per_id' : false;
      const isCableProduct = prod ? prod.modeStok === 'roll_meter' : false;
      const resolvedSku = it.useCustomSku
        ? it.customSku.trim()
        : (simMode === 'consume' && isSerialProduct && it.serialCode.trim()
            ? it.serialCode.trim()
            : it.sku.trim());
      const resolvedQty = !it.useCustomSku && isSerialProduct
        ? 1
        : isCableProduct
          ? Math.max(0.01, Math.round((Number(it.quantity) || 0.01) * 100) / 100)
          : it.quantity;
      const base: Record<string, unknown> = {
        sku: resolvedSku,
        quantity: resolvedQty,
      };
      if (it.boxKode.trim() && !(simMode === 'consume' && isCableProduct && !it.useCustomSku)) {
        base.boxKode = it.boxKode.trim();
      }
      if (simMode === 'refund') base.condition = it.condition;
      return base;
    });

    if (mappedItems.some((m) => !m.sku)) {
      shakeFormInvalidFields(e.currentTarget);
      showToast('Isi SKU atau nomor seri (SN) di setiap baris barang.', 'warning');
      return;
    }

    const endpoint = simMode === 'consume' ? '/api/tickets/simulate' : '/api/tickets/simulate-refund';
    const bodyPayload: Record<string, unknown> =
      simMode === 'consume'
        ? {
            ticketId: simTicketId.trim(),
            ticketTitle: simTicketTitle.trim(),
            systemName: selectedSystem,
            technicianName: simTechnician.trim(),
            items: mappedItems,
          }
        : {
            ticketId: simTicketId.trim(),
            reason: simRefundReason.trim(),
            systemName: selectedSystem,
            technicianName: simTechnician.trim(),
            items: mappedItems,
          };

    await executeSimulationRequest(simMode, endpoint, bodyPayload, false);
  };

  const handleTestIdempotentReplay = async () => {
    if (!lastSubmittedSim || simSubmitting) return;
    await executeSimulationRequest(
      lastSubmittedSim.mode,
      lastSubmittedSim.endpoint,
      lastSubmittedSim.body,
      true
    );
  };

  const handleCopyKey = (key: string, id: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2500);
  };

  const sampleActiveKey = newlyCreatedKey || 'fops_isi_dengan_api_key_aktif_anda';

  const docsCodeSnippet = useMemo(() => {
    if (activeCodeLang === 'curl') {
      return `# 1. Cek Sisa Stok Terpadu (serial, quantity, & roll_meter) + Filter & Daftar SN Aktif
curl -X GET "${baseUrl}/api/tickets/stock?tracking=all&limit=200&offset=0&includeSn=true" \\
  -H "X-API-Key: ${sampleActiveKey}"

# Filter khusus barang standar (serial + quantity) atau cari multi-token (?search=modem/zte)
curl -X GET "${baseUrl}/api/tickets/stock?tracking=standard&search=modem/zte&inStockOnly=true" \\
  -H "X-API-Key: ${sampleActiveKey}"

# 2. Potong Stok Otomatis (produk 'serial' wajib SN & qty=1; 'roll_meter' dukung panjang meter desimal FIFO)
curl -X POST "${baseUrl}/api/tickets/consume" \\
  -H "Authorization: Bearer ${sampleActiveKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "ticketId": "TCK-${currentYear}-9480",
    "ticketTitle": "Aktivasi FTTH Pelanggan Baru",
    "systemName": "Jira Service Management",
    "technicianName": "Budi Santoso",
    "items": [
      { "sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01" },
      { "sku": "CBL-DC2C", "quantity": 85.5 }
    ]
  }'

# 3. Kembalikan / Refund Stok Jika Tiket Dibatalkan (roll_meter otomatis kembali ke roll asal)
curl -X POST "${baseUrl}/api/tickets/refund" \\
  -H "Authorization: Bearer ${sampleActiveKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "ticketId": "TCK-${currentYear}-9480",
    "reason": "Tiket dibatalkan oleh pelanggan",
    "technicianName": "Budi Santoso",
    "items": [
      { "sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01", "condition": "Baik" },
      { "sku": "CBL-DC2C", "quantity": 85.5 }
    ]
  }'

# 4. Gateway /api/integrasi/ticket/*: Baca Semua Barang Standar & Kabel + Pemakaian Kabel
curl -X GET "${baseUrl}/api/integrasi/ticket/stock?includeSn=true&limit=200" \\
  -H "X-API-Key: ${sampleActiveKey}"

curl -X GET "${baseUrl}/api/integrasi/ticket/jenis-kabel?include_all=true" \\
  -H "X-API-Key: ${sampleActiveKey}"

curl -X POST "${baseUrl}/api/integrasi/ticket/pemakaian-kabel" \\
  -H "X-API-Key: ${sampleActiveKey}" \\
  -H "Content-Type: application/json" \\
  -d '{ "ticket_id": "TCK-${currentYear}-9910", "jenis_kabel": "CBL-DC2C", "meter": 120.5, "user": "teknisi1" }'

curl -X DELETE "${baseUrl}/api/integrasi/ticket/pemakaian-kabel/TCK-${currentYear}-9910" \\
  -H "X-API-Key: ${sampleActiveKey}"`;
    }

    if (activeCodeLang === 'javascript') {
      return `const BASE_URL = '${baseUrl}';
const API_KEY = '${sampleActiveKey}';

// 1. Cek stok terpadu (serial, quantity, & roll_meter; pakai tracking=standard untuk barang non-kabel)
const stockRes = await fetch(\`\${BASE_URL}/api/tickets/stock?tracking=all&includeSn=true&limit=200\`, {
  headers: { 'X-API-Key': API_KEY }
});
const stockData = await stockRes.json(); // { ok: true, total, hasMore, items: [...] }

// Alternatif endpoint baca terpadu pada prefix /api/integrasi/ticket/stock
const unifiedRes = await fetch(\`\${BASE_URL}/api/integrasi/ticket/stock?tracking=standard\`, {
  headers: { 'X-API-Key': API_KEY }
});
const unifiedData = await unifiedRes.json();

// 2. Potong stok (/api/tickets/consume mendukung SN fisik & kabel roll_meter dalam 1 payload)
const consumeRes = await fetch(\`\${BASE_URL}/api/tickets/consume\`, {
  method: 'POST',
  headers: {
    'Authorization': \`Bearer \${API_KEY}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    ticketId: 'TCK-${currentYear}-9480',
    ticketTitle: 'Aktivasi FTTH Pelanggan Baru',
    systemName: 'Zendesk IT Support',
    technicianName: 'Budi Santoso',
    items: [
      { sku: 'ZTEGD1234567', quantity: 1, boxKode: 'BOX-A-01' },
      { sku: 'CBL-DC2C', quantity: 85.5 }
    ]
  })
});
const consumeData = await consumeRes.json(); // { ok: true, duplicate: false, ... }

// 3. Endpoint khusus kabel (/api/integrasi/ticket/pemakaian-kabel) - resend meter beda otomatis upsert
const cableRes = await fetch(\`\${BASE_URL}/api/integrasi/ticket/pemakaian-kabel\`, {
  method: 'POST',
  headers: { 'X-API-Key': API_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ ticket_id: 'TCK-${currentYear}-9910', jenis_kabel: 'CBL-DC2C', meter: 120.5, user: 'teknisi1' })
});
const cableData = await cableRes.json(); // 201 baru | 200 idempotent/updated`;
    }

    if (activeCodeLang === 'python') {
      return `import requests

BASE_URL = "${baseUrl}"
HEADERS = {
    "X-API-Key": "${sampleActiveKey}",
    "Content-Type": "application/json",
}

# 1. Cek sisa stok terpadu (barang standar & kabel) maupun daftar khusus kabel
stock = requests.get(f"{BASE_URL}/api/tickets/stock", headers=HEADERS, params={"tracking": "all", "includeSn": "true", "limit": 200})
standard_only = requests.get(f"{BASE_URL}/api/integrasi/ticket/stock", headers=HEADERS, params={"tracking": "standard"})
cables = requests.get(f"{BASE_URL}/api/integrasi/ticket/jenis-kabel", headers=HEADERS)
print(stock.json(), standard_only.json(), cables.json())

# 2. Potong stok gabungan (serial wajib SN & qty=1; roll_meter dukung desimal meter FIFO)
res = requests.post(
    f"{BASE_URL}/api/tickets/consume",
    headers=HEADERS,
    json={
        "ticketId": "TCK-${currentYear}-9480",
        "ticketTitle": "Aktivasi FTTH Pelanggan Baru",
        "systemName": "GLPI Helpdesk",
        "technicianName": "Budi Santoso",
        "items": [
            {"sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01"},
            {"sku": "CBL-DC2C", "quantity": 85.5},
        ],
    },
)
print(res.status_code, res.json())

# 3. Batalkan pemakaian kabel khusus tiket & kembalikan ke roll asal
del_cable = requests.delete(f"{BASE_URL}/api/integrasi/ticket/pemakaian-kabel/TCK-${currentYear}-9910", headers=HEADERS)
print(del_cable.status_code, del_cable.json())`;
    }

    return `<?php
$baseUrl = "${baseUrl}";
$apiKey  = "${sampleActiveKey}";

// 1. Baca semua barang standar (serial/quantity) & kabel melalui /api/integrasi/ticket/stock
$stockCh = curl_init("$baseUrl/api/integrasi/ticket/stock?tracking=all&includeSn=true&limit=200");
curl_setopt_array($stockCh, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ["X-API-Key: $apiKey"],
]);
$stockData = json_decode(curl_exec($stockCh), true);
curl_close($stockCh);

// 2. Catat / perbarui pemakaian kabel khusus tiket (meter berbeda untuk ticket_id + jenis_kabel yang sama otomatis rollback + potong ulang)
$payload = json_encode([
    "ticket_id"   => "TCK-${currentYear}-9910",
    "jenis_kabel" => "CBL-DC2C",
    "meter"       => 85.5,
    "user"        => "teknisi1",
    "catatan"     => "Penarikan dropcore ODP-04"
]);

$ch = curl_init("$baseUrl/api/integrasi/ticket/pemakaian-kabel");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => $payload,
    CURLOPT_HTTPHEADER     => [
        "X-API-Key: $apiKey",
        "Content-Type: application/json"
    ]
]);
$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$data = json_decode($response, true);
// $httpCode 201 = baru, 200 = idempotent atau updated`;
  }, [activeCodeLang, baseUrl, currentYear, sampleActiveKey]);

  const handleCopyDocsSnippet = () => {
    navigator.clipboard.writeText(docsCodeSnippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2000);
  };

  return (
    <div className="space-y-6">
      <PageHeroCard
        eyebrow={
          <>
            <span>Integrasi Eksternal</span>
            <span aria-hidden="true">·</span>
            <span>REST API &amp; Webhook Gateway</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-fg-sub">Idempotent &amp; Rate-Limited</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono font-semibold text-fg-sub">v{APP_VERSION}</span>
          </>
        }
        title="Koneksi Sistem Tiket Eksternal & API Gateway"
        subtitle="Sambungkan aplikasi ke helpdesk atau web eksternal untuk membaca stok beserta Nomor seri (SN) opsional, memotong stok per Storage Box secara aman, serta mengembalikan stok saat tiket dibatalkan."
        tabs={
          <HeroTabsTrack ariaLabel="Ticket integration menu">
            {([
              ...(canManageKeys
                ? [
                    { id: 'simulator' as const, label: 'Simulator' },
                    { id: 'keys' as const, label: `API Keys (${apiKeys.length})` },
                    { id: 'docs' as const, label: 'API Docs' },
                  ]
                : []),
              ...(canViewLogs ? [{ id: 'logs' as const, label: `Activity Logs (${logsTotal})` }] : []),
            ]).map(tab => (
              <HeroTab
                key={tab.id}
                active={integrationTab === tab.id}
                onClick={() => setIntegrationTab(tab.id)}
              >
                {tab.label}
              </HeroTab>
            ))}
          </HeroTabsTrack>
        }
      />

      <TabSlideView
        tabKey={integrationTab}
        order={canManageKeys ? ['simulator', 'keys', 'docs', 'logs'] : ['logs']}
      >
      {/* TAB 1: SIMULATOR */}
      {canManageKeys && integrationTab === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card padding="lg" className="lg:col-span-7 space-y-4 shadow-soft">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line-subtle pb-3">
              <div>
                <h2 className="text-base font-semibold text-fg">
                  {simMode === 'consume'
                    ? 'Simulasi Auto-Deduct Tiket Lapangan'
                    : 'Simulasi Pengembalian / Refund Stok Tiket'}
                </h2>
                <p className="text-xs text-fg-muted mt-0.5">
                  {simMode === 'consume'
                    ? 'Memanggil mesin pemotongan stok server (POST /api/tickets/simulate) dengan idempotensi ticketId.'
                    : 'Memanggil mesin pengembalian stok server (POST /api/tickets/simulate-refund) ke log Barang Masuk.'}
                </p>
              </div>

              <Segmented<'consume' | 'refund'>
                surface="card"
                size="xs"
                bordered={false}
                ariaLabel="Simulator mode"
                value={simMode}
                onChange={setSimMode}
                className="p-1 shrink-0 self-start sm:self-auto"
                itemClassName="!px-2.5 !py-1 !text-xs !font-medium"
                items={[
                  { value: 'consume', label: 'Deduct Stock' },
                  { value: 'refund', label: 'Refund Stock' },
                ]}
              />
            </div>

            <form onSubmit={handleRunSimulation} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-fg-label mb-1">
                    Sistem Tiket Sumber
                  </label>
                  <Select
                    required
                    value={selectedSystem}
                    onChange={e => setSelectedSystem(e.target.value)}
                  >
                    <option value="Jira Service Management">Jira Service Management</option>
                    <option value="Zendesk IT Support">Zendesk Helpdesk</option>
                    <option value="GLPI Helpdesk On-Prem">GLPI IT Asset Management</option>
                    <option value="ServiceNow Incident API">ServiceNow Incident</option>
                    <option value="Portal Web Internal">Portal Web Internal</option>
                  </Select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <label className="font-medium text-fg-label">
                      Nomor Tiket Insiden
                    </label>
                    <Checkbox
                      size="sm"
                      checked={keepTicketIdForRetry}
                      onChange={e => setKeepTicketIdForRetry(e.target.checked)}
                      label="Pertahankan ID"
                      labelClassName="text-xs text-fg-muted"
                    />
                  </div>
                  <Input
                    type="text"
                    value={simTicketId}
                    onChange={e => setSimTicketId(e.target.value)}
                    required
                    mono
                    className="font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-fg-label mb-1">
                  {simMode === 'consume'
                    ? 'Deskripsi / Judul Tiket'
                    : 'Alasan Pengembalian / Pembatalan Tiket'}
                </label>
                <Input
                  type="text"
                  value={simMode === 'consume' ? simTicketTitle : simRefundReason}
                  onChange={e =>
                    simMode === 'consume'
                      ? setSimTicketTitle(e.target.value)
                      : setSimRefundReason(e.target.value)
                  }
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-fg-label mb-1">
                  Teknisi yang Mengerjakan
                </label>
                <Input
                  type="text"
                  value={simTechnician}
                  onChange={e => setSimTechnician(e.target.value)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-fg">
                    {simMode === 'consume'
                      ? 'Produk Data Barang & Box Asal Opsional'
                      : 'Data Barang Dikembalikan, Box Tujuan & Kondisi'}
                  </label>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    leftIcon={<Plus className="w-3 h-3" />}
                    onClick={handleAddItemToSim}
                  >
                    Tambah Barang
                  </Button>
                </div>

                <CardInset padding="none" className="space-y-2 max-h-64 overflow-y-auto p-2">
                  {produkOptions.length === 0 ? (
                    <EmptyState
                      size="sm"
                      className="py-3"
                      description="Belum ada produk di katalog."
                    />
                  ) : (
                    simSelectedItems.map((selected, idx) => {
                      const currentObj = produkOptions.find(p => p.sku === selected.sku);
                      const isSerialProduct = currentObj ? currentObj.modeStok === 'per_id' : false;
                      const isCableProduct = currentObj ? currentObj.modeStok === 'roll_meter' : false;
                      const snState = currentObj ? snOptionsByProduk[currentObj.produkId] : undefined;
                      const activeSerials = (snState?.items || []).filter(
                        sn => !selected.boxKode || sn.box_kode === selected.boxKode
                      );
                      const isQtyLocked = !selected.useCustomSku && isSerialProduct;
                      const produkBoxCodes = new Set(
                        (currentObj?.sebaranBox || []).map(sb => sb.boxKode)
                      );
                      return (
                        <div
                          key={idx}
                          className="bg-elevated p-2.5 rounded-[0.25rem] border border-line ui-shadow-1 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            {selected.useCustomSku ? (
                              <Input
                                size="sm"
                                type="text"
                                required
                                value={selected.customSku}
                                onChange={e => handleUpdateSimItem(idx, 'customSku', e.target.value)}
                                placeholder="Ketik nomor seri (SN) atau SKU..."
                                mono
                                className="!w-auto flex-1 min-w-0"
                              />
                            ) : (
                              <Select
                                size="sm"
                                required
                                value={selected.sku}
                                onChange={e => handleUpdateSimItem(idx, 'sku', e.target.value)}
                                className="!w-auto flex-1 min-w-0"
                              >
                                {produkOptions.map(p => (
                                  <option key={p.produkId} value={p.sku}>
                                    [{p.sku}] {p.name} ({p.modeStok === 'roll_meter' ? 'Roll Meter' : p.modeStok === 'jumlah' ? 'Qty' : 'Serial'} · Tersedia: {p.avail} {p.modeStok === 'roll_meter' ? 'meter' : p.unit})
                                  </option>
                                ))}
                              </Select>
                            )}

                            <Input
                              size="sm"
                              type="number"
                              required={!isQtyLocked}
                              min={isCableProduct ? 0.01 : 1}
                              step={isCableProduct ? '0.01' : 1}
                              max={isQtyLocked ? 1 : undefined}
                              readOnly={isQtyLocked}
                              title={isQtyLocked ? 'Unit ber-Nomor Seri (SN) wajib berjumlah = 1' : undefined}
                              value={isQtyLocked ? 1 : selected.quantity}
                              onChange={e =>
                                handleUpdateSimItem(
                                  idx,
                                  'quantity',
                                  isCableProduct
                                    ? (parseFloat(e.target.value) || 0.01)
                                    : (parseInt(e.target.value, 10) || 1)
                                )
                              }
                              mono
                              className={`!w-16 !px-2.5 tabular-nums font-semibold ${
                                isQtyLocked ? 'opacity-70 cursor-not-allowed' : ''
                              }`}
                            />

                            <span className="text-xs text-fg-muted w-10 text-left shrink-0">
                              {isCableProduct ? 'meter' : (currentObj?.unit || 'unit')}
                            </span>

                            {simSelectedItems.length > 1 && (
                              <IconButton
                                variant="ghost"
                                size="xs"
                                onClick={() => handleRemoveItemFromSim(idx)}
                                aria-label="Hapus baris simulasi"
                                className="[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:text-danger"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </IconButton>
                            )}
                          </div>

                          {!selected.useCustomSku && isCableProduct && (
                            <div className="text-xs text-fg-muted ui-inset px-2.5 py-1.5 rounded">
                              {simMode === 'consume'
                                ? `Mode Roll Meter (FIFO): pemotongan otomatis dimulai dari roll terbuka terkecil lalu roll utuh terlama.${currentObj?.cableSummary ? ` (${currentObj.cableSummary.roll_utuh} utuh · ${currentObj.cableSummary.roll_terbuka} terbuka · ${currentObj.cableSummary.total_meter} m)` : ''}`
                                : 'Mode Refund Roll Meter: meter otomatis dikembalikan ke roll asal dari transaksi tiket terkait (HABIS → TERBUKA → UTUH).'}
                            </div>
                          )}

                          {!selected.useCustomSku && isSerialProduct && simMode === 'consume' && (
                            <div className="flex items-center gap-2">
                              <Select
                                size="sm"
                                value={selected.serialCode}
                                onChange={e => handleUpdateSimItem(idx, 'serialCode', e.target.value)}
                                mono
                                className="!w-auto flex-1 min-w-0 !text-xs"
                              >
                                <option value="">
                                  {snState?.loading
                                    ? 'Memuat daftar Nomor Seri (SN) aktif...'
                                    : activeSerials.length > 0
                                      ? `Pilih SN fisik (${activeSerials.length} aktif) atau uji SERIAL_REQUIRED`
                                      : 'Tidak ada SN aktif tersedia (kirim SKU produk untuk uji error)'}
                                </option>
                                {activeSerials.map(sn => (
                                  <option key={sn.id} value={sn.kode_id}>
                                    {sn.kode_id} · Box {sn.box_kode || '-'} ({sn.kondisi || 'Baik'})
                                  </option>
                                ))}
                              </Select>
                            </div>
                          )}

                          {!selected.useCustomSku && isSerialProduct && simMode === 'refund' && (
                            <div className="text-xs text-fg-muted">
                              Mode Refund: SKU produk otomatis memulihkan SN dari riwayat <code className="font-mono">ticket_consumptions</code>, atau pilih <span className="font-medium">Input SN manual</span> untuk mengisi SN spesifik.
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            {!(simMode === 'consume' && isCableProduct && !selected.useCustomSku) && (
                              <Select
                                size="sm"
                                value={selected.boxKode}
                                onChange={e => handleUpdateSimItem(idx, 'boxKode', e.target.value)}
                                className="!w-auto flex-1 min-w-[170px] !text-xs"
                              >
                                <option value="">
                                  {simMode === 'consume'
                                    ? 'Box Asal: Otomatis (Box Tersedia)'
                                    : 'Box Tujuan: Otomatis (Box Asal/Default)'}
                                </option>
                                {currentObj?.sebaranBox.map(sb => (
                                  <option key={sb.boxKode} value={sb.boxKode}>
                                    {sb.boxKode} (Stok produk: {sb.jumlah})
                                  </option>
                                ))}
                                {activeBoxOptions
                                  .filter(b => !produkBoxCodes.has(b.kode))
                                  .map(b => (
                                    <option key={b.id} value={b.kode}>
                                      {b.kode}
                                      {b.keterangan ? ` · ${b.keterangan}` : ''}
                                    </option>
                                  ))}
                              </Select>
                            )}

                            {simMode === 'refund' && (
                              <Select
                                size="sm"
                                value={selected.condition}
                                onChange={e =>
                                  handleUpdateSimItem(idx, 'condition', e.target.value as ItemCondition)
                                }
                                className="!w-auto !text-xs"
                              >
                                <option value="Baru">Kondisi: Baru</option>
                                <option value="Baik">Kondisi: Baik</option>
                                <option value="Perlu Perbaikan">Kondisi: Perlu Perbaikan</option>
                                <option value="Rusak">Kondisi: Rusak</option>
                              </Select>
                            )}

                            <Button
                              type="button"
                              variant="link"
                              size="xs"
                              onClick={() =>
                                handleUpdateSimItem(idx, 'useCustomSku', !selected.useCustomSku)
                              }
                              className="!text-fg-sub font-normal"
                            >
                              {selected.useCustomSku ? 'Pilih dari daftar' : 'Input SN/SKU manual'}
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardInset>
              </div>

              <Button
                type="submit"
                variant={simMode === 'consume' ? 'primary' : 'warning'}
                size="md"
                fullWidth
                loading={simSubmitting}
                disabled={produkOptions.length === 0}
                leftIcon={
                  simMode === 'consume' ? (
                    <Send className="w-4 h-4" />
                  ) : (
                    <RotateCcw className="w-4 h-4" />
                  )
                }
              >
                {simSubmitting
                  ? 'Memproses Simulasi...'
                  : simMode === 'consume'
                    ? 'Kirim Sinyal Tiket & Potong Stok'
                    : 'Kirim Simulasi Pengembalian Stok Tiket'}
              </Button>
            </form>
          </Card>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-modal-header-bg text-on-modal-header rounded-3xl p-5 ui-shadow-1 border border-modal-header-border space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-modal-header-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-header-chip-fg" />
                  <span className="font-mono text-xs font-semibold text-header-chip-fg">
                    Live Response Inspector
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  {lastSimResponse?.payload?.duplicate === true && (
                    <span className="font-mono text-xs font-semibold text-warning border border-warning-line bg-warning-soft px-2 py-0.5 rounded whitespace-nowrap">
                      DUPLICATE · IDEMPOTENT
                    </span>
                  )}
                  {lastSimResponse?.status === 'FAILED' &&
                    typeof lastSimResponse.payload?.code === 'string' && (
                      <span className="font-mono text-xs font-semibold text-danger border border-danger-line bg-danger-soft px-2 py-0.5 rounded whitespace-nowrap">
                        {lastSimResponse.payload.code}
                      </span>
                    )}
                  {lastSimResponse && (
                    <span
                      className={`font-mono tabular-nums text-xs font-semibold px-2 py-0.5 rounded whitespace-nowrap border ${
                        lastSimResponse.code >= 500
                          ? 'bg-danger-soft text-danger border-danger-line'
                          : lastSimResponse.code >= 400
                            ? 'bg-warning-soft text-warning border-warning-line'
                            : 'bg-success-soft text-success border-success-line'
                      }`}
                    >
                      HTTP {lastSimResponse.code}
                    </span>
                  )}
                </div>
              </div>

              {lastSimResponse ? (
                <div className="space-y-3">
                  <AlertBanner
                    variant={lastSimResponse.status === 'SUCCESS' ? 'success' : 'danger'}
                    icon={false}
                  >
                    {lastSimResponse.message}
                  </AlertBanner>
                  <pre className="p-3 ui-code-block rounded-[0.75rem] text-xs font-mono overflow-x-auto max-h-64 leading-tight border">
                    {JSON.stringify(lastSimResponse.payload, null, 2)}
                  </pre>

                  {lastSimResponse.status === 'SUCCESS' && lastSubmittedSim && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      fullWidth
                      loading={simSubmitting}
                      onClick={handleTestIdempotentReplay}
                      leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                      className="!bg-header-chip-bg !text-header-chip-fg border !border-header-chip-border [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!brightness-125"
                    >
                      Kirim Ulang Ticket ID Sama (Uji Retry Idempoten)
                    </Button>
                  )}
                </div>
              ) : (
                <EmptyState
                  size="lg"
                  icon={<Server className="w-8 h-8 text-header-chip-fg" />}
                  title={<span className="text-on-modal-header font-medium">Menunggu Permintaan Tiket</span>}
                  description={<span className="text-xs text-header-chip-fg">Kirim simulasi pengurangan atau pengembalian stok untuk melihat respons JSON langsung dari server.</span>}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: API KEYS */}
      {canManageKeys && integrationTab === 'keys' && (
        <Card padding="lg" className="space-y-5 shadow-soft">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line-subtle pb-4">
            <div>
              <h2 className="text-base font-semibold text-fg">
                Manajemen Kunci Akses (API Keys)
              </h2>
              <p className="text-xs text-fg-muted mt-0.5">
                Token SHA-256 dengan kontrol izin endpoint, masa berlaku opsional, dan pembatasan laju permintaan per menit.
              </p>
            </div>
            {canManageKeys && (
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={fetchApiKeys}
                  loading={keysLoading}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Muat Ulang
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setIsAddingKey(true)}
                  leftIcon={<Plus className="w-4 h-4" />}
                  className="shadow-soft active:shadow-soft-pressed transition"
                >
                  Buat API Key Baru
                </Button>
              </div>
            )}
          </div>

          {newlyCreatedKey && (
            <AlertBanner
              variant="success"
              icon={<KeyRound className="w-4 h-4 shrink-0" />}
              title="API Key Baru Berhasil Dibuat - Simpan Token Ini Sekarang"
              onDismiss={() => setNewlyCreatedKey(null)}
              dismissAriaLabel="Tutup"
            >
              <div className="space-y-2">
                <p>
                  Demi keamanan, server hanya menyimpan hash SHA-256 dan tidak dapat menampilkan kembali token asli setelah jendela ini ditutup.
                </p>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <code className="flex-1 px-3 py-2 rounded-[0.25rem] bg-surface-nested border border-success-line font-mono text-xs text-fg break-all">
                    {newlyCreatedKey}
                  </code>
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    onClick={() => handleCopyKey(newlyCreatedKey, 'new-created')}
                    leftIcon={
                      copiedKeyId === 'new-created' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )
                    }
                  >
                    {copiedKeyId === 'new-created' ? 'Tersalin' : 'Salin Token'}
                  </Button>
                </div>
              </div>
            </AlertBanner>
          )}

          {isAddingKey && (
            <CardInset
              as="form"
              onSubmit={handleCreateApiKey}
              padding="md"
              className="space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-fg-label mb-1">
                    Nama Aplikasi / Kunci
                  </label>
                  <Input
                    type="text"
                    required
                    placeholder="Contoh: Zendesk Production Webhook"
                    value={newKeyName}
                    onChange={e => setNewKeyName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block font-medium text-fg-label mb-1">
                    Target Sistem
                  </label>
                  <Select
                    required
                    value={newKeySystem}
                    onChange={e => setNewKeySystem(e.target.value)}
                  >
                    <option value="Jira Service Management">Jira Service Management</option>
                    <option value="Zendesk IT Helpdesk">Zendesk IT Helpdesk</option>
                    <option value="GLPI IT Support">GLPI IT Support</option>
                    <option value="ServiceNow">ServiceNow</option>
                    <option value="Custom Script / Web">Custom Script / Web</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-fg-label mb-1">
                    Masa Berlaku Token
                  </label>
                  <Select
                    required
                    value={newKeyExpiryPreset}
                    onChange={e => setNewKeyExpiryPreset(e.target.value as ExpiryPreset)}
                  >
                    <option value="never">Tanpa Batas Waktu</option>
                    <option value="30d">30 Hari dari Sekarang</option>
                    <option value="90d">90 Hari dari Sekarang</option>
                    <option value="180d">180 Hari dari Sekarang</option>
                    <option value="365d">365 Hari (1 Tahun)</option>
                    <option value="custom">Pilih Tanggal Kustom</option>
                  </Select>
                </div>

                {newKeyExpiryPreset === 'custom' && (
                  <div>
                    <label className="block font-medium text-fg-label mb-1">
                      Tanggal Kedaluwarsa (WIB)
                    </label>
                    <Input
                      type="date"
                      required
                      value={newKeyCustomExpiryDate}
                      onChange={e => setNewKeyCustomExpiryDate(e.target.value)}
                      mono
                      className="tabular-nums"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-medium text-fg-label mb-1">
                    Rate Limit (Req / Menit)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={newKeyRateLimit}
                    onChange={e => setNewKeyRateLimit(Math.max(1, parseInt(e.target.value, 10) || 60))}
                    mono
                    className="tabular-nums"
                  />
                </div>
              </div>

              <div>
                <div className="font-medium text-fg-label mb-2">
                  Izin Endpoint API Key
                </div>
                <div className="flex flex-wrap gap-4">
                  <Checkbox
                    size="sm"
                    checked={newKeyPermConsume}
                    onChange={e => setNewKeyPermConsume(e.target.checked)}
                    label={
                      <span>
                        <code className="font-mono font-semibold">tickets.consume</code> · Potong Stok (POST /consume)
                      </span>
                    }
                    labelClassName="text-fg-label"
                  />
                  <Checkbox
                    size="sm"
                    checked={newKeyPermRefund}
                    onChange={e => setNewKeyPermRefund(e.target.checked)}
                    label={
                      <span>
                        <code className="font-mono font-semibold">tickets.refund</code> · Pengembalian Stok (POST /refund)
                      </span>
                    }
                    labelClassName="text-fg-label"
                  />
                  <Checkbox
                    size="sm"
                    checked={newKeyPermRead}
                    onChange={e => setNewKeyPermRead(e.target.checked)}
                    label={
                      <span>
                        <code className="font-mono font-semibold">inventory.read</code> · Cek Stok Katalog (GET /stock)
                      </span>
                    }
                    labelClassName="text-fg-label"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsAddingKey(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={creatingKey}
                >
                  {creatingKey ? 'Membuat...' : 'Buat Kunci Sekarang'}
                </Button>
              </div>
            </CardInset>
          )}

          <Table>
            <THead>
              <Tr hoverable={false}>
                <Th>Nama Token &amp; Sistem</Th>
                <Th>Token &amp; Hak Akses</Th>
                <Th>Batas &amp; Kedaluwarsa</Th>
                <Th>Terakhir Digunakan (WIB)</Th>
                <Th align="center">Status</Th>
                <Th align="right">Aksi</Th>
              </Tr>
            </THead>
            <TBody>
              {apiKeys.length === 0 ? (
                <Tr hoverable={false}>
                  <Td colSpan={6} className="!p-0">
                    <EmptyState
                      size="md"
                      description="Belum ada API Key aktif di server."
                    />
                  </Td>
                </Tr>
              ) : (
                apiKeys.map(key => {
                  const isConfirming = confirmDeleteKeyId === key.id;
                  const isEditing = editingKeyId === key.id;
                  const expired = isKeyExpired(key.expiresAt);
                  return (
                    <React.Fragment key={key.id}>
                      <Tr>
                        <Td>
                          <div className="font-semibold text-fg">{key.name}</div>
                          <div className="text-xs text-fg-muted">{key.system}</div>
                        </Td>
                        <Td>
                          <div
                            className={`font-mono px-2 py-0.5 rounded text-xs inline-block ${
                              key.isActive && !expired
                                ? 'bg-accent-soft text-accent-text'
                                : 'bg-inset text-fg-muted'
                            }`}
                          >
                            {key.key.slice(0, 14)}••••••••
                          </div>
                          <div className="text-xs font-mono text-fg-muted mt-1">
                            {key.allowedActions.join(' · ')}
                          </div>
                        </Td>
                        <Td nowrap className="text-xs">
                          <div className="font-mono tabular-nums font-semibold text-fg">
                            {key.rateLimitPerMin} req/mnt
                          </div>
                          <div
                            className={`font-mono tabular-nums mt-0.5 ${
                              expired
                                ? 'text-danger font-semibold'
                                : 'text-fg-muted'
                            }`}
                          >
                            {key.expiresAt
                              ? `${expired ? 'Kedaluwarsa' : 'Berlaku s/d'}: ${formatWibDate(key.expiresAt)}`
                              : 'Tanpa Kedaluwarsa'}
                          </div>
                        </Td>
                        <Td mono nowrap className="text-fg-muted text-xs">
                          {key.lastUsedAt ? formatWibDateTime(key.lastUsedAt) : 'Belum dipakai'}
                        </Td>
                        <Td align="center">
                          <Button
                            type="button"
                            variant={expired ? 'danger-soft' : key.isActive ? 'accent-soft' : 'secondary'}
                            size="xs"
                            disabled={!canManageKeys}
                            loading={togglingKeyId === key.id}
                            onClick={() => toggleApiKey(key)}
                          >
                            {togglingKeyId === key.id
                              ? 'Menyimpan...'
                              : expired
                                ? 'KEDALUWARSA'
                                : key.isActive
                                  ? 'AKTIF'
                                  : 'NONAKTIF'}
                          </Button>
                        </Td>
                        <Td align="right" nowrap>
                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="danger"
                                size="xs"
                                loading={deletingKeyId === key.id}
                                onClick={() => confirmDeleteApiKey(key)}
                              >
                                {deletingKeyId === key.id ? 'Menghapus...' : 'Konfirmasi Hapus'}
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="xs"
                                onClick={() => setConfirmDeleteKeyId(null)}
                              >
                                Batal
                              </Button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <IconButton
                                variant="ghost"
                                size="xs"
                                disabled={!canManageKeys}
                                onClick={() => openEditKeyConfig(key)}
                                title="Atur masa berlaku & rate limit"
                                aria-label="Atur masa berlaku & rate limit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </IconButton>
                              <IconButton
                                variant="ghost"
                                size="xs"
                                disabled={!canManageKeys}
                                onClick={() => setConfirmDeleteKeyId(key.id)}
                                title="Hapus permanen API Key"
                                aria-label="Hapus permanen API Key"
                                className="[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:text-danger"
                              >
                                <Trash2 className="w-4 h-4" />
                              </IconButton>
                            </div>
                          )}
                        </Td>
                      </Tr>

                      {isEditing && (
                        <Tr hoverable={false} className="bg-inset">
                          <Td colSpan={6} className="!px-4 !py-3">
                              <div className="flex flex-wrap items-end gap-3 text-xs">
                                <div>
                                  <label className="block text-xs font-medium text-fg-label mb-1">
                                    Rate Limit (Req/Mnt)
                                  </label>
                                  <Input
                                    size="sm"
                                    type="number"
                                    min={1}
                                    max={5000}
                                    value={editRateLimit}
                                    onChange={e =>
                                      setEditRateLimit(Math.max(1, parseInt(e.target.value, 10) || 60))
                                    }
                                    mono
                                    className="!w-32 !px-3 tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-fg-label mb-1">
                                    Perbarui Kedaluwarsa
                                  </label>
                                  <Select
                                    size="sm"
                                    value={editExpiryPreset}
                                    onChange={e => setEditExpiryPreset(e.target.value as ExpiryPreset)}
                                    className="!w-auto"
                                  >
                                    <option value="never">Tanpa Batas Waktu</option>
                                    <option value="30d">+30 Hari</option>
                                    <option value="90d">+90 Hari</option>
                                    <option value="180d">+180 Hari</option>
                                    <option value="365d">+365 Hari</option>
                                    <option value="custom">Tanggal Kustom</option>
                                  </Select>
                                </div>
                                {editExpiryPreset === 'custom' && (
                                  <div>
                                    <label className="block text-xs font-medium text-fg-label mb-1">
                                      Tanggal Baru (WIB)
                                    </label>
                                    <Input
                                      size="sm"
                                      type="date"
                                      value={editCustomDate}
                                      onChange={e => setEditCustomDate(e.target.value)}
                                      mono
                                      className="!w-auto tabular-nums"
                                    />
                                  </div>
                                )}
                                <div className="flex items-center gap-2 ml-auto">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setEditingKeyId(null)}
                                  >
                                    Batal
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    loading={savingKeyEdit}
                                    onClick={() => handleSaveKeyConfig(key)}
                                  >
                                    {savingKeyEdit ? 'Menyimpan...' : 'Simpan Pengaturan'}
                                  </Button>
                                </div>
                              </div>
                          </Td>
                        </Tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </TBody>
          </Table>
        </Card>
      )}

      {/* TAB 3: DOCS */}
      {canManageKeys && integrationTab === 'docs' && (
        <Card padding="lg" className="space-y-6 text-xs shadow-soft">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line-subtle pb-4">
            <div>
              <h2 className="text-base font-semibold text-fg">
                Dokumentasi REST API &amp; Integrasi Web Eksternal
              </h2>
              <p className="text-fg-muted mt-0.5">
                Panduan lengkap di <code className="font-mono text-fg">docs/INTEGRASI_TIKET.md</code> · Base URL: <code className="font-mono text-fg">{baseUrl}</code>
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-fg-muted font-mono">
              <ShieldCheck className="w-4 h-4 text-fg-muted shrink-0" />
              <span>Header: X-API-Key / Bearer · Rate Limited</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <CardInset padding="md" className="space-y-2">
              <div className="flex items-center gap-2">
                <StatusPill tone="info" size="md" mono bordered>
                  GET
                </StatusPill>
                <span className="font-mono font-semibold text-fg text-sm">
                  /api/tickets/stock
                </span>
              </div>
              <p className="text-fg-sub leading-relaxed">
                Membaca daftar SKU produk (<code className="font-mono">available</code>, <code className="font-mono">tracking</code>, <code className="font-mono">boxes</code>, &amp; <code className="font-mono">cableSummary</code>) dengan pencarian multi-token (<code className="font-mono">?search=modem/zte</code>) dan SN aktif. Izin wajib: <code className="font-mono font-semibold">inventory.read</code>.
              </p>
              <div className="text-xs font-mono text-fg-muted space-y-0.5 pt-1">
                <div>?tracking=standard | serial | quantity | roll_meter</div>
                <div>?jenisId=1&amp;inStockOnly=true&amp;includeSn=true&amp;snLimit=100</div>
                <div>?limit=200 (atau all, maks 1000)&amp;offset=0 · hasMore</div>
              </div>
            </CardInset>

            <CardInset padding="md" className="space-y-2">
              <div className="flex items-center gap-2">
                <StatusPill tone="success" size="md" mono bordered>
                  POST
                </StatusPill>
                <span className="font-mono font-semibold text-fg text-sm">
                  /api/tickets/consume
                </span>
              </div>
              <p className="text-fg-sub leading-relaxed">
                Potong stok atomik &amp; idempoten untuk item <code className="font-mono">serial</code> (wajib SN, qty=1), <code className="font-mono">quantity</code>, maupun kabel <code className="font-mono">roll_meter</code> (FIFO meter desimal). Izin wajib: <code className="font-mono font-semibold">tickets.consume</code>.
              </p>
              <div className="text-xs font-mono text-fg-muted space-y-0.5 pt-1">
                <div>roll_meter → potong FIFO roll terbuka lalu utuh</div>
                <div>Stok kabel kurang → tercatat aktif + flag stokMinus</div>
                <div>Retry ticketId sama → 200 ok: true, duplicate: true</div>
              </div>
            </CardInset>

            <CardInset padding="md" className="space-y-2">
              <div className="flex items-center gap-2">
                <StatusPill tone="success" size="md" mono bordered>
                  POST
                </StatusPill>
                <span className="font-mono font-semibold text-fg text-sm">
                  /api/tickets/refund
                </span>
              </div>
              <p className="text-fg-sub leading-relaxed">
                Mengembalikan stok dari tiket yang dibatalkan ke box/roll asal secara atomik &amp; idempoten. Untuk <code className="font-mono">roll_meter</code>, meter otomatis kembali ke roll asal (<code className="font-mono">HABIS → TERBUKA → UTUH</code>). Izin wajib: <code className="font-mono font-semibold">tickets.refund</code>.
              </p>
              <div className="text-xs font-mono text-fg-muted space-y-0.5 pt-1">
                <div>Kabel: pulihkan ke cable_usage_entries roll asal</div>
                <div>Condition: Baru | Baik | Perlu Perbaikan | Rusak</div>
                <div>Ledger: EXTERNAL_TICKET_REFUND (MASUK)</div>
              </div>
            </CardInset>
          </div>

          <CardInset padding="xs" className="space-y-2.5">
            <div className="font-semibold text-fg text-sm">
              Endpoint Integrasi Tiket Terpadu &amp; Khusus Kabel (<code className="font-mono">/api/integrasi/ticket/*</code>)
            </div>
            <p className="text-fg-sub">
              Selain rute umum <code className="font-mono">/api/tickets/*</code>, aplikasi tiket dapat membaca seluruh barang standar &amp; kabel maupun mengelola pemakaian kabel melalui rute berikut dengan API Key yang sama:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-[0.25rem] bg-elevated border border-line space-y-1">
                <div className="font-mono font-semibold text-info">
                  GET /api/integrasi/ticket/stock
                </div>
                <div className="text-fg-sub">
                  Daftar seluruh produk aktif (<code className="font-mono">serial</code>, <code className="font-mono">quantity</code>, &amp; <code className="font-mono">roll_meter</code>; alias <code className="font-mono">/barang</code>, <code className="font-mono">/produk</code>). Dukung <code className="font-mono">?tracking=standard</code> &amp; <code className="font-mono">?includeSn=true</code>. Scope: <code className="font-mono">inventory.read</code>.
                </div>
              </div>
              <div className="p-3 rounded-[0.25rem] bg-elevated border border-line space-y-1">
                <div className="font-mono font-semibold text-info">
                  GET /api/integrasi/ticket/jenis-kabel
                </div>
                <div className="text-fg-sub">
                  Daftar produk kabel aktif (<code className="font-mono">total_meter</code>, <code className="font-mono">roll_utuh</code>, <code className="font-mono">open_rolls</code>). Tambahkan <code className="font-mono">?include_all=true</code> atau <code className="font-mono">?mode_stok=standard</code> untuk menyertakan barang standar. Scope: <code className="font-mono">inventory.read</code>.
                </div>
              </div>
              <div className="p-3 rounded-[0.25rem] bg-elevated border border-line space-y-1">
                <div className="font-mono font-semibold text-success">
                  POST /api/integrasi/ticket/pemakaian-kabel
                </div>
                <div className="text-fg-sub">
                  Body <code className="font-mono">{'{ ticket_id, jenis_kabel, meter, user }'}</code>. Meter sama → <code className="font-mono">200 idempotent</code>; meter berbeda → rollback &amp; potong ulang (<code className="font-mono">updated: true</code>).
                </div>
              </div>
              <div className="p-3 rounded-[0.25rem] bg-elevated border border-line space-y-1">
                <div className="font-mono font-semibold text-danger">
                  DELETE /api/integrasi/ticket/pemakaian-kabel/:ticket_id
                </div>
                <div className="text-fg-sub">
                  Membatalkan pemakaian kabel tiket terkait &amp; mengembalikan meter ke roll asal tanpa menghapus histori ledger (<code className="font-mono">tx_status = DIBATALKAN</code>).
                </div>
              </div>
            </div>
          </CardInset>

          <CardInset padding="xs" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {([
                  { id: 'curl', label: 'cURL' },
                  { id: 'javascript', label: 'JavaScript' },
                  { id: 'python', label: 'Python' },
                  { id: 'php', label: 'PHP' },
                ] as const).map(lang => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setActiveCodeLang(lang.id)}
                    className={`px-2.5 py-1 rounded text-xs font-mono whitespace-nowrap ${
                      activeCodeLang === lang.id
                        ? 'bg-cta text-on-cta font-semibold'
                        : 'bg-inset text-fg-sub'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={handleCopyDocsSnippet}
                leftIcon={
                  copiedSnippet ? (
                    <Check className="w-3.5 h-3.5 text-success" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )
                }
              >
                {copiedSnippet ? 'Tersalin' : 'Salin Contoh Kode'}
              </Button>
            </div>

            <pre className="p-3.5 ui-code-block rounded-[0.25rem] font-mono text-xs overflow-x-auto leading-relaxed border">
              {docsCodeSnippet}
            </pre>
          </CardInset>

          <Table size="sm" framed>
            <THead>
              <Tr hoverable={false}>
                <Th>Kode HTTP &amp; Error</Th>
                <Th>Arti</Th>
                <Th>Penanganan di Aplikasi Eksternal</Th>
              </Tr>
            </THead>
            <TBody className="text-fg-sub">
              <Tr hoverable={false}>
                <Td mono className="font-semibold text-success">
                  200 OK
                </Td>
                <Td>Berhasil (<code className="font-mono">ok: true</code>) atau replay idempoten aman</Td>
                <Td>
                  Simpan <code className="font-mono">activityIds</code>; periksa <code className="font-mono">duplicate: true</code> pada retry jaringan.
                </Td>
              </Tr>
              <Tr hoverable={false}>
                <Td mono className="font-semibold text-warning">
                  400 Bad Request
                </Td>
                <Td>
                  <code className="font-mono">VALIDATION_ERROR</code>, <code className="font-mono">SERIAL_REQUIRED</code>, <code className="font-mono">SERIAL_QUANTITY_INVALID</code>, <code className="font-mono">INVALID_BOX</code>
                </Td>
                <Td>Produk <code className="font-mono">tracking: &quot;serial&quot;</code> wajib kirim kode SN fisik &amp; <code className="font-mono">quantity: 1</code>.</Td>
              </Tr>
              <Tr hoverable={false}>
                <Td mono className="font-semibold text-warning">
                  401 / 403
                </Td>
                <Td>
                  <code className="font-mono">UNAUTHORIZED</code> / <code className="font-mono">FORBIDDEN</code> (API Key tidak valid, kedaluwarsa, atau izin kurang)
                </Td>
                <Td>
                  Periksa status, kedaluwarsa, serta scope <code className="font-mono">inventory.read</code>, <code className="font-mono">tickets.consume</code>, <code className="font-mono">tickets.refund</code>.
                </Td>
              </Tr>
              <Tr hoverable={false}>
                <Td mono className="font-semibold text-warning">
                  404 Not Found
                </Td>
                <Td><code className="font-mono">SKU_NOT_FOUND</code> (SKU atau Serial Number tidak terdaftar/nonaktif)</Td>
                <Td>Sinkronkan ulang daftar SKU dari <code className="font-mono">GET /api/tickets/stock</code>.</Td>
              </Tr>
              <Tr hoverable={false}>
                <Td mono className="font-semibold text-warning">
                  409 Conflict
                </Td>
                <Td><code className="font-mono">OUT_OF_STOCK</code> (stok tersedia kurang atau SN sudah keluar/dipesan/rusak)</Td>
                <Td>Pilih SN aktif lain atau box lain sebelum mengirim ulang tiket.</Td>
              </Tr>
              <Tr hoverable={false}>
                <Td mono className="font-semibold text-warning">
                  429 Too Many Requests
                </Td>
                <Td><code className="font-mono">RATE_LIMITED</code> (<code className="font-mono">retryable: true</code>)</Td>
                <Td>
                  Tunggu sesuai header <code className="font-mono">Retry-After</code> atau field <code className="font-mono">retryAfterSeconds</code>.
                </Td>
              </Tr>
            </TBody>
          </Table>
        </Card>
      )}

      {/* TAB 4: LOG AKTIVITAS INTEGRASI PERSISTEN */}
      {canViewLogs && integrationTab === 'logs' && (
        <Card padding="none" className="overflow-hidden shadow-soft">
          <div className="p-4 border-b border-line space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-fg">
                    Log Aktivitas Integrasi &amp; API
                  </h2>
                  <StatusPill tone={isConfiguredFallback ? 'danger' : activeDataSource === 'memory' ? 'warning' : 'success'}>
                    <Database className="w-3 h-3 mr-1 inline-block" />
                    Sumber Data: {DATA_SOURCE_LABELS[activeDataSource] || activeDataSource}
                  </StatusPill>
                  {logDebugEnabled && (
                    <StatusPill tone="warning">LOG_DEBUG: ON</StatusPill>
                  )}
                </div>
                <p className="text-xs text-fg-muted">
                  Rekam jejak persisten permintaan API, webhook tiket, peringatan parameter, galat server, dan manajemen API Key (retensi 14 hari, hingga 1.000 baris ditampilkan).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportLogsJson}
                  disabled={integrationLogs.length === 0}
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                >
                  Export JSON
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={fetchIntegrationLogs}
                  loading={logsLoading}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Muat Ulang Log
                </Button>
              </div>
            </div>

            {isConfiguredFallback && (
              <AlertBanner variant="danger">
                <div className="font-semibold">
                  Peringatan: Server memakai fallback memori lokal meskipun database SQL dikonfigurasi.
                </div>
                <div className="text-xs mt-0.5 font-mono break-all">
                  Penyebab: {fallbackReason || 'Tidak ada detail penyebab tercatat.'}
                  {fallbackOccurredAt ? ` · Waktu: ${formatWibDateTime(fallbackOccurredAt)}` : ''}
                </div>
              </AlertBanner>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
              <div className="md:col-span-4 relative">
                <Search className="w-3.5 h-3.5 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  size="sm"
                  type="text"
                  value={logSearch}
                  onChange={e => {
                    setLogSearch(e.target.value);
                    setLogPage(1);
                  }}
                  placeholder="Cari pesan, tiket, API Key, path, request ID..."
                  className="!pl-8 !pr-3"
                />
              </div>

              <div className="md:col-span-2">
                <Select
                  size="sm"
                  value={logLevelFilter}
                  onChange={e => {
                    setLogLevelFilter(e.target.value as typeof logLevelFilter);
                    setLogPage(1);
                  }}
                >
                  <option value="ALL">Semua Level</option>
                  <option value="INFO">INFO</option>
                  <option value="WARN">WARN</option>
                  <option value="ERROR">ERROR</option>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  size="sm"
                  value={logSourceFilter}
                  onChange={e => {
                    setLogSourceFilter(e.target.value as typeof logSourceFilter);
                    setLogPage(1);
                  }}
                >
                  <option value="ALL">Semua Sumber</option>
                  <option value="WEBHOOK">Webhook Eksternal</option>
                  <option value="SIMULATOR">Simulator UI</option>
                  <option value="ADMIN_UI">Kelola API Key</option>
                  <option value="API">API Aplikasi</option>
                  <option value="SYSTEM">Sistem Server</option>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  size="sm"
                  value={logStatusFilter}
                  onChange={e => {
                    setLogStatusFilter(e.target.value as typeof logStatusFilter);
                    setLogPage(1);
                  }}
                >
                  <option value="all">Semua Status</option>
                  <option value="success">Sukses (2xx/3xx)</option>
                  <option value="failed">Gagal (4xx/5xx)</option>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  size="sm"
                  value={logBatchSize}
                  onChange={e => {
                    setLogBatchSize(Number(e.target.value) as CatalogBatchSize);
                    setLogPage(1);
                  }}
                  mono
                  className="tabular-nums"
                >
                  {CATALOG_BATCH_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>
                      {opt} per halaman
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
              <div className="md:col-span-4">
                <Input
                  size="sm"
                  type="text"
                  value={logPathFilter}
                  onChange={e => {
                    setLogPathFilter(e.target.value);
                    setLogPage(1);
                  }}
                  placeholder="Filter path (mis. /api/tickets/stock)"
                  className="font-mono"
                />
              </div>

              <div className="md:col-span-4">
                <Input
                  size="sm"
                  type="text"
                  value={logRequestIdFilter}
                  onChange={e => {
                    setLogRequestIdFilter(e.target.value);
                    setLogPage(1);
                  }}
                  placeholder="Filter Request ID (mis. req-...)"
                  className="font-mono"
                />
              </div>

              <div className="md:col-span-2">
                <Input
                  size="sm"
                  type="date"
                  value={logDateFrom}
                  onChange={e => {
                    setLogDateFrom(e.target.value);
                    setLogPage(1);
                  }}
                  aria-label="Dari tanggal"
                  className="font-mono"
                />
              </div>

              <div className="md:col-span-2">
                <Input
                  size="sm"
                  type="date"
                  value={logDateTo}
                  onChange={e => {
                    setLogDateTo(e.target.value);
                    setLogPage(1);
                  }}
                  aria-label="Sampai tanggal"
                  className="font-mono"
                />
              </div>
            </div>
          </div>

          {logsError && (
            <AlertBanner variant="danger" className="m-4">
              {logsError}
            </AlertBanner>
          )}

          <Table>
            <THead>
              <Tr hoverable={false}>
                <Th>Waktu (WIB)</Th>
                <Th align="center">Level</Th>
                <Th>Event &amp; Endpoint</Th>
                <Th>Request / Tiket</Th>
                <Th>Sumber Data &amp; Key</Th>
                <Th align="center">HTTP</Th>
                <Th>Keterangan</Th>
                <Th align="center">Detail</Th>
              </Tr>
            </THead>
            <TBody>
              {logsLoading && integrationLogs.length === 0 ? (
                <Tr hoverable={false}>
                  <Td colSpan={8} align="center" className="!py-8 text-fg-muted">
                    Memuat log aktivitas integrasi...
                  </Td>
                </Tr>
              ) : pagedLogs.pagedItems.length === 0 ? (
                <Tr hoverable={false}>
                  <Td colSpan={8} className="!p-0">
                    <EmptyState
                      size="md"
                      description="Belum ada aktivitas log yang cocok dengan filter saat ini."
                    />
                  </Td>
                </Tr>
              ) : (
                pagedLogs.pagedItems.map(log => {
                  const isSuccess = log.httpStatus < 400;
                  const isServerError = log.httpStatus >= 500;
                  return (
                    <Tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="align-top cursor-pointer"
                    >
                      <Td mono nowrap className="text-fg-muted text-xs">
                        <div>{formatWibDateTime(log.createdAt)}</div>
                        {log.durationMs !== null && (
                          <div className="text-fg-muted tabular-nums mt-0.5">{log.durationMs} ms</div>
                        )}
                      </Td>
                      <Td align="center" nowrap>
                        <StatusPill tone={getLevelBadgeTone(log.level)}>
                          {log.level}
                        </StatusPill>
                      </Td>
                      <Td nowrap>
                        <div className="font-semibold text-fg">
                          {EVENT_LABELS[log.eventType] || log.eventType}
                        </div>
                        <div className="text-xs text-fg-muted font-mono">
                          {log.method || '-'} {log.path || SOURCE_LABELS[log.source] || log.source}
                        </div>
                      </Td>
                      <Td nowrap>
                        {log.requestId && (
                          <div className="font-mono text-xs text-fg-sub truncate max-w-[160px]" title={log.requestId}>
                            {log.requestId}
                          </div>
                        )}
                        {log.ticketId ? (
                          <div className="font-mono font-semibold text-fg text-xs mt-0.5">
                            {log.ticketId}
                          </div>
                        ) : !log.requestId ? (
                          <span className="text-fg-muted">-</span>
                        ) : null}
                        {log.activityId && (
                          <div className="font-mono text-xs text-fg-muted mt-0.5">
                            {log.activityId}
                          </div>
                        )}
                      </Td>
                      <Td>
                        <div className="font-medium text-fg text-xs">
                          {log.dataSource ? (DATA_SOURCE_LABELS[log.dataSource] || log.dataSource) : '-'}
                        </div>
                        <div className="text-xs text-fg-muted">
                          {log.apiKeyName
                            ? `Key: ${log.apiKeyName}`
                            : log.actorName
                              ? `Oleh: ${log.actorName}`
                              : SOURCE_LABELS[log.source] || log.source}
                        </div>
                      </Td>
                      <Td align="center" nowrap>
                        <span
                          className={`inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-xs ${
                            isSuccess
                              ? 'text-success'
                              : isServerError
                                ? 'text-danger'
                                : 'text-warning'
                          }`}
                        >
                          {isSuccess ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                          {log.httpStatus}
                        </span>
                      </Td>
                      <Td className="text-fg-sub text-xs max-w-sm">
                        <div className="line-clamp-2">{log.message}</div>
                        {log.emptyReason && (
                          <div className="text-warning font-mono mt-0.5 truncate" title={log.emptyReason}>
                            Kosong: {log.emptyReason}
                          </div>
                        )}
                      </Td>
                      <Td align="center" nowrap>
                        <IconButton
                          aria-label="Lihat detail log"
                          variant="ghost"
                          size="xs"
                          onClick={e => {
                            e.stopPropagation();
                            setSelectedLog(log);
                          }}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </IconButton>
                      </Td>
                    </Tr>
                  );
                })
              )}
            </TBody>
          </Table>

          <div className="p-3.5">
            <CatalogPaginationFooter
              currentPage={pagedLogs.currentPage}
              totalPages={pagedLogs.totalPages}
              totalItems={pagedLogs.totalItems}
              startIndex={pagedLogs.startIndex}
              endIndex={pagedLogs.endIndex}
              onPageChange={setLogPage}
              itemLabel="log integrasi"
              compact
            />
          </div>
        </Card>
      )}
      </TabSlideView>

      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        size="lg"
        ariaLabel="Detail log permintaan"
      >
        {selectedLog && (
          <>
            <ModalHeader onClose={() => setSelectedLog(null)}>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone={getLevelBadgeTone(selectedLog.level)}>
                  {selectedLog.level}
                </StatusPill>
                <span className="font-semibold text-fg text-sm">
                  {EVENT_LABELS[selectedLog.eventType] || selectedLog.eventType}
                </span>
                <span className="font-mono text-xs text-fg-muted">
                  HTTP {selectedLog.httpStatus}
                </span>
              </div>
              <div className="font-mono text-xs text-fg-muted mt-1 break-all">
                {selectedLog.method || '-'} {selectedLog.path || '-'}
                {selectedLog.requestId ? ` · ${selectedLog.requestId}` : ''}
              </div>
            </ModalHeader>

            <ModalBody className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <CardInset className="p-3 space-y-1">
                  <div className="text-fg-muted font-medium">Waktu &amp; Durasi</div>
                  <div className="font-mono text-fg">{formatWibDateTime(selectedLog.createdAt)}</div>
                  <div className="font-mono text-fg-sub">
                    {selectedLog.durationMs !== null ? `${selectedLog.durationMs} ms` : '-'}
                  </div>
                </CardInset>
                <CardInset className="p-3 space-y-1">
                  <div className="text-fg-muted font-medium">Sumber Data &amp; Asal</div>
                  <div className="text-fg font-medium">
                    {selectedLog.dataSource ? (DATA_SOURCE_LABELS[selectedLog.dataSource] || selectedLog.dataSource) : '-'}
                  </div>
                  <div className="text-fg-sub">{SOURCE_LABELS[selectedLog.source] || selectedLog.source}</div>
                </CardInset>
                <CardInset className="p-3 space-y-1">
                  <div className="text-fg-muted font-medium">Aktor / API Key</div>
                  <div className="text-fg">{selectedLog.apiKeyName || selectedLog.actorName || '-'}</div>
                  <div className="text-fg-sub">{selectedLog.systemName || selectedLog.technicianName || '-'}</div>
                </CardInset>
                <CardInset className="p-3 space-y-1">
                  <div className="text-fg-muted font-medium">Klien (IP / User-Agent)</div>
                  <div className="font-mono text-fg break-all">{selectedLog.clientInfo || '-'}</div>
                </CardInset>
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-fg">Pesan</div>
                <CardInset className="p-3 text-fg-sub break-words whitespace-pre-wrap">
                  {selectedLog.message}
                </CardInset>
              </div>

              {selectedLog.emptyReason && (
                <AlertBanner variant="warning">
                  Alasan hasil kosong: {selectedLog.emptyReason}
                </AlertBanner>
              )}

              {selectedLog.query && (
                <div className="space-y-1">
                  <div className="font-semibold text-fg">Parameter Query (disanitasi)</div>
                  <pre className="bg-inset border border-line-subtle rounded-2xl p-3 font-mono text-xs text-fg-sub overflow-x-auto max-h-48">
                    {JSON.stringify(selectedLog.query, null, 2)}
                  </pre>
                </div>
              )}

              {selectedLog.items && selectedLog.items.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-fg">Item Barang ({selectedLog.items.length})</div>
                  <pre className="bg-inset border border-line-subtle rounded-2xl p-3 font-mono text-xs text-fg-sub overflow-x-auto max-h-48">
                    {JSON.stringify(selectedLog.items, null, 2)}
                  </pre>
                </div>
              )}

              {selectedLog.debugInfo && (
                <div className="space-y-1">
                  <div className="font-semibold text-fg">Info Diagnostik / Pencarian</div>
                  <pre className="bg-inset border border-line-subtle rounded-2xl p-3 font-mono text-xs text-fg-sub overflow-x-auto max-h-64">
                    {JSON.stringify(selectedLog.debugInfo, null, 2)}
                  </pre>
                </div>
              )}

              {selectedLog.errorStack && (
                <div className="space-y-1">
                  <div className="font-semibold text-danger">Stack Trace / Penyebab Error</div>
                  <pre className="bg-inset border border-line-subtle rounded-2xl p-3 font-mono text-xs text-danger overflow-x-auto max-h-64 whitespace-pre-wrap">
                    {selectedLog.errorStack}
                  </pre>
                </div>
              )}
            </ModalBody>

            <ModalFooter>
              <Button variant="secondary" size="sm" onClick={() => setSelectedLog(null)}>
                Tutup
              </Button>
            </ModalFooter>
          </>
        )}
      </Modal>
    </div>
  );
};
