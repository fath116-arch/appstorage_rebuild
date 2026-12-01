import React from 'react';
import {
  Plus,
  Tag,
  ChevronDown,
  ChevronUp,
  Lock,
  Unlock,
  RefreshCw,
  Box as BoxIcon,
  ArrowRightLeft,
  Trash2,
  Pencil
} from 'lucide-react';
import { Produk, Tipe } from '../../services/catalogApi';
import { CatalogDisplayMode } from './CatalogDisplayControls';

interface CatalogProductViewsProps {
  loading: boolean;
  filteredCount: number;
  pagedProducts: Produk[];
  displayMode: CatalogDisplayMode;
  expandedProductIds: { [id: number]: boolean };
  canManageCatalog: boolean;
  onToggleExpand: (productId: number) => void;
  onOpenAddType: (prod: Produk) => void;
  onOpenMoveProduct: (prod: Produk) => void;
  onRequestDeleteProduct: (prod: Produk) => void;
  onOpenTypeItems: (tipe: Tipe) => void;
  onEditTypeAndIdRule: (tipe: Tipe) => void;
  onOpenMoveType: (tipe: Tipe, sourceProd: Produk) => void;
  onRequestDeleteType: (tipe: Tipe, prod: Produk) => void;
}

export const CatalogProductViews: React.FC<CatalogProductViewsProps> = ({
  loading,
  filteredCount,
  pagedProducts,
  displayMode,
  expandedProductIds,
  canManageCatalog,
  onToggleExpand,
  onOpenAddType,
  onOpenMoveProduct,
  onRequestDeleteProduct,
  onOpenTypeItems,
  onEditTypeAndIdRule,
  onOpenMoveType,
  onRequestDeleteType,
}) => {
  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center text-slate-500">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
        <span>Memuat katalog bertingkat...</span>
      </div>
    );
  }

  if (filteredCount === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center">
        <Tag className="w-10 h-10 text-slate-400 mx-auto mb-3" />
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Tidak ada produk ditemukan</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Sesuaikan kata kunci pencarian atau buat produk baru untuk memulai katalog.
        </p>
      </div>
    );
  }

  if (displayMode === 'table') {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
              <tr>
                <th className="py-2.5 px-3.5">Produk</th>
                <th className="py-2.5 px-3.5">Kategori</th>
                <th className="py-2.5 px-3.5">Jenis &amp; Perputaran</th>
                <th className="py-2.5 px-3.5 text-right">Varian</th>
                <th className="py-2.5 px-3.5 text-right">Stok Tersedia</th>
                <th className="py-2.5 px-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pagedProducts.map((prod) => {
                const isExpanded = !!expandedProductIds[prod.id];
                const varianCount = prod.total_tipe ?? prod.tipes?.length ?? 0;
                return (
                  <React.Fragment key={prod.id}>
                    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3.5">
                        <div className="font-bold text-slate-900 dark:text-white">{prod.nama}</div>
                        {prod.catatan && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                            {prod.catatan}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {prod.jenis_nama || '-'}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        <span>{prod.kategori === 'fast_moving' ? 'Fast Moving' : 'Recycle'}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{prod.kategori_barang || 'Barang Habis Pakai'}</span>
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {varianCount}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {prod.total_stok ?? 0} {prod.tipe_stok || 'unit'}
                        </span>
                        {Number(prod.total_dipesan || 0) > 0 && (
                          <span className="block text-[10px] text-amber-600 dark:text-amber-400">
                            Dipesan: {prod.total_dipesan}
                          </span>
                        )}
                        {Number(prod.stok_rusak || 0) > 0 && (
                          <span className="block text-[10px] text-rose-600 dark:text-rose-400">
                            Rusak: {prod.stok_rusak}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleExpand(prod.id)}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md flex items-center gap-1 whitespace-nowrap"
                          >
                            <span>{isExpanded ? 'Tutup' : 'Varian'}</span>
                            {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                          </button>
                          {canManageCatalog && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenAddType(prod)}
                                className="px-2 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-md whitespace-nowrap"
                              >
                                + Tipe
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenMoveProduct(prod)}
                                className="p-1.5 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md"
                                title={`Pindah produk ${prod.nama}`}
                                aria-label={`Pindah produk ${prod.nama}`}
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestDeleteProduct(prod)}
                                className="p-1.5 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-md"
                                title={`Hapus Produk ${prod.nama}`}
                                aria-label={`Hapus Produk ${prod.nama}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/70 dark:bg-slate-950/60">
                        <td colSpan={6} className="p-3.5">
                          {!prod.tipes || prod.tipes.length === 0 ? (
                            <div className="text-center py-3 text-slate-500">
                              Belum ada varian tipe untuk produk ini.
                            </div>
                          ) : (
                            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
                              <table className="w-full text-left text-[11px]">
                                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                                  <tr>
                                    <th className="py-2 px-3">Varian Tipe</th>
                                    <th className="py-2 px-3">Sumber / Mode ID</th>
                                    <th className="py-2 px-3">Prefix / Pola</th>
                                    <th className="py-2 px-3 text-right">Stok</th>
                                    <th className="py-2 px-3 text-right">Aksi</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {prod.tipes.map((t) => (
                                    <tr key={t.id}>
                                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                                        <span className="inline-flex items-center gap-1.5">
                                          {t.id_dikunci ? (
                                            <Lock className="w-3 h-3 text-amber-500" />
                                          ) : (
                                            <Unlock className="w-3 h-3 text-slate-400" />
                                          )}
                                          <span>{t.nama_tipe}</span>
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">
                                        {t.mode_stok === 'per_id' ? 'Ber-ID' : 'Bulk'} · {t.sumber_id}
                                      </td>
                                      <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">
                                        {t.prefix_id || `TIPE-${t.id}`}
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                                        <button
                                          type="button"
                                          onClick={() => onOpenTypeItems(t)}
                                          className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                                        >
                                          {t.stok_tersedia ?? t.stok_total ?? 0} {prod.tipe_stok || 'unit'}
                                        </button>
                                      </td>
                                      <td className="py-2 px-3 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => onOpenTypeItems(t)}
                                            className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200"
                                          >
                                            Rincian
                                          </button>
                                          {canManageCatalog && (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => onEditTypeAndIdRule(t)}
                                                className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200"
                                              >
                                                ID &amp; Nama
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => onOpenMoveType(t, prod)}
                                                className="p-1 text-slate-500 hover:text-emerald-600"
                                                title={`Pindah tipe ${t.nama_tipe}`}
                                              >
                                                <ArrowRightLeft className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => onRequestDeleteType(t, prod)}
                                                className="p-1 text-rose-500 hover:text-rose-700"
                                                title={`Hapus tipe ${t.nama_tipe}`}
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (displayMode === 'list') {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {pagedProducts.map((prod) => {
          const isExpanded = !!expandedProductIds[prod.id];
          const varianCount = prod.total_tipe ?? prod.tipes?.length ?? 0;
          return (
            <div key={prod.id} className="p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{prod.nama}</span>
                    <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {prod.total_stok ?? 0} {prod.tipe_stok || 'unit'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">{prod.jenis_nama}</span>
                    <span aria-hidden="true">·</span>
                    <span>{prod.kategori === 'fast_moving' ? 'Fast Moving' : 'Recycle'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{prod.kategori_barang || 'Barang Habis Pakai'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{varianCount} varian</span>
                    {Number(prod.total_dipesan || 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {prod.total_dipesan} dipesan
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onToggleExpand(prod.id)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>{isExpanded ? 'Tutup Varian' : 'Lihat Varian'}</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  {canManageCatalog && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenAddType(prod)}
                        className="px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg whitespace-nowrap"
                      >
                        + Tipe
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMoveProduct(prod)}
                        className="p-1.5 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                        title={`Pindah produk ${prod.nama}`}
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteProduct(prod)}
                        className="p-1.5 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-lg"
                        title={`Hapus Produk ${prod.nama}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="pl-4 border-l border-slate-200 dark:border-slate-700 space-y-1.5">
                  {!prod.tipes || prod.tipes.length === 0 ? (
                    <div className="text-xs text-slate-500 py-1">Belum ada varian tipe.</div>
                  ) : (
                    prod.tipes.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {t.id_dikunci ? (
                            <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                          ) : (
                            <Unlock className="w-3 h-3 text-slate-400 shrink-0" />
                          )}
                          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {t.nama_tipe}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {t.prefix_id || `TIPE-${t.id}`} · {t.sumber_id}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenTypeItems(t)}
                            className="px-2 py-0.5 text-[11px] font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 rounded hover:underline"
                          >
                            {t.stok_tersedia ?? t.stok_total ?? 0} {prod.tipe_stok || 'unit'}
                          </button>
                          {canManageCatalog && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditTypeAndIdRule(t)}
                                className="px-2 py-0.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200"
                              >
                                Tipe &amp; ID
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenMoveType(t, prod)}
                                className="p-1 text-slate-500 hover:text-emerald-600"
                                title={`Pindah tipe ${t.nama_tipe}`}
                              >
                                <ArrowRightLeft className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestDeleteType(t, prod)}
                                className="p-1 text-rose-500 hover:text-rose-700"
                                title={`Hapus tipe ${t.nama_tipe}`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {pagedProducts.map(prod => {
        const isExpanded = !!expandedProductIds[prod.id];
        return (
          <div
            key={prod.id}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden transition-colors"
          >
            <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                  <Tag className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 dark:text-white text-base">
                      {prod.nama}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 font-mono tabular-nums">
                      Tersedia: {prod.total_stok ?? 0} {prod.tipe_stok || 'Unit'}
                    </span>
                    {Number(prod.total_dipesan || 0) > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-mono tabular-nums" title="Stok sedang dipesan (reserved) untuk request yang disetujui">
                        Dipesan: {prod.total_dipesan}
                      </span>
                    )}
                    {prod.stok_rusak !== undefined && prod.stok_rusak > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800 font-mono tabular-nums" title="Item rusak tidak dihitung dalam stok tersedia">
                        Rusak: {prod.stok_rusak}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-500 dark:text-slate-400 mt-1">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{prod.jenis_nama}</span>
                    <span aria-hidden="true">·</span>
                    <span>{prod.kategori === 'fast_moving' ? 'Fast Moving' : 'Recycle'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{prod.kategori_barang || 'Barang Habis Pakai'}</span>
                  </div>
                  {prod.catatan && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {prod.catatan}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 self-end md:self-center flex-wrap">
                <button
                  type="button"
                  onClick={() => onToggleExpand(prod.id)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1.5"
                >
                  <span>{prod.total_tipe ?? prod.tipes?.length ?? 0} Varian Tipe</span>
                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {canManageCatalog && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenAddType(prod)}
                      className="px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg transition-colors flex items-center gap-1 shadow-xs whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Tipe</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenMoveProduct(prod)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
                      title={`Pindah produk ${prod.nama} ke kategori lain`}
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>Pindah Kategori</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeleteProduct(prod)}
                      className="p-1.5 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-lg transition-colors shrink-0"
                      title={`Hapus Produk ${prod.nama}`}
                      aria-label={`Hapus Produk ${prod.nama}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {isExpanded && (
              <div className="bg-slate-50/70 dark:bg-slate-950/50 p-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Daftar Varian Tipe Produk: {prod.nama}
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Klik angka stok untuk melihat daftar ID item fisik & sebaran box
                  </span>
                </div>

                {!prod.tipes || prod.tipes.length === 0 ? (
                  <div className="text-center py-6 bg-white dark:bg-slate-900 rounded-lg border border-dashed border-slate-300 dark:border-slate-800 text-xs text-slate-500">
                    <span>Belum ada tipe varian untuk produk ini.</span>
                    {canManageCatalog && (
                      <button
                        onClick={() => onOpenAddType(prod)}
                        className="block mx-auto mt-2 text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
                      >
                        + Tambah Tipe Pertama Sekarang
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {prod.tipes.map(t => (
                      <div
                        key={t.id}
                        className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 dark:text-white text-sm">
                                {t.nama_tipe}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  t.id_dikunci
                                    ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}
                                title={t.id_dikunci ? 'Aturan ID dikunci karena sudah pernah ada stok fisik masuk' : 'Aturan ID masih terbuka'}
                              >
                                {t.id_dikunci ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                                {t.id_dikunci ? 'Terkunci' : 'Terbuka'}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono block mt-0.5">
                              Mode: {t.mode_stok === 'per_id' ? 'Item Ber-ID' : 'Stok Jumlah (Bulk)'} · Sumber: {t.sumber_id}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            <button
                              type="button"
                              onClick={() => onOpenTypeItems(t)}
                              className="px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-200 dark:hover:bg-emerald-900 transition-colors flex items-center gap-1 cursor-pointer font-mono tabular-nums"
                              title="Klik untuk melihat daftar ID item fisik, lokasi box, pindah, atau hapus stok"
                            >
                              <BoxIcon className="w-3.5 h-3.5" />
                              <span>{t.stok_tersedia ?? t.stok_total ?? 0} {prod.tipe_stok || 'Unit'}</span>
                              {Number(t.stok_dipesan || 0) > 0 && (
                                <span className="ml-1 text-[10px] text-amber-700 dark:text-amber-300">
                                  (+{t.stok_dipesan} dipesan)
                                </span>
                              )}
                            </button>

                            {canManageCatalog && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditTypeAndIdRule(t)}
                                  className="px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors flex items-center gap-1"
                                  title="Ubah nama tipe & aturan ID"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Tipe &amp; ID</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenMoveType(t, prod)}
                                  className="p-1 text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors"
                                  title={`Pindah tipe ${t.nama_tipe} ke produk lain`}
                                  aria-label={`Pindah tipe ${t.nama_tipe}`}
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRequestDeleteType(t, prod)}
                                  className="p-1 text-rose-500 hover:text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded transition-colors"
                                  title={`Hapus tipe ${t.nama_tipe}`}
                                  aria-label={`Hapus tipe ${t.nama_tipe}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {t.catatan && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t.catatan}
                          </p>
                        )}

                        {t.sebaran_box && t.sebaran_box.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] space-y-1">
                            <span className="font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <BoxIcon className="w-3 h-3 text-emerald-500" /> Sebaran Box:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {t.sebaran_box.map((sb, idx) => (
                                <span key={idx} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                                  {sb.box_kode}: <strong>{sb.jumlah} unit</strong>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {t.riwayat_terakhir && t.riwayat_terakhir.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] space-y-1">
                            <span className="font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <RefreshCw className="w-3 h-3 text-blue-500" /> Riwayat Mutasi Terakhir:
                            </span>
                            <div className="space-y-1">
                              {t.riwayat_terakhir.map((h, idx) => (
                                <div key={idx} className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 px-2 py-0.5 rounded">
                                  <span>
                                    <strong className="text-slate-800 dark:text-slate-200">{h.id_aktivitas}</strong> ({h.aksi}) — {h.nama_pelaku || 'Sistem'}
                                  </span>
                                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                                    {h.kode_id ? h.kode_id : `+${h.jumlah || 1} unit`}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {(t.prefix_id || t.pola_id) && (
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-2 py-1 rounded border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            {t.prefix_id && <span>Prefix: <strong>{t.prefix_id}</strong></span>}
                            {t.pola_id && <span>Pola: <code className="text-emerald-600 dark:text-emerald-400">{t.pola_id}</code></span>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
