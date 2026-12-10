/**
 * Box Manager Modal (FieldOps Inventory v2 - Tahap 3)
 * Pengelolaan Lokasi Storage Box Gudang
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Box as BoxIcon,
  Plus,
  Search
} from 'lucide-react';
import { stockApi, Box } from '../../services/stockApi';
import { useInventory } from '../../context/InventoryContext';
import { getErrorMessage } from '../../utils/errorUtils';
import { shakeFormInvalidFields } from '../../utils/formValidation';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { Input } from '../common/FormControls';
import { Modal, ModalBody, ModalHeader } from '../common/Modal';
import { Spinner } from '../common/Spinner';

interface BoxManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectBox?: (box: Box) => void;
}

export const BoxManagerModal: React.FC<BoxManagerModalProps> = ({
  isOpen,
  onClose,
  onSelectBox
}) => {
  const { showToast } = useInventory();
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Form Buat Box
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [newKode, setNewKode] = useState<string>('');
  const [newKeterangan, setNewKeterangan] = useState<string>('');

  const loadBoxes = useCallback(async () => {
    try {
      setLoading(true);
      const list = await stockApi.listBoxes();
      setBoxes(list);
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isOpen) {
      loadBoxes();
    }
  }, [isOpen, loadBoxes]);

  if (!isOpen) return null;

  const handleCreateBox = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newKode.trim()) {
      showToast('Isi kode Storage Box untuk melanjutkan.', 'warning');
      shakeFormInvalidFields(e.currentTarget);
      return;
    }

    try {
      const created = await stockApi.createBox(newKode.trim(), newKeterangan.trim() || undefined);
      showToast(`Box "${created.kode}" berhasil dibuat.`, 'success');
      setIsAdding(false);
      setNewKode('');
      setNewKeterangan('');
      await loadBoxes();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const filteredBoxes = boxes.filter(b => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return b.kode.toLowerCase().includes(q) || (b.keterangan || '').toLowerCase().includes(q);
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      className="!max-w-lg"
      closeOnBackdrop={false}
      closeOnEsc={false}
      labelledBy="box-manager-modal-title"
    >
      <ModalHeader onClose={onClose}>
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-[0.75rem]">
            <BoxIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 id="box-manager-modal-title" className="font-semibold text-slate-900 dark:text-white text-base">
              Daftar Lokasi Storage Box
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Setiap box dapat menyimpan produk campuran dengan label QR unik
            </p>
          </div>
        </div>
      </ModalHeader>

      <ModalBody className="space-y-4 text-xs">

        {/* Toolbar & Search */}
        <div className="flex items-center justify-between gap-3 text-xs">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              size="sm"
              type="text"
              placeholder="Cari kode box atau lokasi..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-8 pr-3"
            />
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setIsAdding(!isAdding)}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            className="shrink-0 font-semibold"
          >
            {isAdding ? 'Tutup Form' : 'Tambah Box'}
          </Button>
        </div>

        {/* Form Tambah Box */}
        {isAdding && (
          <form onSubmit={handleCreateBox} className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-[var(--color-border-subtle)] space-y-3 text-xs animate-in fade-in">
            <span className="font-semibold text-slate-800 dark:text-slate-200 block">
              Buat Lokasi Box Baru:
            </span>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">Kode Box * (Contoh: BOX-A-01, BIN-22)</label>
              <Input
                size="sm"
                mono
                type="text"
                required
                placeholder="Contoh: BOX-C-01"
                value={newKode}
                onChange={e => setNewKode(e.target.value.toUpperCase())}
                className="font-semibold"
              />
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">Keterangan Lokasi Rak / Posisi</label>
              <Input
                size="sm"
                type="text"
                placeholder="Contoh: Rak C Level 2 Sektor Barat"
                value={newKeterangan}
                onChange={e => setNewKeterangan(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsAdding(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="emerald"
                size="sm"
                className="font-semibold"
              >
                Simpan Box
              </Button>
            </div>
          </form>
        )}

        {/* List Box Cards */}
        {loading ? (
          <div className="p-8 text-center text-slate-500 dark:text-slate-400">
            <Spinner size="lg" className="mx-auto mb-2 text-emerald-500" label="" />
            <span>Memuat lokasi Storage Box...</span>
          </div>
        ) : filteredBoxes.length === 0 ? (
          <EmptyState
            size="sm"
            description="Tidak ada lokasi box ditemukan."
            className="border border-dashed border-[var(--color-border-default)] rounded-[var(--radius-inner)] py-6"
          />
        ) : (
          <div className="space-y-2 text-xs">
            {filteredBoxes.map(b => (
              <div
                key={b.id}
                className="p-2.5 ui-surface-modal-sub ui-card-interactive border border-[var(--color-border-subtle)] rounded-[var(--radius-inner)] flex items-center justify-between hover:border-emerald-500 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-[var(--color-surface-inset)] font-mono font-semibold text-slate-800 dark:text-slate-200 rounded-md">
                    {b.kode}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                      {b.keterangan || 'Storage Box General'}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      Kapasitas Terisi: <strong>{b.total_item || 0} unit</strong>
                    </span>
                  </div>
                </div>

                {onSelectBox && (
                  <Button
                    type="button"
                    variant="emerald-soft"
                    size="sm"
                    onClick={() => {
                      onSelectBox(b);
                      onClose();
                    }}
                    className="font-semibold"
                  >
                    Pilih Box Ini
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </ModalBody>
    </Modal>
  );
};
