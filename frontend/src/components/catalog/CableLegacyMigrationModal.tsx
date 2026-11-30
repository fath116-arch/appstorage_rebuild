/**
 * CableLegacyMigrationModal.tsx
 * Wizard Migrasi Aman Produk/Varian Kabel Legacy ke Sistem Roll & Meter (mode_stok = 'roll_meter')
 * - Memilih 1 varian kabel non-roll yang sudah ada
 * - Mengonversi stok lama (dari Total Meter saat ini atau Jumlah Roll Utuh) ke roll fisik UTUH + TERBUKA
 * - Menjaga riwayat lama & menuntut konfirmasi Tingkat 2 ("approve")
 */

import React, { useState, useEffect, useMemo } from 'react';
import { X, RefreshCw, ArrowRightLeft, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Produk, Tipe, catalogApi } from '../../services/catalogApi';
import { Box, stockApi } from '../../services/stockApi';
import { api } from '../../services/api';
import { useInventory } from '../../context/InventoryContext';
import { getErrorMessage } from '../../utils/errorUtils';

interface CableLegacyMigrationModalProps {
  isOpen: boolean;
  products: Produk[];
  initialTipeId?: number | null;
  onClose: () => void;
  onSuccess: () => void;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const CableLegacyMigrationModal: React.FC<CableLegacyMigrationModalProps> = ({
  isOpen,
  products,
  initialTipeId,
  onClose,
  onSuccess
}) => {
  const { showToast, refreshData } = useInventory();

  const [boxes, setBoxes] = useState<Box[]>([]);
  const [selectedTipeId, setSelectedTipeId] = useState<string>('');
  const [rollLengthDefault, setRollLengthDefault] = useState<string>('1000');
  const [inputMode, setInputMode] = useState<'total_meters' | 'roll_count'>('total_meters');
  const [totalCurrentMeters, setTotalCurrentMeters] = useState<string>('0');
  const [rollCount, setRollCount] = useState<string>('1');
  const [boxId, setBoxId] = useState<string>('');
  const [prefixId, setPrefixId] = useState<string>('');
  const [confirmWord, setConfirmWord] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const eligibleVariants = useMemo(() => {
    const list: Array<{ produk: Produk; tipe: Tipe }> = [];
    for (const p of products) {
      if (!p.aktif) continue;
      for (const t of p.tipes || []) {
        if (t.aktif && t.mode_stok !== 'roll_meter') {
          list.push({ produk: p, tipe: t });
        }
      }
    }
    return list;
  }, [products]);

  const selectedVariant = useMemo(
    () => eligibleVariants.find((v) => String(v.tipe.id) === selectedTipeId) || null,
    [eligibleVariants, selectedTipeId]
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setConfirmWord('');
    stockApi.listBoxes().then((bList) => {
      setBoxes(bList);
      if (bList.length > 0) {
        const defBox = bList.find((b) => b.kode === 'BOX-A-01') || bList[0];
        setBoxId(defBox.id);
      }
    }).catch(() => {});

    const initial =
      (initialTipeId && eligibleVariants.find((v) => v.tipe.id === initialTipeId)) ||
      eligibleVariants[0] ||
      null;

    if (initial) {
      setSelectedTipeId(String(initial.tipe.id));
      setPrefixId(initial.tipe.prefix_id || `CBL-${initial.tipe.id}`);
      const estStock = Number(initial.tipe.stok_tersedia ?? initial.tipe.stok_total ?? 0);
      setTotalCurrentMeters(String(Math.max(0, estStock)));
      setRollCount(String(Math.max(0, Math.round(estStock))));
    } else {
      setSelectedTipeId('');
    }
  }, [isOpen, initialTipeId, eligibleVariants]);

  const handleSelectVariant = (idStr: string) => {
    setSelectedTipeId(idStr);
    const found = eligibleVariants.find((v) => String(v.tipe.id) === idStr);
    if (found) {
      setPrefixId(found.tipe.prefix_id || `CBL-${found.tipe.id}`);
      const estStock = Number(found.tipe.stok_tersedia ?? found.tipe.stok_total ?? 0);
      setTotalCurrentMeters(String(Math.max(0, estStock)));
      setRollCount(String(Math.max(0, Math.round(estStock))));
    }
  };

