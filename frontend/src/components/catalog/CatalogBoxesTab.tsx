/**
 * Catalog Boxes Tab (Pusat Penyimpanan Storage Box)
 * FieldOps IT - Sub-tab Storage Box
 * Mendukung Mode Tabel Tunggal (3 kolom pas layar pada Mobile) & Batch Data (10, 25, 50, 100)
 */

import React, { useMemo, useEffect, useRef } from 'react';
import { Box as BoxIcon, Plus, ArrowRightLeft, Trash2 } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import {
  CatalogDisplayToolbar,
  CatalogPaginationFooter,
  paginateBatch,
  useCatalogDisplayState
} from './CatalogDisplayControls';
import { CardHeader } from '../common/CardKit';
import { Button, IconButton } from '../common/Button';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { Spinner } from '../common/Spinner';
import { useStaggerIn } from '../../hooks/useStaggerIn';

const BOX_TABLE_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_110px_auto] items-center gap-2.5 md:gap-4 px-3.5 sm:px-5';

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
  const boxDisplay = useCatalogDisplayState('catalog_boxes', 25);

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

  const rootRef = useRef<HTMLDivElement>(null);
  useStaggerIn(rootRef, '[data-anim-item]', [
    loading,
    boxPagination.currentPage,
    filteredBoxes.length,
  ]);

  return (
    <div ref={rootRef} className="space-y-4">
      <Card padding="xl" className="space-y-3">
        <CardHeader
          eyebrow="Lokasi Penyimpanan Gudang"
          title="Pusat Penyimpanan Storage Box"
          subtitle="Setiap box menampung berbagai produk ber-ID maupun stok jumlah non-SN. Buka isi box untuk memindahkan barang atau kelola massal di tab Manage & Settings."
          right={
            canManageCatalog ? (
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={onOpenCreateBox}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Tambah Box Baru
              </Button>
            ) : undefined
          }
        />

        {boxSearch.trim() !== '' && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-600/50 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Filter global aktif: <strong className="text-slate-800 dark:text-slate-200">{boxSearch}</strong>
            </span>
            <Button
              type="button"
              variant="link"
              size="xs"
              onClick={() => setGlobalSearchQuery('')}
            >
              Reset Filter
            </Button>
          </div>
        )}
      </Card>

      {!loading && (
        <CatalogDisplayToolbar
          batchSize={boxDisplay.batchSize}
          onChangeBatchSize={boxDisplay.setBatchSize}
          totalItems={boxPagination.totalItems}
          startIndex={boxPagination.startIndex}
          endIndex={boxPagination.endIndex}
          itemLabel="Storage Box"
        />
      )}

      {loading ? (
        <Card padding="none" className="p-12 text-center text-slate-500 dark:text-slate-400">
          <Spinner size="lg" className="mx-auto mb-2 text-emerald-500" label="" />
          <span>Memuat data Storage Box...</span>
        </Card>
      ) : filteredBoxes.length === 0 ? (
        <EmptyState
          size="lg"
          className="glass"
          icon={<BoxIcon className="w-10 h-10" />}
          title={boxesList.length === 0 ? 'Belum ada Storage Box' : 'Storage Box tidak ditemukan'}
          description={
            boxesList.length === 0
              ? 'Buat kode box pertama Anda (contoh: BOX-01, RAK-A) untuk mulai menempatkan barang.'
              : 'Sesuaikan kata kunci pencarian kode box atau keterangan lokasi.'
          }
          action={
            boxesList.length === 0 && canManageCatalog ? (
              <Button
                type="button"
                variant="emerald"
                size="md"
                onClick={onOpenCreateBox}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Buat Box Pertama
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div role="table" aria-label="Daftar Storage Box">
            <div role="rowgroup">
              <div
                role="row"
                className={`${BOX_TABLE_GRID} py-3 bg-[var(--color-surface-inset)] border-b border-[var(--color-border-subtle)] text-xs font-semibold text-slate-600 dark:text-slate-300 rounded-t-[calc(var(--radius-card)-1px)] select-none`}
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
              {boxPagination.pagedItems.map((box) => (
                <div
                  key={String(box.id)}
                  data-anim-item
                  role="row"
                  className={`${BOX_TABLE_GRID} py-3 transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)]`}
                >
                  <div role="cell" className="min-w-0">
                    <div className="font-mono font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                      {box.kode}
                    </div>
                    <div className="md:hidden text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {box.keterangan || 'Tanpa keterangan lokasi'}
                    </div>
                  </div>

                  <div role="cell" className="hidden md:block text-sm text-slate-600 dark:text-slate-300 truncate">
                    {box.keterangan || 'Tanpa keterangan lokasi'}
                  </div>

                  <div role="cell" className="text-right font-mono tabular-nums text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {box.total_item ?? 0}
                    <span className="hidden md:inline font-normal text-xs text-slate-500 dark:text-slate-400"> item</span>
                  </div>

                  <div role="cell" className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="emerald-soft"
                      size="xs"
                      onClick={() => onSelectBox(box.id)}
                      rightIcon={<ArrowRightLeft className="w-3 h-3" />}
                      className="border-0 !px-2.5"
                    >
                      <span className="md:hidden">Buka</span>
                      <span className="hidden md:inline">Buka Isi Box</span>
                    </Button>
                    {canManageCatalog && onDeleteBox && (
                      <IconButton
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeleteBox(box)}
                        className="!text-rose-600 dark:!text-rose-400 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-50 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-rose-950/60"
                        title={`Hapus Box ${box.kode}`}
                        aria-label={`Hapus Box ${box.kode}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </IconButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {!loading && filteredBoxes.length > 0 && (
        <CatalogPaginationFooter
          currentPage={boxPagination.currentPage}
          totalPages={boxPagination.totalPages}
          totalItems={boxPagination.totalItems}
          startIndex={boxPagination.startIndex}
          endIndex={boxPagination.endIndex}
          onPageChange={boxDisplay.setPage}
          itemLabel="Storage Box"
        />
      )}
    </div>
  );
};
