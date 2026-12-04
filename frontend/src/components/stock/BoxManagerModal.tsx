/**
 * Box Manager Modal (FieldOps Inventory v2 - Tahap 3)
 * Pengelolaan Lokasi Storage Box Gudang
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Box as BoxIcon,
  Plus,
  X,
  Search,
  QrCode,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';
import { stockApi, Box } from '../../services/stockApi';
import { useInventory } from '../../context/InventoryContext';
import { shakeFormInvalidFields } from '../../utils/formValidation';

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
    } catch (err: any) {
      showToast(err.message, 'error');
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
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const filteredBoxes = boxes.filter(b => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return b.kode.toLowerCase().includes(q) || (b.keterangan || '').toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
      <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto transition-colors">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-[0.75rem]">
              <BoxIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Daftar Lokasi Storage Box
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Setiap box dapat menyimpan produk campuran dengan label QR unik
              </p>
            </div>
          </div>

          <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar & Search */}
        <div className="flex items-center justify-between gap-3 text-xs">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari kode box atau lokasi..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            onClick={() => setIsAdding(!isAdding)}
            className="px-3 py-1.5 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full transition-colors flex items-center gap-1 shrink-0 ui-shadow-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAdding ? 'Tutup Form' : 'Tambah Box'}</span>
          </button>
        </div>

        {/* Form Tambah Box */}
        {isAdding && (
          <form onSubmit={handleCreateBox} className="p-3 bg-slate-50 ui-surface-modal-sub rounded-[0.75rem] border border-slate-200 space-y-3 text-xs animate-in fade-in">
            <span className="font-bold text-slate-800 dark:text-slate-200 block">
              Buat Lokasi Box Baru:
            </span>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">Kode Box * (Contoh: BOX-A-01, BIN-22)</label>
              <input
                type="text"
                required
                placeholder="Contoh: BOX-C-01"
                value={newKode}
                onChange={e => setNewKode(e.target.value.toUpperCase())}
                className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono font-bold text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">Keterangan Lokasi Rak / Posisi</label>
              <input
                type="text"
                placeholder="Contoh: Rak C Level 2 Sektor Barat"
                value={newKeterangan}
                onChange={e => setNewKeterangan(e.target.value)}
                className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                className="px-3 py-1 text-slate-600 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full ui-shadow-1"
              >
                Simpan Box
              </button>
            </div>
          </form>
        )}

        {/* List Box Cards */}
        {loading ? (
          <div className="p-8 text-center text-slate-500 dark:text-slate-400">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-500" />
            <span>Memuat lokasi Storage Box...</span>
          </div>
        ) : filteredBoxes.length === 0 ? (
          <div className="p-6 text-center text-slate-500 dark:text-slate-400 text-xs border border-dashed border-slate-200 dark:border-slate-600/60 rounded-[0.75rem]">
            Tidak ada lokasi box ditemukan.
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            {filteredBoxes.map(b => (
              <div
                key={b.id}
                className="p-2.5 bg-white ui-surface-modal-sub ui-card-interactive border border-slate-200 rounded-[0.75rem] flex items-center justify-between hover:border-emerald-500 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-100 dark:bg-[#2a3445] font-mono font-bold text-slate-800 dark:text-slate-200 rounded-[0.25rem]">
                    {b.kode}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                      {b.keterangan || 'Storage Box General'}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                      Kapasitas Terisi: <strong>{b.total_item || 0} unit</strong>
                    </span>
                  </div>
                </div>

                {onSelectBox && (
                  <button
                    onClick={() => {
                      onSelectBox(b);
                      onClose();
                    }}
                    className="px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 rounded-full"
                  >
                    Pilih Box Ini
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
