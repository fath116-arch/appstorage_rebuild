/**
 * Box Content Modal (FieldOps Inventory v1.4.0 — Produk-Only Model)
 * Menampilkan isi box penyimpanan dikelompokkan per Produk,
 * dengan fitur Pindah Box / Produk (tunggal & massal), Ubah Kondisi,
 * serta Hapus Item Ber-ID maupun Stok Jumlah Non-SN.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  RefreshCw,
  ArrowRightLeft,
  Tag,
  Box as BoxIcon,
  Trash2,
  CheckSquare,
  Square
} from 'lucide-react';
import { stockApi, Box, BoxContentsResponse, BoxContentItem } from '../../services/stockApi';
import { catalogApi, Produk } from '../../services/catalogApi';
import { useAuth } from '../../context/AuthContext';
import { useInventory } from '../../context/InventoryContext';
import { isFeatureEnabled } from '../../utils/permissions';
import { shakeFormInvalidFields } from '../../utils/formValidation';
import { ConfirmDeleteModal, DeleteConfirmTarget } from '../common/ConfirmDeleteModal';

interface BoxContentModalProps {
  isOpen: boolean;
  boxIdOrKode: string | null;
  onClose: () => void;
  onRefreshParent?: () => void;
}

interface MovingTarget {
  mode: 'per_id' | 'jumlah';
  itemIds?: string[];
  kodeIdLabel?: string;
  produkAsalId: number;
  sourceProdukLabel: string;
  jumlahAvailable?: number;
}

interface DeletingStokTarget {
  produkId: number;
  boxId: string;
  label: string;
  totalQty: number;
  reservedQty: number;
  freeQty: number;
}

export const BoxContentModal: React.FC<BoxContentModalProps> = ({
  isOpen,
  boxIdOrKode,
  onClose,
  onRefreshParent
}) => {
  const { user } = useAuth();
  const { showToast, refreshData } = useInventory();
  const canManageCatalog = isFeatureEnabled(user, 'catalog_manage');
  const canManageStock = isFeatureEnabled(user, 'stock_in_out');
  const canMove = canManageCatalog || canManageStock;

  const [data, setData] = useState<BoxContentsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [allBoxes, setAllBoxes] = useState<Box[]>([]);
  const [allProducts, setAllProducts] = useState<Produk[]>([]);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [selectedSjProdukIds, setSelectedSjProdukIds] = useState<number[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(null);

  // State Pindah Box &/atau Produk
  const [movingTarget, setMovingTarget] = useState<MovingTarget | null>(null);
  const [targetBoxId, setTargetBoxId] = useState<string>('');
  const [targetProdukId, setTargetProdukId] = useState<string>('SAME');
  const [moveQuantity, setMoveQuantity] = useState<string>('1');
  const [moveCatatan, setMoveCatatan] = useState<string>('');
  const [movingSubmitting, setMovingSubmitting] = useState<boolean>(false);

  // State Hapus Stok Jumlah Non-SN
  const [deletingStokTarget, setDeletingStokTarget] = useState<DeletingStokTarget | null>(null);
  const [deleteStokQty, setDeleteStokQty] = useState<string>('1');

  // State Ubah Kondisi Item
  const [editingConditionItem, setEditingConditionItem] = useState<BoxContentItem | null>(null);
  const [newKondisi, setNewKondisi] = useState<'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak'>('Baik');
  const [catatanKondisiInput, setCatatanKondisiInput] = useState<string>('');

  const loadContents = useCallback(async () => {
    if (!boxIdOrKode) return;
    try {
      setLoading(true);
      setLoadError(null);
      const [resContents, boxes, prods] = await Promise.all([
        stockApi.getBoxContents(boxIdOrKode),
        stockApi.listBoxes(),
        catalogApi.listProduk().catch(() => [])
      ]);
      setData(resContents);
      setAllBoxes(boxes);
      setAllProducts(prods || []);
      const otherBoxes = boxes.filter(b => b.id !== resContents.box.id);
      setTargetBoxId(otherBoxes.length > 0 ? otherBoxes[0].id : resContents.box.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Isi Storage Box belum bisa dimuat. Coba lagi.';
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [boxIdOrKode, showToast]);

  useEffect(() => {
    if (isOpen && boxIdOrKode) {
      setMovingTarget(null);
      setDeletingStokTarget(null);
      setEditingConditionItem(null);
      setSelectedItemIds([]);
      setSelectedSjProdukIds([]);
      setDeleteTarget(null);
      loadContents();
    } else if (!isOpen) {
      setData(null);
      setLoadError(null);
      setMovingTarget(null);
      setDeletingStokTarget(null);
      setEditingConditionItem(null);
      setSelectedItemIds([]);
      setSelectedSjProdukIds([]);
      setDeleteTarget(null);
    }
  }, [isOpen, boxIdOrKode, loadContents]);

  useEffect(() => {
    if (editingConditionItem) {
      setNewKondisi(editingConditionItem.kondisi || 'Baik');
      setCatatanKondisiInput(editingConditionItem.catatan_kondisi || '');
    }
  }, [editingConditionItem]);

  const compatibleProdukOptions = useMemo(() => {
    if (!movingTarget) return [] as Produk[];
    return allProducts.filter((p) => {
      const isPerIdCompatible = movingTarget.mode === 'per_id' && (p.mode_stok === 'per_id' || p.mode_stok === 'roll_meter');
      const isJumlahCompatible = movingTarget.mode === 'jumlah' && p.mode_stok === 'jumlah';
      return (isPerIdCompatible || isJumlahCompatible) && p.id !== movingTarget.produkAsalId;
    });
  }, [allProducts, movingTarget]);

  if (!isOpen || !boxIdOrKode) return null;

  const openMoveDialog = (target: MovingTarget) => {
    if (!data) return;
    setDeletingStokTarget(null);
    setEditingConditionItem(null);
    setMovingTarget(target);
    const otherBoxes = allBoxes.filter(b => b.id !== data.box.id);
    setTargetBoxId(otherBoxes.length > 0 ? otherBoxes[0].id : data.box.id);
    setTargetProdukId('SAME');
    setMoveQuantity(target.mode === 'jumlah' ? String(Math.max(1, target.jumlahAvailable || 1)) : '1');
    setMoveCatatan('');
  };

  const handleExecuteMove = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!movingTarget || !data) return;

    const chosenBoxId = targetBoxId || data.box.id;
    const chosenProdukId = targetProdukId !== 'SAME' ? Number(targetProdukId) : undefined;
    const sameBox = chosenBoxId === data.box.id;
    const sameProduk = !chosenProdukId || chosenProdukId === movingTarget.produkAsalId;

    if (sameBox && sameProduk) {
      shakeFormInvalidFields(e.currentTarget, Array.from(e.currentTarget.querySelectorAll('select')));
      showToast('Pilih Box tujuan atau Produk tujuan yang berbeda.', 'warning');
      return;
    }

    setMovingSubmitting(true);
    try {
      const qty = parseInt(moveQuantity, 10) || 1;
      const res = await stockApi.moveUnit({
        item_ids: movingTarget.itemIds,
        produk_asal_id: movingTarget.mode === 'jumlah' ? movingTarget.produkAsalId : undefined,
        box_asal_id: data.box.id,
        jumlah: movingTarget.mode === 'jumlah' ? qty : undefined,
        box_tujuan_id: chosenBoxId,
        produk_tujuan_id: chosenProdukId,
        catatan: moveCatatan.trim() || undefined
      });

      showToast(res.message, 'success');
      setMovingTarget(null);
      setSelectedItemIds([]);
      setMoveQuantity('1');
      setMoveCatatan('');
      await Promise.all([loadContents(), refreshData()]);
      if (onRefreshParent) onRefreshParent();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Item belum bisa dipindahkan. Coba lagi.', 'error');
    } finally {
      setMovingSubmitting(false);
    }
  };

  const handleOpenSingleStokDelete = (target: DeletingStokTarget) => {
    setMovingTarget(null);
    setEditingConditionItem(null);
    setDeletingStokTarget(target);
    setDeleteStokQty(String(Math.max(1, target.freeQty)));
  };

  const handleConfirmSingleStokDelete = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!deletingStokTarget || !data) return;
    const parsedQty = parseInt(deleteStokQty, 10) || 0;
    if (deletingStokTarget.freeQty <= 0) {
      setDeleteTarget({
        actionType: 'delete_stok_jumlah',
        targetId: `${deletingStokTarget.produkId}:${deletingStokTarget.boxId}`,
        targetName: deletingStokTarget.label,
        entityLabel: 'Stok Non-SN',
        blockerMessage: `Seluruh ${deletingStokTarget.totalQty} unit di ${data.box.kode} sedang dipesan (${deletingStokTarget.reservedQty} reserved) sehingga tidak dapat dihapus.`,
        onConfirm: async () => {}
      });
      return;
    }
    if (parsedQty <= 0 || parsedQty > deletingStokTarget.freeQty) {
      shakeFormInvalidFields(e.currentTarget, Array.from(e.currentTarget.querySelectorAll('input')));
      showToast(`Jumlah yang dihapus harus antara 1 dan ${deletingStokTarget.freeQty} unit.`, 'warning');
      return;
    }

    const snapTarget = deletingStokTarget;
    setDeleteTarget({
      actionType: 'delete_stok_jumlah',
      targetId: `${snapTarget.produkId}:${snapTarget.boxId}`,
      targetName: `${snapTarget.label} (${parsedQty} unit di ${data.box.kode})`,
      entityLabel: 'Stok Non-SN',
      blockerMessage: null,
      onConfirm: async (token) => {
        const res = await stockApi.deleteStokJumlah(snapTarget.produkId, snapTarget.boxId, parsedQty, token);
        showToast(res.message, 'success');
        setDeletingStokTarget(null);
        setSelectedSjProdukIds((prev) => prev.filter((id) => id !== snapTarget.produkId));
        await Promise.all([loadContents(), refreshData()]);
        onRefreshParent?.();
      }
    });
  };

  const handleConfirmBulkStokDelete = () => {
    if (!data || selectedSjProdukIds.length === 0) return;
    const entries = selectedSjProdukIds
      .map((produkId) => data.raw_stok_jumlah.find((s) => s.produk_id === produkId))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    if (entries.length === 0) return;
    const blocked = entries.filter((s) => Math.max(0, Number(s.jumlah || 0) - Number(s.reserved_qty || 0)) <= 0);
    const targetKeys = entries.map((s) => `${s.produk_id}:${s.box_id}`).sort();

    setDeleteTarget({
      actionType: 'delete_stok_jumlah',
      targetId: `bulk:${targetKeys.join(',')}`,
      targetName: `${entries.length} Entri Stok Non-SN (${data.box.kode})`,
      entityLabel: 'Stok Non-SN',
      itemCount: entries.length,
      itemLabels: entries.map((s) => {
        const free = Math.max(0, Number(s.jumlah || 0) - Number(s.reserved_qty || 0));
        return `${s.nama_produk || `Produk #${s.produk_id}`} (${free} unit tersedia)`;
      }),
      blockerMessage: blocked.length > 0
        ? `Entri berikut sedang dipesan seluruhnya: ${blocked.map((b) => b.nama_produk || `Produk #${b.produk_id}`).join(', ')}.`
        : null,
      onConfirm: async (token) => {
        const payload = entries.map((s) => ({
          produk_id: s.produk_id,
          box_id: s.box_id,
          jumlah: Math.max(0, Number(s.jumlah || 0) - Number(s.reserved_qty || 0))
        }));
        const res = await stockApi.deleteStokJumlahBulk(payload, token);
        showToast(res.message, 'success');
        setSelectedSjProdukIds([]);
        await Promise.all([loadContents(), refreshData()]);
        onRefreshParent?.();
      }
    });
  };

  const handleExecuteUpdateCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingConditionItem) return;

    try {
      const resData = await catalogApi.updateItemCondition(
        editingConditionItem.id,
        newKondisi,
        catatanKondisiInput.trim() || undefined
      );

      showToast(String(resData.message || 'Kondisi item berhasil diperbarui.'), 'success');
      setEditingConditionItem(null);
      setCatatanKondisiInput('');
      await Promise.all([loadContents(), refreshData()]);
      if (onRefreshParent) onRefreshParent();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Kondisi item belum bisa diubah. Coba lagi.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
      <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-2xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto transition-colors">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-[0.75rem]">
              <BoxIcon className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-lg flex items-center gap-2">
                <span>Isi Storage Box: {data?.box.kode || boxIdOrKode}</span>
              </h3>
              {data?.box.keterangan && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{data.box.keterangan}</p>
              )}
            </div>
          </div>

          <button type="button" onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Loading / Error State */}
        {loading ? (
          <div className="p-12 text-center text-slate-500 dark:text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
            <span>Membaca isi box &amp; memetakan data barang...</span>
          </div>
        ) : loadError ? (
          <div className="p-8 text-center space-y-3 text-xs">
            <p className="text-rose-600 dark:text-rose-400 font-semibold">{loadError}</p>
            <button
              type="button"
              onClick={loadContents}
              className="px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full inline-flex items-center gap-1.5 ui-shadow-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat Ulang Isi Box</span>
            </button>
          </div>
        ) : !data ? (
          <div className="p-6 text-center text-slate-500 dark:text-slate-400">
            Box tidak ditemukan atau kosong.
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {/* Summary Counters */}
            {(() => {
              const cableItems = data.raw_items.filter(
                (it) => it.mode_stok === 'roll_meter' || Boolean(it.roll_status)
              );
              const activeCableRolls = cableItems.filter(
                (it) => it.roll_status !== 'HABIS' && Number(it.length_remaining ?? 0) > 0 && it.kondisi !== 'Rusak'
              );
              const totalCableMeters = Number(
                (
                  activeCableRolls.reduce(
                    (sum, it) => sum + Math.round(Number(it.length_remaining ?? 0) * 100),
                    0
                  ) / 100
                ).toFixed(2)
              );
              return (
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-50 ui-surface-modal-sub p-3 rounded-[0.75rem] border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-slate-600 dark:text-slate-300 block">Item Fisik Ber-ID:</span>
                      {activeCableRolls.length > 0 && (
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {activeCableRolls.length} roll kabel · {totalCableMeters.toLocaleString('id-ID')} m
                        </span>
                      )}
                    </div>
                    <span className="font-bold text-slate-900 dark:text-white font-mono tabular-nums text-sm">{data.total_items} unit</span>
                  </div>
                  <div className="bg-slate-50 ui-surface-modal-sub p-3 rounded-[0.75rem] border border-slate-200 flex items-center justify-between">
                    <span className="font-medium text-slate-600 dark:text-slate-300">Stok Jumlah (Non-SN):</span>
                    <span className="font-bold text-slate-900 dark:text-white font-mono tabular-nums text-sm">{data.total_stok_jumlah} unit</span>
                  </div>
                </div>
              );
            })()}

            {/* Bulk Selection Toolbar for Physical Items */}
            {canMove && data.raw_items.length > 0 && (
              <div className="p-2.5 rounded-[0.75rem] bg-slate-50 ui-surface-modal-sub border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedItemIds.length === data.raw_items.length) {
                      setSelectedItemIds([]);
                    } else {
                      setSelectedItemIds(data.raw_items.map((it) => it.id));
                    }
                  }}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 hover:bg-slate-100 dark:hover:bg-[#44526b] rounded-full flex items-center gap-1.5"
                >
                  {selectedItemIds.length === data.raw_items.length ? (
                    <CheckSquare className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  )}
                  <span>
                    {selectedItemIds.length === data.raw_items.length
                      ? 'Batal Pilih Item Ber-ID'
                      : `Pilih Semua Item Ber-ID (${data.raw_items.length})`}
                  </span>
                </button>

                {selectedItemIds.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = data.raw_items.filter((it) => selectedItemIds.includes(it.id));
                        const distinctProducts = Array.from(new Set(chosen.map((c) => c.produk_id)));
                        const first = chosen[0];
                        openMoveDialog({
                          mode: 'per_id',
                          itemIds: selectedItemIds,
                          kodeIdLabel: `${chosen.length} item ber-ID terpilih`,
                          produkAsalId: first ? first.produk_id : 0,
                          sourceProdukLabel: distinctProducts.length === 1 && first
                            ? first.nama_produk
                            : `${distinctProducts.length} produk berbeda`
                        });
                      }}
                      className="px-3 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full flex items-center gap-1.5 ui-shadow-1"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>Pindah Box / Produk ({selectedItemIds.length})</span>
                    </button>

                    {canManageCatalog && (
                      <button
                        type="button"
                        onClick={() => {
                          const chosen = data.raw_items.filter((it) => selectedItemIds.includes(it.id));
                          const nonActive = chosen.filter((it) => it.status !== 'aktif');
                          const sortedIds = [...selectedItemIds].map(String).sort();
                          setDeleteTarget({
                            actionType: 'delete_item',
                            targetId: `bulk:${sortedIds.join(',')}`,
                            targetName: `${chosen.length} Item Fisik`,
                            entityLabel: 'Item Fisik',
                            itemCount: chosen.length,
                            itemLabels: chosen.map((it) => `${it.kode_id} (${it.nama_produk})`),
                            blockerMessage: nonActive.length > 0
                              ? `Item berikut tidak berstatus aktif dan tidak dapat dihapus: ${nonActive.map((x) => `${x.kode_id} (${x.status})`).join(', ')}.`
                              : null,
                            onConfirm: async (token) => {
                              const res = await stockApi.deleteItemsBulk(selectedItemIds, token);
                              showToast(res.message, 'success');
                              setSelectedItemIds([]);
                              await Promise.all([loadContents(), refreshData()]);
                              onRefreshParent?.();
                            }
                          });
                        }}
                        className="px-3 py-1 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-full flex items-center gap-1.5 ui-shadow-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus Item ({selectedItemIds.length})</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Bulk Selection Toolbar for Non-SN (stok_jumlah) */}
            {canManageCatalog && data.raw_stok_jumlah.length > 0 && (
              <div className="p-2.5 rounded-[0.75rem] bg-slate-50 ui-surface-modal-sub border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedSjProdukIds.length === data.raw_stok_jumlah.length) {
                      setSelectedSjProdukIds([]);
                    } else {
                      setSelectedSjProdukIds(data.raw_stok_jumlah.map((s) => s.produk_id));
                    }
                  }}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 hover:bg-slate-100 dark:hover:bg-[#44526b] rounded-full flex items-center gap-1.5"
                >
                  {selectedSjProdukIds.length === data.raw_stok_jumlah.length ? (
                    <CheckSquare className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  )}
                  <span>
                    {selectedSjProdukIds.length === data.raw_stok_jumlah.length
                      ? 'Batal Pilih Stok Non-SN'
                      : `Pilih Semua Stok Non-SN (${data.raw_stok_jumlah.length})`}
                  </span>
                </button>

                {selectedSjProdukIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmBulkStokDelete}
                    className="px-3 py-1 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-full flex items-center gap-1.5 ui-shadow-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Stok Non-SN ({selectedSjProdukIds.length})</span>
                  </button>
                )}
              </div>
            )}

            {/* List Grouped Contents by Produk */}
            {Object.keys(data.contents).length === 0 ? (
              <div className="p-8 text-center border border-dashed border-slate-200 dark:border-slate-600/60 rounded-[0.75rem] text-slate-500 dark:text-slate-400">
                Box ini saat ini masih kosong.
              </div>
            ) : (
              <div className="space-y-3">
                {Object.entries(data.contents).map(([produkNama, contentObj]) => {
                  const rawSj = data.raw_stok_jumlah.find((s) => s.nama_produk === produkNama);
                  const sjReserved = Number(rawSj?.reserved_qty || 0);
                  const sjFree = Math.max(0, contentObj.stokJumlah - sjReserved);
                  const isSjChecked = rawSj ? selectedSjProdukIds.includes(rawSj.produk_id) : false;
                  const isCableGroup = contentObj.items.some(
                    (it) => it.mode_stok === 'roll_meter' || Boolean(it.roll_status)
                  );
                  const activeCableItems = isCableGroup
                    ? contentObj.items.filter(
                        (it) => it.roll_status !== 'HABIS' && Number(it.length_remaining ?? 0) > 0 && it.kondisi !== 'Rusak'
                      )
                    : [];
                  const habisCableCount = isCableGroup
                    ? contentObj.items.filter(
                        (it) => it.roll_status === 'HABIS' || Number(it.length_remaining ?? 0) <= 0
                      ).length
                    : 0;
                  const totalCableMeters = isCableGroup
                    ? Number(
                        (
                          activeCableItems.reduce(
                            (sum, it) => sum + Math.round(Number(it.length_remaining ?? 0) * 100),
                            0
                          ) / 100
                        ).toFixed(2)
                      )
                    : 0;
                  const rollLenDefault = isCableGroup
                    ? contentObj.items.find((it) => it.roll_length_default)?.roll_length_default ?? null
                    : null;

                  return (
                    <div key={produkNama} className="border border-slate-200 rounded-[0.75rem] overflow-hidden bg-slate-50/50 ui-surface-modal-sub">
                      <div className="bg-slate-100 dark:bg-[#2c3648] px-3.5 py-2 font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-600/50 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <Tag className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{produkNama}</span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums font-normal">
                          {isCableGroup ? (
                            <>
                              <strong className="text-emerald-700 dark:text-emerald-400">
                                {activeCableItems.length} roll
                              </strong>
                              {` · ${totalCableMeters.toLocaleString('id-ID')} m`}
                              {rollLenDefault ? ` (${Number(rollLenDefault).toLocaleString('id-ID')} m/roll)` : ''}
                              {habisCableCount > 0 ? ` · ${habisCableCount} habis` : ''}
                            </>
                          ) : (
                            <>
                              {contentObj.items.length > 0 && `${contentObj.items.length} item ber-ID`}
                              {contentObj.items.length > 0 && contentObj.stokJumlah > 0 && ' · '}
                              {contentObj.stokJumlah > 0 && `${contentObj.stokJumlah} unit stok jumlah`}
                            </>
                          )}
                        </span>
                      </div>

                      <div className="p-2.5 space-y-2">
                        {/* Items List */}
                        {contentObj.items.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {contentObj.items.map((it: BoxContentItem) => {
                              const kondisi = it.kondisi || 'Baik';
                              const isChecked = selectedItemIds.includes(it.id);
                              const badgeColor =
                                kondisi === 'Baru'
                                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-300 border-sky-300 dark:border-sky-700'
                                  : kondisi === 'Perlu Perbaikan'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                  : kondisi === 'Rusak'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700';

                              return (
                                <div
                                  key={it.id}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[0.25rem] border text-[11px] font-mono ${
                                    isChecked
                                      ? 'bg-emerald-50 dark:bg-emerald-950/45 border-emerald-500'
                                      : 'bg-white dark:bg-[#2a3445] border-slate-200 dark:border-slate-600/60'
                                  }`}
                                >
                                  {canMove && (
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => {
                                        setSelectedItemIds((prev) =>
                                          prev.includes(it.id) ? prev.filter((id) => id !== it.id) : [...prev, it.id]
                                        );
                                      }}
                                      aria-label={`Pilih item ${it.kode_id}`}
                                      className="h-3.5 w-3.5 rounded-[0.25rem] border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                                    />
                                  )}
                                  <span className="font-bold text-slate-900 dark:text-white">{it.kode_id}</span>
                                  {(it.mode_stok === 'roll_meter' || it.roll_status) && (
                                    <span className="text-[10px] font-mono tabular-nums text-emerald-700 dark:text-emerald-300 font-semibold">
                                      {it.roll_status || 'UTUH'} · {Number(it.length_remaining ?? 0)}/{Number(it.length_initial ?? 0)} m
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setEditingConditionItem(it)}
                                    className={`text-[9px] px-1.5 py-0.5 rounded-full font-sans font-semibold border ${badgeColor} hover:opacity-80 transition-opacity`}
                                    title={it.catatan_kondisi ? `Kondisi: ${kondisi} (${it.catatan_kondisi}) - Klik untuk ubah` : `Kondisi: ${kondisi} - Klik untuk ubah`}
                                  >
                                    {kondisi}
                                  </button>
                                  {canMove && (
                                    <button
                                      type="button"
                                      onClick={() => openMoveDialog({
                                        mode: 'per_id',
                                        itemIds: [it.id],
                                        kodeIdLabel: it.kode_id,
                                        produkAsalId: it.produk_id,
                                        sourceProdukLabel: it.nama_produk
                                      })}
                                      className="p-0.5 text-slate-500 dark:text-slate-400 hover:text-emerald-500 transition-colors"
                                      title="Pindahkan item ini ke box atau produk lain"
                                    >
                                      <ArrowRightLeft className="w-3 h-3" />
                                    </button>
                                  )}
                                  {canManageCatalog && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDeleteTarget({
                                          actionType: 'delete_item',
                                          targetId: it.id,
                                          targetName: it.kode_id,
                                          entityLabel: 'Item Fisik',
                                          blockerMessage: it.status !== 'aktif'
                                            ? `Item "${it.kode_id}" berstatus "${it.status}" sehingga tidak dapat dihapus.`
                                            : null,
                                          onConfirm: async (token) => {
                                            const res = await stockApi.deleteItem(it.id, token);
                                            showToast(res.message, 'success');
                                            setSelectedItemIds((prev) => prev.filter((id) => id !== it.id));
                                            await Promise.all([loadContents(), refreshData()]);
                                            onRefreshParent?.();
                                          }
                                        });
                                      }}
                                      className="p-0.5 text-rose-500 hover:text-rose-700 dark:text-rose-400 transition-colors"
                                      title={`Hapus item ${it.kode_id}`}
                                      aria-label={`Hapus item ${it.kode_id}`}
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Stok Jumlah Row (Non-SN) */}
                        {contentObj.stokJumlah > 0 && rawSj && (
                          <div className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[0.25rem] border text-[11px] ${
                            isSjChecked
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500'
                              : 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-100 dark:border-emerald-900/40'
                          }`}>
                            <div className="flex items-center gap-2">
                              {canManageCatalog && (
                                <input
                                  type="checkbox"
                                  checked={isSjChecked}
                                  onChange={() => {
                                    setSelectedSjProdukIds((prev) =>
                                      prev.includes(rawSj.produk_id)
                                        ? prev.filter((id) => id !== rawSj.produk_id)
                                        : [...prev, rawSj.produk_id]
                                    );
                                  }}
                                  aria-label={`Pilih stok non-SN ${produkNama}`}
                                  className="h-3.5 w-3.5 rounded-[0.25rem] border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                                />
                              )}
                              <span className="font-medium text-emerald-900 dark:text-emerald-300">
                                Total Stok Jumlah: <strong className="font-mono tabular-nums">{contentObj.stokJumlah} unit</strong>
                                {sjReserved > 0 && (
                                  <span className="ml-1.5 text-[10px] text-amber-700 dark:text-amber-300 font-mono">
                                    ({sjFree} bebas · {sjReserved} dipesan)
                                  </span>
                                )}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {canMove && (
                                <button
                                  type="button"
                                  onClick={() => openMoveDialog({
                                    mode: 'jumlah',
                                    produkAsalId: rawSj.produk_id,
                                    sourceProdukLabel: produkNama,
                                    jumlahAvailable: sjFree
                                  })}
                                  disabled={sjFree <= 0}
                                  className="px-2.5 py-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 hover:bg-emerald-200 rounded-full transition-colors flex items-center gap-1 disabled:opacity-50"
                                >
                                  <ArrowRightLeft className="w-3 h-3" />
                                  <span>Pindah Box / Produk</span>
                                </button>
                              )}

                              {canManageCatalog && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenSingleStokDelete({
                                    produkId: rawSj.produk_id,
                                    boxId: rawSj.box_id,
                                    label: produkNama,
                                    totalQty: contentObj.stokJumlah,
                                    reservedQty: sjReserved,
                                    freeQty: sjFree
                                  })}
                                  className="px-2.5 py-1 text-[10px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 rounded-full transition-colors flex items-center gap-1"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Hapus Stok</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Modal Sub-Dialog Pindah Box / Produk */}
            {movingTarget && (
              <form onSubmit={handleExecuteMove} className="p-4 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-[0.75rem] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200 text-xs flex items-center gap-1.5">
                    <ArrowRightLeft className="w-4 h-4" />
                    Pindah Box / Produk: {movingTarget.kodeIdLabel || movingTarget.sourceProdukLabel}
                  </span>
                  <button type="button" onClick={() => setMovingTarget(null)} className="text-emerald-700 hover:text-emerald-900 dark:text-emerald-300">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Lokasi Box Tujuan
                    </label>
                    <select
                      required
                      value={targetBoxId}
                      onChange={e => setTargetBoxId(e.target.value)}
                      className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-bold"
                    >
                      {allBoxes.map(b => (
                        <option key={b.id} value={b.id}>
                          {b.kode}{b.id === data.box.id ? ' (Box Saat Ini)' : ''} {b.keterangan ? `- ${b.keterangan}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Produk Tujuan ({movingTarget.mode === 'per_id' ? 'Mode Ber-ID' : 'Mode Jumlah'})
                    </label>
                    <select
                      required
                      value={targetProdukId}
                      onChange={e => setTargetProdukId(e.target.value)}
                      className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                    >
                      <option value="SAME">Tetap sama ({movingTarget.sourceProdukLabel})</option>
                      {compatibleProdukOptions.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.nama} ({p.jenis_nama || 'Umum'})
                        </option>
                      ))}
                    </select>
                  </div>

                  {movingTarget.mode === 'jumlah' && (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Jumlah Dipindah * (Tersedia: {movingTarget.jumlahAvailable})
                      </label>
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        pattern="[1-9][0-9]*"
                        value={moveQuantity}
                        onFocus={(e) => e.target.select()}
                        onChange={e => setMoveQuantity(e.target.value.replace(/\D/g, ''))}
                        onBlur={() => { if (!moveQuantity || moveQuantity === '0') setMoveQuantity('1'); }}
                        className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono font-bold"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <input
                    type="text"
                    placeholder="Catatan alasan relokasi box / penyesuaian produk..."
                    value={moveCatatan}
                    onChange={e => setMoveCatatan(e.target.value)}
                    className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 text-[11px]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMovingTarget(null)}
                    className="px-3 py-1.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-[#3a465c] rounded-full"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={movingSubmitting}
                    className="px-4 py-1.5 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-full disabled:opacity-50 ui-shadow-1"
                  >
                    {movingSubmitting ? 'Memindahkan...' : 'Eksekusi Pemindahan'}
                  </button>
                </div>
              </form>
            )}

            {/* Modal Sub-Dialog Hapus Sebagian/Semua Stok Jumlah Non-SN */}
            {deletingStokTarget && (
              <form onSubmit={handleConfirmSingleStokDelete} className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-[0.75rem] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-rose-900 dark:text-rose-200 text-xs flex items-center gap-1.5">
                    <Trash2 className="w-4 h-4" />
                    Hapus Stok Non-SN: {deletingStokTarget.label}
                  </span>
                  <button type="button" onClick={() => setDeletingStokTarget(null)} className="text-rose-700 hover:text-rose-900 dark:text-rose-300">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Jumlah yang Dihapus (Maks bebas: {deletingStokTarget.freeQty} unit)
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="[1-9][0-9]*"
                      value={deleteStokQty}
                      onFocus={(e) => e.target.select()}
                      onChange={e => setDeleteStokQty(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-rose-300 dark:border-rose-700 rounded-full text-slate-900 dark:text-slate-100 font-mono font-bold"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDeleteStokQty(String(Math.max(1, deletingStokTarget.freeQty)))}
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-white dark:bg-[#3a465c] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-700 dark:text-slate-200"
                    >
                      Pilih Semua ({deletingStokTarget.freeQty})
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-full ui-shadow-1"
                    >
                      Lanjut Konfirmasi
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Modal Sub-Dialog Ubah Kondisi Item */}
            {editingConditionItem && (
              <form onSubmit={handleExecuteUpdateCondition} className="p-4 bg-slate-100 ui-surface-modal-sub border border-slate-300 rounded-[0.75rem] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                    <Tag className="w-4 h-4 text-emerald-500" />
                    Ubah Kondisi Item: <span className="font-mono">{editingConditionItem.kode_id}</span>
                  </span>
                  <button type="button" onClick={() => setEditingConditionItem(null)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Kondisi Fisik *
                    </label>
                    <select
                      required
                      value={newKondisi}
                      onChange={e => setNewKondisi(e.target.value as 'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak')}
                      className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-bold"
                    >
                      <option value="Baru">Baru</option>
                      <option value="Baik">Baik</option>
                      <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                      <option value="Rusak">Rusak (Tidak Tersedia untuk Dipakai)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Catatan Kondisi (Opsional)
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Port 2 kendor, bodi lecet..."
                      value={catatanKondisiInput}
                      onChange={e => setCatatanKondisiInput(e.target.value)}
                      className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 text-[11px]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingConditionItem(null)}
                    className="px-3 py-1.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-[#2a3445] rounded-full"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1"
                  >
                    Simpan Kondisi
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
      <ConfirmDeleteModal
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
