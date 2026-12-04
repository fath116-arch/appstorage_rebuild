/**
 * ProductStockDetailScreen.tsx
 * Layar Penuh Rincian Stok Produk (3 Tab: Jumlah Total | Baru / Normal | Rusak)
 * FieldOps IT v1.4.0 — Produk-Only Model
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { SlidingTab, SlidingTabsTrack } from '../common/SlidingTabs';
import {
  ArrowLeft,
  ArrowRightLeft,
  Box as BoxIcon,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Ruler,
  Search,
  Trash2,
  Unlock,
  AlertTriangle,
  ArrowUpRight
} from 'lucide-react';
import { catalogApi, Produk } from '../../services/catalogApi';
import {
  Box,
  ConditionGroupTab,
  ProdukItemsResponse,
  ProdukStockItemRecord,
  stockApi
} from '../../services/stockApi';
import { useInventory } from '../../context/InventoryContext';
import { getErrorMessage } from '../../utils/errorUtils';
import { shakeFormInvalidFields } from '../../utils/formValidation';
import { ConfirmDeleteModal, DeleteConfirmTarget } from '../common/ConfirmDeleteModal';

interface ProductStockDetailScreenProps {
  produk: Produk;
  initialTab: ConditionGroupTab;
  boxesList: Box[];
  allProducts: Produk[];
  canManageCatalog: boolean;
  canManageStock: boolean;
  onBack: () => void;
  onEditProductAndIdRule?: (produk: Produk) => void;
  onOpenStockIn?: (produk: Produk) => void;
  onOpenStockOut?: (produk: Produk) => void;
  onOpenCableRolls?: (produk: Produk) => void;
  onParentRefresh: () => Promise<void>;
}

const CONDITION_OPTIONS: Array<'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak'> = [
  'Baru',
  'Baik',
  'Perlu Perbaikan',
  'Rusak'
];

function getConditionDotClass(kondisi?: string): string {
  switch (kondisi) {
    case 'Baru':
      return 'bg-sky-500';
    case 'Perlu Perbaikan':
      return 'bg-amber-500';
    case 'Rusak':
      return 'bg-rose-500';
    default:
      return 'bg-emerald-500';
  }
}

export const ProductStockDetailScreen: React.FC<ProductStockDetailScreenProps> = ({
  produk,
  initialTab,
  boxesList,
  allProducts,
  canManageCatalog,
  canManageStock,
  onBack,
  onEditProductAndIdRule,
  onOpenStockIn,
  onOpenStockOut,
  onOpenCableRolls,
  onParentRefresh
}) => {
  const { showToast } = useInventory();

  const [activeTab, setActiveTab] = useState<ConditionGroupTab>(initialTab);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'aktif' | 'dipesan'>('ALL');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [responseData, setResponseData] = useState<ProdukItemsResponse | null>(null);

  // Bulk selection for per_id & roll_meter items
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);

  // Inline condition editor
  const [editingItem, setEditingItem] = useState<ProdukStockItemRecord | null>(null);
  const [editKondisi, setEditKondisi] = useState<'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak'>('Baik');
  const [editCatatanKondisi, setEditCatatanKondisi] = useState('');
  const [savingCondition, setSavingCondition] = useState(false);

  // Inline move drawer (per_id/roll_meter OR stok_jumlah)
  const [moveTarget, setMoveTarget] = useState<{
    mode: 'per_id' | 'jumlah';
    itemIds?: string[];
    label: string;
    boxAsalId: string;
    maxQty?: number;
  } | null>(null);
  const [moveBoxId, setMoveBoxId] = useState('');
  const [moveProdukId, setMoveProdukId] = useState('SAME');
  const [moveQty, setMoveQty] = useState('1');
  const [moveNote, setMoveNote] = useState('');
  const [moveSubmitting, setMoveSubmitting] = useState(false);

  // Delete stock_jumlah inline form
  const [deleteSjTarget, setDeleteSjTarget] = useState<{
    boxId: string;
    boxKode: string;
    totalQty: number;
    reservedQty: number;
    freeQty: number;
  } | null>(null);
  const [deleteSjQty, setDeleteSjQty] = useState('1');

  // Tier 3 confirm delete modal
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
    setPage(1);
    setSelectedItemIds([]);
    setEditingItem(null);
    setMoveTarget(null);
    setDeleteSjTarget(null);
  }, [initialTab, produk.id]);

  // Debounce search input slightly
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await stockApi.getItemsByProduk(produk.id, {
        conditionGroup: activeTab,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        search: searchQuery || undefined,
        includeExhausted: false,
        page,
        limit: 50
      });
      setResponseData(res);
    } catch (err: unknown) {
      setLoadError(getErrorMessage(err, 'Daftar stok produk belum bisa dimuat. Coba lagi.'));
    } finally {
      setLoading(false);
    }
  }, [produk.id, activeTab, statusFilter, searchQuery, page]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const liveProduk = responseData?.produk || produk;
  const counts = responseData?.counts || {
    total: Number(produk.stok_total ?? produk.total_stok ?? 0),
    baru_normal: Number(produk.stok_baru_normal ?? 0),
    perlu_perbaikan: Number(produk.stok_per_kondisi?.perlu_perbaikan ?? 0),
    rusak: Number(produk.stok_rusak ?? 0),
    baru: Number(produk.stok_per_kondisi?.baru ?? 0),
    baik: Number(produk.stok_per_kondisi?.baik ?? 0)
  };

  const items = responseData?.items || [];
  const stokJumlah = responseData?.stokJumlah || [];
  const pagination = responseData?.pagination || {
    page: 1,
    limit: 50,
    totalItems: items.length,
    totalPages: 1
  };

  const visibleItemIds = useMemo(() => items.map((it) => String(it.id)), [items]);
  const allVisibleSelected =
    visibleItemIds.length > 0 && visibleItemIds.every((id) => selectedItemIds.includes(id));

  const compatibleDestinationProducts = useMemo(
    () =>
      allProducts.filter(
        (p) => p.id !== liveProduk.id && p.mode_stok === liveProduk.mode_stok
      ),
    [allProducts, liveProduk.id, liveProduk.mode_stok]
  );

  const handleSwitchTab = (nextTab: ConditionGroupTab) => {
    setActiveTab(nextTab);
    setPage(1);
    setSelectedItemIds([]);
    setEditingItem(null);
    setMoveTarget(null);
    setDeleteSjTarget(null);
  };

  const handleSaveCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSavingCondition(true);
    try {
      await catalogApi.updateItemCondition(
        editingItem.id,
        editKondisi,
        editCatatanKondisi.trim() || undefined
      );
      showToast(
        `Kondisi item "${editingItem.kode_id}" berhasil diubah menjadi ${editKondisi}.`,
        'success'
      );
      setEditingItem(null);
      await Promise.all([loadItems(), onParentRefresh()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Kondisi item belum bisa diperbarui. Coba lagi.'), 'error');
    } finally {
      setSavingCondition(false);
    }
  };

  const handleSubmitMove = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!moveTarget) return;
    const chosenBoxId = moveBoxId.trim();
    const chosenProdId = moveProdukId !== 'SAME' ? Number(moveProdukId) : undefined;
    if (!chosenBoxId && !chosenProdId) {
      shakeFormInvalidFields(e.currentTarget, Array.from(e.currentTarget.querySelectorAll('select')));
      showToast('Pilih Storage Box tujuan atau Produk tujuan terlebih dahulu.', 'warning');
      return;
    }

    setMoveSubmitting(true);
    try {
      const res = await stockApi.moveUnit({
        item_ids: moveTarget.mode === 'per_id' ? moveTarget.itemIds : undefined,
        produk_asal_id: liveProduk.id,
        box_asal_id: moveTarget.boxAsalId || undefined,
        jumlah:
          moveTarget.mode === 'jumlah'
            ? Math.max(1, parseInt(moveQty, 10) || 1)
            : undefined,
        box_tujuan_id: chosenBoxId || undefined,
        produk_tujuan_id: chosenProdId,
        catatan: moveNote.trim() || undefined
      });
      showToast(res.message, 'success');
      setMoveTarget(null);
      setSelectedItemIds([]);
      await Promise.all([loadItems(), onParentRefresh()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Unit belum bisa dipindahkan. Coba lagi.'), 'error');
    } finally {
      setMoveSubmitting(false);
    }
  };

  const handleRequestDeleteSingleItem = (item: ProdukStockItemRecord) => {
    setDeleteTarget({
      actionType: 'delete_item',
      targetId: String(item.id),
      targetName: item.kode_id,
      entityLabel: 'Item Fisik',
      blockerMessage:
        item.status !== 'aktif'
          ? `Item "${item.kode_id}" berstatus "${item.status}" sehingga tidak dapat dihapus.`
          : null,
      onConfirm: async (token) => {
        const res = await stockApi.deleteItem(item.id, token);
        showToast(res.message, 'success');
        setSelectedItemIds((prev) => prev.filter((id) => id !== String(item.id)));
        await Promise.all([loadItems(), onParentRefresh()]);
      }
    });
  };

  const handleRequestDeleteBulkItems = () => {
    const chosenItems = items.filter((it) => selectedItemIds.includes(String(it.id)));
    if (chosenItems.length === 0) return;
    const blocked = chosenItems.filter((it) => it.status !== 'aktif');
    const sortedIds = chosenItems.map((it) => String(it.id)).sort();
    setDeleteTarget({
      actionType: 'delete_item',
      targetId: `bulk:${sortedIds.join(',')}`,
      targetName: `${chosenItems.length} Item Fisik`,
      entityLabel: 'Item Fisik',
      itemCount: chosenItems.length,
      itemLabels: chosenItems.map((it) => `${it.kode_id} (${it.box_kode || it.box_id})`),
      blockerMessage:
        blocked.length > 0
          ? `Item berikut tidak berstatus aktif: ${blocked.map((it) => `${it.kode_id} (${it.status})`).join(', ')}.`
          : null,
      onConfirm: async (token) => {
        const res = await stockApi.deleteItemsBulk(
          chosenItems.map((it) => it.id),
          token
        );
        showToast(res.message, 'success');
        setSelectedItemIds([]);
        await Promise.all([loadItems(), onParentRefresh()]);
      }
    });
  };

  const modeLabel =
    liveProduk.mode_stok === 'roll_meter'
      ? `Roll Kabel (${liveProduk.roll_length_default || 1000} m/roll)`
      : liveProduk.mode_stok === 'jumlah'
      ? 'Stok Jumlah (Bulk)'
      : 'Item Ber-ID';

  const tabs: Array<{ id: ConditionGroupTab; label: string; count: number; accent: string }> = [
    {
      id: 'all',
      label: 'All Stock',
      count: counts.total,
      accent: 'text-slate-900 dark:text-white'
    },
    {
      id: 'normal',
      label: 'New / Good',
      count: counts.baru_normal,
      accent: 'text-emerald-700 dark:text-emerald-400'
    },
    {
      id: 'rusak',
      label: 'Damaged',
      count: counts.rusak,
      accent: 'text-rose-700 dark:text-rose-400'
    }
  ];

  const isActionAllowed = canManageCatalog || canManageStock;

  return (
    <div className="space-y-4">
      {/* Breadcrumb & Back Bar */}
      <div className="glass p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Catalog</span>
            </button>
            <span aria-hidden="true">/</span>
            <span className="truncate">{liveProduk.jenis_nama || 'Kategori'}</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {liveProduk.nama}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageCatalog && onEditProductAndIdRule && (
              <button
                type="button"
                onClick={() => onEditProductAndIdRule(liveProduk)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Atur ID &amp; Edit Produk</span>
              </button>
            )}

            {liveProduk.mode_stok === 'roll_meter' && onOpenCableRolls && (
              <button
                type="button"
                onClick={() => onOpenCableRolls(liveProduk)}
                className="px-3 py-1.5 text-xs font-semibold text-cyan-800 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 border border-cyan-200 dark:border-cyan-800 rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>Kelola Roll Kabel</span>
              </button>
            )}

            {(canManageStock || canManageCatalog) && onOpenStockIn && (
              <button
                type="button"
                onClick={() => onOpenStockIn(liveProduk)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Barang Masuk</span>
              </button>
            )}

            {canManageStock && onOpenStockOut && (
              <button
                type="button"
                onClick={() => onOpenStockOut(liveProduk)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-[#3a465c] hover:bg-slate-800 dark:hover:bg-[#44526b] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ui-shadow-1"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Barang Keluar</span>
              </button>
            )}
          </div>
        </div>

        {/* Product Title & Rule Config Strip (Zero-pill clean text) */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-600/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              {liveProduk.nama}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>Kategori: <strong className="text-slate-900 dark:text-slate-100">{liveProduk.jenis_nama || '-'}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Mode: <strong className="font-mono text-slate-900 dark:text-slate-100">{modeLabel}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Sumber ID: <strong className="font-mono text-slate-900 dark:text-slate-100">{liveProduk.sumber_id}</strong></span>
              {liveProduk.prefix_id && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Prefix: <strong className="font-mono text-slate-900 dark:text-slate-100">{liveProduk.prefix_id}</strong></span>
                </>
              )}
              {liveProduk.pola_id && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Pola: <code className="font-mono text-emerald-700 dark:text-emerald-400">{liveProduk.pola_id}</code></span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                {liveProduk.id_dikunci ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-amber-500" />
                    <span>ID Terkunci</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <span>ID Terbuka</span>
                  </>
                )}
              </span>
            </div>
            {liveProduk.catatan && (
              <p className="text-xs text-slate-500 dark:text-slate-400">{liveProduk.catatan}</p>
            )}
          </div>

          {liveProduk.mode_stok === 'roll_meter' && liveProduk.cable_summary && (
            <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 ui-inset rounded-[1rem] sm:rounded-[0.75rem] px-3.5 py-2.5 shrink-0">
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
                Ringkasan Roll Kabel
              </div>
              <div className="font-bold text-sm text-emerald-700 dark:text-emerald-400 mt-0.5">
                {liveProduk.cable_summary.roll_utuh + liveProduk.cable_summary.roll_terbuka} Roll Tersedia
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                {liveProduk.cable_summary.roll_utuh} Utuh · {liveProduk.cable_summary.roll_terbuka} Terbuka ·{' '}
                {liveProduk.cable_summary.total_meter.toLocaleString('id-ID')} m sisa
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3 Tabs + Controls + Data List */}
      <div className="glass overflow-hidden">
        {/* 3 Condition Tabs */}
        <div className="border-b border-slate-200 dark:border-slate-600/50 px-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <SlidingTabsTrack variant="underline" role="tablist" ariaLabel="Kondisi stok" className="flex items-center gap-1 sm:gap-2 overflow-x-auto">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <SlidingTab
                  key={tab.id}
                  role="tab"
                  ariaSelected={isSelected}
                  active={isSelected}
                  onClick={() => handleSwitchTab(tab.id)}
                  className="py-3.5 px-3 text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
                  activeClassName="text-slate-900 dark:text-white"
                  inactiveClassName="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <span>{tab.label}</span>
                  <span className={`font-mono tabular-nums font-bold ${isSelected ? tab.accent : 'text-slate-500 dark:text-slate-400'}`}>
                    {tab.count}
                  </span>
                </SlidingTab>
              );
            })}
          </SlidingTabsTrack>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 py-2">
            New / Good hanya kondisi <strong>Baru</strong> ({counts.baru}) &amp; <strong>Baik</strong> ({counts.baik})
            {counts.perlu_perbaikan > 0 && ` · Perlu Perbaikan (${counts.perlu_perbaikan}) ada di All Stock`}
          </div>
        </div>

        {/* Search & Status Filter Toolbar */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-600/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-slate-50/70 dark:bg-[#252e3c]/70">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
            {liveProduk.mode_stok !== 'jumlah' && (
              <>
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Cari Kode ID, SN, atau Box..."
                    className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'ALL' | 'aktif' | 'dipesan');
                    setPage(1);
                  }}
                  className="px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-800 dark:text-slate-200 font-medium"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="aktif">Aktif Tersedia</option>
                  <option value="dipesan">Dipesan</option>
                </select>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isActionAllowed && selectedItemIds.length > 0 && liveProduk.mode_stok !== 'jumlah' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const chosen = items.filter((it) => selectedItemIds.includes(String(it.id)));
                    const firstBoxId = chosen[0]?.box_id || '';
                    setMoveTarget({
                      mode: 'per_id',
                      itemIds: selectedItemIds,
                      label: `${selectedItemIds.length} Item Terpilih`,
                      boxAsalId: firstBoxId
                    });
                    setMoveBoxId('');
                    setMoveProdukId('SAME');
                    setMoveNote('');
                  }}
                  className="px-3 py-1.5 font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Pindah ({selectedItemIds.length})</span>
                </button>
                {canManageCatalog && (
                  <button
                    type="button"
                    onClick={handleRequestDeleteBulkItems}
                    className="px-3 py-1.5 font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus ({selectedItemIds.length})</span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={loadItems}
              disabled={loading}
              className="px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#2d3748] border border-slate-200 dark:border-slate-600/60 hover:bg-slate-100 dark:hover:bg-[#3a465c] rounded-full inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        {/* Inline Drawers: Condition Edit, Move Unit, Delete Stok Jumlah */}
        <div className="p-4 space-y-4">
          {editingItem && (
            <form
              onSubmit={handleSaveCondition}
              className="p-4 rounded-[1rem] ui-inset flex flex-col sm:flex-row items-stretch sm:items-end gap-3 text-xs"
            >
              <div className="flex-1">
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Kondisi untuk {editingItem.kode_id}
                </label>
                <select
                  required
                  value={editKondisi}
                  onChange={(e) => setEditKondisi(e.target.value as any)}
                  className="w-full px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-300 dark:border-slate-600/60 rounded-full font-semibold text-slate-900 dark:text-slate-100"
                >
                  {CONDITION_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Catatan Kondisi (Opsional)
                </label>
                <input
                  type="text"
                  value={editCatatanKondisi}
                  onChange={(e) => setEditCatatanKondisi(e.target.value)}
                  placeholder="Contoh: Port LAN 2 mati / baru masuk segel..."
                  className="w-full px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-3 py-1.5 bg-white dark:bg-[#2d3748] hover:bg-slate-100 dark:hover:bg-[#3a465c] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600/60 rounded-full"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCondition}
                  className="px-3.5 py-1.5 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full disabled:opacity-50"
                >
                  {savingCondition ? 'Menyimpan...' : 'Simpan Kondisi'}
                </button>
              </div>
            </form>
          )}

          {moveTarget && (
            <form
              onSubmit={handleSubmitMove}
              className="p-4 rounded-[1rem] bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <ArrowRightLeft className="w-4 h-4" />
                  <span>Pindah {moveTarget.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMoveTarget(null)}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-xs font-medium"
                >
                  Tutup
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pindah ke Storage Box
                  </label>
                  <select
                    value={moveBoxId}
                    onChange={(e) => setMoveBoxId(e.target.value)}
                    className="w-full px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  >
                    <option value="">-- Tetap di Box Asal --</option>
                    {boxesList.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.kode} {b.keterangan ? `(${b.keterangan})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pindah ke Produk Lain (Mode Sama)
                  </label>
                  <select
                    value={moveProdukId}
                    onChange={(e) => setMoveProdukId(e.target.value)}
                    className="w-full px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  >
                    <option value="SAME">-- Tetap di Produk Saat Ini --</option>
                    {compatibleDestinationProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama} ({p.jenis_nama || '-'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {moveTarget.mode === 'jumlah' && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Jumlah Dipindah (Maks bebas: {moveTarget.maxQty || 1})
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={moveTarget.maxQty || 1}
                      value={moveQty}
                      onChange={(e) => setMoveQty(e.target.value)}
                      className="w-full px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-300 dark:border-slate-600/60 rounded-full font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}

                <div className={moveTarget.mode === 'jumlah' ? '' : 'sm:col-span-2'}>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Catatan Mutasi (Opsional)
                  </label>
                  <input
                    type="text"
                    value={moveNote}
                    onChange={(e) => setMoveNote(e.target.value)}
                    placeholder="Alasan pemindahan..."
                    className="w-full px-4 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMoveTarget(null)}
                  className="px-3 py-1.5 bg-white dark:bg-[#2d3748] hover:bg-slate-100 dark:hover:bg-[#3a465c] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600/60 rounded-full"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={moveSubmitting}
                  className="px-3.5 py-1.5 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full disabled:opacity-50"
                >
                  {moveSubmitting ? 'Memindahkan...' : 'Jalankan Pemindahan'}
                </button>
              </div>
            </form>
          )}

          {deleteSjTarget && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsedQty = parseInt(deleteSjQty, 10);
                if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
                  shakeFormInvalidFields(e.currentTarget, Array.from(e.currentTarget.querySelectorAll('input')));
                  return;
                }
                const qtyToDelete = parsedQty;
                const target = deleteSjTarget;
                setDeleteSjTarget(null);
                setDeleteTarget({
                  actionType: 'delete_stok_jumlah',
                  targetId: `${liveProduk.id}:${target.boxId}`,
                  targetName: `${qtyToDelete} ${liveProduk.tipe_stok || 'unit'} ${liveProduk.nama} (Box ${target.boxKode})`,
                  entityLabel: 'Stok Non-SN',
                  blockerMessage:
                    qtyToDelete > target.freeQty
                      ? `Jumlah melebihi stok bebas (${target.freeQty} unit; ${target.reservedQty} unit sedang dipesan).`
                      : null,
                  onConfirm: async (token) => {
                    const res = await stockApi.deleteStokJumlah(
                      liveProduk.id,
                      target.boxId,
                      qtyToDelete,
                      token
                    );
                    showToast(res.message, 'success');
                    await Promise.all([loadItems(), onParentRefresh()]);
                  }
                });
              }}
              className="p-4 rounded-[1rem] bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-rose-900 dark:text-rose-200">
                  Hapus Stok Jumlah dari Box {deleteSjTarget.boxKode}
                </div>
                <div className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5 tabular-nums">
                  Tersedia bebas: {deleteSjTarget.freeQty} · Dipesan: {deleteSjTarget.reservedQty}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  max={Math.max(1, deleteSjTarget.freeQty)}
                  value={deleteSjQty}
                  onChange={(e) => setDeleteSjQty(e.target.value)}
                  className="w-24 px-2.5 py-1.5 bg-white dark:bg-[var(--color-surface-input)] border border-rose-300 dark:border-rose-700 rounded-full font-mono text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setDeleteSjTarget(null)}
                  className="px-3 py-1.5 bg-white dark:bg-[#2d3748] hover:bg-slate-100 dark:hover:bg-[#3a465c] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600/60 rounded-full"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-full"
                >
                  Lanjutkan Hapus
                </button>
              </div>
            </form>
          )}

          {/* Error State */}
          {loadError && (
            <div className="p-4 rounded-[1rem] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={loadItems}
                className="px-3 py-1 font-semibold bg-white dark:bg-[#2d3748] border border-rose-300 dark:border-rose-700 rounded-full hover:bg-rose-100 dark:hover:bg-rose-900/40"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {/* Loading State */}
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
              <span>Memuat daftar stok produk...</span>
            </div>
          ) : liveProduk.mode_stok === 'jumlah' ? (
            /* Bulk Mode Table */
            stokJumlah.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-600/50 rounded-[1rem]">
                {activeTab === 'rusak'
                  ? 'Mode stok jumlah tidak melacak item rusak satuan. Cek tab Baru / Normal atau Jumlah Total.'
                  : 'Belum ada stok jumlah tersimpan di Storage Box untuk produk ini.'}
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-600/50 rounded-[1rem] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#252e3c] border-b border-slate-200 dark:border-slate-600/50 text-slate-600 dark:text-slate-300 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3.5">Storage Box</th>
                      <th className="py-2.5 px-3.5 text-right">Stok Bebas</th>
                      <th className="py-2.5 px-3.5 text-right">Dipesan</th>
                      <th className="py-2.5 px-3.5 text-right">Total di Box</th>
                      {isActionAllowed && <th className="py-2.5 px-3.5 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40">
                    {stokJumlah.map((sj) => {
                      const reserved = Number(sj.reserved_qty || 0);
                      const free = Math.max(0, Number(sj.jumlah || 0) - reserved);
                      return (
                        <tr key={sj.box_id} className="hover:bg-slate-50 dark:hover:bg-[#28303f]/60">
                          <td className="py-2.5 px-3.5">
                            <div className="font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <BoxIcon className="w-3.5 h-3.5 text-emerald-500" />
                              <span>{sj.box_kode || sj.box_id}</span>
                            </div>
                            {sj.box_keterangan && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {sj.box_keterangan}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                            {free} {liveProduk.tipe_stok || 'unit'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                            {reserved} {liveProduk.tipe_stok || 'unit'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                            {sj.jumlah} {liveProduk.tipe_stok || 'unit'}
                          </td>
                          {isActionAllowed && (
                            <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {free > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteSjTarget(null);
                                      setMoveTarget({
                                        mode: 'jumlah',
                                        label: `Stok di Box ${sj.box_kode || sj.box_id}`,
                                        boxAsalId: sj.box_id,
                                        maxQty: free
                                      });
                                      setMoveBoxId('');
                                      setMoveProdukId('SAME');
                                      setMoveQty('1');
                                      setMoveNote('');
                                    }}
                                    className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full inline-flex items-center gap-1"
                                  >
                                    <ArrowRightLeft className="w-3 h-3" />
                                    <span>Pindah</span>
                                  </button>
                                )}
                                {canManageCatalog && free > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMoveTarget(null);
                                      setDeleteSjTarget({
                                        boxId: sj.box_id,
                                        boxKode: sj.box_kode || sj.box_id,
                                        totalQty: Number(sj.jumlah || 0),
                                        reservedQty: reserved,
                                        freeQty: free
                                      });
                                      setDeleteSjQty('1');
                                    }}
                                    className="px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded-full inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Hapus</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-600/50 rounded-[1rem]">
              {activeTab === 'rusak'
                ? 'Tidak ada item berkondisi Rusak pada produk ini.'
                : activeTab === 'normal'
                ? 'Tidak ada item berkondisi Baru atau Baik yang tersedia.'
                : 'Belum ada item fisik tersimpan untuk produk ini.'}
            </div>
          ) : (
            /* Per-ID & Roll-Meter Table */
            <div className="space-y-3">
              <div className="border border-slate-200 dark:border-slate-600/50 rounded-[1rem] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#252e3c] border-b border-slate-200 dark:border-slate-600/50 text-slate-600 dark:text-slate-300 font-semibold">
                    <tr>
                      {isActionAllowed && (
                        <th className="py-2.5 px-3 w-8">
                          <input
                            type="checkbox"
                            checked={allVisibleSelected}
                            onChange={() => {
                              if (allVisibleSelected) {
                                setSelectedItemIds((prev) =>
                                  prev.filter((id) => !visibleItemIds.includes(id))
                                );
                              } else {
                                setSelectedItemIds((prev) =>
                                  Array.from(new Set([...prev, ...visibleItemIds]))
                                );
                              }
                            }}
                            aria-label="Pilih semua item di halaman"
                            className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                          />
                        </th>
                      )}
                      <th className="py-2.5 px-3">Kode ID / SN</th>
                      <th className="py-2.5 px-3">Box</th>
                      <th className="py-2.5 px-3">Kondisi</th>
                      <th className="py-2.5 px-3">Status</th>
                      {liveProduk.mode_stok === 'roll_meter' && (
                        <th className="py-2.5 px-3 text-right">Sisa Roll</th>
                      )}
                      <th className="py-2.5 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40">
                    {items.map((it) => {
                      const strId = String(it.id);
                      const isChecked = selectedItemIds.includes(strId);
                      const kondisi = it.kondisi || 'Baik';
                      return (
                        <tr
                          key={it.id}
                          className={
                            isChecked
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/30'
                              : 'hover:bg-slate-50 dark:hover:bg-[#28303f]/60'
                          }
                        >
                          {isActionAllowed && (
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() =>
                                  setSelectedItemIds((prev) =>
                                    prev.includes(strId)
                                      ? prev.filter((id) => id !== strId)
                                      : [...prev, strId]
                                  )
                                }
                                aria-label={`Pilih item ${it.kode_id}`}
                                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                              />
                            </td>
                          )}
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                            <div>{it.kode_id}</div>
                            {it.catatan_kondisi && (
                              <div className="font-sans text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                {it.catatan_kondisi}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {it.box_kode || it.box_id}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                              <span className={`w-2 h-2 rounded-full ${getConditionDotClass(kondisi)}`} />
                              <span>{kondisi}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-mono uppercase text-[11px]">
                            <span
                              className={
                                it.status === 'dipesan'
                                  ? 'font-bold text-amber-600 dark:text-amber-400'
                                  : 'font-semibold text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {it.status}
                            </span>
                            {liveProduk.mode_stok === 'roll_meter' && it.roll_status && (
                              <span className="text-slate-500 dark:text-slate-400 ml-1.5">
                                · {it.roll_status}
                              </span>
                            )}
                          </td>
                          {liveProduk.mode_stok === 'roll_meter' && (
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              <span className="font-bold text-slate-900 dark:text-slate-100">
                                {Number(it.length_remaining ?? 0).toLocaleString('id-ID')} m
                              </span>
                              <span className="text-slate-500 dark:text-slate-400 ml-1">
                                / {Number(it.length_initial ?? 0).toLocaleString('id-ID')} m
                              </span>
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {isActionAllowed && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingItem(it);
                                      setEditKondisi(kondisi);
                                      setEditCatatanKondisi(it.catatan_kondisi || '');
                                    }}
                                    className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                                  >
                                    Ubah Kondisi
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteSjTarget(null);
                                      setMoveTarget({
                                        mode: 'per_id',
                                        itemIds: [strId],
                                        label: `Item ${it.kode_id}`,
                                        boxAsalId: String(it.box_id || '')
                                      });
                                      setMoveBoxId('');
                                      setMoveProdukId('SAME');
                                      setMoveNote('');
                                    }}
                                    className="p-1 text-slate-500 hover:text-emerald-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#2d3748] rounded transition-colors"
                                    title={`Pindah ${it.kode_id}`}
                                  >
                                    <ArrowRightLeft className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {canManageCatalog && (
                                <button
                                  type="button"
                                  onClick={() => handleRequestDeleteSingleItem(it)}
                                  className="p-1 text-rose-500 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded transition-colors"
                                  title={`Hapus ${it.kode_id}`}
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

              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-1">
                  <span className="font-mono tabular-nums">
                    Halaman {pagination.page} dari {pagination.totalPages} ({pagination.totalItems} item)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] text-slate-700 dark:text-slate-200 rounded-full disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      disabled={page >= pagination.totalPages}
                      onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] text-slate-700 dark:text-slate-200 rounded-full disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
};
