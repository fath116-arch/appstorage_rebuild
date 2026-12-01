import React, { useState, useEffect } from 'react';
import {
  X,
  RefreshCw,
  Box as BoxIcon,
  ArrowRightLeft,
  Trash2
} from 'lucide-react';
import { catalogApi, Produk, Tipe } from '../../services/catalogApi';
import { stockApi } from '../../services/stockApi';
import { DeleteConfirmTarget } from '../common/ConfirmDeleteModal';
import { buildDeleteTypeItemTarget, buildDeleteTypeItemsBulkTarget } from './catalogDeleteBuilders';

interface CatalogTypeItemsModalProps {
  tipe: Tipe | null;
  products: Produk[];
  boxesList: any[];
  canManageCatalog: boolean;
  canManageStock: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
  refreshAll: () => Promise<void>;
  onRequestDeleteTarget: (target: DeleteConfirmTarget) => void;
  onClose: () => void;
}

export const CatalogTypeItemsModal: React.FC<CatalogTypeItemsModalProps> = ({
  tipe,
  products,
  boxesList,
  canManageCatalog,
  canManageStock,
  showToast,
  refreshAll,
  onRequestDeleteTarget,
  onClose,
}) => {
  const [typeItemsData, setTypeItemsData] = useState<{ items: any[]; stokJumlah: any[] }>({ items: [], stokJumlah: [] });
  const [loadingTypeItems, setLoadingTypeItems] = useState<boolean>(false);
  const [itemConditionFilter, setItemConditionFilter] = useState<string>('ALL');
  const [selectedTypeItemIds, setSelectedTypeItemIds] = useState<string[]>([]);
  const [selectedTypeSjBoxIds, setSelectedTypeSjBoxIds] = useState<string[]>([]);

  const [editingTypeItem, setEditingTypeItem] = useState<any | null>(null);
  const [editTypeItemKondisi, setEditTypeItemKondisi] = useState<'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak'>('Baik');
  const [editTypeItemCatatan, setEditTypeItemCatatan] = useState<string>('');

  const [typeItemsMoveTarget, setTypeItemsMoveTarget] = useState<{
    mode: 'per_id' | 'jumlah';
    itemIds?: string[];
    label: string;
    boxAsalId: string;
    maxQty?: number;
  } | null>(null);
  const [typeMoveBoxId, setTypeMoveBoxId] = useState<string>('');
  const [typeMoveTipeId, setTypeMoveTipeId] = useState<string>('SAME');
  const [typeMoveQty, setTypeMoveQty] = useState<string>('1');
  const [typeMoveNote, setTypeMoveNote] = useState<string>('');
  const [typeMoveSubmitting, setTypeMoveSubmitting] = useState(false);

  const [typeItemsDeleteSjTarget, setTypeItemsDeleteSjTarget] = useState<{
    tipeId: number;
    boxId: string;
    boxKode: string;
    totalQty: number;
    reservedQty: number;
    freeQty: number;
  } | null>(null);
  const [typeDeleteSjQty, setTypeDeleteSjQty] = useState<string>('1');

  useEffect(() => {
    if (!tipe) return;
    let active = true;
    setItemConditionFilter('ALL');
    setSelectedTypeItemIds([]);
    setSelectedTypeSjBoxIds([]);
    setEditingTypeItem(null);
    setTypeItemsMoveTarget(null);
    setTypeItemsDeleteSjTarget(null);
    setLoadingTypeItems(true);
    catalogApi.getItemsByTipe(tipe.id)
      .then((res) => {
        if (active) setTypeItemsData(res);
      })
      .catch((err: any) => {
        if (active) showToast(err.message, 'error');
      })
      .finally(() => {
        if (active) setLoadingTypeItems(false);
      });
    return () => { active = false; };
  }, [tipe, showToast]);

  if (!tipe) return null;

  const reloadCurrentTypeItems = async () => {
    const updated = await catalogApi.getItemsByTipe(tipe.id);
    setTypeItemsData(updated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-3xl w-full p-6 shadow-xl space-y-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
              <BoxIcon className="w-5 h-5 text-emerald-500" />
              <span>Daftar Item Fisik &amp; Stok Tipe</span>
            </h3>
            <span className="text-xs text-slate-500">
              Tipe: <strong>{tipe.nama_tipe}</strong> ({tipe.produk_nama}) · Mode:{' '}
              <span className="font-mono">{tipe.mode_stok === 'per_id' ? 'Ber-ID' : 'Non-SN (Jumlah)'}</span>
            </span>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loadingTypeItems ? (
          <div className="py-12 text-center text-slate-500">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
            <span>Memuat item fisik...</span>
          </div>
        ) : (
          <div className="overflow-y-auto space-y-4 pr-1 flex-1 text-xs">
            {/* Inline Form Pindah Unit (per_id / jumlah ke Box atau Tipe lain) */}
            {typeItemsMoveTarget && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const chosenBoxId = typeMoveBoxId.trim();
                  const chosenTipeId = typeMoveTipeId !== 'SAME' ? Number(typeMoveTipeId) : undefined;
                  if (!chosenBoxId && !chosenTipeId) {
                    showToast('Pilih Box tujuan atau Varian Tipe tujuan terlebih dahulu.', 'warning');
                    return;
                  }
                  setTypeMoveSubmitting(true);
                  try {
                    const res = await stockApi.moveUnit({
                      item_ids: typeItemsMoveTarget.mode === 'per_id' ? typeItemsMoveTarget.itemIds : undefined,
                      tipe_asal_id: tipe.id,
                      box_asal_id: typeItemsMoveTarget.boxAsalId,
                      jumlah: typeItemsMoveTarget.mode === 'jumlah' ? Math.max(1, parseInt(typeMoveQty, 10) || 1) : undefined,
                      box_tujuan_id: chosenBoxId || undefined,
                      tipe_tujuan_id: chosenTipeId,
                      catatan: typeMoveNote.trim() || undefined
                    });
                    showToast(res.message, 'success');
                    setTypeItemsMoveTarget(null);
                    setSelectedTypeItemIds([]);
                    await reloadCurrentTypeItems();
                    await refreshAll();
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : 'Gagal memindahkan unit.', 'error');
                  } finally {
                    setTypeMoveSubmitting(false);
                  }
                }}
                className="p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>Pindah {typeItemsMoveTarget.label}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setTypeItemsMoveTarget(null)}
                    className="text-slate-500 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Pindah ke Storage Box
                    </label>
                    <select
                      value={typeMoveBoxId}
                      onChange={(e) => setTypeMoveBoxId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                    >
                      <option value="">-- Tetap di Box Asal --</option>
                      {boxesList.map((b: any) => (
                        <option key={b.id} value={b.id}>
                          {b.kode} {b.keterangan ? `(${b.keterangan})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Pindah ke Varian Tipe Lain (Mode Sama)
                    </label>
                    <select
                      value={typeMoveTipeId}
                      onChange={(e) => setTypeMoveTipeId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                    >
                      <option value="SAME">-- Tetap di Tipe Saat Ini --</option>
                      {products.flatMap((p) =>
                        (p.tipes || [])
                          .filter((t) => t.id !== tipe.id && t.mode_stok === tipe.mode_stok)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {p.nama} — {t.nama_tipe}
                            </option>
                          ))
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {typeItemsMoveTarget.mode === 'jumlah' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Jumlah Dipindah (Maks bebas: {typeItemsMoveTarget.maxQty || 1})
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={typeItemsMoveTarget.maxQty || 1}
                        value={typeMoveQty}
                        onChange={(e) => setTypeMoveQty(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded font-mono text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  )}
                  <div className={typeItemsMoveTarget.mode === 'jumlah' ? '' : 'sm:col-span-2'}>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Catatan Mutasi (Opsional)
                    </label>
                    <input
                      type="text"
                      value={typeMoveNote}
                      onChange={(e) => setTypeMoveNote(e.target.value)}
                      placeholder="Alasan pemindahan..."
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setTypeItemsMoveTarget(null)}
                    className="px-3 py-1.5 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={typeMoveSubmitting}
                    className="px-3 py-1.5 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded disabled:opacity-50"
                  >
                    {typeMoveSubmitting ? 'Memindahkan...' : 'Jalankan Pemindahan'}
                  </button>
                </div>
              </form>
            )}

            {/* Inline Form Hapus Stok Jumlah Non-SN */}
            {typeItemsDeleteSjTarget && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const qtyToDelete = Math.max(1, parseInt(typeDeleteSjQty, 10) || 1);
                  const target = typeItemsDeleteSjTarget;
                  setTypeItemsDeleteSjTarget(null);
                  onRequestDeleteTarget({
                    actionType: 'delete_stok_jumlah',
                    targetId: `${target.tipeId}:${target.boxId}`,
                    targetName: `${qtyToDelete} unit ${tipe.nama_tipe} (Box ${target.boxKode})`,
                    entityLabel: 'Stok Non-SN',
                    blockerMessage:
                      target.freeQty <= 0
                        ? `Seluruh stok di Box ${target.boxKode} sedang dipesan (${target.reservedQty} reserved) sehingga tidak bisa dihapus.`
                        : qtyToDelete > target.freeQty
                        ? `Jumlah hapus (${qtyToDelete}) melebihi stok bebas (${target.freeQty} unit; ${target.reservedQty} unit sedang dipesan).`
                        : null,
                    onConfirm: async (token) => {
                      const res = await stockApi.deleteStokJumlah(target.tipeId, target.boxId, qtyToDelete, token);
                      showToast(res.message, 'success');
                      await reloadCurrentTypeItems();
                      await refreshAll();
                    }
                  });
                }}
                className="p-3.5 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                    <Trash2 className="w-4 h-4" />
                    <span>Hapus Stok Non-SN — Box {typeItemsDeleteSjTarget.boxKode}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setTypeItemsDeleteSjTarget(null)}
                    className="text-slate-500 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Total: <strong className="font-mono">{typeItemsDeleteSjTarget.totalQty}</strong> · Dipesan:{' '}
                  <strong className="font-mono">{typeItemsDeleteSjTarget.reservedQty}</strong> · Bebas dihapus:{' '}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-300">{typeItemsDeleteSjTarget.freeQty}</strong>
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, typeItemsDeleteSjTarget.freeQty)}
                    value={typeDeleteSjQty}
                    onChange={(e) => setTypeDeleteSjQty(e.target.value)}
                    className="w-32 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 rounded font-mono text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setTypeDeleteSjQty(String(Math.max(1, typeItemsDeleteSjTarget.freeQty)))}
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200"
                  >
                    Semua Bebas ({typeItemsDeleteSjTarget.freeQty})
                  </button>
                  <button
                    type="submit"
                    disabled={typeItemsDeleteSjTarget.freeQty <= 0}
                    className="ml-auto px-3 py-1.5 font-bold text-white bg-rose-600 hover:bg-rose-500 rounded disabled:opacity-50"
                  >
                    Lanjut Hapus
                  </button>
                </div>
              </form>
            )}

            {/* Mode Stok Jumlah (Bulk non-SN) */}
            {typeItemsData.stokJumlah && typeItemsData.stokJumlah.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-700 dark:text-slate-300">
                    Stok Jumlah (Non-SN) per Box:
                  </h4>
                  {canManageCatalog && selectedTypeSjBoxIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const chosenSj = typeItemsData.stokJumlah.filter((sj: any) =>
                          selectedTypeSjBoxIds.includes(String(sj.box_id))
                        );
                        if (chosenSj.length === 0) return;
                        const entries = chosenSj.map((sj: any) => {
                          const freeQty = Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0));
                          return { tipe_id: tipe.id, box_id: String(sj.box_id), jumlah: freeQty, boxKode: sj.box_kode, freeQty };
                        });
                        const blocked = entries.filter((ent) => ent.freeQty <= 0);
                        const sortedKeys = entries.map((ent) => `${ent.tipe_id}:${ent.box_id}`).sort();
                        onRequestDeleteTarget({
                          actionType: 'delete_stok_jumlah',
                          targetId: `bulk:${sortedKeys.join(',')}`,
                          targetName: `Stok Non-SN di ${entries.length} Box`,
                          entityLabel: 'Stok Non-SN',
                          itemCount: entries.length,
                          itemLabels: entries.map((ent) => `Box ${ent.boxKode}: ${ent.freeQty} unit bebas`),
                          blockerMessage:
                            blocked.length > 0
                              ? `Box berikut tidak memiliki stok bebas karena seluruhnya sedang dipesan: ${blocked.map((b) => b.boxKode).join(', ')}.`
                              : null,
                          onConfirm: async (token) => {
                            const res = await stockApi.deleteStokJumlahBulk(
                              entries.map((ent) => ({ tipe_id: ent.tipe_id, box_id: ent.box_id, jumlah: ent.jumlah })),
                              token
                            );
                            showToast(res.message, 'success');
                            setSelectedTypeSjBoxIds([]);
                            await reloadCurrentTypeItems();
                            await refreshAll();
                          }
                        });
                      }}
                      className="px-2.5 py-1 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded flex items-center gap-1 shadow-xs"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Stok Non-SN Terpilih ({selectedTypeSjBoxIds.length})</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {typeItemsData.stokJumlah.map((sj: any, idx: number) => {
                    const boxIdStr = String(sj.box_id || '');
                    const totalQty = Number(sj.jumlah || 0);
                    const reservedQty = Number(sj.reserved_qty || 0);
                    const freeQty = Math.max(0, totalQty - reservedQty);
                    const isSjSelected = selectedTypeSjBoxIds.includes(boxIdStr);
                    return (
                      <div
                        key={boxIdStr || idx}
                        className={`p-3 rounded-lg border flex items-center justify-between gap-2 ${
                          isSjSelected
                            ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-500'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          {canManageCatalog && boxIdStr && (
                            <input
                              type="checkbox"
                              checked={isSjSelected}
                              onChange={() => {
                                setSelectedTypeSjBoxIds((prev) =>
                                  prev.includes(boxIdStr) ? prev.filter((id) => id !== boxIdStr) : [...prev, boxIdStr]
                                );
                              }}
                              aria-label={`Pilih stok non-SN di Box ${sj.box_kode}`}
                              className="mt-1 h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 dark:text-white">{sj.box_kode}</span>
                            {sj.box_keterangan && <span className="text-[11px] text-slate-500 block truncate">{sj.box_keterangan}</span>}
                            <div className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-300 font-bold mt-0.5">
                              {totalQty} unit{reservedQty > 0 ? ` · ${reservedQty} dipesan` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {(canManageStock || canManageCatalog) && freeQty > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setTypeItemsDeleteSjTarget(null);
                                setTypeItemsMoveTarget({
                                  mode: 'jumlah',
                                  label: `Stok Non-SN dari Box ${sj.box_kode}`,
                                  boxAsalId: boxIdStr,
                                  maxQty: freeQty
                                });
                                setTypeMoveBoxId('');
                                setTypeMoveTipeId('SAME');
                                setTypeMoveQty(String(freeQty));
                                setTypeMoveNote('');
                              }}
                              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded transition-colors"
                              title={`Pindah stok dari Box ${sj.box_kode}`}
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canManageCatalog && (
                            <button
                              type="button"
                              onClick={() => {
                                setTypeItemsMoveTarget(null);
                                setTypeItemsDeleteSjTarget({
                                  tipeId: tipe.id,
                                  boxId: boxIdStr,
                                  boxKode: sj.box_kode,
                                  totalQty,
                                  reservedQty,
                                  freeQty
                                });
                                setTypeDeleteSjQty(String(Math.max(1, freeQty)));
                              }}
                              className="p-1.5 text-rose-500 hover:text-rose-700 dark:text-rose-400 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded transition-colors"
                              title={`Hapus stok non-SN di Box ${sj.box_kode}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Item Fisik Ber-ID */}
            {typeItemsData.items && typeItemsData.items.length > 0 ? (() => {
              const visibleItems = typeItemsData.items.filter(
                (it) => itemConditionFilter === 'ALL' || (it.kondisi || 'Baik') === itemConditionFilter
              );
              const visibleIds = visibleItems.map((it: any) => String(it.id));
              const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedTypeItemIds.includes(id));

              return (
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-700 dark:text-slate-300">
                      Rincian Item Fisik Ber-ID ({typeItemsData.items.length} Unit Aktif):
                    </h4>
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      {(canManageCatalog || canManageStock) && selectedTypeItemIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const chosen = typeItemsData.items.filter((it) => selectedTypeItemIds.includes(String(it.id)));
                            if (chosen.length === 0) return;
                            setTypeItemsDeleteSjTarget(null);
                            setTypeItemsMoveTarget({
                              mode: 'per_id',
                              itemIds: chosen.map((it: any) => String(it.id)),
                              label: `${chosen.length} Item Fisik Terpilih`,
                              boxAsalId: String(chosen[0].box_id || '')
                            });
                            setTypeMoveBoxId('');
                            setTypeMoveTipeId('SAME');
                            setTypeMoveNote('');
                          }}
                          className="px-2.5 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded flex items-center gap-1 shadow-xs"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>Pindah Box / Tipe ({selectedTypeItemIds.length})</span>
                        </button>
                      )}
                      {canManageCatalog && selectedTypeItemIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const chosen = typeItemsData.items.filter((it) => selectedTypeItemIds.includes(String(it.id)));
                            onRequestDeleteTarget(
                              buildDeleteTypeItemsBulkTarget(chosen, {
                                showToast,
                                refreshAll,
                                onAfterDelete: async () => {
                                  setSelectedTypeItemIds([]);
                                  await reloadCurrentTypeItems();
                                }
                              })
                            );
                          }}
                          className="px-2.5 py-1 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded flex items-center gap-1 shadow-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Item Terpilih ({selectedTypeItemIds.length})</span>
                        </button>
                      )}
                      <span className="text-slate-500">Filter Kondisi:</span>
                      <select
                        value={itemConditionFilter}
                        onChange={e => setItemConditionFilter(e.target.value)}
                        className="px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs font-medium"
                      >
                        <option value="ALL">Semua Kondisi</option>
                        <option value="Baru">Baru</option>
                        <option value="Baik">Baik</option>
                        <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                        <option value="Rusak">Rusak</option>
                      </select>
                    </div>
                  </div>

                  {/* Inline Condition Edit Sub-Form */}
                  {editingTypeItem && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await catalogApi.updateItemCondition(
                            editingTypeItem.id,
                            editTypeItemKondisi,
                            editTypeItemCatatan.trim() || undefined
                          );
                          showToast(`Kondisi item "${editingTypeItem.kode_id}" berhasil diubah ke ${editTypeItemKondisi}.`, 'success');
                          setEditingTypeItem(null);
                          await reloadCurrentTypeItems();
                          await refreshAll();
                        } catch (err: any) {
                          showToast(err.message, 'error');
                        }
                      }}
                      className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-stretch sm:items-end gap-2"
                    >
                      <div className="flex-1">
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Kondisi untuk {editingTypeItem.kode_id}
                        </label>
                        <select
                          value={editTypeItemKondisi}
                          onChange={(e) => setEditTypeItemKondisi(e.target.value as any)}
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs font-semibold text-slate-900 dark:text-slate-100"
                        >
                          <option value="Baru">Baru</option>
                          <option value="Baik">Baik</option>
                          <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                          <option value="Rusak">Rusak</option>
                        </select>
                      </div>
                      <div className="flex-1">
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Catatan Kondisi (Opsional)
                        </label>
                        <input
                          type="text"
                          value={editTypeItemCatatan}
                          onChange={(e) => setEditTypeItemCatatan(e.target.value)}
                          placeholder="Catatan kondisi..."
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingTypeItem(null)}
                          className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded"
                        >
                          Simpan
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700 text-[11px]">
                        <tr>
                          {(canManageCatalog || canManageStock) && (
                            <th className="p-2.5 w-8">
                              <input
                                type="checkbox"
                                checked={allVisibleSelected}
                                onChange={() => {
                                  if (allVisibleSelected) {
                                    setSelectedTypeItemIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
                                  } else {
                                    setSelectedTypeItemIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
                                  }
                                }}
                                aria-label="Pilih semua item fisik"
                                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                              />
                            </th>
                          )}
                          <th className="p-2.5">KODE ID (SN / MANUAL)</th>
                          <th className="p-2.5">LOKASI BOX</th>
                          <th className="p-2.5">KONDISI</th>
                          <th className="p-2.5">STATUS</th>
                          <th className="p-2.5">AKSI</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                        {visibleItems.map((it: any) => {
                          const kondisi = it.kondisi || 'Baik';
                          const isItemSelected = selectedTypeItemIds.includes(String(it.id));
                          const badgeClass =
                            kondisi === 'Baru'
                              ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                              : kondisi === 'Perlu Perbaikan'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                              : kondisi === 'Rusak'
                              ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                              : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800';

                          return (
                            <tr key={it.id} className={isItemSelected ? 'bg-emerald-50/50 dark:bg-emerald-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}>
                              {(canManageCatalog || canManageStock) && (
                                <td className="p-2.5">
                                  <input
                                    type="checkbox"
                                    checked={isItemSelected}
                                    onChange={() => {
                                      const strId = String(it.id);
                                      setSelectedTypeItemIds((prev) =>
                                        prev.includes(strId) ? prev.filter((id) => id !== strId) : [...prev, strId]
                                      );
                                    }}
                                    aria-label={`Pilih item ${it.kode_id}`}
                                    className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                                  />
                                </td>
                              )}
                              <td className="p-2.5 font-bold text-slate-900 dark:text-slate-100">
                                {it.kode_id}
                                {it.catatan_kondisi && (
                                  <span className="block font-sans text-[10px] text-slate-500 font-normal">
                                    {it.catatan_kondisi}
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5">
                                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                  {it.box_kode}
                                </span>
                              </td>
                              <td className="p-2.5">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-sans font-bold border ${badgeClass}`}>
                                  {kondisi}
                                </span>
                              </td>
                              <td className="p-2.5">
                                <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                                  {it.status}
                                </span>
                              </td>
                              <td className="p-2.5">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTypeItem(it);
                                      setEditTypeItemKondisi(kondisi);
                                      setEditTypeItemCatatan(it.catatan_kondisi || '');
                                    }}
                                    className="font-sans text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline font-semibold whitespace-nowrap"
                                  >
                                    Ubah Kondisi
                                  </button>
                                  {(canManageCatalog || canManageStock) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTypeItemsDeleteSjTarget(null);
                                        setTypeItemsMoveTarget({
                                          mode: 'per_id',
                                          itemIds: [String(it.id)],
                                          label: `Item ${it.kode_id}`,
                                          boxAsalId: String(it.box_id || '')
                                        });
                                        setTypeMoveBoxId('');
                                        setTypeMoveTipeId('SAME');
                                        setTypeMoveNote('');
                                      }}
                                      className="p-1 text-slate-500 hover:text-emerald-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors"
                                      title={`Pindah ${it.kode_id} ke Box / Tipe lain`}
                                      aria-label={`Pindah Item ${it.kode_id}`}
                                    >
                                      <ArrowRightLeft className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {canManageCatalog && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onRequestDeleteTarget(
                                          buildDeleteTypeItemTarget(it, {
                                            showToast,
                                            refreshAll,
                                            onAfterDelete: async () => {
                                              setSelectedTypeItemIds((prev) => prev.filter((id) => id !== it.id));
                                              await reloadCurrentTypeItems();
                                            }
                                          })
                                        )
                                      }
                                      className="p-1 text-rose-500 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded transition-colors"
                                      title={`Hapus Item ${it.kode_id}`}
                                      aria-label={`Hapus Item ${it.kode_id}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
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
                </div>
              );
            })() : (
              (!typeItemsData.stokJumlah || typeItemsData.stokJumlah.length === 0) && (
                <div className="py-8 text-center text-slate-500">
                  <span>Belum ada barang fisik atau stok jumlah yang aktif untuk tipe ini.</span>
                </div>
              )
            )}
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
