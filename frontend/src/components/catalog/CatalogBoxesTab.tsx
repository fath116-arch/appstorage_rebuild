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
      <Card padding="xl" className="space-y-3 shadow-soft">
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
                className="shadow-soft active:shadow-soft-pressed transition"
              >
                Tambah Box Baru
              </Button>
            ) : undefined
          }
        />

        {boxSearch.trim() !== '' && (
          <div className="pt-2 border-t border-line-subtle flex items-center justify-between text-xs text-fg-muted">
            <span>
              Filter global aktif: <strong className="text-fg-label">{boxSearch}</strong>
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
        <Card padding="none" className="p-12 text-center text-fg-muted shadow-soft">
          <Spinner size="lg" className="mx-auto mb-2 text-accent" label="" />
          <span>Memuat data Storage Box...</span>
        </Card>
      ) : filteredBoxes.length === 0 ? (
        <EmptyState
          size="lg"
          className="glass shadow-soft"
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
                variant="accent"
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
        <Card padding="none" className="overflow-hidden shadow-soft">
          <div role="table" aria-label="Daftar Storage Box">
            <div role="rowgroup">
              <div
                role="row"
                className={`${BOX_TABLE_GRID} py-3 bg-inset border-b border-line-subtle text-xs font-semibold text-fg-sub rounded-t-[calc(var(--radius-card)-1px)] select-none`}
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

            <div role="rowgroup" className="divide-y divide-line-subtle">
              {boxPagination.pagedItems.map((box) => (
                <div
                  key={String(box.id)}
                  data-anim-item
                  role="row"
                  className={`${BOX_TABLE_GRID} py-3 transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:bg-hover`}
                >
                  <div role="cell" className="min-w-0">
                    <div className="font-mono font-semibold text-xs sm:text-sm text-fg truncate">
                      {box.kode}
                    </div>
                    <div className="md:hidden text-xs text-fg-muted truncate mt-0.5">
                      {box.keterangan || 'Tanpa keterangan lokasi'}
                    </div>
                  </div>

                  <div role="cell" className="hidden md:block text-sm text-fg-sub truncate">
                    {box.keterangan || 'Tanpa keterangan lokasi'}
                  </div>

                  <div role="cell" className="text-right font-mono tabular-nums text-xs sm:text-sm font-semibold text-fg whitespace-nowrap">
                    {box.total_item ?? 0}
                    <span className="hidden md:inline font-normal text-xs text-fg-muted"> item</span>
                  </div>

                  <div role="cell" className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="accent-soft"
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
                        className="!text-danger [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-danger-soft"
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
