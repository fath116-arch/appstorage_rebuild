import React, { useCallback, useEffect, useState } from 'react';
import {
  Send,
  RotateCcw,
  Plus,
  Trash2,
  Server,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import { requestJson } from '../../services/httpClient';
import { stockApi } from '../../services/stockApi';
import { getErrorMessage } from '../../utils/errorUtils';
import {
  ItemCondition,
  SerialOptionsState,
  SimLineItem,
  SimResponseState,
  VariantOption,
} from './types';

interface TicketSimulatorTabProps {
  currentYear: number;
  defaultTechnicianName: string;
  variantOptions: VariantOption[];
  activeBoxOptions: Array<{ id: string; kode: string; keterangan?: string | null }>;
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
  onSimulationCompleted: () => Promise<void>;
}

export const TicketSimulatorTab: React.FC<TicketSimulatorTabProps> = ({
  currentYear,
  defaultTechnicianName,
  variantOptions,
  activeBoxOptions,
  showToast,
  onSimulationCompleted,
}) => {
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
  const [simTechnician, setSimTechnician] = useState(defaultTechnicianName);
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
      if (!variant || variant.modeStok === 'jumlah') continue;
      if (!snOptionsByTipe[variant.tipeId]) {
        void loadSerialOptionsForTipe(variant.tipeId);
      }
    }
  }, [simSelectedItems, variantOptions, snOptionsByTipe, loadSerialOptionsForTipe]);

  useEffect(() => {
    if (simMode !== 'consume') return;
    setSimSelectedItems(prev => {
      let changed = false;
      const next = prev.map(row => {
        if (row.useCustomSku) return row;
        const variant = variantOptions.find(v => v.sku === row.sku);
        if (!variant || variant.modeStok === 'jumlah') return row;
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
      const updated: SimLineItem = {
        ...current,
        [field]: field === 'quantity' ? Math.max(1, Number(val) || 1) : val,
      };
      if (field === 'sku') {
        const nextVariant = variantOptions.find(v => v.sku === String(val));
        updated.serialCode = '';
        if (nextVariant && nextVariant.modeStok !== 'jumlah') {
          updated.quantity = 1;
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
        if (currentVariant && currentVariant.modeStok !== 'jumlah') {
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
      await onSimulationCompleted();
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
      const isSerialVariant = variant ? variant.modeStok !== 'jumlah' : false;
      const resolvedSku = it.useCustomSku
        ? it.customSku.trim()
        : (simMode === 'consume' && isSerialVariant && it.serialCode.trim()
            ? it.serialCode.trim()
            : it.sku.trim());
      const resolvedQty = !it.useCustomSku && isSerialVariant ? 1 : it.quantity;
      const base: Record<string, unknown> = {
        sku: resolvedSku,
        quantity: resolvedQty,
      };
      if (it.boxKode.trim()) base.boxKode = it.boxKode.trim();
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

  return (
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
                  const isSerialVariant = currentObj ? currentObj.modeStok !== 'jumlah' : false;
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
                                [{v.sku}] {v.name} ({v.modeStok === 'jumlah' ? 'Qty' : 'Serial'} · Tersedia: {v.avail} {v.unit})
                              </option>
                            ))}
                          </select>
                        )}

                        <input
                          type="number"
                          min={1}
                          max={isQtyLocked ? 1 : undefined}
                          readOnly={isQtyLocked}
                          title={isQtyLocked ? 'Unit ber-Serial Number wajib quantity = 1' : undefined}
                          value={isQtyLocked ? 1 : selected.quantity}
                          onChange={e =>
                            handleUpdateSimItem(idx, 'quantity', parseInt(e.target.value, 10) || 1)
                          }
                          className={`w-16 py-1 px-2 text-xs font-mono tabular-nums font-bold border border-slate-200 dark:border-slate-700 rounded ${
                            isQtyLocked
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                              : 'bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                          }`}
                        />

                        <span className="text-[11px] text-slate-400 dark:text-slate-500 w-10 text-left shrink-0">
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
                          {selected.useCustomSku ? 'Pilih dari daftar' : 'Input SN manual'}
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
  );
};
