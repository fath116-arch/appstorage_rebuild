/**
 * Catalog Manage Tab (Pusat Pengaturan & Perubahan Massal Katalog)
 * FieldOps IT v1.4.0 — Sub-tab Kelola & Pengaturan (Produk-Only Model)
 * Mendukung Mode Tabel Tunggal (3 kolom pas layar pada Mobile) & Batch Data (10, 25, 50, 100)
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
import { AlertBanner } from '../common/AlertBanner';
import { Button, IconButton } from '../common/Button';
import { Card } from '../common/Card';
import { Checkbox } from '../common/Checkbox';
import { EmptyState } from '../common/EmptyState';
import { Input, Select } from '../common/FormControls';
import {
  CatalogDisplayToolbar,
  CatalogPaginationFooter,
  paginateBatch,
  useCatalogDisplayState
} from './CatalogDisplayControls';

const MANAGE_PROD_GRID_ADMIN =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,1.25fr)_minmax(0,1fr)_auto] items-center gap-2.5 md:gap-4 px-3 sm:px-4';

const MANAGE_PROD_GRID_READONLY =
  'grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,1.25fr)_minmax(0,1fr)] items-center gap-2.5 md:gap-4 px-3 sm:px-4';

const MANAGE_CAT_GRID_ADMIN =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-3 sm:px-3.5';

const MANAGE_CAT_GRID_READONLY =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 sm:px-3.5';

const MANAGE_BOX_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)_100px_auto] items-center gap-2.5 md:gap-4 px-3 sm:px-4';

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

  // Batch state (10 / 25 / 50 / 100)
  const prodDisplay = useCatalogDisplayState('catalog_manage_produk', 25);
  const catDisplay = useCatalogDisplayState('catalog_manage_kategori', 25);
  const boxDisplay = useCatalogDisplayState('catalog_manage_boxes', 25);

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

  const formatProdStockCompact = (prod: Produk) => {
    if (prod.mode_stok === 'roll_meter' && prod.cable_summary) {
      const rolls = prod.cable_summary.roll_utuh + prod.cable_summary.roll_terbuka;
      return (
        <div className="font-mono tabular-nums text-right">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {rolls} <span className="font-normal text-slate-500 dark:text-slate-400">Roll</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {prod.cable_summary.total_meter.toLocaleString('id-ID')} m
          </div>
        </div>
      );
    }
    const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
    return (
      <div className="font-mono tabular-nums text-right text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        {avail}{' '}
        <span className="font-normal text-slate-500 dark:text-slate-400">
          {prod.tipe_stok || 'unit'}
        </span>
      </div>
    );
  };

  const formatProdMode = (prod: Produk) => {
    if (prod.mode_stok === 'roll_meter') {
      return `Roll (${prod.roll_length_default || 1000}m)`;
    }
    return prod.mode_stok === 'jumlah' ? 'Jumlah (Bulk)' : `Ber-ID (${prod.sumber_id})`;
  };

  const prodGridClass = canManageCatalog ? MANAGE_PROD_GRID_ADMIN : MANAGE_PROD_GRID_READONLY;
  const catGridClass = canManageCatalog ? MANAGE_CAT_GRID_ADMIN : MANAGE_CAT_GRID_READONLY;

  return (
    <div className="space-y-6">
      {/* Intro Bar */}
      <Card padding="lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <Sliders className="w-4 h-4" />
              <span>Pusat Pengaturan &amp; Perubahan Massal Katalog</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-1">
              Kelola Produk, Anggota Kategori, Storage Box &amp; Pemulihan Data
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Seluruh perubahan massal, penetapan manual anggota kategori, penghapusan kategori, serta pengaturan ID dikelompokkan per fitur dalam tabel terpadu dengan batch 10/25/50/100.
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
      </Card>

      {/* ===================================================================== */}
      {/* KARTU 1: PENGATURAN PRODUK & ATURAN ID                                */}
      {/* ===================================================================== */}
      <Card as="section" padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-600/50">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-[0.75rem] bg-slate-100 dark:bg-[var(--color-surface-elevated)] text-emerald-600 dark:text-emerald-400 shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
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
              <AlertBanner
                variant="info"
                icon={false}
                className="px-3 py-2 flex-1"
                action={
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => setGlobalSearchQuery('')}
                    className="!px-2 !py-0.5"
                  >
                    Reset
                  </Button>
                }
              >
                Pencarian aktif: <strong className="font-semibold">&ldquo;{globalSearchQuery}&rdquo;</strong>
              </AlertBanner>
            )}

            <Select
              value={prodCategoryFilter}
              onChange={(e) => setProdCategoryFilter(e.target.value)}
              className="!w-auto"
            >
              <option value="ALL">Semua Kategori ({categories.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama}
                </option>
              ))}
            </Select>
          </div>

          {canManageCatalog && filteredProducts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => onToggleSelectAllProducts(filteredProductIds)}
                leftIcon={
                  allFilteredProductsSelected ? (
                    <CheckSquare className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )
                }
                className="!px-3"
              >
                {allFilteredProductsSelected
                  ? 'Batal Pilih Semua'
                  : `Pilih Semua (${filteredProducts.length})`}
              </Button>

              {selectedProductsList.length > 0 && (
                <>
                  <div className="flex items-center gap-1.5">
                    <Select
                      value={bulkMoveTargetJenisId}
                      onChange={(e) => setBulkMoveTargetJenisId(e.target.value)}
                      className="!w-auto"
                      aria-label="Pilih kategori tujuan pindah produk massal"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          Ke: {c.nama}
                        </option>
                      ))}
                    </Select>
                    <Button
                      variant="emerald"
                      size="md"
                      loading={bulkMovingProducts}
                      disabled={!bulkMoveTargetJenisId}
                      onClick={handleBulkMoveSubmit}
                      leftIcon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                      className="!px-3 !font-semibold"
                    >
                      {bulkMovingProducts ? 'Memindahkan...' : `Pindah (${selectedProductsList.length})`}
                    </Button>
                  </div>

                  <Button
                    variant="danger"
                    size="md"
                    onClick={() => onDeleteProductsBulk(selectedProductsList)}
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    className="!px-3 !font-semibold"
                  >
                    Hapus Produk ({selectedProductsList.length})
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        <CatalogDisplayToolbar
          batchSize={prodDisplay.batchSize}
          onChangeBatchSize={prodDisplay.setBatchSize}
          totalItems={prodPagination.totalItems}
          startIndex={prodPagination.startIndex}
          endIndex={prodPagination.endIndex}
          itemLabel="kelola-produk"
          compact
        />

        {filteredProducts.length === 0 ? (
          <EmptyState
            size="md"
            description="Tidak ada produk yang cocok dengan filter."
            className="border-t border-slate-100 dark:border-slate-600/50"
          />
        ) : (
          <div
            role="table"
            aria-label="Pengaturan Produk dan Aturan ID"
            className="border border-[var(--color-border-subtle)] rounded-[var(--radius-inner)] overflow-hidden"
          >
            <div role="rowgroup">
              <div
                role="row"
                className={`${prodGridClass} py-2.5 bg-[var(--color-surface-inset)] border-b border-[var(--color-border-subtle)] text-xs font-semibold text-slate-600 dark:text-slate-300 select-none`}
              >
                <div role="columnheader" className="min-w-0">
                  <span className="md:hidden">Produk &amp; Aturan</span>
                  <span className="hidden md:inline">Produk &amp; Kategori</span>
                </div>
                <div role="columnheader" className="hidden md:block whitespace-nowrap">
                  Mode &amp; Aturan ID
                </div>
                <div role="columnheader" className="text-right whitespace-nowrap">
                  Stok
                </div>
                {canManageCatalog && (
                  <div role="columnheader" className="text-right whitespace-nowrap">
                    Aksi
                  </div>
                )}
              </div>
            </div>

            <div role="rowgroup" className="divide-y divide-[var(--color-border-subtle)]">
              {prodPagination.pagedItems.map((prod) => {
                const isProdChecked = selectedProductIds.includes(prod.id);
                return (
                  <div
                    key={prod.id}
                    role="row"
                    className={`${prodGridClass} py-2.5 transition-colors ${
                      isProdChecked
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/25'
                        : '[@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)]'
                    }`}
                  >
                    <div role="cell" className="flex items-start gap-2.5 min-w-0">
                      {canManageCatalog && (
                        <Checkbox
                          size="md"
                          checked={isProdChecked}
                          onChange={() => onToggleProductSelect(prod.id)}
                          aria-label={`Pilih produk ${prod.nama}`}
                          wrapperClassName="mt-0.5 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                          {prod.nama}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {prod.jenis_nama || 'Tanpa Kategori'}
                          <span className="hidden md:inline">
                            {' '}· {prod.kategori === 'recycle' ? 'Recycle' : 'Fast Moving'} · {prod.kategori_barang || 'Barang Habis Pakai'}
                          </span>
                        </div>
                        <div className="md:hidden text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                          {prod.id_dikunci ? (
                            <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                          ) : (
                            <Unlock className="w-3 h-3 text-slate-400 shrink-0" />
                          )}
                          <span className="truncate">
                            {formatProdMode(prod)}
                            {prod.prefix_id ? ` · ${prod.prefix_id}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div role="cell" className="hidden md:block font-mono text-xs text-slate-600 dark:text-slate-300 min-w-0">
                      <div className="inline-flex items-center gap-1.5">
                        {prod.id_dikunci ? (
                          <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                        ) : (
                          <Unlock className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                        <span className="truncate">{formatProdMode(prod)}</span>
                      </div>
                      {prod.prefix_id && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Prefix: {prod.prefix_id}
                        </div>
                      )}
                    </div>

                    <div role="cell" className="shrink-0">
                      {formatProdStockCompact(prod)}
                    </div>

                    {canManageCatalog && (
                      <div role="cell" className="flex items-center justify-end gap-1 md:gap-1.5 shrink-0">
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => onEditProductAndIdRule(prod)}
                          leftIcon={<Pencil className="w-3 h-3" />}
                          className="hidden md:inline-flex !px-2 !font-medium"
                        >
                          Produk &amp; ID
                        </Button>
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => onMoveSingleProduct(prod)}
                          leftIcon={<ArrowRightLeft className="w-3 h-3" />}
                          className="hidden md:inline-flex !px-2 !font-medium"
                        >
                          Pindah
                        </Button>
                        <IconButton
                          variant="secondary"
                          size="xs"
                          onClick={() => onEditProductAndIdRule(prod)}
                          title={`Ubah Produk & ID ${prod.nama}`}
                          aria-label={`Ubah Produk & ID ${prod.nama}`}
                          className="md:hidden"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </IconButton>
                        <IconButton
                          variant="secondary"
                          size="xs"
                          onClick={() => onMoveSingleProduct(prod)}
                          title={`Pindah Kategori ${prod.nama}`}
                          aria-label={`Pindah Kategori ${prod.nama}`}
                          className="md:hidden"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                        </IconButton>
                        <IconButton
                          variant="ghost"
                          size="xs"
                          onClick={() => onDeleteSingleProduct(prod)}
                          title={`Hapus Produk ${prod.nama}`}
                          aria-label={`Hapus Produk ${prod.nama}`}
                          className="!text-rose-600 dark:!text-rose-400 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-rose-700 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-50 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-950/60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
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
      </Card>

      {/* ===================================================================== */}
      {/* KARTU 2: PENGATURAN JELAJAH KATEGORI & ANGGOTA BARANG MANUAL          */}
      {/* ===================================================================== */}
      <Card as="section" padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-600/50">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-[0.75rem] bg-slate-100 dark:bg-[var(--color-surface-elevated)] text-emerald-600 dark:text-emerald-400 shrink-0">
              <Folder className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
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
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onToggleSelectAllCategories}
                  leftIcon={allCatsSelected ? <CheckSquare className="w-4 h-4 text-emerald-500" /> : <Square className="w-4 h-4 text-slate-400" />}
                  className="!px-3"
                >
                  {allCatsSelected ? 'Batal Pilih Kategori' : `Pilih Semua (${categories.length})`}
                </Button>
              )}

              {selectedCats.length > 0 && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => onDeleteCategoriesBulk(selectedCats)}
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  className="!px-3 !font-semibold"
                >
                  Hapus Kategori Kosong ({selectedCats.length})
                </Button>
              )}

              <Button
                variant="primary"
                size="sm"
                onClick={onOpenAddCategory}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Tambah Kategori
              </Button>
            </div>
          )}
        </div>

        <CatalogDisplayToolbar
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
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Daftar Kategori ({categories.length})
            </div>

            {categories.length === 0 ? (
              <EmptyState
                size="sm"
                description="Belum ada kategori."
                className="border border-dashed border-[var(--color-border-default)] rounded-[var(--radius-inner)] py-6"
              />
            ) : (
              <div
                role="table"
                aria-label="Daftar Kategori"
                className="border border-[var(--color-border-subtle)] rounded-[var(--radius-inner)] overflow-hidden"
              >
                <div role="rowgroup">
                  <div
                    role="row"
                    className={`${catGridClass} py-2.5 bg-[var(--color-surface-inset)] border-b border-[var(--color-border-subtle)] text-xs font-semibold text-slate-600 dark:text-slate-300 select-none`}
                  >
                    <div role="columnheader" className="min-w-0">
                      Kategori
                    </div>
                    <div role="columnheader" className="text-right whitespace-nowrap">
                      Produk
                    </div>
                    {canManageCatalog && (
                      <div role="columnheader" className="text-right whitespace-nowrap">
                        Aksi
                      </div>
                    )}
                  </div>
                </div>

                <div role="rowgroup" className="divide-y divide-[var(--color-border-subtle)]">
                  {catPagination.pagedItems.map((cat) => {
                    const isCatSelected = selectedCategoryIds.includes(cat.id);
                    const isFocused = activeMemberCategory?.id === cat.id;
                    const countInCat = products.filter((p) => p.jenis_id === cat.id).length;
                    return (
                      <div
                        key={cat.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setActiveMemberCategoryId(cat.id);
                          setSelectedToAssignProdIds([]);
                        }}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveMemberCategoryId(cat.id);
                            setSelectedToAssignProdIds([]);
                          }
                        }}
                        className={`${catGridClass} py-2.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 dark:focus-visible:ring-emerald-400 ${
                          isFocused
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/40'
                            : '[@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)]'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {canManageCatalog && (
                            <div onClick={(e) => e.stopPropagation()} className="mt-0.5 shrink-0">
                              <Checkbox
                                size="sm"
                                checked={isCatSelected}
                                onChange={() => onToggleCategorySelect(cat.id)}
                                aria-label={`Pilih kategori ${cat.nama}`}
                              />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                              {cat.nama}
                            </div>
                            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                              {cat.sumber_id_bawaan}
                              {cat.prefix_id_bawaan ? ` (${cat.prefix_id_bawaan})` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="text-right font-mono tabular-nums text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {countInCat}
                        </div>

                        {canManageCatalog && (
                          <div
                            className="flex items-center justify-end gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <IconButton
                              variant="ghost"
                              size="xs"
                              onClick={() => onEditCategory(cat)}
                              title={`Ubah Kategori ${cat.nama}`}
                              aria-label={`Ubah Kategori ${cat.nama}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </IconButton>
                            <IconButton
                              variant="ghost"
                              size="xs"
                              onClick={() => onDeleteCategory(cat)}
                              title={`Hapus Kategori ${cat.nama}`}
                              aria-label={`Hapus Kategori ${cat.nama}`}
                              className="!text-rose-600 dark:!text-rose-400 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-50 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-950/60"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </IconButton>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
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
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Anggota Produk dalam Kategori
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {activeMemberCategory.nama} ({productsInsideActiveCategory.length} produk)
                    </h4>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Produk yang saat ini ada di kategori ini:
                  </div>
                  {productsInsideActiveCategory.length === 0 ? (
                    <EmptyState
                      size="sm"
                      description={`Kategori "${activeMemberCategory.nama}" belum memiliki produk. Pilih produk di bawah untuk memasukkannya.`}
                      className="border border-dashed border-[var(--color-border-default)] rounded-[var(--radius-inner)]"
                    />
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-600/40 border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem] max-h-48 overflow-y-auto">
                      {productsInsideActiveCategory.map((p) => (
                        <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate block">
                              {p.nama}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {formatProdMode(p)} · {formatProdStock(p)}
                            </span>
                          </div>
                          {canManageCatalog && (
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => onMoveSingleProduct(p)}
                              leftIcon={<ArrowRightLeft className="w-3 h-3" />}
                              className="!font-medium shrink-0"
                            >
                              Keluarkan / Pindah
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-600/50 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Masukkan Produk dari Kategori Lain ke &quot;{activeMemberCategory.nama}&quot;:
                    </span>
                    {canManageCatalog && selectedToAssignProdIds.length > 0 && (
                      <Button
                        variant="emerald"
                        size="xs"
                        loading={assigningMembers}
                        onClick={handleAssignToCategory}
                        leftIcon={<ArrowRight className="w-3.5 h-3.5" />}
                        className="!px-3 !py-1.5 !font-semibold"
                      >
                        {assigningMembers
                          ? 'Memasukkan...'
                          : `Masukkan ${selectedToAssignProdIds.length} Produk ke Kategori Ini`}
                      </Button>
                    )}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      size="sm"
                      type="text"
                      value={memberSearchQuery}
                      onChange={(e) => setMemberSearchQuery(e.target.value)}
                      placeholder="Cari produk dari kategori lain..."
                      className="pl-8 pr-3"
                    />
                  </div>

                  {productsOutsideActiveCategory.length === 0 ? (
                    <EmptyState
                      size="sm"
                      description="Tidak ada produk lain yang tersedia untuk dipindahkan."
                    />
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-600/40 border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem] max-h-56 overflow-y-auto">
                      {productsOutsideActiveCategory.map((p) => {
                        const isPicked = selectedToAssignProdIds.includes(p.id);
                        return (
                          <Checkbox
                            key={p.id}
                            size="sm"
                            checked={isPicked}
                            onChange={() => {
                              setSelectedToAssignProdIds((prev) =>
                                prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                              );
                            }}
                            label={p.nama}
                            description={`Dari: ${p.jenis_nama || '-'} · ${formatProdStock(p)}`}
                            labelClassName="font-semibold text-slate-800 dark:text-slate-100 truncate"
                            wrapperClassName={`w-full px-3 py-2 flex items-center gap-2.5 transition-colors ${
                              isPicked
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/40'
                                : 'hover:bg-slate-50 dark:hover:bg-[var(--color-surface-elevated)]/60'
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <EmptyState
                size="lg"
                description="Pilih salah satu kategori untuk mengatur daftar produknya."
              />
            )}
          </div>
        </div>
      </Card>

      {/* ===================================================================== */}
      {/* KARTU 3: PENGATURAN STORAGE BOX                                       */}
      {/* ===================================================================== */}
      <Card as="section" padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-600/50">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-[0.75rem] bg-slate-100 dark:bg-[var(--color-surface-elevated)] text-emerald-600 dark:text-emerald-400 shrink-0">
              <BoxIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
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
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onToggleSelectAllBoxes}
                  leftIcon={allBoxesSelected ? <CheckSquare className="w-4 h-4 text-emerald-500" /> : <Square className="w-4 h-4 text-slate-400" />}
                  className="!px-3"
                >
                  {allBoxesSelected ? 'Batal Pilih Box' : `Pilih Semua Box (${boxesList.length})`}
                </Button>
              )}

              {selectedBoxes.length > 0 && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => onDeleteBoxesBulk(selectedBoxes)}
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  className="!px-3 !font-semibold"
                >
                  Hapus Box Terpilih ({selectedBoxes.length})
                </Button>
              )}

              <Button
                variant="primary"
                size="sm"
                onClick={onOpenCreateBox}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Tambah Box Baru
              </Button>
            </div>
          )}
        </div>

        <CatalogDisplayToolbar
          batchSize={boxDisplay.batchSize}
          onChangeBatchSize={boxDisplay.setBatchSize}
          totalItems={boxPagination.totalItems}
          startIndex={boxPagination.startIndex}
          endIndex={boxPagination.endIndex}
          itemLabel="kelola-box"
          compact
        />

        {filteredBoxes.length === 0 ? (
          <EmptyState
            size="md"
            description={
              boxesList.length === 0
                ? 'Belum ada Storage Box terdaftar.'
                : 'Tidak ada box yang cocok dengan pencarian.'
            }
          />
        ) : (
          <div
            role="table"
            aria-label="Pengaturan Storage Box"
            className="border border-[var(--color-border-subtle)] rounded-[var(--radius-inner)] overflow-hidden"
          >
            <div role="rowgroup">
              <div
                role="row"
                className={`${MANAGE_BOX_GRID} py-2.5 bg-[var(--color-surface-inset)] border-b border-[var(--color-border-subtle)] text-xs font-semibold text-slate-600 dark:text-slate-300 select-none`}
              >
                <div role="columnheader" className="min-w-0">
                  <span className="md:hidden">Box &amp; Lokasi</span>
                  <span className="hidden md:inline">Kode Box</span>
                </div>
                <div role="columnheader" className="hidden md:block">
                  Keterangan Lokasi
                </div>
                <div role="columnheader" className="text-right whitespace-nowrap">
                  <span className="md:hidden">Item</span>
                  <span className="hidden md:inline">Item Aktif</span>
                </div>
                <div role="columnheader" className="text-right whitespace-nowrap">
                  Aksi
                </div>
              </div>
            </div>

            <div role="rowgroup" className="divide-y divide-[var(--color-border-subtle)]">
              {boxPagination.pagedItems.map((box) => {
                const isSelected = selectedBoxIds.includes(box.id);
                return (
                  <div
                    key={String(box.id)}
                    role="row"
                    className={`${MANAGE_BOX_GRID} py-2.5 transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/25'
                        : '[@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)]'
                    }`}
                  >
                    <div role="cell" className="flex items-start gap-2.5 min-w-0">
                      {canManageCatalog && (
                        <Checkbox
                          size="md"
                          checked={isSelected}
                          onChange={() => onToggleBoxSelect(box.id)}
                          aria-label={`Pilih box ${box.kode}`}
                          wrapperClassName="mt-0.5 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                          {box.kode}
                        </div>
                        <div className="md:hidden text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {box.keterangan || 'Tanpa keterangan lokasi'}
                        </div>
                      </div>
                    </div>

                    <div role="cell" className="hidden md:block text-sm text-slate-600 dark:text-slate-300 truncate">
                      {box.keterangan || 'Tanpa keterangan lokasi'}
                    </div>

                    <div role="cell" className="text-right font-mono tabular-nums text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {box.total_item ?? 0}
                      <span className="hidden md:inline font-normal text-xs text-slate-500 dark:text-slate-400"> item</span>
                    </div>

                    <div role="cell" className="flex items-center justify-end gap-1 md:gap-1.5 shrink-0">
                      <Button
                        variant="emerald-soft"
                        size="xs"
                        onClick={() => onOpenBoxContents(box.id)}
                        leftIcon={<ArrowRightLeft className="w-3 h-3" />}
                        className="border-0 !px-2.5"
                      >
                        <span className="md:hidden">Isi</span>
                        <span className="hidden md:inline">Isi Box</span>
                      </Button>
                      {canManageCatalog && (
                        <IconButton
                          variant="ghost"
                          size="sm"
                          onClick={() => onDeleteBox(box)}
                          title={`Hapus Box ${box.kode}`}
                          aria-label={`Hapus Box ${box.kode}`}
                          className="!text-rose-600 dark:!text-rose-400 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-50 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-950/60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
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
      </Card>

      {/* ===================================================================== */}
      {/* KARTU 4: ATURAN SERIAL NUMBER, IMPOR & PEMULIHAN DATA                 */}
      {/* ===================================================================== */}
      <Card as="section" padding="lg" className="space-y-4">
        <div className="flex items-start gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-600/50">
          <div className="p-2 rounded-[0.75rem] bg-slate-100 dark:bg-[var(--color-surface-elevated)] text-emerald-600 dark:text-emerald-400 shrink-0">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              04. Aturan ID, Impor Massal &amp; Pemulihan Data
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Konfigurasi standar pola Nomor Seri (SN) global, impor massal katalog produk dan stok awal via Excel/Sheets, cadangan data, dan kotak sampah.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {canImportCatalog && onOpenImportModal && (
            <Button
              variant="emerald"
              size="md"
              onClick={onOpenImportModal}
              leftIcon={<FileSpreadsheet className="w-4 h-4" />}
              className="gap-2"
            >
              Impor Excel / Google Sheets
            </Button>
          )}

          {onOpenSNPatterns && (
            <Button
              variant="secondary"
              size="md"
              onClick={onOpenSNPatterns}
              leftIcon={<Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />}
              className="gap-2"
            >
              Aturan Pola Nomor Seri (SN)
            </Button>
          )}

          {onOpenRestore && (
            <Button
              variant="emerald-soft"
              size="md"
              onClick={onOpenRestore}
              leftIcon={<RotateCcw className="w-4 h-4" />}
              className="gap-2"
            >
              Pulihkan Data Cadangan
            </Button>
          )}

          {onOpenTrash && (
            <Button
              variant="amber-soft"
              size="md"
              onClick={onOpenTrash}
              leftIcon={<Trash2 className="w-4 h-4" />}
              className="gap-2"
            >
              <span>Kotak Sampah (14 Hari)</span>
              <span className="font-mono tabular-nums text-xs font-semibold">
                · {trashCount}
              </span>
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};
