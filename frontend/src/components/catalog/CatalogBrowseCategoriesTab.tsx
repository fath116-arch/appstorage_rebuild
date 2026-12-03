/**
 * Catalog Browse Categories Tab (Jelajah Kategori & Pakai untuk Tiket)
 * FieldOps IT v1.4.0 — Sub-tab Kategori (Produk-Only Model)
 * Mendukung Mode Data Display (Kartu, Tabel Padat, Daftar Ringkas) & Batch Data (10, 25, 50, 100)
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Folder,
  ChevronRight,
  Ticket,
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
import {
  CatalogDisplayToolbar,
  CatalogPaginationFooter,
  paginateBatch,
  useCatalogDisplayState
} from './CatalogDisplayControls';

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

  const catDisplay = useCatalogDisplayState('catalog_kategori', 'card', 25);
  const prodDisplay = useCatalogDisplayState('catalog_kategori_produk', 'card', 25);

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
        <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5" /> Habis
        </span>
      );
    }
    if (status === 'menipis') {
      return (
        <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 inline-flex items-center gap-1 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5" /> Menipis
        </span>
      );
    }
    return (
      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" /> Aman
      </span>
    );
  };

  const renderStockSummary = (prod: Produk) => {
    if (prod.mode_stok === 'roll_meter' && prod.cable_summary) {
      const activeRolls = prod.cable_summary.roll_utuh + prod.cable_summary.roll_terbuka;
      return (
        <span className="font-mono tabular-nums">
          <strong className="text-slate-900 dark:text-slate-100">{activeRolls} Roll</strong>
          <span className="text-slate-500 dark:text-slate-400">
            {' '}({prod.cable_summary.total_meter.toLocaleString('id-ID')} m · {prod.roll_length_default || 1000}m/roll)
          </span>
        </span>
      );
    }
    const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
    return (
      <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
        {avail} {prod.tipe_stok || 'unit'}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {(selectedCategoryId !== null || searchQuery.trim() !== '') && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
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
              <button
                type="button"
                onClick={() => setGlobalSearchQuery('')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
              >
                Reset Pencarian
              </button>
            )}
            {selectedCategoryId !== null && (
              <button
                type="button"
                onClick={() => setSelectedCategoryId(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Semua Kategori</span>
              </button>
            )}
          </div>
        </div>
      )}

      {selectedCategoryId === null ? (
        <div className="space-y-3">
          <CatalogDisplayToolbar
            displayMode={catDisplay.displayMode}
            onChangeDisplayMode={catDisplay.setDisplayMode}
            batchSize={catDisplay.batchSize}
            onChangeBatchSize={catDisplay.setBatchSize}
            totalItems={catPagination.totalItems}
            startIndex={catPagination.startIndex}
            endIndex={catPagination.endIndex}
            itemLabel="kategori"
          />

          {filteredCategories.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500">
              <Folder className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">Tidak ada kategori yang cocok dengan pencarian.</p>
            </div>
          ) : catDisplay.displayMode === 'table' ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3.5">Nama Kategori</th>
                      <th className="py-2.5 px-3.5">Prefix ID</th>
                      <th className="py-2.5 px-3.5 text-right">Produk</th>
                      <th className="py-2.5 px-3.5 text-right">Total Stok</th>
                      <th className="py-2.5 px-3.5">Status</th>
                      <th className="py-2.5 px-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {catPagination.pagedItems.map((cat) => (
                      <tr
                        key={cat.id}
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3.5 font-bold text-slate-900 dark:text-white">
                          {cat.nama}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-slate-500 dark:text-slate-400">
                          {cat.prefix_id_bawaan || '-'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {cat.productCount}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {cat.totalStock}
                        </td>
                        <td className="py-2.5 px-3.5">{renderStatusText(cat.status)}</td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedCategoryId(cat.id)}
                              className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md"
                            >
                              Buka
                            </button>
                            {canManageCatalog && onDeleteCategory && (
                              <button
                                type="button"
                                onClick={() => onDeleteCategory(cat)}
                                className="p-1.5 text-rose-500 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-md"
                                title={`Hapus Kategori ${cat.nama}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : catDisplay.displayMode === 'list' ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {catPagination.pagedItems.map((cat) => (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCategoryId(cat.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCategoryId(cat.id);
                    }
                  }}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{cat.nama}</span>
                      {renderStatusText(cat.status)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap font-mono tabular-nums mt-0.5">
                      <span>Prefix: {cat.prefix_id_bawaan || '-'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{cat.productCount} produk</span>
                      <span aria-hidden="true">·</span>
                      <span>Stok {cat.totalStock}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {canManageCatalog && onDeleteCategory && (
                      <button
                        type="button"
                        onClick={() => onDeleteCategory(cat)}
                        className="p-1.5 text-rose-500 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-md"
                        title={`Hapus Kategori ${cat.nama}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md flex items-center gap-1"
                    >
                      <span>Jelajah</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {catPagination.pagedItems.map((cat) => (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCategoryId(cat.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCategoryId(cat.id);
                    }
                  }}
                  className="p-4 rounded-xl text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 transition-all flex flex-col justify-between group cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0 group-hover:bg-slate-200 dark:group-hover:bg-slate-700 transition-colors">
                        <Folder className="w-4 h-4 text-emerald-500" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                          {cat.nama}
                        </h4>
                        <span className="text-[11px] text-slate-500 font-mono">
                          Prefix: {cat.prefix_id_bawaan || '-'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {canManageCatalog && onDeleteCategory && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCategory(cat);
                          }}
                          className="p-1.5 text-rose-500 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-md transition-colors"
                          title={`Hapus Kategori ${cat.nama}`}
                          aria-label={`Hapus Kategori ${cat.nama}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {cat.productCount}
                      </span>
                      <span>produk</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {cat.totalStock}
                      </span>
                      <span>stok</span>
                    </div>

                    <div>{renderStatusText(cat.status)}</div>
                  </div>
                </div>
              ))}
            </div>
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                <span>Kategori</span>
                <span aria-hidden="true">/</span>
                <span className="text-slate-900 dark:text-white font-semibold">{activeCategory?.nama}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Folder className="w-4 h-4 text-emerald-500" />
                <span>{activeCategory?.nama}</span>
                <span className="text-xs font-normal text-slate-500 font-mono tabular-nums">
                  ({activeCategoryProducts.length} Produk)
                </span>
              </h3>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="text-right">
                <span className="text-xs text-slate-500 block">Total Stok Tersedia:</span>
                <span className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {activeCategory?.totalStock} unit/roll
                </span>
              </div>

              {canManageCatalog && activeCategory && onOpenManageCategoryMembers && (
                <button
                  type="button"
                  onClick={() => onOpenManageCategoryMembers(activeCategory)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Atur Produk Kategori</span>
                </button>
              )}

              {canManageCatalog && activeCategory && onDeleteCategory && (
                <button
                  type="button"
                  onClick={() => onDeleteCategory(activeCategory)}
                  className="px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 border border-rose-200 dark:border-rose-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Kategori</span>
                </button>
              )}
            </div>
          </div>

          <CatalogDisplayToolbar
            displayMode={prodDisplay.displayMode}
            onChangeDisplayMode={prodDisplay.setDisplayMode}
            batchSize={prodDisplay.batchSize}
            onChangeBatchSize={prodDisplay.setBatchSize}
            totalItems={prodPagination.totalItems}
            startIndex={prodPagination.startIndex}
            endIndex={prodPagination.endIndex}
            itemLabel="produk kategori"
          />

          {activeCategoryProducts.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
              Tidak ada produk di kategori ini.
            </div>
          ) : prodDisplay.displayMode === 'table' ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3.5">Produk</th>
                      <th className="py-2.5 px-3.5">Mode &amp; Kondisi</th>
                      <th className="py-2.5 px-3.5 text-right">Stok Tersedia</th>
                      <th className="py-2.5 px-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {prodPagination.pagedItems.map((prod) => {
                      const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
                      const isOut = avail <= 0;
                      return (
                        <tr key={prod.id} className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3.5">
                            <div className="font-bold text-slate-900 dark:text-white">{prod.nama}</div>
                            <div className="text-[11px] text-slate-500">
                              {prod.kategori_barang || 'Barang Habis Pakai'}
                              {prod.prefix_id ? ` · Prefix ${prod.prefix_id}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                            <div>
                              Total {prod.stok_total ?? avail} · Normal {prod.stok_baru_normal ?? avail} · Rusak {prod.stok_rusak ?? 0}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            {renderStockSummary(prod)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenProductDetail(prod, 'all')}
                                className="px-2.5 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 rounded text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                              >
                                Rincian
                              </button>
                              {onOpenStockOut && (
                                <button
                                  type="button"
                                  disabled={isOut}
                                  onClick={() => onOpenStockOut(prod)}
                                  className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded disabled:opacity-40"
                                >
                                  Pakai
                                </button>
                              )}
                              {canManageCatalog && onMoveProduct && (
                                <button
                                  type="button"
                                  onClick={() => onMoveProduct(prod)}
                                  className="p-1 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                                  title="Pindah Kategori"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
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
          ) : prodDisplay.displayMode === 'list' ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {prodPagination.pagedItems.map((prod) => {
                const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
                const isOut = avail <= 0;
                return (
                  <div key={prod.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{prod.nama}</span>
                        <span className="text-slate-500">· {prod.kategori_barang || 'Barang Habis Pakai'}</span>
                        <span>· {renderStockSummary(prod)}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Total: {prod.stok_total ?? avail} · Baru/Normal: {prod.stok_baru_normal ?? avail} · Rusak: {prod.stok_rusak ?? 0}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenProductDetail(prod, 'all')}
                        className="px-2.5 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 rounded text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        Rincian
                      </button>
                      {onOpenStockOut && (
                        <button
                          type="button"
                          disabled={isOut}
                          onClick={() => onOpenStockOut(prod)}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded disabled:opacity-40"
                        >
                          Pakai
                        </button>
                      )}
                      {canManageCatalog && onMoveProduct && (
                        <button
                          type="button"
                          onClick={() => onMoveProduct(prod)}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded flex items-center gap-1"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          <span>Pindah</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {prodPagination.pagedItems.map((prod) => {
                const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
                const isOut = avail <= 0;
                const isLow = prod.status_stok === 'menipis';

                return (
                  <div
                    key={prod.id}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{prod.nama}</h4>
                          {isOut ? (
                            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">· Habis</span>
                          ) : isLow ? (
                            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">· Menipis</span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {prod.kategori_barang || 'Barang Habis Pakai'} · {prod.sumber_id}
                          {prod.prefix_id ? ` · ${prod.prefix_id}` : ''}
                        </div>
                      </div>
                      <div className="text-right text-xs shrink-0">
                        {renderStockSummary(prod)}
                      </div>
                    </div>

                    {/* 3 Quick Condition Buttons */}
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenProductDetail(prod, 'all')}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-400 dark:hover:border-slate-600 text-left transition-colors"
                      >
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Total</div>
                        <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                          {prod.stok_total ?? avail}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenProductDetail(prod, 'normal')}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-emerald-500 text-left transition-colors"
                      >
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Baru / Normal</div>
                        <div className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {prod.stok_baru_normal ?? avail}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenProductDetail(prod, 'rusak')}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-rose-500 text-left transition-colors"
                      >
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Rusak</div>
                        <div className="font-mono tabular-nums font-bold text-rose-700 dark:text-rose-400">
                          {prod.stok_rusak ?? 0}
                        </div>
                      </button>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {prod.sebaran_box && prod.sebaran_box.length > 0
                          ? `Box: ${prod.sebaran_box.map((b) => `${b.box_kode} (${b.jumlah})`).join(', ')}`
                          : 'Belum ditempatkan di box'}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {canManageCatalog && onMoveProduct && (
                          <button
                            type="button"
                            onClick={() => onMoveProduct(prod)}
                            className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md"
                            title="Pindah Kategori"
                          >
                            Pindah
                          </button>
                        )}
                        {onOpenStockOut && (
                          <button
                            type="button"
                            onClick={() => onOpenStockOut(prod)}
                            disabled={isOut}
                            className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors flex items-center gap-1 ${
                              isOut
                                ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            }`}
                          >
                            <Ticket className="w-3 h-3" />
                            <span>Pakai</span>
                          </button>
                        )}
                      </div>
                    </div>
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
            itemLabel="produk kategori"
          />
        </div>
      )}
    </div>
  );
};
