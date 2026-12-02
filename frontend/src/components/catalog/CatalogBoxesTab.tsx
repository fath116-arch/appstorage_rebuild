/**
 * Catalog Boxes Tab (Pusat Penyimpanan Storage Box)
 * FieldOps IT - Sub-tab Storage Box
 * Mendukung Mode Data Display (Kartu, Tabel Padat, Daftar Ringkas) & Batch Data (10, 25, 50, 100)
 */

import React, { useMemo, useEffect } from 'react';
import { Box as BoxIcon, Plus, RefreshCw, ArrowRightLeft, Trash2 } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import {
  CatalogDisplayToolbar,
  CatalogPaginationFooter,
  paginateBatch,
  useCatalogDisplayState
} from './CatalogDisplayControls';

interface CatalogBoxesTabProps {
  boxesList: any[];
  loading: boolean;
  canManageCatalog: boolean;
  onOpenCreateBox: () => void;
  onSelectBox: (boxId: string) => void;
  onDeleteBox?: (box: any) => void;
}

export const CatalogBoxesTab: React.FC<CatalogBoxesTabProps> = ({
  boxesList,
  loading,
  canManageCatalog,
  onOpenCreateBox,
  onSelectBox,
  onDeleteBox,
}) => {
  const { globalSearchQuery: boxSearch, setGlobalSearchQuery } = useInventory();
  const boxDisplay = useCatalogDisplayState('catalog_boxes', 'card', 25);

  useEffect(() => {
    boxDisplay.resetPage();
  }, [boxSearch, boxDisplay.resetPage]);

  const filteredBoxes = useMemo(() => {
    const q = boxSearch.trim().toLowerCase();
    if (!q) return boxesList;
    return boxesList.filter(
      (b: any) =>
        String(b.kode || '').toLowerCase().includes(q) ||
        String(b.keterangan || '').toLowerCase().includes(q)
    );
  }, [boxesList, boxSearch]);

  const boxPagination = useMemo(
    () => paginateBatch(filteredBoxes, boxDisplay.page, boxDisplay.batchSize),
    [filteredBoxes, boxDisplay.page, boxDisplay.batchSize]
  );

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BoxIcon className="w-4 h-4 text-emerald-500" />
              <span>Pusat Penyimpanan Storage Box</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Setiap box menampung berbagai produk ber-ID maupun stok jumlah non-SN. Buka isi box untuk memindahkan barang atau kelola massal di tab Kelola &amp; Pengaturan.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canManageCatalog && (
              <button
                type="button"
                onClick={onOpenCreateBox}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Box Baru</span>
              </button>
            )}
          </div>
        </div>

        {boxSearch.trim() !== '' && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Filter global aktif: <strong className="text-slate-800 dark:text-slate-200">{boxSearch}</strong>
            </span>
            <button
              type="button"
              onClick={() => setGlobalSearchQuery('')}
              className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
            >
              Reset Filter
            </button>
          </div>
        )}
      </div>

      {!loading && (
        <CatalogDisplayToolbar
          displayMode={boxDisplay.displayMode}
          onChangeDisplayMode={boxDisplay.setDisplayMode}
          batchSize={boxDisplay.batchSize}
          onChangeBatchSize={boxDisplay.setBatchSize}
          totalItems={boxPagination.totalItems}
          startIndex={boxPagination.startIndex}
          endIndex={boxPagination.endIndex}
          itemLabel="storage box"
        />
      )}

      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center text-slate-500">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
          <span>Memuat data storage box...</span>
        </div>
      ) : filteredBoxes.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center">
          <BoxIcon className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {boxesList.length === 0 ? 'Belum ada Storage Box' : 'Storage Box tidak ditemukan'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {boxesList.length === 0
              ? 'Buat kode box pertama Anda (misal: BOX-01, RAK-A) untuk mulai menempatkan barang.'
              : 'Sesuaikan kata kunci pencarian kode box atau keterangan lokasi.'}
          </p>
          {boxesList.length === 0 && canManageCatalog && (
            <button
              type="button"
              onClick={onOpenCreateBox}
              className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Box Pertama</span>
            </button>
          )}
        </div>
      ) : boxDisplay.displayMode === 'table' ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                <tr>
                  <th className="py-2.5 px-3.5">Kode Box</th>
                  <th className="py-2.5 px-3.5">Keterangan Lokasi</th>
                  <th className="py-2.5 px-3.5 text-right">Item Aktif</th>
                  <th className="py-2.5 px-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {boxPagination.pagedItems.map((box: any) => (
                  <tr key={box.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-3.5 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {box.kode}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-600 dark:text-slate-300">
                      {box.keterangan || 'Tanpa keterangan lokasi'}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {box.total_item ?? 0} item
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectBox(box.id)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-md inline-flex items-center gap-1"
                        >
                          <span>Buka Isi Box</span>
                          <ArrowRightLeft className="w-3 h-3" />
                        </button>
                        {canManageCatalog && onDeleteBox && (
                          <button
                            type="button"
                            onClick={() => onDeleteBox(box)}
                            className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-md"
                            title={`Hapus Box ${box.kode}`}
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
      ) : boxDisplay.displayMode === 'list' ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {boxPagination.pagedItems.map((box: any) => (
            <div
              key={box.id}
              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">{box.kode}</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {box.total_item ?? 0} item
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {box.keterangan || 'Tanpa keterangan lokasi'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectBox(box.id)}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>Buka Isi Box</span>
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                </button>
                {canManageCatalog && onDeleteBox && (
                  <button
                    type="button"
                    onClick={() => onDeleteBox(box)}
                    className="p-1.5 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-lg"
                    title={`Hapus Box ${box.kode}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {boxPagination.pagedItems.map((box: any) => (
            <div
              key={box.id}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 p-4 shadow-xs transition-all flex flex-col justify-between space-y-3 group"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="p-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-lg">
                    <BoxIcon className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    {box.total_item ?? 0} item
                  </span>
                </div>

                <h4 className="font-bold text-slate-900 dark:text-white text-base mt-2.5 font-mono">
                  {box.kode}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {box.keterangan || 'Tanpa keterangan lokasi'}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectBox(box.id)}
                  className="flex-1 py-2 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <span>Buka Isi Box</span>
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                </button>
                {canManageCatalog && onDeleteBox && (
                  <button
                    type="button"
                    onClick={() => onDeleteBox(box)}
                    className="p-2 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-lg transition-colors shrink-0"
                    title={`Hapus Box ${box.kode}`}
                    aria-label={`Hapus Box ${box.kode}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && filteredBoxes.length > 0 && (
        <CatalogPaginationFooter
          currentPage={boxPagination.currentPage}
          totalPages={boxPagination.totalPages}
          totalItems={boxPagination.totalItems}
          startIndex={boxPagination.startIndex}
          endIndex={boxPagination.endIndex}
          onPageChange={boxDisplay.setPage}
          itemLabel="storage box"
        />
      )}
    </div>
  );
};
