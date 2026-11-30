/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useInventory } from '../context/InventoryContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { isFeatureEnabled } from '../utils/permissions';
import { apiFetch, requestJson } from '../services/httpClient';
import { stockApi } from '../services/stockApi';
import { getErrorMessage } from '../utils/errorUtils';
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
  AlertTriangle,
  Pencil,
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

type TicketLogEventType =
  | 'CONSUME_SUCCESS'
  | 'CONSUME_FAILED'
  | 'CONSUME_IDEMPOTENT'
  | 'REFUND_SUCCESS'
  | 'REFUND_FAILED'
  | 'REFUND_IDEMPOTENT'
  | 'STOCK_READ'
  | 'API_KEY_CREATED'
  | 'API_KEY_TOGGLED'
  | 'API_KEY_UPDATED'
  | 'API_KEY_DELETED'
  | 'AUTH_FAILED'
  | 'RATE_LIMITED';

interface TicketIntegrationLogEntry {
  id: string;
  eventType: TicketLogEventType;
  source: 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI';
  httpStatus: number;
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

const SOURCE_LABELS: Record<TicketIntegrationLogEntry['source'], string> = {
  WEBHOOK: 'Webhook Eksternal',
  SIMULATOR: 'Simulator UI',
  ADMIN_UI: 'Kelola API Key',
};

const EVENT_LABELS: Record<TicketLogEventType, string> = {
  CONSUME_SUCCESS: 'Potong Stok Sukses',
  CONSUME_FAILED: 'Potong Stok Gagal',
  CONSUME_IDEMPOTENT: 'Retry Idempoten (Potong)',
  REFUND_SUCCESS: 'Refund Stok Sukses',
  REFUND_FAILED: 'Refund Stok Gagal',
  REFUND_IDEMPOTENT: 'Retry Idempoten (Refund)',
  STOCK_READ: 'Cek Stok Eksternal',
  API_KEY_CREATED: 'Buat API Key',
  API_KEY_TOGGLED: 'Ubah Status Key',
  API_KEY_UPDATED: 'Perbarui Pengaturan Key',
  API_KEY_DELETED: 'Hapus API Key',
  AUTH_FAILED: 'Otentikasi Ditolak',
  RATE_LIMITED: 'Ditolak Rate Limit (429)',
};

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
  const [logSourceFilter, setLogSourceFilter] = useState<'ALL' | 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI'>('ALL');
  const [logStatusFilter, setLogStatusFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [logPage, setLogPage] = useState(1);
  const [logBatchSize, setLogBatchSize] = useState<CatalogBatchSize>(25);

  const [integrationTab, setIntegrationTab] = useState<'simulator' | 'keys' | 'docs' | 'logs'>('simulator');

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
    if (!canManageKeys) return;
    setLogsLoading(true);
    setLogsError(null);
    try {
      const qs = new URLSearchParams();
      if (logSourceFilter !== 'ALL') qs.set('source', logSourceFilter);
      if (logStatusFilter !== 'all') qs.set('status', logStatusFilter);
      if (logSearch.trim()) qs.set('search', logSearch.trim());
      qs.set('limit', '1000');
      qs.set('offset', '0');

      const res = await apiFetch<{
        ok: boolean;
        total?: number;
        logs?: TicketIntegrationLogEntry[];
      }>(`/api/tickets/logs?${qs.toString()}`);

      if (res.ok && Array.isArray(res.logs)) {
        setIntegrationLogs(res.logs);
        setLogsTotal(Number(res.total ?? res.logs.length));
      }
    } catch (err: unknown) {
      setLogsError(getErrorMessage(err, 'Gagal memuat log aktivitas integrasi tiket.'));
    } finally {
      setLogsLoading(false);
    }
  }, [canManageKeys, logSearch, logSourceFilter, logStatusFilter]);

  useEffect(() => {
    fetchApiKeys();
  }, [fetchApiKeys]);

  useEffect(() => {
    fetchIntegrationLogs();
  }, [fetchIntegrationLogs]);

  // Flatten canonical variants available for ticket consumption / refund simulation
  const variantOptions = useMemo(() => {
    const list: Array<{
      sku: string;
      tipeId: number;
      name: string;
      avail: number;
      unit: string;
      modeStok: string;
      cableSummary?: NonNullable<typeof products[number]['tipes']>[number]['cable_summary'];
      sebaranBox: Array<{ boxKode: string; jumlah: number }>;
    }> = [];
    for (const p of products) {
      for (const t of p.tipes || []) {
        const sku = (t.prefix_id && t.prefix_id.trim()) ? t.prefix_id.trim() : `TIPE-${t.id}`;
        const isCable = t.mode_stok === 'roll_meter';
        list.push({
          sku,
          tipeId: t.id,
          name: `${p.nama} - ${t.nama_tipe}`,
          avail: isCable && t.cable_summary ? Number(t.cable_summary.total_meter || 0) : Number(t.stok_tersedia || 0),
          unit: isCable ? 'meter' : (p.tipe_stok || 'unit'),
          modeStok: t.mode_stok || 'jumlah',
          cableSummary: t.cable_summary,
          sebaranBox: (t.sebaran_box || []).map((sb) => ({
            boxKode: sb.box_kode,
            jumlah: Number(sb.jumlah || 0),
          })),
        });
      }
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
    'Tiket dibatalkan pelanggan — perangkat dikembalikan ke gudang'
  );
  const [simTechnician, setSimTechnician] = useState(user?.name || 'Teknisi Lapangan');
  const [simSelectedItems, setSimSelectedItems] = useState<SimLineItem[]>([]);
  const [snOptionsByTipe, setSnOptionsByTipe] = useState<Record<number, SerialOptionsState>>({});
  const [keepTicketIdForRetry, setKeepTicketIdForRetry] = useState(false);
  const [simSubmitting, setSimSubmitting] = useState(false);
  const [lastSimResponse, setLastSimResponse] = useState<SimResponseState | null>(null);
  const [lastSubmittedSim, setLastSubmittedSim] = useState<{
    mode: 'consume' | 'refund';
    endpoint: string;
    body: Record<string, unknown>;
  } | null>(null);

  const loadSerialOptionsForTipe = useCallback(async (tipeId: number) => {
    setSnOptionsByTipe(prev => {
      if (prev[tipeId]?.loading) return prev;
      return {
        ...prev,
        [tipeId]: { loading: true, items: prev[tipeId]?.items || [] },
      };
    });
    try {
      const res = await stockApi.getItemsByType(tipeId, { excludeRusak: true });
      const activeItems = (res.items || [])
        .filter(item => item.status === 'aktif' && item.kondisi !== 'Rusak')
        .map(item => ({
          id: item.id,
          kode_id: item.kode_id,
          box_kode: item.box_kode,
          kondisi: item.kondisi,
        }));
      setSnOptionsByTipe(prev => ({
        ...prev,
        [tipeId]: { loading: false, items: activeItems },
      }));
    } catch (err: unknown) {
      setSnOptionsByTipe(prev => ({
        ...prev,
        [tipeId]: {
          loading: false,
          error: getErrorMessage(err, 'Gagal memuat SN aktif.'),
          items: [],
        },
      }));
    }
  }, []);

  useEffect(() => {
    if (simSelectedItems.length === 0 && variantOptions.length > 0) {
      const firstAvail = variantOptions.find(v => v.avail > 0) || variantOptions[0];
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
  }, [variantOptions, simSelectedItems.length]);

  useEffect(() => {
    for (const item of simSelectedItems) {
      if (item.useCustomSku) continue;
      const variant = variantOptions.find(v => v.sku === item.sku);
      if (!variant || variant.modeStok !== 'per_id') continue;
      if (!snOptionsByTipe[variant.tipeId]) {
        void loadSerialOptionsForTipe(variant.tipeId);
      }
    }
  }, [simSelectedItems, variantOptions, snOptionsByTipe, loadSerialOptionsForTipe]);

  // Auto-select first active SN on consume when SN options load for a serial variant
  useEffect(() => {
    if (simMode !== 'consume') return;
    setSimSelectedItems(prev => {
      let changed = false;
      const next = prev.map(row => {
        if (row.useCustomSku) return row;
        const variant = variantOptions.find(v => v.sku === row.sku);
        if (!variant || variant.modeStok !== 'per_id') return row;
        const snState = snOptionsByTipe[variant.tipeId];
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
  }, [simMode, variantOptions, snOptionsByTipe]);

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

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageKeys || !newKeyName.trim()) return;
    const allowedActions: string[] = [];
    if (newKeyPermConsume) allowedActions.push('tickets.consume');
    if (newKeyPermRefund) allowedActions.push('tickets.refund');
    if (newKeyPermRead) allowedActions.push('inventory.read');
    if (allowedActions.length === 0) {
      showToast('Pilih minimal 1 izin akses untuk API Key baru.', 'warning');
      return;
    }

    if (newKeyExpiryPreset === 'custom' && !newKeyCustomExpiryDate.trim()) {
      showToast('Pilih tanggal kedaluwarsa kustom terlebih dahulu.', 'warning');
      return;
    }

    const parsedRate = Math.floor(Number(newKeyRateLimit));
    if (!Number.isFinite(parsedRate) || parsedRate < 1 || parsedRate > 5000) {
      showToast('Batas rate limit wajib bernilai antara 1 hingga 5000 permintaan/menit.', 'warning');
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
      showToast(getErrorMessage(err, 'Gagal membuat API Key server.'), 'error');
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
      showToast(getErrorMessage(err, 'Gagal mengubah status API Key.'), 'error');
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
      showToast('Batas rate limit wajib bernilai antara 1 hingga 5000 permintaan/menit.', 'warning');
      return;
    }
    if (editExpiryPreset === 'custom' && !editCustomDate.trim()) {
      showToast('Pilih tanggal kedaluwarsa kustom terlebih dahulu.', 'warning');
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
      showToast(getErrorMessage(err, 'Gagal memperbarui pengaturan API Key.'), 'error');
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
      showToast(getErrorMessage(err, 'Gagal menghapus API Key.'), 'error');
    } finally {
      setDeletingKeyId(null);
    }
  };

  const handleAddItemToSim = () => {
    const unused = variantOptions.find(v => !simSelectedItems.some(s => s.sku === v.sku)) || variantOptions[0];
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
      const activeVariant = variantOptions.find(v => v.sku === current.sku);
      const isCable = activeVariant?.modeStok === 'roll_meter';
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
        const nextVariant = variantOptions.find(v => v.sku === String(val));
        updated.serialCode = '';
        if (nextVariant && nextVariant.modeStok === 'per_id') {
          updated.quantity = 1;
        } else if (nextVariant && nextVariant.modeStok === 'roll_meter' && updated.quantity < 0.01) {
          updated.quantity = 10;
        }
      }
      if (field === 'boxKode') {
        const currentVariant = variantOptions.find(v => v.sku === updated.sku);
        const snItems = currentVariant ? snOptionsByTipe[currentVariant.tipeId]?.items || [] : [];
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
        const currentVariant = variantOptions.find(v => v.sku === updated.sku);
        if (currentVariant && currentVariant.modeStok === 'per_id') {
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

      setSnOptionsByTipe({});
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

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (simSelectedItems.length === 0) {
      showToast('Pilih minimal 1 varian data barang yang digunakan untuk tiket ini.', 'warning');
      return;
    }

    const mappedItems = simSelectedItems.map((it) => {
      const variant = variantOptions.find(v => v.sku === it.sku);
      const isSerialVariant = variant ? variant.modeStok === 'per_id' : false;
      const isCableVariant = variant ? variant.modeStok === 'roll_meter' : false;
      const resolvedSku = it.useCustomSku
        ? it.customSku.trim()
        : (simMode === 'consume' && isSerialVariant && it.serialCode.trim()
            ? it.serialCode.trim()
            : it.sku.trim());
      const resolvedQty = !it.useCustomSku && isSerialVariant
        ? 1
        : isCableVariant
          ? Math.max(0.01, Math.round((Number(it.quantity) || 0.01) * 100) / 100)
          : it.quantity;
      const base: Record<string, unknown> = {
        sku: resolvedSku,
        quantity: resolvedQty,
      };
      if (it.boxKode.trim() && !(simMode === 'consume' && isCableVariant && !it.useCustomSku)) {
        base.boxKode = it.boxKode.trim();
      }
      if (simMode === 'refund') base.condition = it.condition;
      return base;
    });

    if (mappedItems.some((m) => !m.sku)) {
      showToast('Pastikan setiap baris barang memiliki SKU atau kode Serial Number.', 'warning');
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
      return `# 1. Cek Sisa Stok + Pencarian Multi-Token (?search=modem/zte atau ?q=) + Daftar SN & Roll Kabel
curl -X GET "${baseUrl}/api/tickets/stock?search=modem/zte&limit=100&offset=0&includeSn=true" \\
  -H "X-API-Key: ${sampleActiveKey}"

# 2. Potong Stok Otomatis (varian 'serial' wajib SN & qty=1; 'roll_meter' dukung panjang meter desimal FIFO)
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

# 4. Endpoint Khusus Kabel: Daftar Jenis Kabel + Pemakaian (Idempoten / Upsert) + Pembatalan
curl -X GET "${baseUrl}/api/integrasi/ticket/jenis-kabel" \\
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

// 1. Cek stok varian (serial, quantity, & roll_meter lengkap dengan cableSummary)
const stockRes = await fetch(\`\${BASE_URL}/api/tickets/stock?search=modem/zte&includeSn=true&limit=100\`, {
  headers: { 'X-API-Key': API_KEY }
});
const stockData = await stockRes.json(); // { ok: true, items: [...] }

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

# 1. Cek sisa stok & daftar jenis kabel
stock = requests.get(f"{BASE_URL}/api/tickets/stock", headers=HEADERS, params={"search": "modem/zte", "includeSn": "true"})
cables = requests.get(f"{BASE_URL}/api/integrasi/ticket/jenis-kabel", headers=HEADERS)
print(stock.json(), cables.json())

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

// Catat / perbarui pemakaian kabel khusus tiket (meter berbeda untuk ticket_id + jenis_kabel yang sama otomatis rollback + potong ulang)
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
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium flex-wrap">
              <span>Integrasi Eksternal</span>
              <span aria-hidden="true">·</span>
              <span>REST API &amp; Webhook Gateway</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">Idempotent &amp; Rate-Limited</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">v{APP_VERSION}</span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
              Koneksi Sistem Tiket Eksternal &amp; API Gateway
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-3xl">
              Sambungkan aplikasi ke helpdesk atau web eksternal untuk membaca stok beserta Serial Number opsional, memotong stok per Storage Box secara idempoten, serta mengembalikan stok saat tiket dibatalkan.
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-lg text-xs font-medium self-start md:self-auto shrink-0 flex-wrap">
            {([
              { id: 'simulator', label: 'Simulasi Langsung' },
              { id: 'keys', label: `API Keys (${apiKeys.length})` },
              { id: 'docs', label: 'Dokumentasi API' },
              { id: 'logs', label: `Log Aktivitas (${logsTotal})` },
            ] as const).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setIntegrationTab(tab.id)}
                className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                  integrationTab === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TAB 1: SIMULATOR */}
      {integrationTab === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {simMode === 'consume'
                    ? 'Simulasi Auto-Deduct Tiket Lapangan'
                    : 'Simulasi Pengembalian / Refund Stok Tiket'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {simMode === 'consume'
                    ? 'Memanggil engine pemotongan stok server (POST /api/tickets/simulate) dengan idempotensi ticketId.'
                    : 'Memanggil engine pengembalian stok server (POST /api/tickets/simulate-refund) ke ledger MASUK.'}
                </p>
              </div>

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-lg text-xs shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setSimMode('consume')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    simMode === 'consume'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-2xs font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Potong Stok
                </button>
                <button
                  type="button"
                  onClick={() => setSimMode('refund')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    simMode === 'refund'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-2xs font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Kembalikan Stok
                </button>
              </div>
            </div>

            <form onSubmit={handleRunSimulation} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sistem Tiket Sumber
                  </label>
                  <select
                    value={selectedSystem}
                    onChange={e => setSelectedSystem(e.target.value)}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="Jira Service Management">Jira Service Management</option>
                    <option value="Zendesk IT Support">Zendesk Helpdesk</option>
                    <option value="GLPI Helpdesk On-Prem">GLPI IT Asset Management</option>
                    <option value="ServiceNow Incident API">ServiceNow Incident</option>
                    <option value="Portal Web Internal">Portal Web Internal</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <label className="font-medium text-slate-700 dark:text-slate-300">
                      Nomor Tiket Insiden
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={keepTicketIdForRetry}
                        onChange={e => setKeepTicketIdForRetry(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>Pertahankan ID</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={simTicketId}
                    onChange={e => setSimTicketId(e.target.value)}
                    required
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {simMode === 'consume'
                    ? 'Deskripsi / Judul Tiket'
                    : 'Alasan Pengembalian / Pembatalan Tiket'}
                </label>
                <input
                  type="text"
                  value={simMode === 'consume' ? simTicketTitle : simRefundReason}
                  onChange={e =>
                    simMode === 'consume'
                      ? setSimTicketTitle(e.target.value)
                      : setSimRefundReason(e.target.value)
                  }
                  required
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Teknisi yang Mengerjakan
                </label>
                <input
                  type="text"
                  value={simTechnician}
                  onChange={e => setSimTechnician(e.target.value)}
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-800 dark:text-slate-200">
                    {simMode === 'consume'
                      ? 'Varian Data Barang & Box Asal Opsional'
                      : 'Data Barang Dikembalikan, Box Tujuan & Kondisi'}
                  </label>
                  <button
                    type="button"
                    onClick={handleAddItemToSim}
                    className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 py-1 rounded whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Tambah Barang</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto p-1.5 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
                  {variantOptions.length === 0 ? (
                    <div className="p-3 text-center text-slate-400">Belum ada varian di katalog.</div>
                  ) : (
                    simSelectedItems.map((selected, idx) => {
                      const currentObj = variantOptions.find(v => v.sku === selected.sku);
                      const isSerialVariant = currentObj ? currentObj.modeStok === 'per_id' : false;
                      const isCableVariant = currentObj ? currentObj.modeStok === 'roll_meter' : false;
                      const snState = currentObj ? snOptionsByTipe[currentObj.tipeId] : undefined;
                      const activeSerials = (snState?.items || []).filter(
                        sn => !selected.boxKode || sn.box_kode === selected.boxKode
                      );
                      const isQtyLocked = !selected.useCustomSku && isSerialVariant;
                      const variantBoxCodes = new Set(
                        (currentObj?.sebaranBox || []).map(sb => sb.boxKode)
                      );
                      return (
                        <div
                          key={idx}
                          className="bg-white dark:bg-slate-900 p-2.5 rounded-md border border-slate-200 dark:border-slate-800 shadow-2xs space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            {selected.useCustomSku ? (
                              <input
                                type="text"
                                value={selected.customSku}
                                onChange={e => handleUpdateSimItem(idx, 'customSku', e.target.value)}
                                placeholder="Ketik Serial Number (kode_id) atau SKU..."
                                className="flex-1 min-w-0 py-1 px-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                              />
                            ) : (
                              <select
                                value={selected.sku}
                                onChange={e => handleUpdateSimItem(idx, 'sku', e.target.value)}
                                className="flex-1 min-w-0 py-1 px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                              >
                                {variantOptions.map(v => (
                                  <option key={v.tipeId} value={v.sku}>
                                    [{v.sku}] {v.name} ({v.modeStok === 'roll_meter' ? 'Roll Meter' : v.modeStok === 'jumlah' ? 'Qty' : 'Serial'} · Tersedia: {v.avail} {v.modeStok === 'roll_meter' ? 'meter' : v.unit})
                                  </option>
                                ))}
                              </select>
                            )}

                            <input
                              type="number"
                              min={isCableVariant ? 0.01 : 1}
                              step={isCableVariant ? '0.01' : 1}
                              max={isQtyLocked ? 1 : undefined}
                              readOnly={isQtyLocked}
                              title={isQtyLocked ? 'Unit ber-Serial Number wajib quantity = 1' : undefined}
                              value={isQtyLocked ? 1 : selected.quantity}
                              onChange={e =>
                                handleUpdateSimItem(
                                  idx,
                                  'quantity',
                                  isCableVariant
                                    ? (parseFloat(e.target.value) || 0.01)
                                    : (parseInt(e.target.value, 10) || 1)
                                )
                              }
                              className={`w-16 py-1 px-2 text-xs font-mono tabular-nums font-bold border border-slate-200 dark:border-slate-700 rounded ${
                                isQtyLocked
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                                  : 'bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                              }`}
                            />

                            <span className="text-[11px] text-slate-400 dark:text-slate-500 w-10 text-left shrink-0">
                              {isCableVariant ? 'meter' : (currentObj?.unit || 'unit')}
                            </span>

                            {simSelectedItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveItemFromSim(idx)}
                                aria-label="Hapus baris simulasi"
                                className="p-1 text-slate-400 hover:text-rose-600 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {!selected.useCustomSku && isCableVariant && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded border border-slate-200/70 dark:border-slate-800">
                              {simMode === 'consume'
                                ? `Mode Roll Meter (FIFO): pemotongan otomatis dimulai dari roll terbuka terkecil lalu roll utuh terlama.${currentObj?.cableSummary ? ` (${currentObj.cableSummary.roll_utuh} utuh · ${currentObj.cableSummary.roll_terbuka} terbuka · ${currentObj.cableSummary.total_meter} m)` : ''}`
                                : 'Mode Refund Roll Meter: meter otomatis dikembalikan ke roll asal dari transaksi tiket terkait (HABIS → TERBUKA → UTUH).'}
                            </div>
                          )}

                          {!selected.useCustomSku && isSerialVariant && simMode === 'consume' && (
                            <div className="flex items-center gap-2">
                              <select
                                value={selected.serialCode}
                                onChange={e => handleUpdateSimItem(idx, 'serialCode', e.target.value)}
                                className="flex-1 min-w-0 py-1 px-2 text-[11px] font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                              >
                                <option value="">
                                  {snState?.loading
                                    ? 'Memuat daftar Serial Number aktif...'
                                    : activeSerials.length > 0
                                      ? `Pilih SN fisik (${activeSerials.length} aktif) atau uji SERIAL_REQUIRED`
                                      : 'Tidak ada SN aktif tersedia (kirim SKU varian untuk uji error)'}
                                </option>
                                {activeSerials.map(sn => (
                                  <option key={sn.id} value={sn.kode_id}>
                                    {sn.kode_id} · Box {sn.box_kode || '-'} ({sn.kondisi || 'Baik'})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {!selected.useCustomSku && isSerialVariant && simMode === 'refund' && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Mode Refund: SKU varian otomatis memulihkan SN dari riwayat <code className="font-mono">ticket_consumptions</code>, atau pilih <span className="font-medium">Input SN manual</span> untuk mengisi SN spesifik.
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            {!(simMode === 'consume' && isCableVariant && !selected.useCustomSku) && (
                              <select
                                value={selected.boxKode}
                                onChange={e => handleUpdateSimItem(idx, 'boxKode', e.target.value)}
                                className="flex-1 min-w-[170px] py-1 px-2 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200"
                              >
                                <option value="">
                                  {simMode === 'consume'
                                    ? 'Box Asal: Otomatis (Box Tersedia)'
                                    : 'Box Tujuan: Otomatis (Box Asal/Default)'}
                                </option>
                                {currentObj?.sebaranBox.map(sb => (
                                  <option key={sb.boxKode} value={sb.boxKode}>
                                    {sb.boxKode} (Stok varian: {sb.jumlah})
                                  </option>
                                ))}
                                {activeBoxOptions
                                  .filter(b => !variantBoxCodes.has(b.kode))
                                  .map(b => (
                                    <option key={b.id} value={b.kode}>
                                      {b.kode}
                                      {b.keterangan ? ` · ${b.keterangan}` : ''}
                                    </option>
                                  ))}
                              </select>
                            )}

                            {simMode === 'refund' && (
                              <select
                                value={selected.condition}
                                onChange={e =>
                                  handleUpdateSimItem(idx, 'condition', e.target.value as ItemCondition)
                                }
                                className="py-1 px-2 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200"
                              >
                                <option value="Baru">Kondisi: Baru</option>
                                <option value="Baik">Kondisi: Baik</option>
                                <option value="Perlu Perbaikan">Kondisi: Perlu Perbaikan</option>
                                <option value="Rusak">Kondisi: Rusak</option>
                              </select>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateSimItem(idx, 'useCustomSku', !selected.useCustomSku)
                              }
                              className="text-[11px] text-slate-600 dark:text-slate-300 hover:underline px-1.5 py-0.5 whitespace-nowrap"
                            >
                              {selected.useCustomSku ? 'Pilih dari daftar' : 'Input SN/SKU manual'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={variantOptions.length === 0 || simSubmitting}
                className={`w-full py-2.5 px-4 text-xs font-semibold text-white rounded-lg transition-colors flex items-center justify-center gap-2 shadow-xs whitespace-nowrap disabled:bg-slate-400 dark:disabled:bg-slate-700 ${
                  simMode === 'consume'
                    ? 'bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500'
                    : 'bg-amber-700 hover:bg-amber-800 dark:bg-amber-600 dark:hover:bg-amber-500'
                }`}
              >
                {simMode === 'consume' ? <Send className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                <span>
                  {simSubmitting
                    ? 'Memproses Simulasi...'
                    : simMode === 'consume'
                      ? 'Kirim Sinyal Tiket & Potong Stok'
                      : 'Kirim Simulasi Pengembalian Stok Tiket'}
                </span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-slate-950 text-slate-100 rounded-xl p-5 shadow-xs border border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-emerald-400" />
                  <span className="font-mono text-xs font-semibold text-slate-200">
                    Live Response Inspector
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  {lastSimResponse?.payload?.duplicate === true && (
                    <span className="font-mono text-[10px] font-semibold text-amber-300 border border-amber-700/70 bg-amber-950/60 px-2 py-0.5 rounded whitespace-nowrap">
                      DUPLICATE · IDEMPOTENT
                    </span>
                  )}
                  {lastSimResponse?.status === 'FAILED' &&
                    typeof lastSimResponse.payload?.code === 'string' && (
                      <span className="font-mono text-[10px] font-semibold text-rose-300 border border-rose-800/80 bg-rose-950/60 px-2 py-0.5 rounded whitespace-nowrap">
                        {lastSimResponse.payload.code}
                      </span>
                    )}
                  {lastSimResponse && (
                    <span
                      className={`font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded whitespace-nowrap ${
                        lastSimResponse.status === 'SUCCESS'
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                          : 'bg-rose-950 text-rose-400 border border-rose-800'
                      }`}
                    >
                      HTTP {lastSimResponse.code}
                    </span>
                  )}
                </div>
              </div>

              {lastSimResponse ? (
                <div className="space-y-3">
                  <div
                    className={`p-3 rounded-lg text-xs leading-relaxed ${
                      lastSimResponse.status === 'SUCCESS'
                        ? 'bg-emerald-900/30 border border-emerald-800/60 text-emerald-300'
                        : 'bg-rose-900/30 border border-rose-800/60 text-rose-300'
                    }`}
                  >
                    {lastSimResponse.message}
                  </div>
                  <pre className="p-3 bg-slate-900 rounded-lg text-[11px] font-mono text-emerald-400 overflow-x-auto max-h-64 leading-tight border border-slate-800">
                    {JSON.stringify(lastSimResponse.payload, null, 2)}
                  </pre>

                  {lastSimResponse.status === 'SUCCESS' && lastSubmittedSim && (
                    <button
                      type="button"
                      disabled={simSubmitting}
                      onClick={handleTestIdempotentReplay}
                      className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${simSubmitting ? 'animate-spin' : ''}`} />
                      <span>Kirim Ulang Ticket ID Sama (Uji Retry Idempoten)</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center text-slate-400 text-xs space-y-2">
                  <Server className="w-8 h-8 mx-auto text-slate-600 mb-2" />
                  <p className="font-medium">Menunggu Permintaan Tiket</p>
                  <p className="text-[11px] text-slate-500">
                    Kirim simulasi potong stok atau refund untuk melihat respons JSON aktual dari server.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: API KEYS */}
      {integrationTab === 'keys' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Manajemen Kunci Akses (API Keys)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Token SHA-256 dengan kontrol izin endpoint, masa berlaku opsional, dan pembatasan laju permintaan per menit.
              </p>
            </div>
            {canManageKeys && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={fetchApiKeys}
                  disabled={keysLoading}
                  className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${keysLoading ? 'animate-spin' : ''}`} />
                  <span>Muat Ulang</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddingKey(true)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Buat API Key Baru</span>
                </button>
              </div>
            )}
          </div>

          {newlyCreatedKey && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
                  <KeyRound className="w-4 h-4 shrink-0" />
                  <span>API Key Baru Berhasil Dibuat — Simpan Token Ini Sekarang</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNewlyCreatedKey(null)}
                  className="text-emerald-700 dark:text-emerald-300 hover:underline font-medium whitespace-nowrap"
                >
                  Tutup
                </button>
              </div>
              <p className="text-emerald-800 dark:text-emerald-300">
                Demi keamanan, server hanya menyimpan hash SHA-256 dan tidak dapat menampilkan kembali token asli setelah jendela ini ditutup.
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-800 font-mono text-xs text-slate-900 dark:text-emerald-300 break-all">
                  {newlyCreatedKey}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyKey(newlyCreatedKey, 'new-created')}
                  className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  {copiedKeyId === 'new-created' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Token</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {isAddingKey && (
            <form
              onSubmit={handleCreateApiKey}
              className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Aplikasi / Kunci
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Zendesk Production Webhook"
                    value={newKeyName}
                    onChange={e => setNewKeyName(e.target.value)}
                    className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Sistem
                  </label>
                  <select
                    value={newKeySystem}
                    onChange={e => setNewKeySystem(e.target.value)}
                    className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="Jira Service Management">Jira Service Management</option>
                    <option value="Zendesk IT Helpdesk">Zendesk IT Helpdesk</option>
                    <option value="GLPI IT Support">GLPI IT Support</option>
                    <option value="ServiceNow">ServiceNow</option>
                    <option value="Custom Script / Web">Custom Script / Web</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Masa Berlaku Token
                  </label>
                  <select
                    value={newKeyExpiryPreset}
                    onChange={e => setNewKeyExpiryPreset(e.target.value as ExpiryPreset)}
                    className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="never">Tanpa Batas Waktu</option>
                    <option value="30d">30 Hari dari Sekarang</option>
                    <option value="90d">90 Hari dari Sekarang</option>
                    <option value="180d">180 Hari dari Sekarang</option>
                    <option value="365d">365 Hari (1 Tahun)</option>
                    <option value="custom">Pilih Tanggal Kustom</option>
                  </select>
                </div>

                {newKeyExpiryPreset === 'custom' && (
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Tanggal Kedaluwarsa (WIB)
                    </label>
                    <input
                      type="date"
                      required
                      value={newKeyCustomExpiryDate}
                      onChange={e => setNewKeyCustomExpiryDate(e.target.value)}
                      className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Rate Limit (Req / Menit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={newKeyRateLimit}
                    onChange={e => setNewKeyRateLimit(Math.max(1, parseInt(e.target.value, 10) || 60))}
                    className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <div className="font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Izin Endpoint API Key
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={newKeyPermConsume}
                      onChange={e => setNewKeyPermConsume(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span>
                      <code className="font-mono font-semibold">tickets.consume</code> · Potong Stok (POST /consume)
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={newKeyPermRefund}
                      onChange={e => setNewKeyPermRefund(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span>
                      <code className="font-mono font-semibold">tickets.refund</code> · Pengembalian Stok (POST /refund)
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={newKeyPermRead}
                      onChange={e => setNewKeyPermRead(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span>
                      <code className="font-mono font-semibold">inventory.read</code> · Cek Stok Katalog (GET /stock)
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingKey(false)}
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingKey}
                  className="px-4 py-1.5 text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-md font-semibold whitespace-nowrap"
                >
                  {creatingKey ? 'Membuat...' : 'Buat Kunci Sekarang'}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                <tr>
                  <th className="py-3 px-4">Nama Token &amp; Sistem</th>
                  <th className="py-3 px-4">Token &amp; Hak Akses</th>
                  <th className="py-3 px-4">Batas &amp; Kedaluwarsa</th>
                  <th className="py-3 px-4">Terakhir Digunakan (WIB)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {apiKeys.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Belum ada API Key aktif di server.
                    </td>
                  </tr>
                ) : (
                  apiKeys.map(key => {
                    const isConfirming = confirmDeleteKeyId === key.id;
                    const isEditing = editingKeyId === key.id;
                    const expired = isKeyExpired(key.expiresAt);
                    return (
                      <React.Fragment key={key.id}>
                        <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{key.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{key.system}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-mono text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-950 px-2 py-0.5 rounded text-[11px] inline-block">
                              {key.key.slice(0, 14)}••••••••
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                              {key.allowedActions.join(' · ')}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[11px] whitespace-nowrap">
                            <div className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                              {key.rateLimitPerMin} req/mnt
                            </div>
                            <div
                              className={`font-mono tabular-nums mt-0.5 ${
                                expired
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {key.expiresAt
                                ? `${expired ? 'Kedaluwarsa' : 'Berlaku s/d'}: ${formatWibDate(key.expiresAt)}`
                                : 'Tanpa Kedaluwarsa'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono tabular-nums text-[11px] whitespace-nowrap">
                            {key.lastUsedAt ? formatWibDateTime(key.lastUsedAt) : 'Belum dipakai'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              disabled={!canManageKeys || togglingKeyId === key.id}
                              onClick={() => toggleApiKey(key)}
                              className={`text-[11px] font-semibold px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                                expired
                                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                  : key.isActive
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                    : 'bg-slate-100 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-slate-200'
                              }`}
                            >
                              {togglingKeyId === key.id
                                ? 'Menyimpan...'
                                : expired
                                  ? 'KEDALUWARSA'
                                  : key.isActive
                                    ? 'AKTIF'
                                    : 'NONAKTIF'}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {isConfirming ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={deletingKeyId === key.id}
                                  onClick={() => confirmDeleteApiKey(key)}
                                  className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold whitespace-nowrap"
                                >
                                  {deletingKeyId === key.id ? 'Menghapus...' : 'Konfirmasi Hapus'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKeyId(null)}
                                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] whitespace-nowrap"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={!canManageKeys}
                                  onClick={() => openEditKeyConfig(key)}
                                  title="Atur masa berlaku & rate limit"
                                  className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={!canManageKeys}
                                  onClick={() => setConfirmDeleteKeyId(key.id)}
                                  title="Hapus permanen API Key"
                                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>

                        {isEditing && (
                          <tr className="bg-slate-50/80 dark:bg-slate-950/70">
                            <td colSpan={6} className="px-4 py-3">
                              <div className="flex flex-wrap items-end gap-3 text-xs">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                                    Rate Limit (Req/Mnt)
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={5000}
                                    value={editRateLimit}
                                    onChange={e =>
                                      setEditRateLimit(Math.max(1, parseInt(e.target.value, 10) || 60))
                                    }
                                    className="w-32 py-1.5 px-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md font-mono tabular-nums text-slate-900 dark:text-slate-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                                    Perbarui Kedaluwarsa
                                  </label>
                                  <select
                                    value={editExpiryPreset}
                                    onChange={e => setEditExpiryPreset(e.target.value as ExpiryPreset)}
                                    className="py-1.5 px-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                                  >
                                    <option value="never">Tanpa Batas Waktu</option>
                                    <option value="30d">+30 Hari</option>
                                    <option value="90d">+90 Hari</option>
                                    <option value="180d">+180 Hari</option>
                                    <option value="365d">+365 Hari</option>
                                    <option value="custom">Tanggal Kustom</option>
                                  </select>
                                </div>
                                {editExpiryPreset === 'custom' && (
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                                      Tanggal Baru (WIB)
                                    </label>
                                    <input
                                      type="date"
                                      value={editCustomDate}
                                      onChange={e => setEditCustomDate(e.target.value)}
                                      className="py-1.5 px-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md font-mono tabular-nums text-slate-900 dark:text-slate-100"
                                    />
                                  </div>
                                )}
                                <div className="flex items-center gap-2 ml-auto">
                                  <button
                                    type="button"
                                    onClick={() => setEditingKeyId(null)}
                                    className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 whitespace-nowrap"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingKeyEdit}
                                    onClick={() => handleSaveKeyConfig(key)}
                                    className="px-3.5 py-1.5 rounded-md bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white font-semibold whitespace-nowrap disabled:opacity-50"
                                  >
                                    {savingKeyEdit ? 'Menyimpan...' : 'Simpan Pengaturan'}
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: DOCS */}
      {integrationTab === 'docs' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-6 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Dokumentasi REST API &amp; Integrasi Web Eksternal
              </h2>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                Panduan lengkap di <code className="font-mono text-slate-700 dark:text-slate-200">docs/INTEGRASI_TIKET.md</code> · Base URL: <code className="font-mono text-emerald-700 dark:text-emerald-400">{baseUrl}</code>
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Header: X-API-Key / Bearer · Rate Limited</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 font-mono font-bold text-white bg-emerald-600 rounded text-[11px]">
                  GET
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                  /api/tickets/stock
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Membaca daftar SKU varian (<code className="font-mono">available</code>, <code className="font-mono">tracking</code>, <code className="font-mono">boxes</code>, &amp; <code className="font-mono">cableSummary</code>) dengan pencarian multi-token (<code className="font-mono">?search=modem/zte</code>) dan SN aktif. Izin wajib: <code className="font-mono font-semibold">inventory.read</code>.
              </p>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
                <div>tracking: serial | quantity | roll_meter</div>
                <div>?includeSn=true&amp;snLimit=100 · ekspos SN aktif</div>
                <div>?limit=100&amp;offset=0 · respons ok: true</div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 font-mono font-bold text-white bg-blue-600 rounded text-[11px]">
                  POST
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                  /api/tickets/consume
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Potong stok atomik &amp; idempoten untuk item <code className="font-mono">serial</code> (wajib SN, qty=1), <code className="font-mono">quantity</code>, maupun kabel <code className="font-mono">roll_meter</code> (FIFO meter desimal). Izin wajib: <code className="font-mono font-semibold">tickets.consume</code>.
              </p>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
                <div>roll_meter → potong FIFO roll terbuka lalu utuh</div>
                <div>Stok kabel kurang → tercatat aktif + flag stokMinus</div>
                <div>Retry ticketId sama → 200 ok: true, duplicate: true</div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 font-mono font-bold text-white bg-amber-600 rounded text-[11px]">
                  POST
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                  /api/tickets/refund
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Mengembalikan stok dari tiket yang dibatalkan ke box/roll asal secara atomik &amp; idempoten. Untuk <code className="font-mono">roll_meter</code>, meter otomatis kembali ke roll asal (<code className="font-mono">HABIS → TERBUKA → UTUH</code>). Izin wajib: <code className="font-mono font-semibold">tickets.refund</code>.
              </p>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
                <div>Kabel: pulihkan ke cable_usage_entries roll asal</div>
                <div>Condition: Baru | Baik | Perlu Perbaikan | Rusak</div>
                <div>Ledger: EXTERNAL_TICKET_REFUND (MASUK)</div>
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              Endpoint Khusus Pemakaian Kabel Roll &amp; Meter (<code className="font-mono">/api/integrasi/ticket/*</code>)
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Selain rute umum <code className="font-mono">/api/tickets/*</code>, aplikasi tiket kabel dapat langsung memakai rute khusus berikut menggunakan API Key yang sama:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
              <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  GET /api/integrasi/ticket/jenis-kabel
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Daftar jenis kabel aktif (<code className="font-mono">total_meter</code>, <code className="font-mono">roll_utuh</code>, <code className="font-mono">roll_terbuka</code>, <code className="font-mono">open_rolls</code>). Scope: <code className="font-mono">inventory.read</code>.
                </div>
              </div>
              <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-mono font-bold text-blue-700 dark:text-blue-400">
                  POST /api/integrasi/ticket/pemakaian-kabel
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Body <code className="font-mono">{'{ ticket_id, jenis_kabel, meter, user }'}</code>. Meter sama → <code className="font-mono">200 idempotent</code>; meter berbeda → rollback &amp; potong ulang (<code className="font-mono">updated: true</code>).
                </div>
              </div>
              <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-mono font-bold text-rose-700 dark:text-rose-400">
                  DELETE /api/integrasi/ticket/pemakaian-kabel/:ticket_id
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Membatalkan pemakaian kabel tiket terkait &amp; mengembalikan meter ke roll asal tanpa menghapus histori ledger (<code className="font-mono">tx_status = DIBATALKAN</code>).
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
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
                    className={`px-2.5 py-1 rounded text-[11px] font-mono whitespace-nowrap ${
                      activeCodeLang === lang.id
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white font-bold'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCopyDocsSnippet}
                className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                {copiedSnippet ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSnippet ? 'Tersalin' : 'Salin Contoh Kode'}</span>
              </button>
            </div>

            <pre className="p-3.5 bg-slate-950 text-slate-100 rounded-lg font-mono text-[11px] overflow-x-auto leading-relaxed border border-slate-800">
              {docsCodeSnippet}
            </pre>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-2.5 px-3">Kode HTTP &amp; Error</th>
                  <th className="py-2.5 px-3">Arti</th>
                  <th className="py-2.5 px-3">Penanganan di Aplikasi Eksternal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                <tr>
                  <td className="py-2 px-3 font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                    200 OK
                  </td>
                  <td className="py-2 px-3">Berhasil (<code className="font-mono">ok: true</code>) atau replay idempoten aman</td>
                  <td className="py-2 px-3">
                    Simpan <code className="font-mono">activityIds</code>; periksa <code className="font-mono">duplicate: true</code> pada retry jaringan.
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                    400 Bad Request
                  </td>
                  <td className="py-2 px-3">
                    <code className="font-mono">VALIDATION_ERROR</code>, <code className="font-mono">SERIAL_REQUIRED</code>, <code className="font-mono">SERIAL_QUANTITY_INVALID</code>, <code className="font-mono">INVALID_BOX</code>
                  </td>
                  <td className="py-2 px-3">Varian <code className="font-mono">tracking: &quot;serial&quot;</code> wajib kirim kode SN fisik &amp; <code className="font-mono">quantity: 1</code>.</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                    401 / 403
                  </td>
                  <td className="py-2 px-3">
                    <code className="font-mono">UNAUTHORIZED</code> / <code className="font-mono">FORBIDDEN</code> (API Key tidak valid, kedaluwarsa, atau izin kurang)
                  </td>
                  <td className="py-2 px-3">
                    Periksa status, kedaluwarsa, serta scope <code className="font-mono">inventory.read</code>, <code className="font-mono">tickets.consume</code>, <code className="font-mono">tickets.refund</code>.
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                    404 Not Found
                  </td>
                  <td className="py-2 px-3"><code className="font-mono">SKU_NOT_FOUND</code> (SKU atau Serial Number tidak terdaftar/nonaktif)</td>
                  <td className="py-2 px-3">Sinkronkan ulang daftar SKU dari <code className="font-mono">GET /api/tickets/stock</code>.</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                    409 Conflict
                  </td>
                  <td className="py-2 px-3"><code className="font-mono">OUT_OF_STOCK</code> (stok tersedia kurang atau SN sudah keluar/dipesan/rusak)</td>
                  <td className="py-2 px-3">Pilih SN aktif lain atau box lain sebelum mengirim ulang tiket.</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                    429 Too Many Requests
                  </td>
                  <td className="py-2 px-3"><code className="font-mono">RATE_LIMITED</code> (<code className="font-mono">retryable: true</code>)</td>
                  <td className="py-2 px-3">
                    Tunggu sesuai header <code className="font-mono">Retry-After</code> atau field <code className="font-mono">retryAfterSeconds</code>.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: LOG AKTIVITAS INTEGRASI PERSISTEN */}
      {integrationTab === 'logs' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Log Aktivitas Integrasi Tiket
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Rekam jejak persisten Webhook (potong, refund, retry idempoten, cek stok, rate limit 429), simulasi UI, dan manajemen API Key (hingga 1.000 baris terbaru).
                </p>
              </div>
              <button
                type="button"
                onClick={fetchIntegrationLogs}
                disabled={logsLoading}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                <span>Muat Ulang Log</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
              <div className="md:col-span-5 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={e => {
                    setLogSearch(e.target.value);
                    setLogPage(1);
                  }}
                  placeholder="Cari no. tiket, API Key, AKT-..., SKU, box, keterangan..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={logSourceFilter}
                  onChange={e => {
                    setLogSourceFilter(e.target.value as typeof logSourceFilter);
                    setLogPage(1);
                  }}
                  className="w-full py-1.5 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Semua Sumber</option>
                  <option value="WEBHOOK">Webhook Eksternal</option>
                  <option value="SIMULATOR">Simulator UI</option>
                  <option value="ADMIN_UI">Kelola API Key</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={logStatusFilter}
                  onChange={e => {
                    setLogStatusFilter(e.target.value as typeof logStatusFilter);
                    setLogPage(1);
                  }}
                  className="w-full py-1.5 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="all">Semua Status</option>
                  <option value="success">Sukses (2xx)</option>
                  <option value="failed">Gagal (4xx/5xx)</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={logBatchSize}
                  onChange={e => {
                    setLogBatchSize(Number(e.target.value) as CatalogBatchSize);
                    setLogPage(1);
                  }}
                  className="w-full py-1.5 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums text-slate-900 dark:text-slate-100"
                >
                  {CATALOG_BATCH_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>
                      {opt} per halaman
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {logsError && (
            <div className="m-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{logsError}</span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                <tr>
                  <th className="py-3 px-4">Waktu (WIB)</th>
                  <th className="py-3 px-4">Sumber &amp; Event</th>
                  <th className="py-3 px-4">Tiket / Referensi</th>
                  <th className="py-3 px-4">Sistem / API Key</th>
                  <th className="py-3 px-4">Data Barang</th>
                  <th className="py-3 px-4 text-center">Status HTTP</th>
                  <th className="py-3 px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logsLoading && integrationLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Memuat log aktivitas integrasi...
                    </td>
                  </tr>
                ) : pagedLogs.pagedItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Belum ada aktivitas integrasi tiket yang cocok dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  pagedLogs.pagedItems.map(log => {
                    const isSuccess = log.httpStatus < 400;
                    const isRateLimit = log.httpStatus === 429;
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 align-top">
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono tabular-nums text-[11px] whitespace-nowrap">
                          {formatWibDateTime(log.createdAt)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {EVENT_LABELS[log.eventType] || log.eventType}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {SOURCE_LABELS[log.source] || log.source}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {log.ticketId ? (
                            <>
                              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                {log.ticketId}
                              </div>
                              {log.ticketTitle && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[170px]">
                                  {log.ticketTitle}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                          {log.activityId && (
                            <div className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                              {log.activityId}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {log.systemName || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {log.apiKeyName ? `Key: ${log.apiKeyName}` : log.actorName ? `Oleh: ${log.actorName}` : ''}
                            {log.technicianName ? ` · Teknisi: ${log.technicianName}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          {log.items && log.items.length > 0 ? (
                            <div className="space-y-0.5">
                              {log.items.map((ir, i) => (
                                <div key={i} className="text-[11px] text-slate-700 dark:text-slate-300">
                                  <span className="font-mono tabular-nums font-bold">{ir.quantity}x</span>{' '}
                                  <span>{ir.name || ir.sku}</span>
                                  {ir.boxKode && (
                                    <span className="text-slate-500 dark:text-slate-400 font-mono"> [{ir.boxKode}]</span>
                                  )}
                                  {ir.remainingQty !== undefined && (
                                    <span className="text-slate-400 font-mono"> (Sisa: {ir.remainingQty})</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-mono tabular-nums font-bold text-[11px] ${
                              isSuccess
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isRateLimit
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {isSuccess ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                            {log.httpStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 text-[11px] max-w-sm">
                          {log.message}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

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
        </div>
      )}
    </div>
  );
};
