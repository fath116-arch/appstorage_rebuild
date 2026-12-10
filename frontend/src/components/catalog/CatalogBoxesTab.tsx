/**
 * Catalog Boxes Tab (Pusat Penyimpanan Storage Box)
 * FieldOps IT - Sub-tab Storage Box
 * Mendukung Mode Data Display (Kartu, Tabel Padat, Daftar Ringkas) & Batch Data (10, 25, 50, 100)
 */

import React, { useMemo, useEffect } from 'react';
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
import { Table, THead, TBody, Tr, Th, Td } from '../common/Table';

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
          displayMode={boxDisplay.displayMode}
          onChangeDisplayMode={boxDisplay.setDisplayMode}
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
      ) : boxDisplay.displayMode === 'table' ? (
        <Card padding="none" className="overflow-hidden">
          <Table>
            <THead>
              <Tr hoverable={false}>
                <Th>Kode Box</Th>
                <Th>Keterangan Lokasi</Th>
                <Th align="right">Item Aktif</Th>
                <Th align="right">Aksi</Th>
              </Tr>
            </THead>
            <TBody>
              {boxPagination.pagedItems.map((box: any) => (
                <Tr key={box.id}>
                  <Td mono nowrap className="font-semibold text-slate-900 dark:text-white">
                    {box.kode}
                  </Td>
                  <Td className="text-slate-600 dark:text-slate-300">
                    {box.keterangan || 'Tanpa keterangan lokasi'}
                  </Td>
                  <Td align="right" mono nowrap className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {box.total_item ?? 0} item
                  </Td>
                  <Td align="right" nowrap>
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="emerald-soft"
                        size="xs"
                        onClick={() => onSelectBox(box.id)}
                        rightIcon={<ArrowRightLeft className="w-3 h-3" />}
                        className="border-0"
                      >
                        Buka Isi Box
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
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
      ) : boxDisplay.displayMode === 'list' ? (
        <Card padding="none" className="divide-y divide-slate-100 dark:divide-slate-600/40 overflow-hidden">
          {boxPagination.pagedItems.map((box: any) => (
            <div
              key={box.id}
              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70 dark:hover:bg-[var(--color-surface-elevated)]/60"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-semibold text-sm text-slate-900 dark:text-white">{box.kode}</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {box.total_item ?? 0} item
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {box.keterangan || 'Tanpa keterangan lokasi'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="emerald-soft"
                  size="sm"
                  onClick={() => onSelectBox(box.id)}
                  rightIcon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                  className="border-0"
                >
                  Buka Isi Box
                </Button>
                {canManageCatalog && onDeleteBox && (
                  <IconButton
                    variant="danger-soft"
                    size="sm"
                    onClick={() => onDeleteBox(box)}
                    className="border-0"
                    title={`Hapus Box ${box.kode}`}
                    aria-label={`Hapus Box ${box.kode}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </IconButton>
                )}
              </div>
            </div>
          ))}
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {boxPagination.pagedItems.map((box: any) => (
            <Card
              key={box.id}
              padding="md"
              interactive
              className="hover:border-emerald-500/50 flex flex-col justify-between space-y-3 group"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="p-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-[1rem]">
                    <BoxIcon className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    {box.total_item ?? 0} item
                  </span>
                </div>

                <h4 className="font-semibold text-slate-900 dark:text-white text-base mt-2.5 font-mono">
                  {box.kode}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {box.keterangan || 'Tanpa keterangan lokasi'}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-600/50 flex items-center gap-2">
                <Button
                  type="button"
                  variant="emerald-soft"
                  size="md"
                  onClick={() => onSelectBox(box.id)}
                  rightIcon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                  className="flex-1 border-0"
                >
                  Buka Isi Box
                </Button>
                {canManageCatalog && onDeleteBox && (
                  <IconButton
                    variant="danger-soft"
                    size="md"
                    onClick={() => onDeleteBox(box)}
                    className="border-0 shrink-0"
                    title={`Hapus Box ${box.kode}`}
                    aria-label={`Hapus Box ${box.kode}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </IconButton>
                )}
              </div>
            </Card>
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
          itemLabel="Storage Box"
        />
      )}
    </div>
  );
};
