import React, { useState, useEffect } from 'react';
import { X, Lock } from 'lucide-react';
import { catalogApi, Jenis, Produk, Tipe } from '../../services/catalogApi';
import { api } from '../../services/api';

type ToastFn = (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;

interface AddProductModalProps {
  isOpen: boolean;
  jenisList: Jenis[];
  initialJenisId: number | '';
  tipeStokSuggestions: string[];
  showToast: ToastFn;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export const AddProductModal: React.FC<AddProductModalProps> = ({
  isOpen,
  jenisList,
  initialJenisId,
  tipeStokSuggestions,
  showToast,
  onClose,
  onSuccess,
}) => {
  const [newProdJenisId, setNewProdJenisId] = useState<number | ''>(initialJenisId);
  const [newProdNama, setNewProdNama] = useState('');
  const [newProdKategori, setNewProdKategori] = useState<'fast_moving' | 'recycle'>('fast_moving');
  const [newProdKategoriBarang, setNewProdKategoriBarang] = useState<'Alat' | 'Barang Habis Pakai'>('Barang Habis Pakai');
  const [newProdTipeStok, setNewProdTipeStok] = useState<string>('unit');
  const [newProdCatatan, setNewProdCatatan] = useState('');
  const [newProdStokAwal, setNewProdStokAwal] = useState<string>('0');

  useEffect(() => {
    if (isOpen) {
      setNewProdJenisId(initialJenisId || jenisList[0]?.id || '');
    }
  }, [isOpen, initialJenisId, jenisList]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdJenisId || !newProdNama.trim()) {
      showToast('Pilih Jenis dan masukkan nama produk.', 'warning');
      return;
    }

    try {
      await catalogApi.createProduk({
        jenis_id: Number(newProdJenisId),
        nama: newProdNama.trim(),
        kategori: newProdKategori,
        kategori_barang: newProdKategoriBarang,
        tipe_stok: newProdTipeStok.trim().toLowerCase() || 'unit',
        catatan: newProdCatatan.trim() || undefined,
        stok_awal: parseInt(newProdStokAwal, 10) || 0
      });

      showToast(`Produk "${newProdNama.trim()}" berhasil dibuat.`, 'success');
      onClose();
      setNewProdNama('');
      setNewProdCatatan('');
      setNewProdStokAwal('0');
      setNewProdKategoriBarang('Barang Habis Pakai');
      setNewProdTipeStok('unit');
      await onSuccess();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="font-bold text-slate-900 dark:text-white text-base">
            Buat Produk Induk Baru
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Pilih Jenis Katalog (Golongan Besar) *
            </label>
            <select
              value={newProdJenisId}
              onChange={e => setNewProdJenisId(Number(e.target.value))}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            >
              {jenisList.map(j => (
                <option key={j.id} value={j.id}>{j.nama}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Produk Induk * (Contoh: Adaptor 12V, Kabel UTP Cat6)
            </label>
            <input
              type="text"
              required
              placeholder="Misal: Adaptor 12V Standar"
              value={newProdNama}
              onChange={e => setNewProdNama(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kategori Perputaran *
            </label>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="kategori"
                  checked={newProdKategori === 'fast_moving'}
                  onChange={() => setNewProdKategori('fast_moving')}
                />
                <span className="text-slate-800 dark:text-slate-200">Fast Moving (Pengadaan Baru / Cepat)</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="kategori"
                  checked={newProdKategori === 'recycle'}
                  onChange={() => setNewProdKategori('recycle')}
                />
                <span className="text-slate-800 dark:text-slate-200">Recycle (Bekas Tarikan / Servis)</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kategori Barang *
              </label>
              <select
                value={newProdKategoriBarang}
                onChange={e => setNewProdKategoriBarang(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-semibold"
              >
                <option value="Barang Habis Pakai">Barang Habis Pakai</option>
                <option value="Alat">Alat (Toolkit / Equipment)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tipe Satuan Stok *
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: unit, roll, pcs"
                value={newProdTipeStok}
                onChange={e => setNewProdTipeStok(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-mono"
              />
              <div className="flex flex-wrap items-center gap-1 mt-1.5">
                <span className="text-[10px] text-slate-400">Saran penulisan:</span>
                {tipeStokSuggestions.map((sug: string) => (
                  <button
                    type="button"
                    key={sug}
                    onClick={() => setNewProdTipeStok(sug)}
                    className={`text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                      newProdTipeStok.toLowerCase() === sug.toLowerCase()
                        ? 'bg-emerald-600 text-white font-bold'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Stok Awal Fisik (Opsional)
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="0"
                value={newProdStokAwal}
                onFocus={(e) => e.target.select()}
                onChange={e => setNewProdStokAwal(e.target.value.replace(/\D/g, ''))}
                onBlur={() => { if (!newProdStokAwal) setNewProdStokAwal('0'); }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono font-bold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-sans text-xs">
                {newProdTipeStok || 'unit'}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block">
              Bila diisi &gt; 0, sistem otomatis mencatat transaksi mutasi MASUK (SALDO_AWAL) ke Box Gudang Utama.
            </span>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Catatan / Keterangan Tambahan
            </label>
            <textarea
              rows={2}
              placeholder="Keterangan data barang atau peruntukan..."
              value={newProdCatatan}
              onChange={e => setNewProdCatatan(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-lg shadow-xs"
            >
              Simpan Produk
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AddTypeModalProps {
  isOpen: boolean;
  product: Produk | null;
  jenisList: Jenis[];
  showToast: ToastFn;
  onClose: () => void;
  onCreated: (productId: number, updatedTypes: Tipe[]) => Promise<void>;
}

export const AddTypeModal: React.FC<AddTypeModalProps> = ({
  isOpen,
  product,
  jenisList,
  showToast,
  onClose,
  onCreated,
}) => {
  const [typeNamaTipe, setTypeNamaTipe] = useState('');
  const [typeSumberId, setTypeSumberId] = useState<'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id'>('manual');
  const [typePrefixId, setTypePrefixId] = useState('');
  const [typePolaId, setTypePolaId] = useState('');
  const [typePolaIdError, setTypePolaIdError] = useState<string | null>(null);
  const [typeTestSn, setTypeTestSn] = useState('');
  const [typeCatatan, setTypeCatatan] = useState('');

  useEffect(() => {
    if (isOpen && product) {
      const j = jenisList.find(item => item.id === product.jenis_id);
      setTypeNamaTipe('');
      setTypeSumberId(j?.sumber_id_bawaan || 'manual');
      setTypePrefixId(j?.prefix_id_bawaan || '');
      setTypePolaId('');
      setTypePolaIdError(null);
      setTypeTestSn('');
      setTypeCatatan('');
    }
  }, [isOpen, product, jenisList]);

  if (!isOpen || !product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNama = typeNamaTipe.trim();
    if (!trimmedNama) {
      showToast('Nama varian tipe wajib diisi.', 'warning');
      return;
    }

    const trimmedPolaId = typePolaId.trim();
    if (typeSumberId === 'scan_sn' && trimmedPolaId) {
      try {
        new RegExp(trimmedPolaId);
      } catch {
        setTypePolaIdError('Pola regex tidak valid. Periksa sintaks regex Anda.');
        return;
      }
    }
    setTypePolaIdError(null);

    try {
      await catalogApi.createTipe({
        produk_id: product.id,
        nama_tipe: trimmedNama,
        catatan: typeCatatan.trim() || undefined,
        sumber_id: typeSumberId,
        prefix_id: typePrefixId.trim() || undefined,
        pola_id: trimmedPolaId || undefined
      });

      showToast(`Tipe varian "${trimmedNama}" berhasil dibuat!`, 'success');
      onClose();
      const updatedTypes = await catalogApi.listTipeByProduk(product.id);
      await onCreated(product.id, updatedTypes);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-xl w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Tambah Varian Tipe
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Produk: <strong>{product.nama}</strong> ({product.jenis_nama})
            </span>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Varian Tipe * (Contoh: 12V 2A Jack Kecil, 8 Port Gigabit, 100m Outdoor)
            </label>
            <input
              type="text"
              required
              placeholder="Ketik nama varian tipe..."
              value={typeNamaTipe}
              onChange={e => setTypeNamaTipe(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-semibold"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Catatan Varian (Opsional)
            </label>
            <input
              type="text"
              placeholder="Spesifikasi singkat atau keterangan varian..."
              value={typeCatatan}
              onChange={e => setTypeCatatan(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 block">
              Aturan Identitas Fisik Item (ID Rule):
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['scan_sn', 'otomatis', 'manual', 'tanpa_id'] as const).map(mode => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setTypeSumberId(mode);
                    setTypePolaIdError(null);
                  }}
                  className={`p-2 rounded-lg border text-left flex flex-col justify-between ${
                    typeSumberId === mode
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="uppercase text-[10px] tracking-wider font-mono">{mode}</span>
                  <span className="text-[9px] text-slate-400 mt-1">
                    {mode === 'scan_sn' && 'Barcode / SN Pabrik'}
                    {mode === 'otomatis' && 'Auto-generate QR'}
                    {mode === 'manual' && 'Ketik Bebas'}
                    {mode === 'tanpa_id' && 'Mode Jumlah'}
                  </span>
                </button>
              ))}
            </div>

            {typeSumberId === 'otomatis' && (
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Prefix ID Otomatis (Contoh: ADP12, CAB)
                </label>
                <input
                  type="text"
                  placeholder="Misal: ADP12-"
                  value={typePrefixId}
                  onChange={e => setTypePrefixId(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
            )}

            {typeSumberId !== 'tanpa_id' && (
              <div className="space-y-1.5">
                <label className="block font-medium text-slate-600 dark:text-slate-400">
                  Pola Regex Validasi ID (Opsional)
                </label>
                <input
                  type="text"
                  placeholder={
                    typeSumberId === 'scan_sn'
                      ? 'Contoh: ^ZTEGD[0-9A-Fa-f]{7}$'
                      : 'Misal: ^SN[0-9]{8}$ atau ^ADP[A-Z0-9]+$'
                  }
                  value={typePolaId}
                  onChange={e => {
                    setTypePolaId(e.target.value);
                    if (typePolaIdError) setTypePolaIdError(null);
                  }}
                  className={`w-full px-3 py-2 bg-white dark:bg-slate-900 border rounded-lg text-slate-900 dark:text-slate-100 font-mono ${
                    typePolaIdError
                      ? 'border-rose-500 focus:ring-rose-500'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {typePolaIdError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                    {typePolaIdError}
                  </p>
                )}
                {typeSumberId === 'scan_sn' && (
                  <div className="space-y-1.5 pt-0.5">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Dipakai untuk memilih SN dari hasil scan foto. Contoh ZTE GPON:{' '}
                      <code className="font-mono text-emerald-700 dark:text-emerald-400">
                        ^ZTEGD[0-9A-Fa-f]{'{7}'}$
                      </code>
                    </p>
                    {!typePolaId.trim() ? (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                        Tanpa regex, scan bisa mengambil MAC atau D-SN.
                      </p>
                    ) : (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Uji regex: tempel contoh SN..."
                          value={typeTestSn}
                          onChange={e => setTypeTestSn(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-[11px] text-slate-900 dark:text-slate-100 font-mono"
                        />
                        {typeTestSn.trim() && (() => {
                          try {
                            const isMatch = new RegExp(typePolaId.trim(), 'i').test(typeTestSn.trim());
                            return (
                              <span className={`text-[11px] font-bold shrink-0 ${
                                isMatch ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                              }`}>
                                {isMatch ? 'Cocok' : 'Tidak cocok'}
                              </span>
                            );
                          } catch {
                            return (
                              <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 shrink-0">
                                Regex tidak valid
                              </span>
                            );
                          }
                        })()}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-lg shadow-xs"
            >
              Simpan Tipe Varian
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AddJenisModalProps {
  isOpen: boolean;
  showToast: ToastFn;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export const AddJenisModal: React.FC<AddJenisModalProps> = ({
  isOpen,
  showToast,
  onClose,
  onSuccess,
}) => {
  const [newJenisNama, setNewJenisNama] = useState('');
  const [newJenisSumberId, setNewJenisSumberId] = useState<'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id'>('manual');
  const [newJenisPrefix, setNewJenisPrefix] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJenisNama.trim()) {
      showToast('Nama Jenis wajib diisi.', 'warning');
      return;
    }

    try {
      await catalogApi.createJenis({
        nama: newJenisNama.trim(),
        sumber_id_bawaan: newJenisSumberId,
        prefix_id_bawaan: newJenisPrefix.trim() || undefined
      });

      showToast(`Kategori "${newJenisNama.trim()}" berhasil dibuat.`, 'success');
      onClose();
      setNewJenisNama('');
      setNewJenisPrefix('');
      await onSuccess();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="font-bold text-slate-900 dark:text-white text-base">
            Tambah Jenis Baru (Golongan Besar)
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Jenis * (Contoh: Adaptor, Modem/ONU, Router, SFP, Kabel)
            </label>
            <input
              type="text"
              required
              placeholder="Misal: Adaptor"
              value={newJenisNama}
              onChange={e => setNewJenisNama(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Sumber ID Bawaan untuk Jenis Ini
            </label>
            <select
              value={newJenisSumberId}
              onChange={e => setNewJenisSumberId(e.target.value as any)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="scan_sn">scan_sn (Barcode / Serial Number Pabrik)</option>
              <option value="otomatis">otomatis (Generate Nomor Seri Sistem & QR)</option>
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
              placeholder="Misal: ADP"
              value={newJenisPrefix}
              onChange={e => setNewJenisPrefix(e.target.value)}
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
              className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 rounded-lg shadow-xs"
            >
              Simpan Jenis
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CorrectIdRuleModalProps {
  isOpen: boolean;
  tipe: Tipe | null;
  showToast: ToastFn;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export const CorrectIdRuleModal: React.FC<CorrectIdRuleModalProps> = ({
  isOpen,
  tipe,
  showToast,
  onClose,
  onSuccess,
}) => {
  const [correctNamaTipe, setCorrectNamaTipe] = useState('');
  const [correctSumberId, setCorrectSumberId] = useState<'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id'>('manual');
  const [correctPrefixId, setCorrectPrefixId] = useState('');
  const [correctPolaId, setCorrectPolaId] = useState('');
  const [correctPolaIdError, setCorrectPolaIdError] = useState<string | null>(null);
  const [correctTestSn, setCorrectTestSn] = useState('');
  const [correctAlasan, setCorrectAlasan] = useState('');
  const [correctConfirmTyped, setCorrectConfirmTyped] = useState('');
  const [correctReauthPassword, setCorrectReauthPassword] = useState('');
  const [correctNeedsReauth, setCorrectNeedsReauth] = useState(false);

  useEffect(() => {
    if (isOpen && tipe) {
      setCorrectNamaTipe(tipe.nama_tipe || '');
      setCorrectSumberId(tipe.sumber_id);
      setCorrectPrefixId(tipe.prefix_id || '');
      setCorrectPolaId(tipe.pola_id || '');
      setCorrectPolaIdError(null);
      setCorrectTestSn('');
      setCorrectAlasan('');
      setCorrectConfirmTyped('');
      setCorrectReauthPassword('');
      setCorrectNeedsReauth(false);
    }
  }, [isOpen, tipe]);

  if (!isOpen || !tipe) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctNamaTipe.trim()) {
      showToast('Nama varian tipe tidak boleh kosong.', 'warning');
      return;
    }
    if (!correctAlasan.trim()) {
      showToast('Alasan perubahan wajib diisi.', 'warning');
      return;
    }

    const trimmedPolaId = correctPolaId.trim();
    if (correctSumberId === 'scan_sn' && trimmedPolaId) {
      try {
        new RegExp(trimmedPolaId);
      } catch {
        setCorrectPolaIdError('Pola regex tidak valid. Periksa sintaks regex Anda.');
        return;
      }
    }
    setCorrectPolaIdError(null);

    try {
      let confirmationToken: string | undefined;
      if (Boolean(tipe.id_dikunci)) {
        const expectedName = tipe.nama_tipe || '';
        if (correctConfirmTyped.trim() !== expectedName.trim()) {
          showToast(`Ketik nama tipe "${expectedName}" secara persis untuk mengonfirmasi perubahan aturan ID terkunci.`, 'warning');
          return;
        }
        const tokenRes = await api.requestConfirmationToken({
          actionType: 'change_id_rule',
          targetId: String(tipe.id),
          targetName: expectedName,
          objectNameTyped: correctConfirmTyped.trim(),
          reauthPassword: correctReauthPassword || undefined
        });
        if (!tokenRes.success) {
          if (tokenRes.requiresReauth) setCorrectNeedsReauth(true);
          showToast(tokenRes.message || 'Konfirmasi perubahan aturan ID gagal.', 'error');
          return;
        }
        confirmationToken = tokenRes.token;
      }

      await catalogApi.updateAturanId(tipe.id, {
        nama_tipe: correctNamaTipe.trim(),
        sumber_id: correctSumberId,
        prefix_id: correctSumberId === 'otomatis' ? (correctPrefixId.trim() || undefined) : undefined,
        pola_id: trimmedPolaId || undefined,
        alasan: correctAlasan.trim(),
        confirmation_token: confirmationToken
      });

      showToast('Varian tipe & aturan ID berhasil diperbarui.', 'success');
      onClose();
      await onSuccess();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Ubah Varian Tipe &amp; Aturan ID
            </h3>
            <span className="text-xs text-slate-500">
              Tipe saat ini: <strong>{tipe.nama_tipe}</strong>
            </span>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {Boolean(tipe.id_dikunci) && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Aturan ID tipe ini sudah <strong>dikunci</strong> karena stok fisik pernah tercatat. Perubahan memerlukan konfirmasi nama tipe dan alasan wajib.
              </span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Varian Tipe *
            </label>
            <input
              type="text"
              required
              value={correctNamaTipe}
              onChange={e => setCorrectNamaTipe(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-semibold"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Sumber ID Baru
            </label>
            <select
              value={correctSumberId}
              onChange={e => {
                setCorrectSumberId(e.target.value as any);
                setCorrectPolaIdError(null);
              }}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="scan_sn">scan_sn (Barcode / SN Pabrik)</option>
              <option value="otomatis">otomatis (Generate Nomor Seri Sistem &amp; QR)</option>
              <option value="manual">manual (Ketik Manual Pengguna)</option>
              <option value="tanpa_id">tanpa_id (Mode Stok Jumlah)</option>
            </select>
          </div>

          {correctSumberId === 'otomatis' && (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Prefix Baru (Jika otomatis)
              </label>
              <input
                type="text"
                placeholder="Misal: ADP12-"
                value={correctPrefixId}
                onChange={e => setCorrectPrefixId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
          )}

          {correctSumberId !== 'tanpa_id' && (
            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-700 dark:text-slate-300">
                Pola Regex Validasi Baru
              </label>
              <input
                type="text"
                placeholder={
                  correctSumberId === 'scan_sn'
                    ? 'Contoh: ^ZTEGD[0-9A-Fa-f]{7}$'
                    : 'Misal: ^SN[0-9]{8}$'
                }
                value={correctPolaId}
                onChange={e => {
                  setCorrectPolaId(e.target.value);
                  if (correctPolaIdError) setCorrectPolaIdError(null);
                }}
                className={`w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg text-slate-900 dark:text-slate-100 font-mono ${
                  correctPolaIdError
                    ? 'border-rose-500 focus:ring-rose-500'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              />
              {correctPolaIdError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                  {correctPolaIdError}
                </p>
              )}
              {correctSumberId === 'scan_sn' && (
                <div className="space-y-1.5 pt-0.5">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Dipakai untuk memilih SN dari hasil scan foto. Contoh ZTE GPON:{' '}
                    <code className="font-mono text-emerald-700 dark:text-emerald-400">
                      ^ZTEGD[0-9A-Fa-f]{'{7}'}$
                    </code>
                  </p>
                  {!correctPolaId.trim() ? (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                      Tanpa regex, scan bisa mengambil MAC atau D-SN.
                    </p>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Uji regex: tempel contoh SN..."
                        value={correctTestSn}
                        onChange={e => setCorrectTestSn(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-[11px] text-slate-900 dark:text-slate-100 font-mono"
                      />
                      {correctTestSn.trim() && (() => {
                        try {
                          const isMatch = new RegExp(correctPolaId.trim(), 'i').test(correctTestSn.trim());
                          return (
                            <span className={`text-[11px] font-bold shrink-0 ${
                              isMatch ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}>
                              {isMatch ? 'Cocok' : 'Tidak cocok'}
                            </span>
                          );
                        } catch {
                          return (
                            <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 shrink-0">
                              Regex tidak valid
                            </span>
                          );
                        }
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
            Catatan: Koreksi aturan ID hanya berlaku untuk scan atau input baru dan tidak mengubah data barang yang sudah tersimpan.
          </p>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Alasan Perubahan * (Tercatat di Audit Log)
            </label>
            <textarea
              rows={2}
              required
              placeholder="Jelaskan alasan perubahan nama tipe / standardisasi barcode..."
              value={correctAlasan}
              onChange={e => setCorrectAlasan(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          {Boolean(tipe.id_dikunci) && (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2.5">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Ketik ulang nama tipe persis <code className="font-mono text-amber-700 dark:text-amber-300">{tipe.nama_tipe}</code> *
                </label>
                <input
                  type="text"
                  required
                  placeholder={tipe.nama_tipe}
                  value={correctConfirmTyped}
                  onChange={e => setCorrectConfirmTyped(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              {correctNeedsReauth && (
                <div>
                  <label className="block font-semibold text-rose-700 dark:text-rose-300 mb-1">
                    Verifikasi Kata Sandi Akun Anda *
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Masukkan password login Anda..."
                    value={correctReauthPassword}
                    onChange={e => setCorrectReauthPassword(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
            </div>
          )}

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
              Simpan Perubahan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
