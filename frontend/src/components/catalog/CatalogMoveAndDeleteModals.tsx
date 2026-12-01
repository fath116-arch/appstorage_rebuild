import React, { useState, useEffect } from 'react';
import { X, Pencil, ArrowRightLeft, AlertTriangle } from 'lucide-react';
import { catalogApi, Jenis, Produk, Tipe } from '../../services/catalogApi';
import { DeleteConfirmTarget } from '../common/ConfirmDeleteModal';
import {
  buildDeleteCategoryMoveTarget,
  buildDeleteCategoryCascadeTarget
} from './catalogDeleteBuilders';

type ToastFn = (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;

interface EditCategoryModalProps {
  category: Jenis | null;
  showToast: ToastFn;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export const EditCategoryModal: React.FC<EditCategoryModalProps> = ({
  category,
  showToast,
  onClose,
  onSuccess,
}) => {
  const [editJenisNama, setEditJenisNama] = useState('');
  const [editJenisSumberId, setEditJenisSumberId] = useState<'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id'>('manual');
  const [editJenisPrefix, setEditJenisPrefix] = useState('');
  const [savingJenis, setSavingJenis] = useState(false);

  useEffect(() => {
    if (category) {
      setEditJenisNama(category.nama);
      setEditJenisSumberId(category.sumber_id_bawaan || 'manual');
      setEditJenisPrefix(category.prefix_id_bawaan || '');
    }
  }, [category]);

  if (!category) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editJenisNama.trim()) {
      showToast('Nama kategori wajib diisi.', 'warning');
      return;
    }
    setSavingJenis(true);
    try {
      await catalogApi.updateJenis(category.id, {
        nama: editJenisNama.trim(),
        sumber_id_bawaan: editJenisSumberId,
        prefix_id_bawaan: editJenisPrefix.trim() || undefined
      });
      showToast(`Kategori "${editJenisNama.trim()}" berhasil diperbarui.`, 'success');
      onClose();
      await onSuccess();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui kategori.', 'error');
    } finally {
      setSavingJenis(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
            <Pencil className="w-4 h-4 text-emerald-500" />
            <span>Ubah Kategori</span>
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Kategori *
            </label>
            <input
              type="text"
              required
              value={editJenisNama}
              onChange={(e) => setEditJenisNama(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Sumber ID Bawaan
            </label>
            <select
              value={editJenisSumberId}
              onChange={(e) => setEditJenisSumberId(e.target.value as any)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="scan_sn">scan_sn (Barcode / Serial Number Pabrik)</option>
              <option value="otomatis">otomatis (Generate Nomor Seri Sistem &amp; QR)</option>
              <option value="manual">manual (Ketik Manual Pengguna)</option>
              <option value="tanpa_id">tanpa_id (Mode Stok Jumlah / Non-SN)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Prefix Bawaan (Opsional)
            </label>
            <input
              type="text"
              value={editJenisPrefix}
              onChange={(e) => setEditJenisPrefix(e.target.value)}
              placeholder="Misal: ADP"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingJenis}
              className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 rounded-lg shadow-xs disabled:opacity-50"
            >
              {savingJenis ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface MoveSingleProductModalProps {
  product: Produk | null;
  jenisList: Jenis[];
  showToast: ToastFn;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export const MoveSingleProductModal: React.FC<MoveSingleProductModalProps> = ({
  product,
  jenisList,
  showToast,
  onClose,
  onSuccess,
}) => {
  const [targetJenisId, setTargetJenisId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (product) {
      const otherCat = jenisList.find((j) => j.id !== product.jenis_id);
      setTargetJenisId(otherCat ? String(otherCat.id) : '');
    }
  }, [product, jenisList]);

  if (!product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetJenisId) return;
    setSubmitting(true);
    try {
      const res = await catalogApi.moveProduk([product.id], Number(targetJenisId));
      showToast(res.message, 'success');
      onClose();
      await onSuccess();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memindahkan produk.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-emerald-500" />
              <span>Pindah Produk ke Kategori Lain</span>
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Produk: <strong>{product.nama}</strong> ({product.jenis_nama})
            </span>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kategori Tujuan *
            </label>
            <select
              required
              value={targetJenisId}
              onChange={(e) => setTargetJenisId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="">-- Pilih Kategori Tujuan --</option>
              {jenisList
                .filter((j) => j.id !== product.jenis_id)
                .map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nama} ({j.total_produk || 0} produk)
                  </option>
                ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !targetJenisId}
              className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 rounded-lg shadow-xs disabled:opacity-50"
            >
              {submitting ? 'Memindahkan...' : 'Pindahkan Produk'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface MoveSingleTypeModalProps {
  target: { tipe: Tipe; sourceProd: Produk } | null;
  products: Produk[];
  showToast: ToastFn;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export const MoveSingleTypeModal: React.FC<MoveSingleTypeModalProps> = ({
  target,
  products,
  showToast,
  onClose,
  onSuccess,
}) => {
  const [targetProdId, setTargetProdId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (target) {
      const otherProd = products.find((p) => p.id !== target.sourceProd.id);
      setTargetProdId(otherProd ? String(otherProd.id) : '');
    }
  }, [target, products]);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetProdId) return;
    setSubmitting(true);
    try {
      const res = await catalogApi.moveTipe(target.tipe.id, Number(targetProdId));
      showToast(res.message, 'success');
      onClose();
      await onSuccess();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memindahkan varian tipe.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-emerald-500" />
              <span>Pindah Varian Tipe ke Produk Lain</span>
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Tipe: <strong>{target.tipe.nama_tipe}</strong> (dari {target.sourceProd.nama})
            </span>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Produk Tujuan *
            </label>
            <select
              required
              value={targetProdId}
              onChange={(e) => setTargetProdId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="">-- Pilih Produk Tujuan --</option>
              {products
                .filter((p) => p.id !== target.sourceProd.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nama} ({p.jenis_nama})
                  </option>
                ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !targetProdId}
              className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 rounded-lg shadow-xs disabled:opacity-50"
            >
              {submitting ? 'Memindahkan...' : 'Pindahkan Varian Tipe'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CategoryDeleteChoiceModalProps {
  choice: { category: Jenis; activeProducts: Produk[] } | null;
  jenisList: Jenis[];
  showToast: ToastFn;
  refreshAll: () => Promise<void>;
  onCategoryDeleted: (catId: number) => void;
  onProceedToConfirm: (target: DeleteConfirmTarget) => void;
  onClose: () => void;
}

export const CategoryDeleteChoiceModal: React.FC<CategoryDeleteChoiceModalProps> = ({
  choice,
  jenisList,
  showToast,
  refreshAll,
  onCategoryDeleted,
  onProceedToConfirm,
  onClose,
}) => {
  const [catDeleteMode, setCatDeleteMode] = useState<'move_products' | 'cascade'>('move_products');
  const [catDeleteMoveTargetId, setCatDeleteMoveTargetId] = useState<string>('');

  useEffect(() => {
    if (choice) {
      const otherCats = jenisList.filter((j) => j.id !== choice.category.id);
      setCatDeleteMode(otherCats.length > 0 ? 'move_products' : 'cascade');
      setCatDeleteMoveTargetId(otherCats.length > 0 ? String(otherCats[0].id) : '');
    }
  }, [choice, jenisList]);

  if (!choice) return null;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const { category, activeProducts } = choice;

    if (catDeleteMode === 'move_products') {
      const targetId = Number(catDeleteMoveTargetId);
      const targetCat = jenisList.find((j) => j.id === targetId);
      if (!targetId || !targetCat) {
        showToast('Pilih kategori tujuan untuk memindahkan produk.', 'warning');
        return;
      }
      onClose();
      onProceedToConfirm(
        buildDeleteCategoryMoveTarget(category, activeProducts, targetCat, {
          showToast,
          refreshAll,
          onAfterDelete: () => onCategoryDeleted(category.id)
        })
      );
      return;
    }

    onClose();
    onProceedToConfirm(
      buildDeleteCategoryCascadeTarget(category, activeProducts, {
        showToast,
        refreshAll,
        onAfterDelete: () => onCategoryDeleted(category.id)
      })
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <span>Hapus Kategori "{choice.category.nama}"</span>
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Masih terdapat {choice.activeProducts.length} produk aktif di kategori ini.
            </span>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-3.5 text-xs">
          <div className="space-y-2">
            {jenisList.some((j) => j.id !== choice.category.id) && (
              <label className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer ${
                catDeleteMode === 'move_products'
                  ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30'
                  : 'border-slate-200 dark:border-slate-700'
              }`}>
                <input
                  type="radio"
                  name="catDeleteMode"
                  checked={catDeleteMode === 'move_products'}
                  onChange={() => setCatDeleteMode('move_products')}
                  className="mt-0.5"
                />
                <div className="flex-1 space-y-2">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block">
                      Pindahkan semua produk ke kategori lain, lalu hapus kategori ini
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Aman meskipun produk memiliki stok aktif atau riwayat mutasi.
                    </span>
                  </div>
                  {catDeleteMode === 'move_products' && (
                    <select
                      value={catDeleteMoveTargetId}
                      onChange={(e) => setCatDeleteMoveTargetId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                    >
                      {jenisList
                        .filter((j) => j.id !== choice.category.id)
                        .map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.nama}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              </label>
            )}

            <label className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer ${
              catDeleteMode === 'cascade'
                ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/30'
                : 'border-slate-200 dark:border-slate-700'
            }`}>
              <input
                type="radio"
                name="catDeleteMode"
                checked={catDeleteMode === 'cascade'}
                onChange={() => setCatDeleteMode('cascade')}
                className="mt-0.5"
              />
              <div>
                <span className="font-bold text-rose-800 dark:text-rose-300 block">
                  Hapus kategori beserta seluruh produk &amp; variannya (Cascade)
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Hanya diizinkan jika seluruh produk di dalamnya sudah ber-stok 0 (tidak ada stok aktif/dipesan/rusak).
                </span>
              </div>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 rounded-lg shadow-xs"
            >
              Lanjutkan Konfirmasi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
