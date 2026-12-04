/**
 * Catalog Manage Tab (Pusat Pengaturan & Perubahan Massal Katalog)
 * FieldOps IT v1.4.0 — Sub-tab Kelola & Pengaturan (Produk-Only Model)
 * Mendukung Mode Data Display (Kartu, Tabel Padat, Daftar Ringkas) & Batch Data (10, 25, 50, 100)
 * pada Kartu 01 (Produk & Aturan ID), Kartu 02 (Kategori & Anggota), dan Kartu 03 (Storage Box).
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  Trash2,
  RotateCcw,
  Sliders,
  Settings,
  Pencil,
  CheckSquare,
  Square,
  Tag,
  Folder,
  Box as BoxIcon,
  ArrowRightLeft,
  Search,
  FileSpreadsheet,
  ArrowRight,
  Lock,
  Unlock
} from 'lucide-react';
import { Jenis, Produk } from '../../services/catalogApi';
import { useInventory } from '../../context/InventoryContext';
import {
  CatalogDisplayToolbar,
  CatalogPaginationFooter,
  paginateBatch,
  useCatalogDisplayState
} from './CatalogDisplayControls';

interface CatalogManageTabProps {
  categories: Jenis[];
  products: Produk[];
  boxesList: any[];
  canManageCatalog: boolean;
  canImportCatalog?: boolean;
  initialFocusCategoryId?: number | null;
  // Product Management (Card 1)
  selectedProductIds: number[];
  onToggleProductSelect: (prodId: number) => void;
  onToggleSelectAllProducts: (filteredIds: number[]) => void;
  onMoveProductsBulk: (produkIds: number[], targetJenisId: number) => Promise<void>;
  onDeleteProductsBulk: (chosenProducts: Produk[]) => void;
  onMoveSingleProduct: (prod: Produk) => void;
  onEditProductAndIdRule: (prod: Produk) => void;
  onDeleteSingleProduct: (prod: Produk) => void;
  // Category & Manual Membership Management (Card 2)
  onOpenAddCategory: () => void;
  onEditCategory: (category: Jenis) => void;
  onDeleteCategory: (category: Jenis) => void;
  selectedCategoryIds: number[];
  onToggleCategorySelect: (categoryId: number) => void;
  onToggleSelectAllCategories: () => void;
  onDeleteCategoriesBulk: (categories: Jenis[]) => void;
  // Storage Box Management (Card 3)
  onOpenCreateBox: () => void;
  onOpenBoxContents: (boxId: string) => void;
  onDeleteBox: (box: any) => void;
  selectedBoxIds: string[];
  onToggleBoxSelect: (boxId: string) => void;
  onToggleSelectAllBoxes: () => void;
  onDeleteBoxesBulk: (boxes: any[]) => void;
  // SN Rules, Import & Recovery (Card 4)
  onOpenImportModal?: () => void;
  onOpenSNPatterns?: () => void;
  onOpenTrash?: () => void;
  onOpenRestore?: () => void;
  trashCount?: number;
}

export const CatalogManageTab: React.FC<CatalogManageTabProps> = ({
  categories,
  products,
  boxesList,
  canManageCatalog,
  canImportCatalog = false,
  initialFocusCategoryId = null,
  selectedProductIds,
  onToggleProductSelect,
  onToggleSelectAllProducts,
  onMoveProductsBulk,
  onDeleteProductsBulk,
  onMoveSingleProduct,
  onEditProductAndIdRule,
  onDeleteSingleProduct,
  onOpenAddCategory,
  onEditCategory,
  onDeleteCategory,
  selectedCategoryIds,
  onToggleCategorySelect,
  onToggleSelectAllCategories,
  onDeleteCategoriesBulk,
  onOpenCreateBox,
  onOpenBoxContents,
  onDeleteBox,
  selectedBoxIds,
  onToggleBoxSelect,
  onToggleSelectAllBoxes,
  onDeleteBoxesBulk,
  onOpenImportModal,
  onOpenSNPatterns,
  onOpenTrash,
  onOpenRestore,
  trashCount = 0,
}) => {
  const { globalSearchQuery, setGlobalSearchQuery } = useInventory();

  // Card 1 State: Produk filter + bulk move destination
  const [prodCategoryFilter, setProdCategoryFilter] = useState<string>('ALL');
  const [bulkMoveTargetJenisId, setBulkMoveTargetJenisId] = useState<string>('');
  const [bulkMovingProducts, setBulkMovingProducts] = useState(false);

  // Card 2 State: Manual Category Membership Manager
  const [activeMemberCategoryId, setActiveMemberCategoryId] = useState<number | null>(
    initialFocusCategoryId ?? (categories[0]?.id ?? null)
  );
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [selectedToAssignProdIds, setSelectedToAssignProdIds] = useState<number[]>([]);
  const [assigningMembers, setAssigningMembers] = useState(false);

  // Display & batch state (10 / 25 / 50 / 100)
  const prodDisplay = useCatalogDisplayState('catalog_manage_produk', 'list', 25);
  const catDisplay = useCatalogDisplayState('catalog_manage_kategori', 'list', 25);
  const boxDisplay = useCatalogDisplayState('catalog_manage_boxes', 'list', 25);

  useEffect(() => {
    prodDisplay.resetPage();
  }, [globalSearchQuery, prodCategoryFilter, prodDisplay.resetPage]);

  useEffect(() => {
    boxDisplay.resetPage();
  }, [globalSearchQuery, boxDisplay.resetPage]);

  useEffect(() => {
    if (initialFocusCategoryId && categories.some((c) => c.id === initialFocusCategoryId)) {
      setActiveMemberCategoryId(initialFocusCategoryId);
      setSelectedToAssignProdIds([]);
    }
  }, [initialFocusCategoryId, categories]);

  useEffect(() => {
    if (activeMemberCategoryId === null && categories.length > 0) {
      setActiveMemberCategoryId(categories[0].id);
    } else if (
      activeMemberCategoryId !== null &&
      categories.length > 0 &&
      !categories.some((c) => c.id === activeMemberCategoryId)
    ) {
      setActiveMemberCategoryId(categories[0].id);
    }
  }, [categories, activeMemberCategoryId]);

  useEffect(() => {
    if (!bulkMoveTargetJenisId && categories.length > 0) {
      setBulkMoveTargetJenisId(String(categories[0].id));
    }
  }, [categories, bulkMoveTargetJenisId]);

  // Card 1 derived lists
  const filteredProducts = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (prodCategoryFilter !== 'ALL' && p.jenis_id !== parseInt(prodCategoryFilter, 10)) {
        return false;
      }
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        (p.jenis_nama || '').toLowerCase().includes(q) ||
        (p.prefix_id || '').toLowerCase().includes(q)
      );
    });
  }, [products, globalSearchQuery, prodCategoryFilter]);

  const prodPagination = useMemo(
    () => paginateBatch(filteredProducts, prodDisplay.page, prodDisplay.batchSize),
    [filteredProducts, prodDisplay.page, prodDisplay.batchSize]
  );

  const filteredProductIds = useMemo(
    () => filteredProducts.map((p) => p.id),
    [filteredProducts]
  );
  const allFilteredProductsSelected =
    filteredProductIds.length > 0 &&
    filteredProductIds.every((id) => selectedProductIds.includes(id));

  const selectedProductsList = useMemo(
    () => products.filter((p) => selectedProductIds.includes(p.id)),
    [products, selectedProductIds]
  );

  // Card 2 derived lists
  const catPagination = useMemo(
    () => paginateBatch(categories, catDisplay.page, catDisplay.batchSize),
    [categories, catDisplay.page, catDisplay.batchSize]
  );

  const activeMemberCategory = useMemo(
    () => categories.find((c) => c.id === activeMemberCategoryId) || null,
    [categories, activeMemberCategoryId]
  );

  const productsInsideActiveCategory = useMemo(
    () =>
      activeMemberCategory
        ? products.filter((p) => p.jenis_id === activeMemberCategory.id)
        : [],
    [products, activeMemberCategory]
  );

  const productsOutsideActiveCategory = useMemo(() => {
    if (!activeMemberCategory) return [];
    const q = memberSearchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (p.jenis_id === activeMemberCategory.id) return false;
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        (p.jenis_nama || '').toLowerCase().includes(q)
      );
    });
  }, [products, activeMemberCategory, memberSearchQuery]);

  const selectedCats = categories.filter((c) => selectedCategoryIds.includes(c.id));
  const allCatsSelected = categories.length > 0 && selectedCats.length === categories.length;

  // Card 3 derived lists
  const filteredBoxes = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) return boxesList;
    return boxesList.filter(
      (b: any) =>
        String(b.kode || '').toLowerCase().includes(q) ||
        String(b.keterangan || '').toLowerCase().includes(q)
    );
  }, [boxesList, globalSearchQuery]);

  const boxPagination = useMemo(
    () => paginateBatch(filteredBoxes, boxDisplay.page, boxDisplay.batchSize),
    [filteredBoxes, boxDisplay.page, boxDisplay.batchSize]
  );

  const selectedBoxes = boxesList.filter((b: any) => selectedBoxIds.includes(b.id));
  const allBoxesSelected = boxesList.length > 0 && selectedBoxes.length === boxesList.length;

  const handleBulkMoveSubmit = async () => {
    const targetId = parseInt(bulkMoveTargetJenisId, 10);
    if (!Number.isFinite(targetId) || targetId <= 0 || selectedProductIds.length === 0) return;
    setBulkMovingProducts(true);
    try {
      await onMoveProductsBulk(selectedProductIds, targetId);
    } finally {
      setBulkMovingProducts(false);
    }
  };

  const handleAssignToCategory = async () => {
    if (!activeMemberCategory || selectedToAssignProdIds.length === 0) return;
    setAssigningMembers(true);
    try {
      await onMoveProductsBulk(selectedToAssignProdIds, activeMemberCategory.id);
      setSelectedToAssignProdIds([]);
    } finally {
      setAssigningMembers(false);
    }
  };

  const formatProdStock = (prod: Produk) => {
    if (prod.mode_stok === 'roll_meter' && prod.cable_summary) {
      const rolls = prod.cable_summary.roll_utuh + prod.cable_summary.roll_terbuka;
      return `${rolls} Roll (${prod.cable_summary.total_meter.toLocaleString('id-ID')} m · ${prod.roll_length_default || 1000}m/roll)`;
    }
    const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
    return `${avail} ${prod.tipe_stok || 'unit'}`;
  };

  const formatProdMode = (prod: Produk) => {
    if (prod.mode_stok === 'roll_meter') {
      return `Roll (${prod.roll_length_default || 1000}m)`;
    }
    return prod.mode_stok === 'jumlah' ? 'Jumlah (Bulk)' : `Ber-ID (${prod.sumber_id})`;
  };

  return (
    <div className="space-y-6">
      {/* Intro Bar */}
      <div className="glass p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <Sliders className="w-4 h-4" />
              <span>Pusat Pengaturan &amp; Perubahan Massal Katalog</span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white mt-1">
              Kelola Produk, Anggota Kategori, Storage Box &amp; Pemulihan Data
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Seluruh perubahan massal, penetapan manual anggota kategori, penghapusan kategori, serta pengaturan ID dikelompokkan per fitur dengan kontrol tampilan &amp; batch 10/25/50/100.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
            <span>{products.length} Produk</span>
            <span aria-hidden="true">/</span>
            <span>{categories.length} Kategori</span>
            <span aria-hidden="true">/</span>
            <span>{boxesList.length} Box</span>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* KARTU 1: PENGATURAN PRODUK & ATURAN ID                                */}
      {/* ===================================================================== */}
      <section className="glass p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-600/50">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-[0.75rem] bg-slate-100 dark:bg-[#28303f] text-emerald-600 dark:text-emerald-400 shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                01. Pengaturan Produk &amp; Aturan ID
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ubah spesifikasi produk dan aturan ID secara langsung, pindah kategori massal, atau hapus produk kosong secara serentak.
              </p>
            </div>
          </div>
        </div>

        {/* Filter Kategori & Bulk Action Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
            {globalSearchQuery.trim() !== '' && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-[0.75rem] text-emerald-800 dark:text-emerald-300 flex-1">
                <span>
                  Pencarian aktif: <strong className="font-semibold">&ldquo;{globalSearchQuery}&rdquo;</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setGlobalSearchQuery('')}
                  className="px-2 py-0.5 font-semibold bg-white dark:bg-[#2d3748] border border-emerald-200 dark:border-emerald-700 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                >
                  Reset
                </button>
              </div>
            )}

            <select
              value={prodCategoryFilter}
              onChange={(e) => setProdCategoryFilter(e.target.value)}
              className="px-4 py-2 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">Semua Kategori ({categories.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama}
                </option>
              ))}
            </select>
          </div>

          {canManageCatalog && filteredProducts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleSelectAllProducts(filteredProductIds)}
                className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full flex items-center gap-1.5 whitespace-nowrap"
              >
                {allFilteredProductsSelected ? (
                  <CheckSquare className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                <span>
                  {allFilteredProductsSelected
                    ? 'Batal Pilih Semua'
                    : `Pilih Semua (${filteredProducts.length})`}
                </span>
              </button>

              {selectedProductsList.length > 0 && (
                <>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={bulkMoveTargetJenisId}
                      onChange={(e) => setBulkMoveTargetJenisId(e.target.value)}
                      className="px-4 py-2 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                      aria-label="Pilih kategori tujuan pindah produk massal"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          Ke: {c.nama}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={bulkMovingProducts || !bulkMoveTargetJenisId}
                      onClick={handleBulkMoveSubmit}
                      className="px-3 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>
                        {bulkMovingProducts ? 'Memindahkan...' : `Pindah (${selectedProductsList.length})`}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteProductsBulk(selectedProductsList)}
                    className="px-3 py-2 font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-full flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Produk ({selectedProductsList.length})</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <CatalogDisplayToolbar
          displayMode={prodDisplay.displayMode}
          onChangeDisplayMode={prodDisplay.setDisplayMode}
          batchSize={prodDisplay.batchSize}
          onChangeBatchSize={prodDisplay.setBatchSize}
          totalItems={prodPagination.totalItems}
          startIndex={prodPagination.startIndex}
          endIndex={prodPagination.endIndex}
          itemLabel="kelola-produk"
          compact
        />

        {filteredProducts.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-600/50">
            Tidak ada produk yang cocok dengan filter.
          </div>
        ) : prodDisplay.displayMode === 'table' ? (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#252e3c] border-b border-slate-200 dark:border-slate-600/50 text-slate-600 dark:text-slate-300 font-semibold">
                <tr>
                  {canManageCatalog && <th className="py-2 px-3 w-8"></th>}
                  <th className="py-2 px-3">Produk &amp; Kategori</th>
                  <th className="py-2 px-3">Mode &amp; Aturan ID</th>
                  <th className="py-2 px-3 text-right">Stok</th>
                  {canManageCatalog && <th className="py-2 px-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40">
                {prodPagination.pagedItems.map((prod) => {
                  const isProdChecked = selectedProductIds.includes(prod.id);
                  return (
                    <tr key={prod.id} className="align-top hover:bg-slate-50/70 dark:hover:bg-[#28303f]/60">
                      {canManageCatalog && (
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={isProdChecked}
                            onChange={() => onToggleProductSelect(prod.id)}
                            aria-label={`Pilih produk ${prod.nama}`}
                            className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 dark:text-white">{prod.nama}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {prod.jenis_nama || 'Tanpa Kategori'} · {prod.kategori === 'recycle' ? 'Recycle' : 'Fast Moving'} · {prod.kategori_barang || 'Barang Habis Pakai'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="inline-flex items-center gap-1.5">
                          {prod.id_dikunci ? (
                            <Lock className="w-3 h-3 text-amber-500" />
                          ) : (
                            <Unlock className="w-3 h-3 text-slate-400" />
                          )}
                          <span>{formatProdMode(prod)}</span>
                        </div>
                        {prod.prefix_id && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">Prefix: {prod.prefix_id}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatProdStock(prod)}
                      </td>
                      {canManageCatalog && (
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditProductAndIdRule(prod)}
                              className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Produk &amp; ID</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveSingleProduct(prod)}
                              className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full inline-flex items-center gap-1"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              <span>Pindah</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSingleProduct(prod)}
                              className="p-1 text-rose-500 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-full"
                              title={`Hapus Produk ${prod.nama}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : prodDisplay.displayMode === 'card' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-slate-100 dark:border-slate-600/50 pt-3">
            {prodPagination.pagedItems.map((prod) => {
              const isProdChecked = selectedProductIds.includes(prod.id);
              return (
                <div
                  key={prod.id}
                  className={`p-3.5 rounded-[0.75rem] border text-xs space-y-2.5 transition-all ${
                    isProdChecked
                      ? 'border-emerald-500/70 bg-emerald-50/30 dark:bg-emerald-950/20'
                      : 'ui-inset ui-card-interactive'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {canManageCatalog && (
                        <input
                          type="checkbox"
                          checked={isProdChecked}
                          onChange={() => onToggleProductSelect(prod.id)}
                          aria-label={`Pilih produk ${prod.nama}`}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">{prod.nama}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {prod.jenis_nama || '-'} · {formatProdStock(prod)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1.5 mt-0.5">
                          {prod.id_dikunci ? (
                            <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                          ) : (
                            <Unlock className="w-3 h-3 text-slate-400 shrink-0" />
                          )}
                          <span>{formatProdMode(prod)}</span>
                          {prod.prefix_id && <span>· {prod.prefix_id}</span>}
                        </div>
                      </div>
                    </div>

                    {canManageCatalog && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditProductAndIdRule(prod)}
                          className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#2d3748] hover:bg-slate-50 dark:hover:bg-[#3a465c] border border-slate-200 dark:border-slate-600/60 rounded-full"
                        >
                          ID
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveSingleProduct(prod)}
                          className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#2d3748] hover:bg-slate-50 dark:hover:bg-[#3a465c] border border-slate-200 dark:border-slate-600/60 rounded-full"
                          title="Pindah Kategori"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSingleProduct(prod)}
                          className="p-1 text-rose-500 hover:text-rose-700 dark:text-rose-400 rounded-full"
                          title={`Hapus Produk ${prod.nama}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-600/40 border-t border-slate-100 dark:border-slate-600/50">
            {prodPagination.pagedItems.map((prod) => {
              const isProdChecked = selectedProductIds.includes(prod.id);
              return (
                <div key={prod.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {canManageCatalog && (
                      <input
                        type="checkbox"
                        checked={isProdChecked}
                        onChange={() => onToggleProductSelect(prod.id)}
                        aria-label={`Pilih produk ${prod.nama}`}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {prod.nama}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 font-mono tabular-nums mt-0.5">
                        <span>{prod.jenis_nama || 'Tanpa Kategori'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          {prod.id_dikunci ? (
                            <Lock className="w-3 h-3 text-amber-500" />
                          ) : (
                            <Unlock className="w-3 h-3 text-slate-400" />
                          )}
                          <span>{formatProdMode(prod)}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {formatProdStock(prod)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {canManageCatalog && (
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => onEditProductAndIdRule(prod)}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full whitespace-nowrap"
                      >
                        Ubah Produk &amp; ID
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveSingleProduct(prod)}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full flex items-center gap-1 whitespace-nowrap"
                      >
                        <ArrowRightLeft className="w-3 h-3" />
                        <span>Pindah Kategori</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSingleProduct(prod)}
                        className="p-1.5 text-rose-500 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-full transition-colors"
                        title={`Hapus Produk ${prod.nama}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <CatalogPaginationFooter
          currentPage={prodPagination.currentPage}
          totalPages={prodPagination.totalPages}
          totalItems={prodPagination.totalItems}
          startIndex={prodPagination.startIndex}
          endIndex={prodPagination.endIndex}
          onPageChange={prodDisplay.setPage}
          itemLabel="kelola-produk"
          compact
        />
      </section>

      {/* ===================================================================== */}
      {/* KARTU 2: PENGATURAN JELAJAH KATEGORI & ANGGOTA BARANG MANUAL          */}
      {/* ===================================================================== */}
      <section className="glass p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-600/50">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-[0.75rem] bg-slate-100 dark:bg-[#28303f] text-emerald-600 dark:text-emerald-400 shrink-0">
              <Folder className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                02. Pengaturan Kategori &amp; Anggota Produk (Manual)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Buat, ubah, hapus kategori (dengan opsi pindah atau ikut hapus produk), serta atur barang apa saja yang masuk ke dalam kategori secara manual.
              </p>
            </div>
          </div>

          {canManageCatalog && (
            <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
              {categories.length > 0 && (
                <button
                  type="button"
                  onClick={onToggleSelectAllCategories}
                  className="px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full flex items-center gap-1.5 whitespace-nowrap"
                >
                  {allCatsSelected ? <CheckSquare className="w-4 h-4 text-emerald-500" /> : <Square className="w-4 h-4 text-slate-400" />}
                  <span>{allCatsSelected ? 'Batal Pilih Kategori' : `Pilih Semua (${categories.length})`}</span>
                </button>
              )}

              {selectedCats.length > 0 && (
                <button
                  type="button"
                  onClick={() => onDeleteCategoriesBulk(selectedCats)}
                  className="px-3 py-1.5 font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-full flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Kategori Kosong ({selectedCats.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenAddCategory}
                className="px-3.5 py-1.5 font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Kategori</span>
              </button>
            </div>
          )}
        </div>

        <CatalogDisplayToolbar
          displayMode={catDisplay.displayMode}
          onChangeDisplayMode={catDisplay.setDisplayMode}
          batchSize={catDisplay.batchSize}
          onChangeBatchSize={catDisplay.setBatchSize}
          totalItems={catPagination.totalItems}
          startIndex={catPagination.startIndex}
          endIndex={catPagination.endIndex}
          itemLabel="kelola-kategori"
          compact
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-5 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Daftar Kategori ({categories.length})
            </div>

            {categories.length === 0 ? (
              <div className="p-6 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-600/50 rounded-[0.75rem]">
                Belum ada kategori.
              </div>
            ) : catDisplay.displayMode === 'table' ? (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#252e3c] border-b border-slate-200 dark:border-slate-600/50 text-slate-600 dark:text-slate-300 font-semibold">
                    <tr>
                      {canManageCatalog && <th className="py-2 px-2.5 w-7"></th>}
                      <th className="py-2 px-2.5">Kategori</th>
                      <th className="py-2 px-2.5 text-right">Produk</th>
                      {canManageCatalog && <th className="py-2 px-2.5 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40">
                    {catPagination.pagedItems.map((cat) => {
                      const isCatSelected = selectedCategoryIds.includes(cat.id);
                      const isFocused = activeMemberCategory?.id === cat.id;
                      const countInCat = products.filter((p) => p.jenis_id === cat.id).length;
                      return (
                        <tr
                          key={cat.id}
                          onClick={() => {
                            setActiveMemberCategoryId(cat.id);
                            setSelectedToAssignProdIds([]);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isFocused ? 'bg-emerald-50/70 dark:bg-emerald-950/40' : 'hover:bg-slate-50 dark:hover:bg-[#28303f]/60'
                          }`}
                        >
                          {canManageCatalog && (
                            <td className="py-2 px-2.5" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isCatSelected}
                                onChange={() => onToggleCategorySelect(cat.id)}
                                aria-label={`Pilih kategori ${cat.nama}`}
                                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                              />
                            </td>
                          )}
                          <td className="py-2 px-2.5">
                            <div className="font-bold text-slate-900 dark:text-white">{cat.nama}</div>
                            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {cat.sumber_id_bawaan}{cat.prefix_id_bawaan ? ` (${cat.prefix_id_bawaan})` : ''}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {countInCat}
                          </td>
                          {canManageCatalog && (
                            <td className="py-2 px-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onEditCategory(cat)}
                                  className="p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded"
                                  title={`Ubah Kategori ${cat.nama}`}
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteCategory(cat)}
                                  className="p-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded"
                                  title={`Hapus Kategori ${cat.nama}`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : catDisplay.displayMode === 'card' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {catPagination.pagedItems.map((cat) => {
                  const isCatSelected = selectedCategoryIds.includes(cat.id);
                  const isFocused = activeMemberCategory?.id === cat.id;
                  const countInCat = products.filter((p) => p.jenis_id === cat.id).length;
                  return (
                    <div
                      key={cat.id}
                      onClick={() => {
                        setActiveMemberCategoryId(cat.id);
                        setSelectedToAssignProdIds([]);
                      }}
                      className={`p-3 rounded-[0.75rem] border cursor-pointer transition-all ${
                        isFocused
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                          : 'ui-inset ui-card-interactive hover:border-slate-300 dark:hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          {canManageCatalog && (
                            <input
                              type="checkbox"
                              checked={isCatSelected}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => onToggleCategorySelect(cat.id)}
                              aria-label={`Pilih kategori ${cat.nama}`}
                              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">{cat.nama}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {countInCat} produk · {cat.sumber_id_bawaan}
                            </div>
                          </div>
                        </div>
                        {canManageCatalog && (
                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => onEditCategory(cat)}
                              className="p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded"
                              title={`Ubah Kategori ${cat.nama}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCategory(cat)}
                              className="p-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded"
                              title={`Hapus Kategori ${cat.nama}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-600/40 border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem] overflow-hidden">
                {catPagination.pagedItems.map((cat) => {
                  const isCatSelected = selectedCategoryIds.includes(cat.id);
                  const isFocused = activeMemberCategory?.id === cat.id;
                  const countInCat = products.filter((p) => p.jenis_id === cat.id).length;

                  return (
                    <div
                      key={cat.id}
                      onClick={() => {
                        setActiveMemberCategoryId(cat.id);
                        setSelectedToAssignProdIds([]);
                      }}
                      className={`p-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isFocused
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/40'
                          : 'bg-white dark:bg-[var(--color-surface-inset)] hover:bg-slate-50 dark:hover:bg-[#2a3444]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {canManageCatalog && (
                          <input
                            type="checkbox"
                            checked={isCatSelected}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => onToggleCategorySelect(cat.id)}
                            aria-label={`Pilih kategori ${cat.nama}`}
                            className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {cat.nama}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {countInCat} produk · {cat.sumber_id_bawaan}
                            {cat.prefix_id_bawaan ? ` (${cat.prefix_id_bawaan})` : ''}
                          </div>
                        </div>
                      </div>

                      {canManageCatalog && (
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => onEditCategory(cat)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded transition-colors"
                            title={`Ubah Kategori ${cat.nama}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCategory(cat)}
                            className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded transition-colors"
                            title={`Hapus Kategori ${cat.nama}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <CatalogPaginationFooter
              currentPage={catPagination.currentPage}
              totalPages={catPagination.totalPages}
              totalItems={catPagination.totalItems}
              startIndex={catPagination.startIndex}
              endIndex={catPagination.endIndex}
              onPageChange={catDisplay.setPage}
              itemLabel="kelola-kategori"
              compact
            />
          </div>

          {/* Right: Atur Barang/Produk dalam Kategori secara Manual */}
          <div className="lg:col-span-7 space-y-3 lg:border-l lg:border-slate-100 dark:lg:border-slate-600/50 lg:pl-6">
            {activeMemberCategory ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Anggota Produk dalam Kategori
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {activeMemberCategory.nama} ({productsInsideActiveCategory.length} produk)
                    </h4>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Produk yang saat ini ada di kategori ini:
                  </div>
                  {productsInsideActiveCategory.length === 0 ? (
                    <div className="p-4 rounded-[0.75rem] border border-dashed border-slate-200 dark:border-slate-600/50 text-center text-slate-500 dark:text-slate-400">
                      Kategori &quot;{activeMemberCategory.nama}&quot; belum memiliki produk. Pilih produk di bawah untuk memasukkannya.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-600/40 border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem] max-h-48 overflow-y-auto">
                      {productsInsideActiveCategory.map((p) => (
                        <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate block">
                              {p.nama}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {formatProdMode(p)} · {formatProdStock(p)}
                            </span>
                          </div>
                          {canManageCatalog && (
                            <button
                              type="button"
                              onClick={() => onMoveSingleProduct(p)}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              <span>Keluarkan / Pindah</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-600/50 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Masukkan Produk dari Kategori Lain ke &quot;{activeMemberCategory.nama}&quot;:
                    </span>
                    {canManageCatalog && selectedToAssignProdIds.length > 0 && (
                      <button
                        type="button"
                        disabled={assigningMembers}
                        onClick={handleAssignToCategory}
                        className="px-3 py-1.5 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>
                          {assigningMembers
                            ? 'Memasukkan...'
                            : `Masukkan ${selectedToAssignProdIds.length} Produk ke Kategori Ini`}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearchQuery}
                      onChange={(e) => setMemberSearchQuery(e.target.value)}
                      placeholder="Cari produk dari kategori lain..."
                      className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  {productsOutsideActiveCategory.length === 0 ? (
                    <div className="py-4 text-center text-slate-500 dark:text-slate-400">
                      Tidak ada produk lain yang tersedia untuk dipindahkan.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-600/40 border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem] max-h-56 overflow-y-auto">
                      {productsOutsideActiveCategory.map((p) => {
                        const isPicked = selectedToAssignProdIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              isPicked
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/40'
                                : 'hover:bg-slate-50 dark:hover:bg-[#28303f]/60'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={isPicked}
                                onChange={() => {
                                  setSelectedToAssignProdIds((prev) =>
                                    prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                                  );
                                }}
                                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 shrink-0"
                              />
                              <div className="min-w-0">
                                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate block">
                                  {p.nama}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Dari: {p.jenis_nama || '-'} · {formatProdStock(p)}
                                </span>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                Pilih salah satu kategori untuk mengatur daftar produknya.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* KARTU 3: PENGATURAN STORAGE BOX                                       */}
      {/* ===================================================================== */}
      <section className="glass p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-600/50">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-[0.75rem] bg-slate-100 dark:bg-[#28303f] text-emerald-600 dark:text-emerald-400 shrink-0">
              <BoxIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                03. Pengaturan Storage Box
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Buat box baru, pilih banyak box untuk penghapusan massal, atau buka isi box untuk memindahkan barang antar box &amp; produk.
              </p>
            </div>
          </div>

          {canManageCatalog && (
            <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
              {boxesList.length > 0 && (
                <button
                  type="button"
                  onClick={onToggleSelectAllBoxes}
                  className="px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full flex items-center gap-1.5 whitespace-nowrap"
                >
                  {allBoxesSelected ? <CheckSquare className="w-4 h-4 text-emerald-500" /> : <Square className="w-4 h-4 text-slate-400" />}
                  <span>{allBoxesSelected ? 'Batal Pilih Box' : `Pilih Semua Box (${boxesList.length})`}</span>
                </button>
              )}

              {selectedBoxes.length > 0 && (
                <button
                  type="button"
                  onClick={() => onDeleteBoxesBulk(selectedBoxes)}
                  className="px-3 py-1.5 font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-full flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Box Terpilih ({selectedBoxes.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenCreateBox}
                className="px-3.5 py-1.5 font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Box Baru</span>
              </button>
            </div>
          )}
        </div>

        <CatalogDisplayToolbar
          displayMode={boxDisplay.displayMode}
          onChangeDisplayMode={boxDisplay.setDisplayMode}
          batchSize={boxDisplay.batchSize}
          onChangeBatchSize={boxDisplay.setBatchSize}
          totalItems={boxPagination.totalItems}
          startIndex={boxPagination.startIndex}
          endIndex={boxPagination.endIndex}
          itemLabel="kelola-box"
          compact
        />

        {filteredBoxes.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {boxesList.length === 0 ? 'Belum ada Storage Box terdaftar.' : 'Tidak ada box yang cocok dengan pencarian.'}
          </div>
        ) : boxDisplay.displayMode === 'table' ? (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#252e3c] border-b border-slate-200 dark:border-slate-600/50 text-slate-600 dark:text-slate-300 font-semibold">
                <tr>
                  {canManageCatalog && <th className="py-2 px-3 w-8"></th>}
                  <th className="py-2 px-3">Kode Box</th>
                  <th className="py-2 px-3">Keterangan Lokasi</th>
                  <th className="py-2 px-3 text-right">Item Aktif</th>
                  <th className="py-2 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40">
                {boxPagination.pagedItems.map((box: any) => {
                  const isSelected = selectedBoxIds.includes(box.id);
                  return (
                    <tr key={box.id} className={isSelected ? 'bg-emerald-50/50 dark:bg-emerald-950/30' : 'hover:bg-slate-50 dark:hover:bg-[#28303f]/60'}>
                      {canManageCatalog && (
                        <td className="py-2 px-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => onToggleBoxSelect(box.id)}
                            aria-label={`Pilih box ${box.kode}`}
                            className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2 px-3 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {box.kode}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                        {box.keterangan || 'Tanpa keterangan lokasi'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {box.total_item ?? 0} item
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenBoxContents(box.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 rounded-full inline-flex items-center gap-1"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>Isi Box</span>
                          </button>
                          {canManageCatalog && (
                            <button
                              type="button"
                              onClick={() => onDeleteBox(box)}
                              className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-full"
                              title={`Hapus Box ${box.kode}`}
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
        ) : boxDisplay.displayMode === 'card' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {boxPagination.pagedItems.map((box: any) => {
              const isSelected = selectedBoxIds.includes(box.id);
              return (
                <div
                  key={box.id}
                  className={`p-3.5 rounded-[0.75rem] border flex flex-col justify-between gap-2.5 transition-all ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30'
                      : 'ui-inset ui-card-interactive'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {canManageCatalog && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleBoxSelect(box.id)}
                          aria-label={`Pilih box ${box.kode}`}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{box.kode}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {box.keterangan || 'Tanpa keterangan lokasi'}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {box.total_item ?? 0} item
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-600/50">
                    <button
                      type="button"
                      onClick={() => onOpenBoxContents(box.id)}
                      className="flex-1 py-1.5 px-2.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 rounded-full inline-flex items-center justify-center gap-1"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>Kelola Isi</span>
                    </button>
                    {canManageCatalog && (
                      <button
                        type="button"
                        onClick={() => onDeleteBox(box)}
                        className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-full"
                        title={`Hapus Box ${box.kode}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-600/40 text-xs border-t border-slate-100 dark:border-slate-600/50">
            {boxPagination.pagedItems.map((box: any) => {
              const isSelected = selectedBoxIds.includes(box.id);
              return (
                <div
                  key={box.id}
                  className={`py-2.5 px-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                    isSelected ? 'bg-emerald-50/50 dark:bg-emerald-950/30' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {canManageCatalog && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleBoxSelect(box.id)}
                        aria-label={`Pilih box ${box.kode}`}
                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        {box.kode}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {box.keterangan || 'Tanpa keterangan lokasi'} · <span className="font-mono tabular-nums">{box.total_item ?? 0} item aktif</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => onOpenBoxContents(box.id)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-full flex items-center gap-1 whitespace-nowrap"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>Kelola &amp; Pindah Isi</span>
                    </button>
                    {canManageCatalog && (
                      <button
                        type="button"
                        onClick={() => onDeleteBox(box)}
                        className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-full transition-colors"
                        title={`Hapus Box ${box.kode}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <CatalogPaginationFooter
          currentPage={boxPagination.currentPage}
          totalPages={boxPagination.totalPages}
          totalItems={boxPagination.totalItems}
          startIndex={boxPagination.startIndex}
          endIndex={boxPagination.endIndex}
          onPageChange={boxDisplay.setPage}
          itemLabel="kelola-box"
          compact
        />
      </section>

      {/* ===================================================================== */}
      {/* KARTU 4: ATURAN SERIAL NUMBER, IMPOR & PEMULIHAN DATA                 */}
      {/* ===================================================================== */}
      <section className="glass p-5 space-y-4">
        <div className="flex items-start gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-600/50">
          <div className="p-2 rounded-[0.75rem] bg-slate-100 dark:bg-[#28303f] text-emerald-600 dark:text-emerald-400 shrink-0">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              04. Aturan ID, Impor Massal &amp; Pemulihan Data
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Konfigurasi standar pola Nomor Seri (SN) global, impor massal katalog produk dan stok awal via Excel/Sheets, cadangan data, dan kotak sampah.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {canImportCatalog && onOpenImportModal && (
            <button
              type="button"
              onClick={onOpenImportModal}
              className="px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full ui-shadow-1 transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Impor Excel / Google Sheets</span>
            </button>
          )}

          {onOpenSNPatterns && (
            <button
              type="button"
              onClick={onOpenSNPatterns}
              className="px-4 py-2 font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>Aturan Pola Nomor Seri (SN)</span>
            </button>
          )}

          {onOpenRestore && (
            <button
              type="button"
              onClick={onOpenRestore}
              className="px-4 py-2 font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-full transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Pulihkan Data Cadangan</span>
            </button>
          )}

          {onOpenTrash && (
            <button
              type="button"
              onClick={onOpenTrash}
              className="px-4 py-2 font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/80 rounded-full transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Kotak Sampah (14 Hari)</span>
              <span className="font-mono tabular-nums text-[11px] font-bold">
                · {trashCount}
              </span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
