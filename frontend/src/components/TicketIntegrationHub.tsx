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
import { getErrorMessage } from '../utils/errorUtils';
import { formatWibDate, getCurrentWibYear } from '../utils/timezone';
import {
  CATALOG_BATCH_OPTIONS,
  CatalogBatchSize,
  CatalogPaginationFooter,
  paginateBatch,
} from './catalog/CatalogDisplayControls';
import {
  Send,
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
} from 'lucide-react';

interface TicketApiKey {
  id: string;
  name: string;
  system: string;
  key: string;
  allowedActions: string[];
  createdAt: string;
  lastUsedAt?: string;
  isActive: boolean;
}

interface BackendApiKeyRow {
  id: string;
  name: string;
  system_name: string;
  allowed_actions?: string[] | string | null;
  is_active: boolean | number;
  created_at: string;
  last_used_at?: string | null;
}

interface TicketIntegrationLogEntry {
  id: string;
  eventType:
    | 'CONSUME_SUCCESS'
    | 'CONSUME_FAILED'
    | 'STOCK_READ'
    | 'API_KEY_CREATED'
    | 'API_KEY_TOGGLED'
    | 'API_KEY_DELETED'
    | 'AUTH_FAILED';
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
  items: Array<{ sku?: string; name?: string; quantity: number; remainingQty?: number; unit?: string }>;
  message: string;
  createdAt: string;
}

interface SimProcessedItem {
  sku: string;
  name: string;
  deductedQty: number;
  remainingQty: number;
  unit: string;
  status: string;
}

interface SimResponseState {
  status: 'SUCCESS' | 'FAILED';
  code: number;
  message: string;
  payload: Record<string, unknown>;
}

const SOURCE_LABELS: Record<TicketIntegrationLogEntry['source'], string> = {
  WEBHOOK: 'Webhook Eksternal',
  SIMULATOR: 'Simulator UI',
  ADMIN_UI: 'Kelola API Key',
};

const EVENT_LABELS: Record<TicketIntegrationLogEntry['eventType'], string> = {
  CONSUME_SUCCESS: 'Potong Stok Sukses',
  CONSUME_FAILED: 'Potong Stok Gagal',
  STOCK_READ: 'Cek Stok Eksternal',
  API_KEY_CREATED: 'Buat API Key',
  API_KEY_TOGGLED: 'Ubah Status Key',
  API_KEY_DELETED: 'Hapus API Key',
  AUTH_FAILED: 'Otentikasi Ditolak',
};

