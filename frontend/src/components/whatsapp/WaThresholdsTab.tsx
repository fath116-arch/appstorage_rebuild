/**
 * WhatsApp Hierarchical Thresholds & Watchlist Tab
 */

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ThresholdMatrixItem, whatsappService } from '../../services/whatsappService';
import { useToast } from '../../context/ToastContext';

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
          <input
            type="text"
            placeholder="Cari produk / kode..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="py-1.5 px-4 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-xs text-slate-900 dark:text-slate-100"
          />
          <button
            onClick={() => setFilterWatchlistOnly(!filterWatchlistOnly)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              filterWatchlistOnly
                ? 'bg-emerald-600 text-white border-emerald-600 ui-shadow-1'
                : 'bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600/60'
            }`}
          >
            Daftar Pantauan Saja
          </button>
        </div>
      </div>

      {/* Table of Resolved Thresholds */}
      <div className="overflow-x-auto border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem]">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-[#252e3c] border-b border-slate-200 dark:border-slate-600/50 text-slate-700 dark:text-slate-300 font-semibold">
            <tr>
              <th className="py-2.5 px-3">Produk</th>
              <th className="py-2.5 px-3">Kategori</th>
              <th className="py-2.5 px-3 text-right">Stok Tersedia</th>
              <th className="py-2.5 px-3">Ambang Menipis</th>
              <th className="py-2.5 px-3">Ambang Dini</th>
              <th className="py-2.5 px-3 text-center">Daftar Pantauan</th>
              <th className="py-2.5 px-3 text-center">Status</th>
              {canEdit && <th className="py-2.5 px-3 text-right">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40">
            {filteredThresholdItems.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500 dark:text-slate-400">
                  Tidak ada produk yang cocok dengan filter pencarian.
                </td>
              </tr>
            ) : (
              filteredThresholdItems.map(item => (
                <tr key={item.produkId} className="hover:bg-slate-50/60 dark:hover:bg-[#28303f]/60">
                  <td className="py-2.5 px-3">
                    <span className="font-bold text-slate-900 dark:text-white block">
                      {item.produkNama}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {item.jenisNama ? `${item.jenisNama} · ` : ''}{item.kodeProduk}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                    {item.kategoriBarang}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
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
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      &le; {item.lowStockThreshold}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block italic">
                      {item.lowStockSource}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      &le; {item.earlyWarningThreshold}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block italic">
                      {item.earlyWarningSource}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    {item.isWatchlist ? (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Pantau Aktif
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">-</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center">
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
                  </td>
                  {canEdit && (
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenEditThreshold(item)}
                        className="px-3 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full"
                      >
                        Ubah Ambang
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Edit Ambang Khusus */}
      {editingItem && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
          <div className="ui-surface-modal rounded-3xl p-5 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700/70 pb-2">
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                Atur Ambang Khusus: {editingItem.produkNama}
              </h4>
              <button onClick={() => setEditingItem(null)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-full p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-2.5 rounded-[0.75rem] ui-surface-modal-sub text-xs">
                <span className="text-slate-500 dark:text-slate-400">Target Ambang Produk:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{editingItem.produkNama}</strong>{' '}
                <span className="font-mono text-slate-500 dark:text-slate-400">[{editingItem.kodeProduk}]</span>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Ambang Stok Menipis{editingItem.isCable ? ' (roll)' : ''}
                </label>
                <input
                  type="number"
                  min="1"
                  placeholder="Kosongkan untuk memakai pengaturan global"
                  value={customLowStock}
                  onChange={e => setCustomLowStock(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full py-1.5 px-4 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Ambang Peringatan Dini (Watchlist){editingItem.isCable ? ' (roll)' : ''}
                </label>
                <input
                  type="number"
                  min="1"
                  placeholder="Kosongkan untuk memakai pengaturan global"
                  value={customEarlyWarning}
                  onChange={e => setCustomEarlyWarning(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full py-1.5 px-4 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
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

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700/70">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-1.5 bg-slate-100 dark:bg-[#3a465c] rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#445169] transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveCustomThreshold}
                className="px-4 py-1.5 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 transition-colors"
              >
                Simpan Ambang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
