/**
 * CableRollsModal.tsx
 * Modal Manajemen Roll Kabel per Varian Tipe (mode_stok = 'roll_meter')
 * - Ringkasan Roll Utuh, Roll Terbuka, Habis, dan Total Meter
 * - Daftar roll fisik dengan progres panjang & filter status
 * - Drawer/Panel Detail Riwayat Pemakaian Roll (cable_usage_entries)
 * - Penyesuaian Panjang Sisa Roll (Tunggal maupun 2+ Roll secara simultan)
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  RefreshCw,
  Ruler,
  History,
  SlidersHorizontal,
  CheckSquare,
  Square,
  AlertTriangle,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { Tipe, CableRollSummary } from '../../services/catalogApi';
import {
  stockApi,
  CableRollRecord,
  CableRollHistoryEntry,
  CableRollStatus
} from '../../services/stockApi';
import { api } from '../../services/api';
import { useInventory } from '../../context/InventoryContext';
import { formatWibDateTime } from '../../utils/timezone';
import { getErrorMessage } from '../../utils/errorUtils';

interface CableRollsModalProps {
  isOpen: boolean;
  tipe: Tipe | null;
  produkNama?: string;
  canManage?: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

type ModalTab = 'rolls' | 'adjust';
type StatusFilter = 'ALL' | CableRollStatus;

const round2 = (n: number) => Math.round(n * 100) / 100;

export const CableRollsModal: React.FC<CableRollsModalProps> = ({
  isOpen,
  tipe,
  produkNama,
  canManage = false,
  onClose,
  onSuccess
}) => {
  const { showToast, refreshData } = useInventory();

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [summary, setSummary] = useState<CableRollSummary | null>(null);
  const [rolls, setRolls] = useState<CableRollRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ModalTab>('rolls');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  // Detail roll history
  const [selectedRollId, setSelectedRollId] = useState<string | null>(null);
  const [rollHistory, setRollHistory] = useState<CableRollHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Batch / single adjustment state
  const [checkedRollIds, setCheckedRollIds] = useState<string[]>([]);
  const [remainingInputs, setRemainingInputs] = useState<Record<string, string>>({});
  const [adjustReason, setAdjustReason] = useState('');
  const [confirmWord, setConfirmWord] = useState('');
  const [submittingAdjust, setSubmittingAdjust] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  const loadRolls = useCallback(async () => {
    if (!tipe?.id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await stockApi.getCableRolls(tipe.id, { includeExhausted: true });
      setSummary(res.summary);
      setRolls(res.rolls);
      setRemainingInputs((prev) => {
        const next: Record<string, string> = {};
        for (const r of res.rolls) {
          next[r.id] = prev[r.id] !== undefined ? prev[r.id] : String(r.length_remaining);
        }
        return next;
      });
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Gagal memuat daftar roll kabel.'));
    } finally {
      setLoading(false);
    }
  }, [tipe?.id]);

  const loadHistory = useCallback(async (rollId: string) => {
    setSelectedRollId(rollId);
    setHistoryLoading(true);
    try {
      const res = await stockApi.getCableRollDetail(rollId);
      setRollHistory(res.history || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Gagal memuat riwayat roll.'), 'error');
      setRollHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isOpen && tipe?.id) {
      setActiveTab('rolls');
      setStatusFilter('ALL');
      setSelectedRollId(null);
      setRollHistory([]);
      setCheckedRollIds([]);
      setAdjustReason('');
      setConfirmWord('');
      setAdjustError(null);
      loadRolls();
    }
  }, [isOpen, tipe?.id, loadRolls]);

  const filteredRolls = useMemo(() => {
    if (statusFilter === 'ALL') return rolls;
    return rolls.filter((r) => r.roll_status === statusFilter);
  }, [rolls, statusFilter]);

  const selectedDetailRoll = useMemo(
    () => rolls.find((r) => r.id === selectedRollId) || null,
    [rolls, selectedRollId]
  );

  const rollsMap = useMemo(() => {
    const map = new Map<string, CableRollRecord>();
    for (const r of rolls) map.set(r.id, r);
    return map;
  }, [rolls]);

  const toggleCheckRoll = (rollId: string) => {
    setCheckedRollIds((prev) =>
      prev.includes(rollId) ? prev.filter((id) => id !== rollId) : [...prev, rollId]
    );
  };

  const openQuickAdjustForRoll = (roll: CableRollRecord) => {
    setCheckedRollIds((prev) => (prev.includes(roll.id) ? prev : [...prev, roll.id]));
    setRemainingInputs((prev) => ({
      ...prev,
      [roll.id]: String(roll.length_remaining)
    }));
    setActiveTab('adjust');
    setAdjustError(null);
  };

  const adjustmentPreview = useMemo(() => {
    let totalBefore = 0;
    let totalAfter = 0;
    const validItems: Array<{
      roll: CableRollRecord;
      nextVal: number;
      delta: number;
      nextStatus: CableRollStatus;
      error?: string;
    }> = [];

    for (const id of checkedRollIds) {
      const roll = rollsMap.get(id);
      if (!roll) continue;
      const raw = remainingInputs[id] ?? String(roll.length_remaining);
      const parsed = Number(raw);
      totalBefore = round2(totalBefore + roll.length_remaining);

      if (raw.trim() === '' || !Number.isFinite(parsed)) {
        validItems.push({
          roll,
          nextVal: roll.length_remaining,
          delta: 0,
          nextStatus: roll.roll_status,
          error: 'Angka tidak valid'
        });
        totalAfter = round2(totalAfter + roll.length_remaining);
        continue;
      }

      const rounded = round2(parsed);
      if (rounded < 0 || rounded > roll.length_initial) {
        validItems.push({
          roll,
          nextVal: rounded,
          delta: round2(rounded - roll.length_remaining),
          nextStatus: rounded <= 0 ? 'HABIS' : rounded >= roll.length_initial ? 'UTUH' : 'TERBUKA',
          error: `Harus 0 – ${roll.length_initial} m`
        });
        totalAfter = round2(totalAfter + rounded);
        continue;
      }

      const nextStatus: CableRollStatus =
        rounded <= 0 ? 'HABIS' : rounded >= roll.length_initial ? 'UTUH' : 'TERBUKA';
      totalAfter = round2(totalAfter + rounded);
      validItems.push({
        roll,
        nextVal: rounded,
        delta: round2(rounded - roll.length_remaining),
        nextStatus
      });
    }

    return {
      items: validItems,
      totalBefore,
      totalAfter,
      netDelta: round2(totalAfter - totalBefore),
      hasErrors: validItems.some((v) => Boolean(v.error))
    };
  }, [checkedRollIds, remainingInputs, rollsMap]);

  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || checkedRollIds.length === 0) return;

    if (adjustmentPreview.hasErrors) {
      setAdjustError('Periksa kembali angka sisa meter yang berada di luar rentang valid.');
      return;
    }
    if (adjustReason.trim().length < 3) {
      setAdjustError('Alasan koreksi wajib diisi minimal 3 karakter.');
      return;
    }
    if (confirmWord.trim().toLowerCase() !== 'approve') {
      setAdjustError('Ketik kata "approve" untuk konfirmasi penyesuaian roll.');
      return;
    }

    setSubmittingAdjust(true);
    setAdjustError(null);
    try {
      const isSingle = adjustmentPreview.items.length === 1;
      const sortedIds = adjustmentPreview.items.map((i) => i.roll.id).sort();
      const actionType = isSingle ? 'cable_adjust_roll' : 'cable_bulk_adjust';
      const targetId = isSingle ? sortedIds[0] : `batch:${sortedIds.join(',')}`;
      const targetName = isSingle
        ? adjustmentPreview.items[0].roll.kode_id
        : `${adjustmentPreview.items.length} Roll Kabel`;

      const tokenRes = await api.requestConfirmationToken({
        actionType,
        targetId,
        targetName,
        objectNameTyped: 'approve'
      });

      if (!tokenRes.success || !tokenRes.token) {
        setAdjustError(tokenRes.message || 'Gagal memperoleh token konfirmasi Tingkat 2.');
        return;
      }

      if (isSingle) {
        const entry = adjustmentPreview.items[0];
        const res = await stockApi.adjustCableRoll(entry.roll.id, {
          new_remaining_meters: entry.nextVal,
          reason: adjustReason.trim(),
          confirmation_token: tokenRes.token
        });
        showToast(res.message, 'success');
      } else {
        const res = await stockApi.adjustMultipleCableRolls({
          adjustments: adjustmentPreview.items.map((item) => ({
            item_id: item.roll.id,
            new_remaining_meters: item.nextVal
          })),
          reason: adjustReason.trim(),
          confirmation_token: tokenRes.token
        });
        showToast(res.message, 'success');
      }

      setCheckedRollIds([]);
      setAdjustReason('');
      setConfirmWord('');
      setActiveTab('rolls');
      await Promise.all([loadRolls(), refreshData()]);
      onSuccess?.();
    } catch (err) {
      setAdjustError(getErrorMessage(err, 'Gagal menyimpan penyesuaian roll kabel.'));
    } finally {
      setSubmittingAdjust(false);
    }
  };

  if (!isOpen || !tipe) return null;

  const displayName = produkNama ? `${produkNama} — ${tipe.nama_tipe}` : tipe.nama_tipe;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <Ruler className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Manajemen Roll Kabel
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {displayName}
              {tipe.prefix_id ? ` · Prefix ${tipe.prefix_id}` : ''}
              {tipe.roll_length_default ? ` · Standar ${tipe.roll_length_default} m/roll` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadRolls}
              disabled={loading}
              className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              title="Muat ulang data roll"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary Metric Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-6 py-3.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Panjang Tersedia</div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {summary ? `${summary.total_meter.toLocaleString('id-ID')} m` : '—'}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Roll Utuh</div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
              {summary ? `${summary.roll_utuh} roll` : '—'}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Roll Terbuka (Aktif)</div>
            <div className="text-lg font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
              {summary ? `${summary.roll_terbuka} roll` : '—'}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Roll Habis</div>
            <div className="text-lg font-bold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {summary ? `${summary.roll_habis} roll` : '—'}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('rolls')}
              className={`py-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                activeTab === 'rolls'
                  ? 'border-cyan-600 text-cyan-700 dark:text-cyan-400 dark:border-cyan-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" />
              <span>Daftar Roll ({rolls.length})</span>
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => setActiveTab('adjust')}
                className={`py-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                  activeTab === 'adjust'
                    ? 'border-cyan-600 text-cyan-700 dark:text-cyan-400 dark:border-cyan-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>
                  Penyesuaian Roll {checkedRollIds.length > 0 ? `(${checkedRollIds.length} dipilih)` : ''}
                </span>
              </button>
            )}
          </div>

          {activeTab === 'rolls' && (
            <div className="flex items-center gap-2 py-2">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Status:</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">Semua Roll</option>
                <option value="TERBUKA">Roll Terbuka</option>
                <option value="UTUH">Roll Utuh</option>
                <option value="HABIS">Roll Habis</option>
              </select>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loadError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Memuat data roll kabel...
            </div>
          ) : activeTab === 'rolls' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Roll Table */}
              <div className={selectedDetailRoll ? 'lg:col-span-7' : 'lg:col-span-12'}>
                {filteredRolls.length === 0 ? (
                  <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Tidak ada roll kabel pada filter status ini.
                  </div>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <tr>
                          {canManage && <th className="py-2.5 px-3 w-8"></th>}
                          <th className="py-2.5 px-3">Kode Roll</th>
                          <th className="py-2.5 px-3">Box</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Sisa Panjang</th>
                          <th className="py-2.5 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredRolls.map((roll) => {
                          const pct =
                            roll.length_initial > 0
                              ? Math.min(100, Math.max(0, Math.round((roll.length_remaining / roll.length_initial) * 100)))
                              : 0;
                          const isChecked = checkedRollIds.includes(roll.id);
                          const isSelected = selectedRollId === roll.id;
                          return (
                            <tr
                              key={roll.id}
                              className={`transition-colors ${
                                isSelected
                                  ? 'bg-cyan-50/70 dark:bg-cyan-950/30'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              {canManage && (
                                <td className="py-2.5 px-3">
                                  <button
                                    type="button"
                                    onClick={() => toggleCheckRoll(roll.id)}
                                    className="text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-400"
                                    title="Pilih untuk penyesuaian massal / multi-roll"
                                  >
                                    {isChecked ? (
                                      <CheckSquare className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                                    ) : (
                                      <Square className="w-4 h-4" />
                                    )}
                                  </button>
                                </td>
                              )}
                              <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                                <div>{roll.kode_id}</div>
                                {roll.opened_at && (
                                  <div className="text-[10px] font-sans font-normal text-slate-400">
                                    Dibuka {formatWibDateTime(roll.opened_at)}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                                {roll.box_kode || roll.box_id}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      roll.roll_status === 'UTUH'
                                        ? 'bg-emerald-500'
                                        : roll.roll_status === 'TERBUKA'
                                          ? 'bg-amber-500'
                                          : 'bg-slate-400'
                                    }`}
                                  />
                                  <span>{roll.roll_status}</span>
                                </span>
                              </td>
                              <td className="py-2.5 px-3 min-w-[140px]">
                                <div className="flex items-baseline justify-between gap-2 tabular-nums">
                                  <span className="font-bold text-slate-900 dark:text-slate-100">
                                    {roll.length_remaining} m
                                  </span>
                                  <span className="text-[11px] text-slate-400">/ {roll.length_initial} m</span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1">
                                  <div
                                    className={`h-full transition-all ${
                                      roll.roll_status === 'UTUH'
                                        ? 'bg-emerald-500'
                                        : roll.roll_status === 'TERBUKA'
                                          ? 'bg-amber-500'
                                          : 'bg-slate-400'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => loadHistory(roll.id)}
                                    className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                                  >
                                    <History className="w-3 h-3" />
                                    <span>Riwayat</span>
                                  </button>
                                  {canManage && (
                                    <button
                                      type="button"
                                      onClick={() => openQuickAdjustForRoll(roll)}
                                      className="px-2 py-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800 rounded-md hover:bg-cyan-50 dark:hover:bg-cyan-950/50"
                                    >
                                      Koreksi
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {canManage && checkedRollIds.length > 0 && (
                  <div className="mt-3 p-3 rounded-lg bg-cyan-50 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-800 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-cyan-900 dark:text-cyan-200">
                      {checkedRollIds.length} roll dipilih untuk penyesuaian simultan.
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('adjust')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <span>Sesuaikan {checkedRollIds.length} Roll</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Roll History Drawer */}
              {selectedDetailRoll && (
                <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 p-4 flex flex-col max-h-[460px]">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 font-mono">
                        Riwayat {selectedDetailRoll.kode_id}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Sisa {selectedDetailRoll.length_remaining} m dari {selectedDetailRoll.length_initial} m
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedRollId(null)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto pt-3 space-y-2.5">
                    {historyLoading ? (
                      <p className="text-xs text-slate-500 py-6 text-center">Memuat riwayat...</p>
                    ) : rollHistory.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                        Belum ada pemakaian atau koreksi tercatat pada roll ini.
                      </p>
                    ) : (
                      rollHistory.map((h) => {
                        const isCancelled = h.tx_status === 'DIBATALKAN';
                        const isAddition = h.meters < 0;
                        return (
                          <div
                            key={h.id}
                            className={`p-3 rounded-lg border text-xs bg-white dark:bg-slate-900 ${
                              isCancelled
                                ? 'border-slate-200 dark:border-slate-800 opacity-65'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                {h.external_ref ? `Tiket #${h.external_ref}` : h.id_aktivitas}
                              </span>
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  isCancelled
                                    ? 'line-through text-slate-400'
                                    : isAddition
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {isAddition ? `+${Math.abs(h.meters)} m` : `-${h.meters} m`}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                              {h.actor_nama || 'Sistem'} · {formatWibDateTime(h.occurred_at)}
                              {isCancelled ? ' · DIBATALKAN' : ''}
                            </div>
                            {h.catatan && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5 leading-snug">
                                {h.catatan}
                              </p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Adjustment Tab: 1 or 2+ Rolls Simultaneously */
            <form onSubmit={handleSubmitAdjustment} className="space-y-4">
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                Centang satu atau beberapa roll yang sama-sama terpakai di lapangan, lalu atur panjang sisa aktual masing-masing roll. Sistem mencatat seluruh perubahan dalam satu transaksi atomik.
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Roll selector list */}
                <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto">
                  <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Pilih Roll Kabel ({checkedRollIds.length} aktif)
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rolls.map((roll) => {
                      const checked = checkedRollIds.includes(roll.id);
                      return (
                        <button
                          key={roll.id}
                          type="button"
                          onClick={() => toggleCheckRoll(roll.id)}
                          className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                            checked
                              ? 'bg-cyan-50/70 dark:bg-cyan-950/30'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <div className="truncate">
                              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {roll.kode_id}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {roll.box_kode || roll.box_id} · {roll.roll_status}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                            {roll.length_remaining} m
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Adjustment editor */}
                <div className="lg:col-span-7 space-y-4">
                  {adjustmentPreview.items.length === 0 ? (
                    <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      Pilih minimal 1 roll di sebelah kiri untuk menyesuaikan sisa meternya.
                    </div>
                  ) : (
                    <>
                      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                          <span>Penyesuaian Sisa Panjang</span>
                          <span className="tabular-nums normal-case font-semibold text-slate-700 dark:text-slate-200">
                            Total: {adjustmentPreview.totalBefore} m → {adjustmentPreview.totalAfter} m (
                            {adjustmentPreview.netDelta >= 0 ? `+${adjustmentPreview.netDelta}` : adjustmentPreview.netDelta} m)
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[220px] overflow-y-auto">
                          {adjustmentPreview.items.map((item) => (
                            <div key={item.roll.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                              <div>
                                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                  {item.roll.kode_id}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  Saat ini: {item.roll.length_remaining} m · Maks: {item.roll.length_initial} m · Status baru: {item.nextStatus}
                                </div>
                                {item.error && (
                                  <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium mt-0.5">
                                    {item.error}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  max={item.roll.length_initial}
                                  inputMode="decimal"
                                  value={remainingInputs[item.roll.id] ?? ''}
                                  onChange={(e) =>
                                    setRemainingInputs((prev) => ({
                                      ...prev,
                                      [item.roll.id]: e.target.value
                                    }))
                                  }
                                  className="w-28 px-2.5 py-1.5 text-right font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                                />
                                <span className="text-slate-500 dark:text-slate-400">m</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRemainingInputs((prev) => ({
                                      ...prev,
                                      [item.roll.id]: '0'
                                    }))
                                  }
                                  className="px-2 py-1.5 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  Habis (0m)
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Alasan Penyesuaian *
                          </label>
                          <input
                            type="text"
                            required
                            minLength={3}
                            value={adjustReason}
                            onChange={(e) => setAdjustReason(e.target.value)}
                            placeholder="Contoh: Penarikan kabel bersama dari 2 roll di cluster utara"
                            className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Ketik <code className="font-mono text-cyan-700 dark:text-cyan-400">approve</code> untuk Konfirmasi *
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
                      </div>

                      {adjustError && (
                        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                          {adjustError}
                        </div>
                      )}

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setActiveTab('rolls')}
                          className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={
                            submittingAdjust ||
                            adjustmentPreview.items.length === 0 ||
                            adjustmentPreview.hasErrors ||
                            adjustReason.trim().length < 3 ||
                            confirmWord.trim().toLowerCase() !== 'approve'
                          }
                          className="px-4 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {submittingAdjust ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>
                            Simpan Penyesuaian ({adjustmentPreview.items.length} Roll)
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
