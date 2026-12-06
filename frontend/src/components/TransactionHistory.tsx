/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, forwardRef, useImperativeHandle } from 'react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { CanonicalTransactionView, activityApi } from '../services/activityApi';
import { isFeatureEnabled } from '../utils/permissions';
import { getErrorMessage } from '../utils/errorUtils';
import {
  formatWibDateTime,
  getCurrentWibDateTimeLocalInput,
  getWibDateKey,
  wibLocalInputToUtcIso
} from '../utils/timezone';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Printer,
  UserCheck,
  ShieldAlert,
  Clock
} from 'lucide-react';
import {
  BentoKpiTile,
  HeroSegmentedButton,
  HeroSegmentedTrack
} from './common/CardKit';
import { useStaggerIn } from '../hooks/useStaggerIn';
import { triggerFieldShake } from '../utils/formValidation';

export interface TransactionHistoryHandle {
  exportExcel: () => void;
}

interface TransactionHistoryProps {
  onOpenStockIn: () => void;
  onOpenStockOut: () => void;
  onPrintTransaction: (tx: CanonicalTransactionView) => void;
}

export const TransactionHistory = forwardRef<TransactionHistoryHandle, TransactionHistoryProps>(({
  onPrintTransaction
}, ref) => {
  const { user } = useAuth();
  const { transactions, globalSearchQuery: searchQuery, setGlobalSearchQuery, refreshData, showToast } = useInventory();
  const canCorrect = isFeatureEnabled(user, 'history_correct');

  const [typeFilter, setTypeFilter] = useState<'ALL' | 'IN' | 'OUT' | 'TRANSFER'>('ALL');
  const [selectedTx, setSelectedTx] = useState<CanonicalTransactionView | null>(null);

  // Correction modal state (append-only audit correction, never overwrite/delete)
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionOccurredLocal, setCorrectionOccurredLocal] = useState('');
  const [submittingCorrection, setSubmittingCorrection] = useState(false);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) {
        return false;
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const ref = (tx.reference_number || '').toLowerCase();
        const name = (tx.item_name || '').toLowerCase();
        const sku = (tx.item_sku || '').toLowerCase();
        const actor = (tx.actor_nama || tx.performed_by || '').toLowerCase();
        const recorder = (tx.recorded_by_nama || '').toLowerCase();
        const dest = (tx.recipient_destination || '').toLowerCase();
        const notes = (tx.notes || '').toLowerCase();
        return (
          ref.includes(q) ||
          name.includes(q) ||
          sku.includes(q) ||
          actor.includes(q) ||
          recorder.includes(q) ||
          dest.includes(q) ||
          notes.includes(q)
        );
      }
      return true;
    });
  }, [transactions, typeFilter, searchQuery]);

  const totalInCount = transactions.filter(t => t.type === 'IN').length;
  const totalOutCount = transactions.filter(t => t.type === 'OUT').length;
  const totalQtyOut = transactions
    .filter(t => t.type === 'OUT' && t.item_unit !== 'meter')
    .reduce((acc, c) => acc + Number(c.quantity || 0), 0);
  const totalMeterOut = transactions
    .filter(t => t.type === 'OUT')
    .reduce((acc, c) => {
      if (c.item_unit === 'meter') return acc + Number(c.quantity || 0);
      if (c.meter_total) return acc + Number(c.meter_total || 0);
      return acc;
    }, 0);
  const totalQtyIn = transactions
    .filter(t => t.type === 'IN' && t.item_unit !== 'meter')
    .reduce((acc, c) => acc + Number(c.quantity || 0), 0);
  const totalMeterIn = transactions
    .filter(t => t.type === 'IN')
    .reduce((acc, c) => acc + Number(c.meter_total || 0), 0);

  const getReferenceLabel = (tx: CanonicalTransactionView) => {
    switch (tx.reference_type) {
      case 'TICKET_EXTERNAL':
      case 'EXTERNAL_TICKET':
        return 'Tiket Insiden Lapangan';
      case 'TICKET_CABLE':
        return 'Tiket Pemakaian Kabel';
      case 'CABLE_ROLL_IN':
        return 'Input Roll Kabel';
      case 'CABLE_ROLL_OUT':
        return 'Keluar Roll Utuh';
      case 'CABLE_OUT':
        return 'Pemakaian Kabel (Meter)';
      case 'CABLE_LEGACY_MIGRATION':
        return 'Migrasi Kabel Legacy';
      case 'CABLE_REVERT':
        return 'Pembatalan Pemakaian Kabel';
      case 'PURCHASE_ORDER':
        return 'Purchase Order (PO)';
      case 'TECHNICIAN_REQUEST':
        return 'Permohonan Teknisi';
      case 'AUDIT_CORRECTION':
        return 'Koreksi Audit';
      case 'ROUTINE_MAINTENANCE':
        return 'Pemeliharaan Rutin';
      case 'EMERGENCY_REPAIR':
        return 'Perbaikan Darurat';
      case 'RETURN_RESTOCK':
        return 'Pengembalian / Retur';
      case 'STOCK_RESTORE':
        return tx.item_unit === 'roll' ? 'Pemulihan Roll ke Gudang' : 'Pemulihan ke Gudang';
      case 'REQUEST_COMPLETE':
        return 'Pemakaian Pelanggan';
      default:
        return tx.aksi ? tx.aksi.replace(/_/g, ' ') : 'Mutasi';
    }
  };

  const openCorrectionDialog = (tx: CanonicalTransactionView) => {
    setCorrectionReason('');
    setCorrectionOccurredLocal(getCurrentWibDateTimeLocalInput(new Date(tx.occurred_at || tx.waktu)));
    setCorrectionOpen(true);
  };

  const handleSubmitCorrection = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedTx) return;
    if (correctionReason.trim().length < 5) {
      showToast('Tulis alasan koreksi minimal 5 karakter.', 'warning');
      const reasonInput = e.currentTarget.querySelector<HTMLElement>('input[required]');
      triggerFieldShake(reasonInput, { focus: true, markInvalid: true });
      return;
    }

    setSubmittingCorrection(true);
    try {
      const occurredIso = correctionOccurredLocal ? wibLocalInputToUtcIso(correctionOccurredLocal) : undefined;
      await activityApi.correctTransaction(selectedTx.id_aktivitas, {
        alasan: correctionReason.trim(),
        occurred_at: occurredIso
      });
      showToast('Entri koreksi audit berhasil dicatat tanpa mengubah log historis.', 'success');
      setCorrectionOpen(false);
      setSelectedTx(null);
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Entri koreksi belum bisa dicatat. Coba lagi.'), 'error');
    } finally {
      setSubmittingCorrection(false);
    }
  };

  useImperativeHandle(ref, () => ({
    exportExcel: async () => {
      try {
        const { exportWeeklyReportToExcel } = await import('../utils/excelExporter');
        exportWeeklyReportToExcel(
          filteredTransactions,
          `fieldops-audit-mutasi-${getWibDateKey(new Date())}.xlsx`
        );
      } catch (err: unknown) {
        showToast(getErrorMessage(err, 'Ekspor Excel belum bisa dimuat. Coba lagi.'), 'error');
      }
    }
  }));

  const rootRef = useRef<HTMLDivElement>(null);
  useStaggerIn(rootRef, '[data-anim-card]', []);

  return (
    <div ref={rootRef} className="space-y-5">
      {/* 3 Bento KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <BentoKpiTile
          label="Total Catatan Transaksi"
          value={transactions.length}
          iconTone="blue"
          icon={<ArrowLeftRight className="w-4 h-4" />}
          caption="Seluruh log permanen tercatat"
        />

        <BentoKpiTile
          label="Barang Keluar"
          value={totalOutCount}
          iconTone="dark"
          icon={<ArrowUpRight className="w-4 h-4" />}
          extra={`${totalQtyOut} unit/roll${totalMeterOut > 0 ? ` · ${totalMeterOut.toLocaleString('id-ID')} m kabel` : ''}`}
          caption="Pengeluaran tiket & pemakaian lapangan"
        />

        <BentoKpiTile
          label="Barang Masuk (Restock / Retur)"
          value={totalInCount}
          valueClass="text-emerald-600 dark:text-emerald-400"
          iconTone="emerald"
          icon={<ArrowDownLeft className="w-4 h-4" />}
          extra={
            totalQtyIn > 0
              ? `${totalQtyIn} unit/roll${totalMeterIn > 0 ? ` · ${totalMeterIn.toLocaleString('id-ID')} m` : ''}`
              : undefined
          }
          caption="Penambahan & pengembalian ke box"
        />
      </div>

      {/* Filter Bar */}
      <div data-anim-card className="glass p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors">
        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
          {searchQuery.trim() !== '' ? (
            <>
              <span>
                Filter pencarian header: <strong className="text-slate-900 dark:text-white">&ldquo;{searchQuery}&rdquo;</strong> ({filteredTransactions.length} transaksi)
              </span>
              <button
                type="button"
                onClick={() => setGlobalSearchQuery('')}
                className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
              >
                Reset
              </button>
            </>
          ) : (
            <span>Menampilkan {filteredTransactions.length} transaksi mutasi stok (gunakan Search Bar di header untuk mencari).</span>
          )}
        </div>

        <HeroSegmentedTrack ariaLabel="Filter jenis mutasi" className="self-start md:self-auto">
          <HeroSegmentedButton
            active={typeFilter === 'ALL'}
            onClick={() => setTypeFilter('ALL')}
          >
            <span>Semua ({transactions.length})</span>
          </HeroSegmentedButton>
          <HeroSegmentedButton
            active={typeFilter === 'IN'}
            onClick={() => setTypeFilter('IN')}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Masuk ({totalInCount})</span>
          </HeroSegmentedButton>
          <HeroSegmentedButton
            active={typeFilter === 'OUT'}
            onClick={() => setTypeFilter('OUT')}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Keluar ({totalOutCount})</span>
          </HeroSegmentedButton>
          <HeroSegmentedButton
            active={typeFilter === 'TRANSFER'}
            onClick={() => setTypeFilter('TRANSFER')}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Transfer</span>
          </HeroSegmentedButton>
        </HeroSegmentedTrack>
      </div>

      {/* Transactions Table */}
      <div data-anim-card className="glass overflow-hidden transition-colors">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#252e3c] border-b border-slate-200 dark:border-slate-600/50 text-slate-600 dark:text-slate-300 font-medium">
              <tr>
                <th className="py-3 px-4">Waktu Kejadian (WIB)</th>
                <th className="py-3 px-4">Jenis Mutasi</th>
                <th className="py-3 px-4">Data Barang</th>
                <th className="py-3 px-4 text-right">Jumlah</th>
                <th className="py-3 px-4">Referensi</th>
                <th className="py-3 px-4">Pelaku &amp; Pencatat</th>
                <th className="py-3 px-4">Tujuan / Box</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    {searchQuery.trim() !== '' || typeFilter !== 'ALL'
                      ? 'Belum ada catatan transaksi yang sesuai dengan filter. Ubah kata kunci atau pilih filter Semua.'
                      : 'Belum ada transaksi mutasi tercatat. Catat barang masuk atau barang keluar untuk memulainya.'}
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const isIn = tx.type === 'IN';
                  const isOut = tx.type === 'OUT';

                  return (
                    <tr
                      key={tx.id_aktivitas}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#28303f]/60 transition-colors cursor-pointer group"
                      onClick={() => setSelectedTx(tx)}
                    >
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap font-mono tabular-nums text-[11px]">
                        <div>{formatWibDateTime(tx.occurred_at || tx.waktu)}</div>
                        {tx.recorded_at && tx.occurred_at && tx.recorded_at !== tx.occurred_at && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            Dicatat: {formatWibDateTime(tx.recorded_at)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isIn
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : isOut
                              ? 'text-slate-900 dark:text-slate-200'
                              : 'text-blue-700 dark:text-blue-400'
                          }`}
                        >
                          {isIn ? (
                            <>
                              <ArrowDownLeft className="w-3.5 h-3.5" />
                              <span>MASUK (IN)</span>
                            </>
                          ) : isOut ? (
                            <>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              <span>KELUAR (OUT)</span>
                            </>
                          ) : (
                            <>
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                              <span>{tx.aksi.toUpperCase()}</span>
                            </>
                          )}
                        </span>
                        {tx.correction_of_id && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-400 font-mono mt-0.5">
                            Koreksi dari {tx.correction_of_id}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                          {tx.item_name || '-'}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {tx.item_sku || '-'}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap font-mono tabular-nums">
                        <div>
                          <span
                            className={`font-bold text-sm ${
                              isIn
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : isOut
                                ? 'text-slate-900 dark:text-white'
                                : 'text-blue-700 dark:text-blue-300'
                            }`}
                          >
                            {isIn ? `+${tx.quantity}` : isOut ? `-${tx.quantity}` : tx.quantity}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 ml-1 font-sans text-xs">
                            {tx.item_unit || 'unit'}
                          </span>
                        </div>
                        {tx.sub_info && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {tx.sub_info}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          {tx.reference_number || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {getReferenceLabel(tx)}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {tx.actor_nama || tx.performed_by || '-'}
                        </div>
                        {tx.is_on_behalf && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-300 flex items-center gap-1 mt-0.5">
                            <UserCheck className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[180px]" title={tx.on_behalf_reason || ''}>
                              Dibuatkan oleh {tx.recorded_by_nama}
                            </span>
                          </div>
                        )}
                      </td>

                      <td
                        className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-[180px] truncate"
                        title={tx.recipient_destination || tx.box_tujuan || tx.box_asal || ''}
                      >
                        {tx.recipient_destination || tx.box_tujuan || tx.box_asal || '-'}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => onPrintTransaction(tx)}
                          className="px-2.5 py-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors inline-flex items-center gap-1 font-medium"
                          title="Cetak Bukti Transaksi / Surat Jalan"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Bukti</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transaction Detail Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
          <div className="ui-surface-modal rounded-3xl w-full max-w-lg p-5 space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-600/50">
              <div className="flex items-center gap-2">
                {selectedTx.type === 'IN' ? (
                  <ArrowDownLeft className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                ) : selectedTx.type === 'OUT' ? (
                  <ArrowUpRight className="w-5 h-5 text-slate-900 dark:text-white" />
                ) : (
                  <ArrowLeftRight className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                )}
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                    Detail Mutasi: {selectedTx.reference_number || selectedTx.id_aktivitas}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    ID Log: {selectedTx.id_aktivitas}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedTx(null);
                  setCorrectionOpen(false);
                }}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="ui-surface-modal-sub p-3 rounded-[0.75rem] space-y-1">
                <div className="text-slate-500 dark:text-slate-400 font-medium">Data Barang:</div>
                <div className="font-bold text-slate-900 dark:text-white text-sm">{selectedTx.item_name}</div>
                <div className="font-mono text-slate-500 dark:text-slate-400">{selectedTx.item_sku}</div>
                <div className="pt-2 flex flex-wrap items-baseline gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Volume Mutasi:</span>
                  <span
                    className={`text-base font-bold font-mono tabular-nums ${
                      selectedTx.type === 'IN'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {selectedTx.type === 'IN' ? '+' : selectedTx.type === 'OUT' ? '-' : ''}
                    {selectedTx.quantity} {selectedTx.item_unit || 'unit'}
                  </span>
                  {selectedTx.sub_info && (
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      · {selectedTx.sub_info}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-slate-600 dark:text-slate-300">
                <div>
                  <div className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Waktu Kejadian (WIB):</span>
                  </div>
                  <div className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                    {formatWibDateTime(selectedTx.occurred_at || selectedTx.waktu)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 font-medium">Waktu Dicatat (WIB):</div>
                  <div className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                    {formatWibDateTime(selectedTx.recorded_at || selectedTx.waktu)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 font-medium">Pelaku Transaksi:</div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {selectedTx.actor_nama || selectedTx.performed_by}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 font-medium">Dicatat Oleh:</div>
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedTx.recorded_by_nama || selectedTx.performed_by}
                  </div>
                </div>
              </div>

              {selectedTx.is_on_behalf && (
                <div className="p-2.5 rounded-[0.75rem] bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 space-y-0.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Transaksi Atas Nama (Dibuatkan oleh {selectedTx.recorded_by_nama})</span>
                  </div>
                  <div className="text-[11px]">Alasan: {selectedTx.on_behalf_reason || '-'}</div>
                </div>
              )}

              {selectedTx.correction_of_id && (
                <div className="p-2.5 rounded-[0.75rem] bg-slate-100 dark:bg-[#252e3c] border border-slate-200 dark:border-slate-600/50 text-[11px] font-mono text-slate-700 dark:text-slate-300">
                  Entri Koreksi untuk Log Asli: <strong>{selectedTx.correction_of_id}</strong>
                </div>
              )}

              {selectedTx.details && selectedTx.details.length > 0 && (
                <div>
                  <div className="text-slate-500 dark:text-slate-400 font-medium mb-1">
                    Rincian Item ({selectedTx.details.length}):
                  </div>
                  <div className="max-h-36 overflow-y-auto ui-surface-modal-sub rounded-[0.75rem] divide-y divide-slate-200/60 dark:divide-slate-600/40">
                    {selectedTx.details.map((d) => (
                      <div key={d.id} className="p-2 flex items-center justify-between gap-2 text-[11px]">
                        <div className="truncate">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {d.nama_snapshot}
                          </div>
                          {d.kode_id && (
                            <div className="font-mono text-slate-500 dark:text-slate-400">{d.kode_id}</div>
                          )}
                        </div>
                        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                          {d.jumlah} {selectedTx.detail_unit || 'unit'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="text-slate-500 dark:text-slate-400 font-medium">Tujuan / Lokasi:</div>
                <div className="font-medium text-slate-800 dark:text-slate-200 ui-surface-modal-sub p-2 rounded-[0.75rem] mt-1">
                  {selectedTx.recipient_destination || selectedTx.box_tujuan || selectedTx.box_asal || '-'}
                </div>
              </div>

              <div>
                <div className="text-slate-500 dark:text-slate-400 font-medium">Catatan / Detail Pekerjaan:</div>
                <div className="text-slate-700 dark:text-slate-300 ui-surface-modal-sub p-2.5 rounded-[0.75rem] mt-1 leading-relaxed">
                  {selectedTx.notes || 'Tidak ada catatan tambahan.'}
                </div>
              </div>

              {/* Inline Audit Correction Form */}
              {correctionOpen && canCorrect && (
                <form
                  onSubmit={handleSubmitCorrection}
                  className="p-3 rounded-[0.75rem] bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2.5"
                >
                  <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Catat Entri Koreksi Audit</span>
                  </div>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300">
                    Catatan asli tetap permanen. Sistem menambahkan entri koreksi baru yang merujuk ke {selectedTx.id_aktivitas}.
                  </p>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Alasan Koreksi Audit (wajib min. 5 karakter)
                    </label>
                    <input
                      type="text"
                      required
                      minLength={5}
                      value={correctionReason}
                      onChange={(e) => setCorrectionReason(e.target.value)}
                      placeholder="Contoh: Salah input jam kejadian saat penarikan lapangan"
                      className="w-full py-1.5 px-4 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Waktu Kejadian Terkoreksi (WIB)
                    </label>
                    <input
                      type="datetime-local"
                      value={correctionOccurredLocal}
                      onChange={(e) => setCorrectionOccurredLocal(e.target.value)}
                      className="w-full py-1.5 px-4 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full font-mono text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setCorrectionOpen(false)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#3a465c] hover:bg-slate-50 dark:hover:bg-[#44526b] border border-slate-200 dark:border-slate-600/60 rounded-full"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submittingCorrection}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:bg-slate-400 rounded-full ui-shadow-1"
                    >
                      {submittingCorrection ? 'Menyimpan...' : 'Simpan Koreksi Audit'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-600/50 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    onPrintTransaction(selectedTx);
                    setSelectedTx(null);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#3a465c] hover:bg-slate-200 dark:hover:bg-[#44526b] rounded-full transition-colors flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Lembar Serah Terima</span>
                </button>
                {canCorrect && !correctionOpen && (
                  <button
                    type="button"
                    onClick={() => openCorrectionDialog(selectedTx)}
                    className="px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 rounded-full transition-colors flex items-center gap-1.5"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Catat Koreksi Audit</span>
                  </button>
                )}
              </div>
              <button
                onClick={() => {
                  setSelectedTx(null);
                  setCorrectionOpen(false);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

TransactionHistory.displayName = 'TransactionHistory';