export const TicketIntegrationHub: React.FC = () => {
  const { user } = useAuth();
  const { products, refreshData } = useInventory();
  const { showToast } = useToast();
  const canManageKeys = isFeatureEnabled(user, 'integration_tickets');
  const currentYear = getCurrentWibYear();

  const [apiKeys, setApiKeys] = useState<TicketApiKey[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [confirmDeleteKeyId, setConfirmDeleteKeyId] = useState<string | null>(null);
  const [togglingKeyId, setTogglingKeyId] = useState<string | null>(null);
  const [deletingKeyId, setDeletingKeyId] = useState<string | null>(null);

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
      const res = await apiFetch<{ success: boolean; keys?: BackendApiKeyRow[] }>('/api/tickets/keys');
      if (res.success && Array.isArray(res.keys)) {
        const mapped: TicketApiKey[] = res.keys.map((k) => ({
          id: k.id,
          name: k.name,
          system: k.system_name,
          key: 'fops_••••••••••••••••••••••••',
          allowedActions: Array.isArray(k.allowed_actions)
            ? k.allowed_actions
            : ['tickets.consume', 'inventory.read'],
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
      qs.set('limit', '500');
      qs.set('offset', '0');

      const res = await apiFetch<{
        success: boolean;
        total?: number;
        logs?: TicketIntegrationLogEntry[];
      }>(`/api/tickets/logs?${qs.toString()}`);

      if (res.success && Array.isArray(res.logs)) {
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

  // Flatten canonical variants available for ticket consumption simulation
  const variantOptions = useMemo(() => {
    const list: Array<{
      sku: string;
      tipeId: number;
      boxId?: string;
      name: string;
      avail: number;
      unit: string;
    }> = [];
    for (const p of products) {
      for (const t of p.tipes || []) {
        const sku = (t.prefix_id && t.prefix_id.trim()) ? t.prefix_id.trim() : `TIPE-${t.id}`;
        const firstBox = t.sebaran_box?.[0];
        list.push({
          sku,
          tipeId: t.id,
          boxId: firstBox?.box_id,
          name: `${p.nama} - ${t.nama_tipe}`,
          avail: Number(t.stok_tersedia || 0),
          unit: p.tipe_stok || 'unit',
        });
      }
    }
    return list;
  }, [products]);

  const [selectedSystem, setSelectedSystem] = useState('Jira Service Management');
  const [simTicketId, setSimTicketId] = useState(
    () => `TCK-${currentYear}-${Math.floor(2000 + Math.random() * 7000)}`
  );
  const [simTicketTitle, setSimTicketTitle] = useState(
    'Perbaikan Jaringan LAN & Penggantian Perangkat di Ruang Operasional'
  );
  const [simTechnician, setSimTechnician] = useState(user?.name || 'Teknisi Lapangan');
  const [simSelectedItems, setSimSelectedItems] = useState<Array<{ sku: string; quantity: number }>>([]);
  const [simSubmitting, setSimSubmitting] = useState(false);
  const [lastSimResponse, setLastSimResponse] = useState<SimResponseState | null>(null);

  useEffect(() => {
    if (simSelectedItems.length === 0 && variantOptions.length > 0) {
      const firstAvail = variantOptions.find(v => v.avail > 0) || variantOptions[0];
      if (firstAvail) {
        setSimSelectedItems([{ sku: firstAvail.sku, quantity: 1 }]);
      }
    }
  }, [variantOptions, simSelectedItems.length]);

  const [isAddingKey, setIsAddingKey] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeySystem, setNewKeySystem] = useState('Zendesk IT Helpdesk');
  const [newKeyPermConsume, setNewKeyPermConsume] = useState(true);
  const [newKeyPermRead, setNewKeyPermRead] = useState(true);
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
    if (newKeyPermRead) allowedActions.push('inventory.read');
    if (allowedActions.length === 0) {
      showToast('Pilih minimal 1 izin akses untuk API Key baru.', 'warning');
      return;
    }

    setCreatingKey(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        apiKey?: string;
        keyId?: string;
        allowedActions?: string[];
      }>('/api/tickets/keys', {
        method: 'POST',
        body: JSON.stringify({
          name: newKeyName.trim(),
          systemName: newKeySystem,
          allowedActions,
        }),
      });

      if (res.success && res.apiKey) {
        setNewlyCreatedKey(res.apiKey);
        setNewKeyName('');
        setNewKeyPermConsume(true);
        setNewKeyPermRead(true);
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
        success: boolean;
        message?: string;
        key?: BackendApiKeyRow;
      }>(`/api/tickets/keys/${encodeURIComponent(key.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !key.isActive }),
      });

      if (res.success) {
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

  const confirmDeleteApiKey = async (key: TicketApiKey) => {
    if (!canManageKeys || deletingKeyId) return;
    setDeletingKeyId(key.id);
    try {
      const res = await apiFetch<{ success: boolean; message?: string }>(
        `/api/tickets/keys/${encodeURIComponent(key.id)}`,
        { method: 'DELETE' }
      );
      if (res.success) {
        setApiKeys(prev => prev.filter(k => k.id !== key.id));
        setConfirmDeleteKeyId(null);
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
      setSimSelectedItems(prev => [...prev, { sku: unused.sku, quantity: 1 }]);
    }
  };

  const handleRemoveItemFromSim = (index: number) => {
    setSimSelectedItems(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateSimItem = (index: number, field: 'sku' | 'quantity', val: string | number) => {
    setSimSelectedItems(prev => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        [field]: field === 'quantity' ? Math.max(1, Number(val) || 1) : String(val),
      };
      return copy;
    });
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (simSelectedItems.length === 0) {
      showToast('Pilih minimal 1 varian data barang yang digunakan untuk tiket ini.', 'warning');
      return;
    }

    setSimSubmitting(true);
    try {
      const { ok, status, data } = await requestJson<{
        success?: boolean;
        message?: string;
        ticketId?: string;
        ticketTitle?: string;
        systemName?: string;
        technicianName?: string;
        source?: string;
        activityIds?: string[];
        processedItems?: SimProcessedItem[];
        lowStockAlerts?: string[];
      }>('/api/tickets/simulate', {
        method: 'POST',
        body: JSON.stringify({
          ticketId: simTicketId,
          ticketTitle: simTicketTitle,
          systemName: selectedSystem,
          technicianName: simTechnician,
          items: simSelectedItems,
        }),
      });

      if (ok && data?.success) {
        setLastSimResponse({
          status: 'SUCCESS',
          code: status || 200,
          message: data.message || `Stok berhasil dipotong untuk tiket ${simTicketId}.`,
          payload: data as Record<string, unknown>,
        });
        setSimTicketId(`TCK-${currentYear}-${Math.floor(2000 + Math.random() * 7000)}`);
        showToast('Simulasi tiket berhasil & tercatat di Log Aktivitas.', 'success');
      } else {
        const errMsg = data?.message || 'Pemotongan stok tiket gagal diproses.';
        setLastSimResponse({
          status: 'FAILED',
          code: status || 400,
          message: errMsg,
          payload: (data && Object.keys(data).length > 0 ? data : { success: false, message: errMsg }) as Record<
            string,
            unknown
          >,
        });
        showToast(errMsg, 'error');
      }

      await refreshData();
      await fetchIntegrationLogs();
    } catch (err: unknown) {
      const errMsg = getErrorMessage(err, 'Gagal menghubungi server simulator tiket.');
      setLastSimResponse({
        status: 'FAILED',
        code: 500,
        message: errMsg,
        payload: { success: false, message: errMsg },
      });
      showToast(errMsg, 'error');
    } finally {
      setSimSubmitting(false);
    }
  };

  const handleCopyKey = (key: string, id: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2500);
  };

  const sampleActiveKey =
    newlyCreatedKey ||
    'fops_isi_dengan_api_key_aktif_anda';

  const docsCodeSnippet = useMemo(() => {
    if (activeCodeLang === 'curl') {
      return `# 1. Cek Sisa Stok & Daftar SKU Katalog (opsional filter ?sku= atau ?search=)
curl -X GET "${baseUrl}/api/tickets/stock?limit=25&offset=0" \\
  -H "X-API-Key: ${sampleActiveKey}"

# 2. Potong Stok Otomatis Saat Tiket Ditutup / Dipakai Teknisi
curl -X POST "${baseUrl}/api/tickets/consume" \\
  -H "Authorization: Bearer ${sampleActiveKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "ticketId": "TCK-${currentYear}-9480",
    "ticketTitle": "Penggantian Perangkat Ruang Operasional",
    "systemName": "Jira Service Management",
    "technicianName": "Budi Santoso",
    "items": [
      { "sku": "TIPE-1", "quantity": 1 }
    ]
  }'`;
    }

    if (activeCodeLang === 'javascript') {
      return `const BASE_URL = '${baseUrl}';
const API_KEY = '${sampleActiveKey}';

// 1. Cek ketersediaan stok varian
const stockRes = await fetch(\`\${BASE_URL}/api/tickets/stock?search=ONT\`, {
  headers: { 'X-API-Key': API_KEY }
});
const stockData = await stockRes.json();

// 2. Potong stok otomatis dari tiket eksternal
const consumeRes = await fetch(\`\${BASE_URL}/api/tickets/consume\`, {
  method: 'POST',
  headers: {
    'Authorization': \`Bearer \${API_KEY}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    ticketId: 'TCK-${currentYear}-9480',
    ticketTitle: 'Penggantian Perangkat Ruang Operasional',
    systemName: 'Zendesk IT Support',
    technicianName: 'Budi Santoso',
    items: [{ sku: 'TIPE-1', quantity: 1 }]
  })
});
const result = await consumeRes.json();`;
    }

    if (activeCodeLang === 'python') {
      return `import requests

BASE_URL = "${baseUrl}"
HEADERS = {
    "X-API-Key": "${sampleActiveKey}",
    "Content-Type": "application/json",
}

# 1. Cek sisa stok sebelum menutup tiket
stock = requests.get(f"{BASE_URL}/api/tickets/stock", headers=HEADERS, params={"limit": 25})
print(stock.json())

# 2. Potong stok otomatis saat tiket diselesaikan
res = requests.post(
    f"{BASE_URL}/api/tickets/consume",
    headers=HEADERS,
    json={
        "ticketId": "TCK-${currentYear}-9480",
        "ticketTitle": "Penggantian Perangkat Ruang Operasional",
        "systemName": "GLPI Helpdesk",
        "technicianName": "Budi Santoso",
        "items": [{"sku": "TIPE-1", "quantity": 1}],
    },
)
print(res.status_code, res.json())`;
    }

    return `<?php
$baseUrl = "${baseUrl}";
$apiKey  = "${sampleActiveKey}";

// Potong stok otomatis via cURL PHP
$payload = json_encode([
    "ticketId"       => "TCK-${currentYear}-9480",
    "ticketTitle"    => "Penggantian Perangkat Ruang Operasional",
    "systemName"     => "Aplikasi Ticketing Internal",
    "technicianName" => "Budi Santoso",
    "items"          => [
        ["sku" => "TIPE-1", "quantity" => 1]
    ]
]);

$ch = curl_init("$baseUrl/api/tickets/consume");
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
curl_close($ch);`;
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
              <span className="font-mono text-slate-600 dark:text-slate-300">Auto-Deduct Engine</span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
              Koneksi Sistem Tiket Eksternal &amp; API Gateway
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-3xl">
              Sambungkan aplikasi ke helpdesk atau web eksternal seperti Jira, Zendesk, GLPI, maupun portal internal untuk mengecek stok dan memotong stok otomatis saat tiket ditutup.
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
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Simulasi Auto-Deduct Tiket Lapangan
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Menjalankan engine pemotongan stok server (<code className="font-mono">POST /api/tickets/simulate</code>) dan langsung tercatat pada Log Aktivitas Integrasi.
              </p>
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
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nomor Tiket Insiden
                  </label>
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
                  Deskripsi / Judul Tiket
                </label>
                <input
                  type="text"
                  value={simTicketTitle}
                  onChange={e => setSimTicketTitle(e.target.value)}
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
                    Varian Data Barang yang Digunakan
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

                <div className="space-y-2 max-h-48 overflow-y-auto p-1.5 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
                  {variantOptions.length === 0 ? (
                    <div className="p-3 text-center text-slate-400">Belum ada varian di katalog.</div>
                  ) : (
                    simSelectedItems.map((selected, idx) => {
                      const currentObj = variantOptions.find(v => v.sku === selected.sku);
                      return (
                        <div
                          key={idx}
                          className="flex items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-md border border-slate-200 dark:border-slate-800 shadow-2xs"
                        >
                          <select
                            value={selected.sku}
                            onChange={e => handleUpdateSimItem(idx, 'sku', e.target.value)}
                            className="flex-1 min-w-0 py-1 px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                          >
                            {variantOptions.map(v => (
                              <option key={v.tipeId} value={v.sku}>
                                [{v.sku}] {v.name} (Tersedia: {v.avail} {v.unit})
                              </option>
                            ))}
                          </select>

                          <input
                            type="number"
                            min={1}
                            value={selected.quantity}
                            onChange={e => handleUpdateSimItem(idx, 'quantity', parseInt(e.target.value, 10) || 1)}
                            className="w-16 py-1 px-2 text-xs font-mono tabular-nums font-bold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                          />

                          <span className="text-[11px] text-slate-400 dark:text-slate-500 w-12 text-left shrink-0">
                            {currentObj?.unit || 'unit'}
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
                      );
                    })
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={variantOptions.length === 0 || simSubmitting}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:bg-slate-400 dark:disabled:bg-slate-700 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-xs whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>{simSubmitting ? 'Memproses Simulasi...' : 'Kirim Sinyal Tiket & Potong Stok'}</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-slate-950 text-slate-100 rounded-xl p-5 shadow-xs border border-slate-800 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-emerald-400" />
                  <span className="font-mono text-xs font-semibold text-slate-200">
                    Live Response Inspector
                  </span>
                </div>
                {lastSimResponse && (
                  <span
                    className={`font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded ${
                      lastSimResponse.status === 'SUCCESS'
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                        : 'bg-rose-950 text-rose-400 border border-rose-800'
                    }`}
                  >
                    HTTP {lastSimResponse.code}
                  </span>
                )}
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
                </div>
              ) : (
                <div className="py-12 text-center text-slate-400 text-xs space-y-2">
                  <Server className="w-8 h-8 mx-auto text-slate-600 mb-2" />
                  <p className="font-medium">Menunggu Permintaan Tiket</p>
                  <p className="text-[11px] text-slate-500">
                    Kirim simulasi untuk melihat respons JSON aktual dari server.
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
                Token SHA-256 server-side untuk otentikasi header <code className="font-mono">X-API-Key</code> atau <code className="font-mono">Authorization: Bearer</code>.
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
                  <th className="py-3 px-4">Terakhir Digunakan (WIB)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {apiKeys.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Belum ada API Key aktif di server.
                    </td>
                  </tr>
                ) : (
                  apiKeys.map(key => {
                    const isConfirming = confirmDeleteKeyId === key.id;
                    return (
                      <tr key={key.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{key.name}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{key.system}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-950 px-2 py-0.5 rounded text-[11px] inline-block">
                            {key.key.slice(0, 14)}••••••••
                          </div>
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {key.allowedActions.map(act => (
                              <span
                                key={act}
                                className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              >
                                {act}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono tabular-nums text-[11px] whitespace-nowrap">
                          {key.lastUsedAt ? formatWibDate(key.lastUsedAt) : 'Belum dipakai'}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            disabled={!canManageKeys || togglingKeyId === key.id}
                            onClick={() => toggleApiKey(key)}
                            className={`text-[11px] font-semibold px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                              key.isActive
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                : 'bg-slate-100 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            {togglingKeyId === key.id
                              ? 'Menyimpan...'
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
                                className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold"
                              >
                                {deletingKeyId === key.id ? 'Menghapus...' : 'Konfirmasi Hapus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKeyId(null)}
                                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px]"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={!canManageKeys}
                              onClick={() => setConfirmDeleteKeyId(key.id)}
                              title="Hapus permanen API Key"
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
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
                Panduan teknis lengkap tersedia di <code className="font-mono text-slate-700 dark:text-slate-200">docs/INTEGRASI_TIKET.md</code>. Base URL server aktif: <code className="font-mono text-emerald-700 dark:text-emerald-400">{baseUrl}</code>
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Header: X-API-Key / Bearer</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                Membaca daftar SKU varian, stok tersedia, stok dipesan, status stok, dan sebaran storage box. Memerlukan izin <code className="font-mono font-semibold">inventory.read</code>.
              </p>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
                <div>?search=&lt;teks&gt; · cari produk, tipe, kategori, atau SKU</div>
                <div>?sku=&lt;kode&gt; · filter presisi prefix / TIPE-id / nama tipe</div>
                <div>?limit=50&amp;offset=0 · paginasi (maks. 200 per request)</div>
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
                Memotong stok katalog secara atomik dan mencatat ledger <code className="font-mono">AKT-YYYYMMDD-NNNN</code> dengan referensi tiket eksternal. Memerlukan izin <code className="font-mono font-semibold">tickets.consume</code>.
              </p>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
                <div>Urutan pencocokan SKU:</div>
                <div>1. Serial Number fisik (item.kode_id, wajib quantity = 1)</div>
                <div>2. prefix_id → TIPE-&lt;id&gt; → nama_tipe → nama produk</div>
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
                  <th className="py-2.5 px-3">Kode HTTP</th>
                  <th className="py-2.5 px-3">Arti</th>
                  <th className="py-2.5 px-3">Penanganan di Aplikasi Eksternal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                <tr>
                  <td className="py-2 px-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">200 OK</td>
                  <td className="py-2 px-3">Permintaan berhasil diproses atomik</td>
                  <td className="py-2 px-3">Simpan <code className="font-mono">activityIds</code> sebagai referensi audit tiket Anda.</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-mono font-bold text-amber-600 dark:text-amber-400">400 Bad Request</td>
                  <td className="py-2 px-3">Payload kurang, SKU tidak ditemukan, stok kurang, atau qty SN != 1</td>
                  <td className="py-2 px-3">Periksa pesan <code className="font-mono">message</code> lalu tampilkan peringatan ke operator tiket.</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-mono font-bold text-rose-600 dark:text-rose-400">401 Unauthorized</td>
                  <td className="py-2 px-3">Header API Key kosong, salah, dihapus, atau sedang NONAKTIF</td>
                  <td className="py-2 px-3">Pastikan token benar &amp; status API Key AKTIF di tab API Keys.</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-mono font-bold text-rose-600 dark:text-rose-400">403 Forbidden</td>
                  <td className="py-2 px-3">API Key aktif tetapi tidak memiliki izin endpoint terkait</td>
                  <td className="py-2 px-3">Buat API Key baru dengan izin <code className="font-mono">inventory.read</code> / <code className="font-mono">tickets.consume</code>.</td>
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
                  Rekam jejak persisten panggilan Webhook eksternal, cek stok, simulasi UI, otentikasi ditolak, dan perubahan API Key.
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
                  placeholder="Cari no. tiket, API Key, AKT-..., SKU, keterangan..."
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
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 align-top">
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono tabular-nums text-[11px] whitespace-nowrap">
                          {formatWibDate(log.createdAt)}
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
