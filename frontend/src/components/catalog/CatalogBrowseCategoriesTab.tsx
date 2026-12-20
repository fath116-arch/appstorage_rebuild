/**
 * Catalog Browse Categories Tab (Jelajah Kategori & Pakai untuk Tiket)
 * FieldOps IT v1.4.0 — Sub-tab Kategori (Produk-Only Model)
 * Mendukung Mode Tabel Tunggal (3 kolom pas layar pada Mobile) & Batch Data (10, 25, 50, 100)
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Folder,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowLeft,
  Trash2,
  ArrowRightLeft,
  Sliders
} from 'lucide-react';
import { Jenis, Produk } from '../../services/catalogApi';
import { ConditionGroupTab } from '../../services/stockApi';
import { useInventory } from '../../context/InventoryContext';
import { Button, IconButton } from '../common/Button';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import {
  CatalogDisplayToolbar,
  CatalogPaginationFooter,
  paginateBatch,
  useCatalogDisplayState
} from './CatalogDisplayControls';
import { useStaggerIn } from '../../hooks/useStaggerIn';

const CATEGORY_TABLE_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_76px_96px_96px_auto] items-center gap-2.5 md:gap-4 px-3.5 sm:px-5';

const CATEGORY_PRODUCT_TABLE_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_auto] items-center gap-2.5 md:gap-4 px-3.5 sm:px-5';

interface CatalogBrowseCategoriesTabProps {
  categories: Jenis[];
  products: Produk[];
  canManageCatalog?: boolean;
  onOpenProductDetail: (prod: Produk, initialTab?: ConditionGroupTab) => void;
  onOpenStockOut?: (prod: Produk) => void;
  onDeleteCategory?: (cat: Jenis) => void;
  onMoveProduct?: (prod: Produk) => void;
  onOpenManageCategoryMembers?: (cat: Jenis) => void;
}

export const CatalogBrowseCategoriesTab: React.FC<CatalogBrowseCategoriesTabProps> = ({
  categories,
  products,
  canManageCatalog = false,
  onOpenProductDetail,
  onOpenStockOut,
  onDeleteCategory,
  onMoveProduct,
  onOpenManageCategoryMembers,
}) => {
  const { globalSearchQuery: searchQuery, setGlobalSearchQuery } = useInventory();
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const catDisplay = useCatalogDisplayState('catalog_kategori', 25);
  const prodDisplay = useCatalogDisplayState('catalog_kategori_produk', 25);

  useEffect(() => {
    catDisplay.resetPage();
    prodDisplay.resetPage();
  }, [searchQuery, selectedCategoryId, catDisplay.resetPage, prodDisplay.resetPage]);

  const categoriesWithStats = useMemo(() => {
    return categories.map((cat) => {
      const catProducts = products.filter(
        (p) => p.jenis_id === cat.id || p.kategori_id === cat.id
      );

      let totalStock = 0;
      let hasLowStock = false;
      let allOutOfStock = catProducts.length > 0;

      for (const p of catProducts) {
        const avail = Number(p.stok_tersedia ?? p.total_stok ?? 0);
        totalStock += avail;
        if (p.status_stok === 'menipis') hasLowStock = true;
        if (avail > 0) allOutOfStock = false;
      }

      return {
        ...cat,
        productCount: catProducts.length,
        totalStock,
        status: allOutOfStock ? 'habis' : hasLowStock ? 'menipis' : 'aman',
      };
    });
  }, [categories, products]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categoriesWithStats;
    return categoriesWithStats.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        (c.prefix_id_bawaan && c.prefix_id_bawaan.toLowerCase().includes(q))
    );
  }, [categoriesWithStats, searchQuery]);

  const catPagination = useMemo(
    () => paginateBatch(filteredCategories, catDisplay.page, catDisplay.batchSize),
    [filteredCategories, catDisplay.page, catDisplay.batchSize]
  );

  const activeCategory = useMemo(() => {
    if (selectedCategoryId === null) return null;
    return categoriesWithStats.find((c) => c.id === selectedCategoryId) || null;
  }, [categoriesWithStats, selectedCategoryId]);

  const activeCategoryProducts = useMemo(() => {
    if (!selectedCategoryId) return [];
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCategory = p.jenis_id === selectedCategoryId || p.kategori_id === selectedCategoryId;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        (p.prefix_id && p.prefix_id.toLowerCase().includes(q))
      );
    });
  }, [products, selectedCategoryId, searchQuery]);

  const prodPagination = useMemo(
    () => paginateBatch(activeCategoryProducts, prodDisplay.page, prodDisplay.batchSize),
    [activeCategoryProducts, prodDisplay.page, prodDisplay.batchSize]
  );

  const renderStatusText = (status: string) => {
    if (status === 'habis') {
      return (
        <span className="text-xs font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5" /> Habis
        </span>
      );
    }
    if (status === 'menipis') {
      return (
        <span className="text-xs font-medium text-amber-600 dark:text-amber-400 inline-flex items-center gap-1 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5" /> Menipis
        </span>
      );
    }
    return (
      <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" /> Aman
      </span>
    );
  };

  const renderStockCompact = (prod: Produk) => {
    if (prod.mode_stok === 'roll_meter' && prod.cable_summary) {
      const activeRolls = prod.cable_summary.roll_utuh + prod.cable_summary.roll_terbuka;
      return (
        <div className="font-mono tabular-nums text-right">
          <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {activeRolls} <span className="font-normal text-xs text-slate-500 dark:text-slate-400">Roll</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {prod.cable_summary.total_meter.toLocaleString('id-ID')} m
          </div>
        </div>
      );
    }
    const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
    return (
      <div className="font-mono tabular-nums text-right text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        {avail}{' '}
        <span className="font-normal text-xs text-slate-500 dark:text-slate-400">
          {prod.tipe_stok || 'unit'}
        </span>
      </div>
    );
  };

  useStaggerIn(rootRef, '[data-anim-item]', [
    selectedCategoryId,
    catPagination.currentPage,
    prodPagination.currentPage,
    filteredCategories.length,
    activeCategoryProducts.length,
  ]);

  return (
    <div ref={rootRef} className="space-y-4">
      {(selectedCategoryId !== null || searchQuery.trim() !== '') && (
        <Card padding="sm" className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-slate-600 dark:text-slate-300">
            {searchQuery.trim() !== '' ? (
              <span>
                Menampilkan kategori &amp; produk cocok dengan &ldquo;<strong className="text-slate-900 dark:text-white">{searchQuery}</strong>&rdquo;
              </span>
            ) : (
              <span>Menelusuri isi kategori terpilih</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {searchQuery.trim() !== '' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setGlobalSearchQuery('')}
                className="!px-2.5 !font-medium"
              >
                Reset Pencarian
              </Button>
            )}
            {selectedCategoryId !== null && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedCategoryId(null)}
                leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                className="!font-medium shrink-0"
              >
                Kembali ke Semua Kategori
              </Button>
            )}
          </div>
        </Card>
      )}

      {selectedCategoryId === null ? (
        <div className="space-y-3">
          <CatalogDisplayToolbar
            batchSize={catDisplay.batchSize}
            onChangeBatchSize={catDisplay.setBatchSize}
            totalItems={catPagination.totalItems}
            startIndex={catPagination.startIndex}
            endIndex={catPagination.endIndex}
            itemLabel="kategori"
          />

          {filteredCategories.length === 0 ? (
            <EmptyState
              size="lg"
              className="glass"
              icon={<Folder className="w-8 h-8 opacity-40" />}
              description={<span className="text-sm">Kategori tidak ditemukan. Coba kata kunci lain.</span>}
            />
          ) : (
            <Card padding="none" className="overflow-hidden">
              <div role="table" aria-label="Daftar Kategori">
                <div role="rowgroup">
                  <div
                    role="row"
                    className={`${CATEGORY_TABLE_GRID} py-3 bg-[var(--color-surface-inset)] border-b border-[var(--color-border-subtle)] text-xs font-semibold text-slate-600 dark:text-slate-300 rounded-t-[calc(var(--radius-card)-1px)] select-none`}
                  >
                    <div role="columnheader" className="min-w-0">
                      <span className="md:hidden">Kategori</span>
                      <span className="hidden md:inline">Nama Kategori</span>
                    </div>
                    <div role="columnheader" className="hidden md:block whitespace-nowrap">
                      Prefix ID
                    </div>
                    <div role="columnheader" className="text-right whitespace-nowrap">
                      <span className="md:hidden">Produk / Stok</span>
                      <span className="hidden md:inline">Produk</span>
                    </div>
                    <div role="columnheader" className="hidden md:block text-right whitespace-nowrap">
                      Total Stok
                    </div>
                    <div role="columnheader" className="hidden md:block whitespace-nowrap">
                      Status
                    </div>
                    <div role="columnheader" className="text-right whitespace-nowrap">
                      <span className="md:hidden">Status / Aksi</span>
                      <span className="hidden md:inline">Aksi</span>
                    </div>
                  </div>
                </div>

                <div role="rowgroup" className="divide-y divide-[var(--color-border-subtle)]">
                  {catPagination.pagedItems.map((cat, idx) => {
                    const isLast = idx === catPagination.pagedItems.length - 1;
                    return (
                      <div
                        key={cat.id}
                        data-anim-item
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedCategoryId(cat.id)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedCategoryId(cat.id);
                          }
                        }}
                        className={`${CATEGORY_TABLE_GRID} py-3 cursor-pointer transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 dark:focus-visible:ring-emerald-400 ${
                          isLast ? 'rounded-b-[calc(var(--radius-card)-1px)]' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                            {cat.nama}
                          </div>
                          <div className="md:hidden text-xs font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            Prefix: {cat.prefix_id_bawaan || '-'}
                          </div>
                        </div>

                        <div className="hidden md:block font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                          {cat.prefix_id_bawaan || '-'}
                        </div>

                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="hidden md:block text-sm text-slate-800 dark:text-slate-200">
                            {cat.productCount}
                          </div>
                          <div className="md:hidden text-xs leading-snug">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {cat.productCount} produk
                            </div>
                            <div className="font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {cat.totalStock} stok
                            </div>
                          </div>
                        </div>

                        <div className="hidden md:block text-right font-mono tabular-nums text-sm font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {cat.totalStock}
                        </div>

                        <div className="hidden md:block">
                          {renderStatusText(cat.status)}
                        </div>

                        <div
                          className="flex flex-col md:flex-row items-end md:items-center justify-end gap-1 md:gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="md:hidden">{renderStatusText(cat.status)}</div>
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => setSelectedCategoryId(cat.id)}
                              className="hidden md:inline-flex !font-medium"
                            >
                              Buka
                            </Button>
                            {canManageCatalog && onDeleteCategory && (
                              <IconButton
                                variant="ghost"
                                size="sm"
                                onClick={() => onDeleteCategory(cat)}
                                title={`Hapus Kategori ${cat.nama}`}
                                aria-label={`Hapus Kategori ${cat.nama}`}
                                className="!text-rose-600 dark:!text-rose-400 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-50 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-950/60"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </IconButton>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedCategoryId(cat.id)}
                              aria-label={`Buka kategori ${cat.nama}`}
                              className="md:hidden p-1.5 rounded-full text-slate-500 dark:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:focus-visible:ring-emerald-400"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          )}

          <CatalogPaginationFooter
            currentPage={catPagination.currentPage}
            totalPages={catPagination.totalPages}
            totalItems={catPagination.totalItems}
            startIndex={catPagination.startIndex}
            endIndex={catPagination.endIndex}
            onPageChange={catDisplay.setPage}
            itemLabel="kategori"
          />
        </div>
      ) : (
        <div className="space-y-4">
          <Card padding="md" className="sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span>Kategori</span>
                <span aria-hidden="true">/</span>
                <span className="text-slate-900 dark:text-white font-semibold">{activeCategory?.nama}</span>
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Folder className="w-4 h-4 text-emerald-500" />
                <span>{activeCategory?.nama}</span>
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  ({activeCategoryProducts.length} Produk)
                </span>
              </h3>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="text-right">
                <span className="text-xs text-slate-500 dark:text-slate-400 block">Total Stok Tersedia:</span>
                <span className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                  {activeCategory?.totalStock} unit/roll
                </span>
              </div>

              {canManageCatalog && activeCategory && onOpenManageCategoryMembers && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenManageCategoryMembers(activeCategory)}
                  leftIcon={<Sliders className="w-3.5 h-3.5" />}
                  className="!px-3"
                >
                  Atur Produk Kategori
                </Button>
              )}

              {canManageCatalog && activeCategory && onDeleteCategory && (
                <Button
                  variant="danger-soft"
                  size="sm"
                  onClick={() => onDeleteCategory(activeCategory)}
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  className="!px-3"
                >
                  Hapus Kategori
                </Button>
              )}
            </div>
          </Card>

          <CatalogDisplayToolbar
            batchSize={prodDisplay.batchSize}
            onChangeBatchSize={prodDisplay.setBatchSize}
            totalItems={prodPagination.totalItems}
            startIndex={prodPagination.startIndex}
            endIndex={prodPagination.endIndex}
            itemLabel="produk kategori"
          />

          {activeCategoryProducts.length === 0 ? (
            <EmptyState
              size="md"
              className="glass"
              title="Belum ada produk di kategori ini."
              description={<>Pindahkan produk ke kategori ini atau tambahkan produk baru melalui tab Manage &amp; Settings.</>}
            />
          ) : (
            <Card padding="none" className="overflow-hidden">
              <div role="table" aria-label={`Produk dalam kategori ${activeCategory?.nama ?? ''}`}>
                <div role="rowgroup">
                  <div
                    role="row"
                    className={`${CATEGORY_PRODUCT_TABLE_GRID} py-3 bg-[var(--color-surface-inset)] border-b border-[var(--color-border-subtle)] text-xs font-semibold text-slate-600 dark:text-slate-300 rounded-t-[calc(var(--radius-card)-1px)] select-none`}
                  >
                    <div role="columnheader" className="min-w-0">
                      Produk
                    </div>
                    <div role="columnheader" className="hidden md:block whitespace-nowrap">
                      Mode &amp; Kondisi
                    </div>
                    <div role="columnheader" className="text-right whitespace-nowrap">
                      <span className="md:hidden">Stok</span>
                      <span className="hidden md:inline">Stok Tersedia</span>
                    </div>
                    <div role="columnheader" className="text-right whitespace-nowrap">
                      Aksi
                    </div>
                  </div>
                </div>

                <div role="rowgroup" className="divide-y divide-[var(--color-border-subtle)]">
                  {prodPagination.pagedItems.map((prod) => {
                    const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
                    const isOut = avail <= 0;
                    const isLow = prod.status_stok === 'menipis';
                    return (
                      <div
                        key={prod.id}
                        data-anim-item
                        role="row"
                        className={`${CATEGORY_PRODUCT_TABLE_GRID} py-3 transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)]`}
                      >
                        <div role="cell" className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                              {prod.nama}
                            </span>
                            {isOut ? (
                              <span className="text-xs font-medium text-rose-600 dark:text-rose-400">· Habis</span>
                            ) : isLow ? (
                              <span className="text-xs font-medium text-amber-600 dark:text-amber-400">· Menipis</span>
                            ) : null}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {prod.kategori_barang || 'Barang Habis Pakai'}
                            {prod.prefix_id ? ` · Prefix ${prod.prefix_id}` : ''}
                          </div>
                          <div className="md:hidden text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            N {prod.stok_baru_normal ?? avail} · R {prod.stok_rusak ?? 0}
                          </div>
                        </div>

                        <div role="cell" className="hidden md:block font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                          Total {prod.stok_total ?? avail} · Normal {prod.stok_baru_normal ?? avail} · Rusak {prod.stok_rusak ?? 0}
                        </div>

                        <div role="cell" className="shrink-0">
                          {renderStockCompact(prod)}
                        </div>

                        <div role="cell" className="flex flex-col sm:flex-row items-end sm:items-center justify-end gap-1 sm:gap-1.5 shrink-0">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => onOpenProductDetail(prod, 'all')}
                              className="!font-medium !px-2.5"
                            >
                              Rincian
                            </Button>
                            {canManageCatalog && onMoveProduct && (
                              <IconButton
                                variant="secondary"
                                size="xs"
                                onClick={() => onMoveProduct(prod)}
                                title="Pindah Kategori"
                                aria-label={`Pindah kategori ${prod.nama}`}
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </IconButton>
                            )}
                          </div>
                          {onOpenStockOut && (
                            <Button
                              variant="emerald"
                              size="xs"
                              disabled={isOut}
                              onClick={() => onOpenStockOut(prod)}
                              className="!px-2.5"
                            >
                              Pakai
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          )}

          <CatalogPaginationFooter
            currentPage={prodPagination.currentPage}
            totalPages={prodPagination.totalPages}
            totalItems={prodPagination.totalItems}
            startIndex={prodPagination.startIndex}
            endIndex={prodPagination.endIndex}
            onPageChange={prodDisplay.setPage}
            itemLabel="produk kategori"
          />
        </div>
      )}
    </div>
  );
};
