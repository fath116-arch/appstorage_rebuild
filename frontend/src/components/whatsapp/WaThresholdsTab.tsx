/**
 * WhatsApp Hierarchical Thresholds & Watchlist Tab
 */

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ThresholdMatrixItem, whatsappService } from '../../services/whatsappService';
import { useToast } from '../../context/ToastContext';
import { Button, IconButton } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { Input } from '../common/FormControls';
import { Modal } from '../common/Modal';
import { Table, THead, TBody, Tr, Th, Td } from '../common/Table';

interface WaThresholdsTabProps {
  thresholdMatrix: ThresholdMatrixItem[];
  canEdit: boolean;
  onRefresh: () => void;
}

export const WaThresholdsTab: React.FC<WaThresholdsTabProps> = ({
  thresholdMatrix,
  canEdit,
  onRefresh
}) => {
  const { showToast } = useToast();
  const [filterWatchlistOnly, setFilterWatchlistOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [editingItem, setEditingItem] = useState<ThresholdMatrixItem | null>(null);
  const [customLowStock, setCustomLowStock] = useState<number | ''>('');
  const [customEarlyWarning, setCustomEarlyWarning] = useState<number | ''>('');
  const [customWatchlist, setCustomWatchlist] = useState<boolean>(false);

  const handleOpenEditThreshold = (item: ThresholdMatrixItem) => {
    if (!canEdit) return;
    setEditingItem(item);
    setCustomLowStock(item.lowStockThreshold);
    setCustomEarlyWarning(item.earlyWarningThreshold);
    setCustomWatchlist(item.isWatchlist);
  };

  const handleSaveCustomThreshold = async () => {
    if (!editingItem || !canEdit) return;

    const res = await whatsappService.setThreshold({
      level: 'produk',
      targetId: editingItem.produkId,
      lowStockThreshold: customLowStock === '' ? null : Number(customLowStock),
      earlyWarningThreshold: customEarlyWarning === '' ? null : Number(customEarlyWarning),
      isWatchlist: customWatchlist
    });

    if (res.success) {
      showToast(`Ambang khusus produk (${editingItem.produkNama}) berhasil disimpan.`, 'success');
      setEditingItem(null);
      onRefresh();
    } else {
      showToast(res.message, 'error');
    }
  };

  const filteredThresholdItems = thresholdMatrix.filter(it => {
    if (filterWatchlistOnly && !it.isWatchlist) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        it.produkNama.toLowerCase().includes(q) ||
        it.kodeProduk.toLowerCase().includes(q) ||
        (it.jenisNama || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-white text-sm">
            Matriks Ambang Berjenjang: Produk &gt; Global
          </h3>
          <p className="text-slate-500 dark:text-slate-400 text-xs">
            Sistem otomatis memilih ambang yang paling spesifik. Item berkondisi Rusak tidak dihitung sebagai stok tersedia.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            size="sm"
            type="text"
            placeholder="Cari produk / kode..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="min-w-0 flex-1 sm:flex-none sm:w-52"
          />
          <Button
            variant={filterWatchlistOnly ? 'emerald' : 'outline'}
            size="sm"
            aria-pressed={filterWatchlistOnly}
            onClick={() => setFilterWatchlistOnly(!filterWatchlistOnly)}
          >
            Daftar Pantauan Saja
          </Button>
        </div>
      </div>

      {/* Table of Resolved Thresholds */}
      <Table framed>
        <THead>
          <Tr hoverable={false}>
            <Th>Produk</Th>
            <Th>Kategori</Th>
            <Th align="right">Stok Tersedia</Th>
            <Th>Ambang Menipis</Th>
            <Th>Ambang Dini</Th>
            <Th align="center">Daftar Pantauan</Th>
            <Th align="center">Status</Th>
            {canEdit && <Th align="right">Aksi</Th>}
          </Tr>
        </THead>
        <TBody>
          {filteredThresholdItems.length === 0 ? (
            <Tr hoverable={false}>
              <Td colSpan={canEdit ? 8 : 7} className="!p-0">
                <EmptyState
                  size="md"
                  description="Tidak ada produk yang cocok dengan filter pencarian."
                />
              </Td>
            </Tr>
          ) : (
            filteredThresholdItems.map(item => (
              <Tr key={item.produkId}>
                <Td>
                  <span className="font-bold text-slate-900 dark:text-white block">
                    {item.produkNama}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {item.jenisNama ? `${item.jenisNama} · ` : ''}{item.kodeProduk}
                  </span>
                </Td>
                <Td className="text-slate-600 dark:text-slate-400">
                  {item.kategoriBarang}
                </Td>
                <Td align="right" mono className="font-bold">
                  <div>
                    {item.availableStock.toLocaleString('id-ID')} {item.isCable ? (item.unit || 'roll') : 'unit'}
                  </div>
                  {item.isCable && (
                    <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      {item.totalMeter !== undefined && (
                        <div className="text-slate-600 dark:text-slate-300 font-medium">
                          {item.totalMeter.toLocaleString('id-ID')} m
                          {item.rollLengthDefault ? ` · ${item.rollLengthDefault.toLocaleString('id-ID')} m/roll` : ''}
                        </div>
                      )}
                      <div>
                        {item.rollUtuh ?? 0} utuh · {item.rollTerbuka ?? 0} terbuka
                      </div>
                      {item.openRolls && item.openRolls.length > 0 && (
                        <div className="truncate max-w-[200px] ml-auto" title={item.openRolls.map((r) => `${r.kode_id}: ${r.length_remaining}m`).join(', ')}>
                          ({item.openRolls.map((r) => `${r.kode_id}: ${r.length_remaining}m`).join(', ')})
                        </div>
                      )}
                    </div>
                  )}
                </Td>
                <Td>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    &le; {item.lowStockThreshold}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block italic">
                    {item.lowStockSource}
                  </span>
                </Td>
                <Td>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    &le; {item.earlyWarningThreshold}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block italic">
                    {item.earlyWarningSource}
                  </span>
                </Td>
                <Td align="center">
                  {item.isWatchlist ? (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Pantau Aktif
                    </span>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">-</span>
                  )}
                </Td>
                <Td align="center">
                  <span className={`font-bold text-[11px] ${
                    item.currentStatus === 'HABIS'
                      ? 'text-red-700 dark:text-red-400'
                      : item.currentStatus === 'MENIPIS'
                      ? 'text-amber-700 dark:text-amber-400'
                      : item.currentStatus === 'PERINGATAN_DINI'
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}>
                    {item.currentStatus}
                  </span>
                </Td>
                {canEdit && (
                  <Td align="right">
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => handleOpenEditThreshold(item)}
                    >
                      Ubah Ambang
                    </Button>
                  </Td>
                )}
              </Tr>
            ))
          )}
        </TBody>
      </Table>

      {/* Modal Edit Ambang Khusus */}
      {editingItem && (
        <Modal
          isOpen
          onClose={() => setEditingItem(null)}
          size="sm"
          layer="nested"
          closeOnBackdrop={false}
          closeOnEsc={false}
          labelledBy="wa-threshold-modal-title"
          className="p-5 space-y-4 overflow-y-auto"
        >
          <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-2">
            <h4 id="wa-threshold-modal-title" className="font-bold text-slate-900 dark:text-white text-sm">
              Atur Ambang Khusus: {editingItem.produkNama}
            </h4>
            <IconButton
              variant="ghost"
              size="xs"
              onClick={() => setEditingItem(null)}
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </IconButton>
          </div>

          <div className="space-y-3">
            <div className="p-2.5 rounded-[var(--radius-inner)] ui-surface-modal-sub border border-[var(--color-border-subtle)] text-xs">
              <span className="text-slate-500 dark:text-slate-400">Target Ambang Produk:</span>{' '}
              <strong className="text-slate-900 dark:text-white">{editingItem.produkNama}</strong>{' '}
              <span className="font-mono text-slate-500 dark:text-slate-400">[{editingItem.kodeProduk}]</span>
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Ambang Stok Menipis{editingItem.isCable ? ' (roll)' : ''}
              </label>
              <Input
                size="sm"
                type="number"
                min="1"
                placeholder="Kosongkan untuk memakai pengaturan global"
                value={customLowStock}
                onChange={e => setCustomLowStock(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Ambang Peringatan Dini (Watchlist){editingItem.isCable ? ' (roll)' : ''}
              </label>
              <Input
                size="sm"
                type="number"
                min="1"
                placeholder="Kosongkan untuk memakai pengaturan global"
                value={customEarlyWarning}
                onChange={e => setCustomEarlyWarning(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </div>

            <label className="flex items-center gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={customWatchlist}
                onChange={e => setCustomWatchlist(e.target.checked)}
                className="rounded-[0.25rem] text-emerald-600"
              />
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Masukkan ke Daftar Pantauan (Watchlist Peringatan Dini)
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditingItem(null)}
            >
              Batal
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSaveCustomThreshold}
              className="font-bold"
            >
              Simpan Ambang
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
};
