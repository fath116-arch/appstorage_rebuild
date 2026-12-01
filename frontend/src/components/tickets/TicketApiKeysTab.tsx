import React, { useState } from 'react';
import {
  Copy,
  Check,
  Plus,
  Trash2,
  RefreshCw,
  KeyRound,
  Pencil,
} from 'lucide-react';
import { apiFetch } from '../../services/httpClient';
import { getErrorMessage } from '../../utils/errorUtils';
import { formatWibDate, formatWibDateTime, parseDateSafe } from '../../utils/timezone';
import {
  BackendApiKeyRow,
  ExpiryPreset,
  TicketApiKey,
  computeExpiryIso,
  isKeyExpired,
} from './types';

interface TicketApiKeysTabProps {
  canManageKeys: boolean;
  apiKeys: TicketApiKey[];
  setApiKeys: React.Dispatch<React.SetStateAction<TicketApiKey[]>>;
  keysLoading: boolean;
  newlyCreatedKey: string | null;
  setNewlyCreatedKey: React.Dispatch<React.SetStateAction<string | null>>;
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
  onRefreshKeys: () => Promise<void>;
  onRefreshLogs: () => Promise<void>;
}

export const TicketApiKeysTab: React.FC<TicketApiKeysTabProps> = ({
  canManageKeys,
  apiKeys,
  setApiKeys,
  keysLoading,
  newlyCreatedKey,
  setNewlyCreatedKey,
  showToast,
  onRefreshKeys,
  onRefreshLogs,
}) => {
  const [confirmDeleteKeyId, setConfirmDeleteKeyId] = useState<string | null>(null);
  const [togglingKeyId, setTogglingKeyId] = useState<string | null>(null);
  const [deletingKeyId, setDeletingKeyId] = useState<string | null>(null);

  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [editRateLimit, setEditRateLimit] = useState<number>(60);
  const [editExpiryPreset, setEditExpiryPreset] = useState<ExpiryPreset>('never');
  const [editCustomDate, setEditCustomDate] = useState<string>('');
  const [savingKeyEdit, setSavingKeyEdit] = useState(false);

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

  const handleCopyKey = (key: string, id: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2500);
  };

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
        await onRefreshKeys();
        await onRefreshLogs();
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
        await onRefreshLogs();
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
        await onRefreshLogs();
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
        await onRefreshLogs();
        showToast(res.message || `API Key "${key.name}" dihapus permanen.`, 'success');
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Gagal menghapus API Key.'), 'error');
    } finally {
      setDeletingKeyId(null);
    }
  };

  return (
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
              onClick={onRefreshKeys}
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
  );
};