  const previewSummary = useMemo(() => {
    const rollLen = round2(Number(rollLengthDefault));
    if (!Number.isFinite(rollLen) || rollLen <= 0) {
      return { valid: false, rollUtuh: 0, openMeters: 0, totalMeters: 0, rollCount: 0 };
    }
    if (inputMode === 'roll_count') {
      const cnt = Math.floor(Number(rollCount || 0));
      if (!Number.isFinite(cnt) || cnt < 0 || cnt > 500) {
        return { valid: false, rollUtuh: 0, openMeters: 0, totalMeters: 0, rollCount: 0 };
      }
      return {
        valid: true,
        rollUtuh: cnt,
        openMeters: 0,
        totalMeters: round2(cnt * rollLen),
        rollCount: cnt
      };
    }

    const totalM = round2(Number(totalCurrentMeters || 0));
    if (!Number.isFinite(totalM) || totalM < 0) {
      return { valid: false, rollUtuh: 0, openMeters: 0, totalMeters: 0, rollCount: 0 };
    }
    const rollCm = Math.round(rollLen * 100);
    const totalCm = Math.round(totalM * 100);
    const full = Math.floor(totalCm / rollCm);
    const remCm = totalCm % rollCm;
    return {
      valid: full + (remCm > 0 ? 1 : 0) <= 500,
      rollUtuh: full,
      openMeters: remCm > 0 ? round2(remCm / 100) : 0,
      totalMeters: round2(totalCm / 100),
      rollCount: full + (remCm > 0 ? 1 : 0)
    };
  }, [rollLengthDefault, inputMode, totalCurrentMeters, rollCount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVariant || !previewSummary.valid) return;
    if (confirmWord.trim().toLowerCase() !== 'approve') {
      setErrorMsg('Ketik kata "approve" untuk mengonfirmasi migrasi kabel.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const tokenRes = await api.requestConfirmationToken({
        actionType: 'cable_migrate_legacy',
        targetId: String(selectedVariant.tipe.id),
        targetName: `${selectedVariant.produk.nama} - ${selectedVariant.tipe.nama_tipe}`,
        objectNameTyped: 'approve'
      });

      if (!tokenRes.success || !tokenRes.token) {
        setErrorMsg(tokenRes.message || 'Gagal memperoleh token konfirmasi.');
        return;
      }

      const res = await catalogApi.migrateLegacyCable({
        mappings: [
          {
            tipe_id: selectedVariant.tipe.id,
            roll_length_default: round2(Number(rollLengthDefault)),
            input_mode: inputMode,
            total_current_meters: inputMode === 'total_meters' ? round2(Number(totalCurrentMeters || 0)) : undefined,
            roll_count: inputMode === 'roll_count' ? Math.floor(Number(rollCount || 0)) : undefined,
            box_id: boxId || undefined,
            prefix_id: prefixId.trim() || undefined
          }
        ],
        confirmation_token: tokenRes.token
      });

      showToast(res.message, 'success');
      await refreshData();
      onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Gagal menjalankan migrasi kabel legacy.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-xl w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ArrowRightLeft className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Migrasi Stok Kabel Legacy
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Konversi varian stok jumlah/satuan lama ke pelacakan Roll &amp; Meter
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {eligibleVariants.length === 0 ? (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center text-slate-600 dark:text-slate-400">
              Seluruh varian produk aktif sudah menggunakan mode Roll (meter) atau belum ada varian yang tersedia.
            </div>
          ) : (
            <>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pilih Varian Produk Legacy *
                </label>
                <select
                  value={selectedTipeId}
                  onChange={(e) => handleSelectVariant(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {eligibleVariants.map((v) => (
                    <option key={v.tipe.id} value={v.tipe.id}>
                      {v.produk.nama} — {v.tipe.nama_tipe} (Mode: {v.tipe.mode_stok}, Stok: {v.tipe.stok_tersedia ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Panjang Standar per Roll (meter) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={rollLengthDefault}
                    onChange={(e) => setRollLengthDefault(e.target.value)}
                    placeholder="1000"
                    className="w-full px-3 py-2 font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Prefix Kode Roll *
                  </label>
                  <input
                    type="text"
                    required
                    value={prefixId}
                    onChange={(e) => setPrefixId(e.target.value.toUpperCase())}
                    placeholder="FO-1C"
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Basis Konversi Stok Lama
                  </label>
                  <select
                    value={inputMode}
                    onChange={(e) => setInputMode(e.target.value as 'total_meters' | 'roll_count')}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="total_meters">Berdasarkan Total Meter Saat Ini</option>
                    <option value="roll_count">Berdasarkan Jumlah Roll Utuh</option>
                  </select>
                </div>

                {inputMode === 'total_meters' ? (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Total Meter Saat Ini (m) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={totalCurrentMeters}
                      onChange={(e) => setTotalCurrentMeters(e.target.value)}
                      className="w-full px-3 py-2 font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Jumlah Roll Utuh *
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="500"
                      required
                      value={rollCount}
                      onChange={(e) => setRollCount(e.target.value)}
                      className="w-full px-3 py-2 font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Storage Box Tujuan Roll Hasil Migrasi *
                </label>
                <select
                  value={boxId}
                  onChange={(e) => setBoxId(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {boxes.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.kode}{b.keterangan ? ` — ${b.keterangan}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Live Conversion Preview */}
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  Pratinjau Hasil Konversi Roll
                </div>
                {previewSummary.valid ? (
                  <p className="text-slate-800 dark:text-slate-200 tabular-nums">
                    Terbentuk <strong className="font-bold">{previewSummary.rollUtuh} roll UTUH</strong> ({rollLengthDefault} m/roll)
                    {previewSummary.openMeters > 0 && (
                      <>
                        {' '}+ <strong className="font-bold text-amber-700 dark:text-amber-400">1 roll TERBUKA ({previewSummary.openMeters} m)</strong>
                      </>
                    )}
                    {' '}· Total <strong className="font-bold">{previewSummary.totalMeters.toLocaleString('id-ID')} m</strong>.
                  </p>
                ) : (
                  <p className="text-rose-600 dark:text-rose-400">
                    Nilai panjang roll / stok di luar rentang valid (maksimal 500 roll).
                  </p>
                )}
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Stok jumlah lama varian ini akan digantikan oleh {previewSummary.rollCount} roll fisik tanpa menghapus histori transaksi lama.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Ketik <code className="font-mono text-cyan-700 dark:text-cyan-400">approve</code> untuk Konfirmasi Migrasi *
                </label>
                <input
                  type="text"
                  required
                  value={confirmWord}
                  onChange={(e) => setConfirmWord(e.target.value)}
                  placeholder="approve"
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
            >
              Tutup
            </button>
            {eligibleVariants.length > 0 && (
              <button
                type="submit"
                disabled={submitting || !previewSummary.valid || confirmWord.trim().toLowerCase() !== 'approve'}
                className="px-4 py-2 font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Migrasi ke Roll (Meter)</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
