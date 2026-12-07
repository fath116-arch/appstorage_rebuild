/**
 * Stock Input Modal (Canonical Single Model v1.4.0)
 * Pemindaian Kamera/Foto Barcode/QR, Scan Beruntun, Auto N-Unit, Stok Jumlah, & Input Roll Kabel
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Camera,
  QrCode,
  X,
  Plus,
  AlertCircle,
  RefreshCw,
  Upload,
  Search
} from 'lucide-react';
import { stockApi } from '../../services/stockApi';
import { catalogApi, Produk } from '../../services/catalogApi';
import { useInventory } from '../../context/InventoryContext';
import { useAuth } from '../../context/AuthContext';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import { getErrorMessage } from '../../utils/errorUtils';
import { getCurrentWibDateTimeLocalInput, getCurrentWibYear, wibLocalInputToUtcIso } from '../../utils/timezone';
import { TransactionAttributionFields } from './TransactionAttributionFields';
import { shakeFormInvalidFields, triggerFieldShake } from '../../utils/formValidation';
import { Button, IconButton } from '../common/Button';

interface StockInputModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const StockInputModal: React.FC<StockInputModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { user } = useAuth();
  const { products: contextProducts, boxes: contextBoxes, refreshData, showToast } = useInventory();

  const [productSearch, setProductSearch] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<number | ''>('');
  const [selectedBoxId, setSelectedBoxId] = useState<string>('');
  const [loadingInitial, setLoadingInitial] = useState<boolean>(false);

  const [inputMode, setInputMode] = useState<'single_scan' | 'bulk_auto' | 'quantity' | 'cable_roll'>('single_scan');

  const [singleKodeInput, setSingleKodeInput] = useState<string>('');
  const [scannedList, setScannedList] = useState<string[]>([]);
  const [autoCountInput, setAutoCountInput] = useState<string>('10');
  const [quantityInput, setQuantityInput] = useState<string>('10');
  const [rollCountInput, setRollCountInput] = useState<string>('1');
  const [rollLengthInput, setRollLengthInput] = useState<string>('1000');
  const [customRollCodes, setCustomRollCodes] = useState<string>('');
  const [catatanInput, setCatatanInput] = useState<string>('');
  const [cameraErrorNotice, setCameraErrorNotice] = useState<string | null>(null);

  // Attribution & Time state
  const [actorId, setActorId] = useState<string>('');
  const [onBehalfReason, setOnBehalfReason] = useState<string>('');
  const [occurredAtLocal, setOccurredAtLocal] = useState<string>(() => getCurrentWibDateTimeLocalInput());
  const singleKodeRef = useRef<HTMLInputElement>(null);
  const autoCountRef = useRef<HTMLInputElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const rollCountRef = useRef<HTMLInputElement>(null);
  const rollLengthRef = useRef<HTMLInputElement>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return contextProducts;
    return contextProducts.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        (p.jenis_nama && p.jenis_nama.toLowerCase().includes(q)) ||
        (p.prefix_id && p.prefix_id.toLowerCase().includes(q))
    );
  }, [contextProducts, productSearch]);

  const currentProduct: Produk | null = useMemo(() => {
    if (!selectedProductId) return null;
    return contextProducts.find((p) => p.id === Number(selectedProductId)) || null;
  }, [contextProducts, selectedProductId]);

  const applyProductMode = useCallback((p: Produk) => {
    if (p.mode_stok === 'roll_meter') {
      setInputMode('cable_roll');
      setRollLengthInput(String(p.roll_length_default || 1000));
    } else if (p.sumber_id === 'tanpa_id' || p.mode_stok === 'jumlah') {
      setInputMode('quantity');
    } else if (p.sumber_id === 'otomatis') {
      setInputMode('bulk_auto');
    } else {
      setInputMode('single_scan');
    }
  }, []);

  const initSelections = useCallback(async () => {
    setLoadingInitial(true);
    try {
      let prods = contextProducts;
      let bList = contextBoxes;
      if (prods.length === 0 || bList.length === 0) {
        await refreshData();
        prods = await catalogApi.listProduk();
        bList = await stockApi.listBoxes();
      }
      if (prods.length > 0 && !selectedProductId) {
        setSelectedProductId(prods[0].id);
        applyProductMode(prods[0]);
      }
      if (bList.length > 0 && !selectedBoxId) {
        setSelectedBoxId(bList[0].id);
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setLoadingInitial(false);
    }
  }, [contextProducts, contextBoxes, refreshData, selectedProductId, selectedBoxId, showToast, applyProductMode]);

  useEffect(() => {
    if (isOpen) {
      setActorId(user?.id || '');
      setOnBehalfReason('');
      setOccurredAtLocal(getCurrentWibDateTimeLocalInput());
      setScannedList([]);
      setSingleKodeInput('');
      setRollCountInput('1');
      setCustomRollCodes('');
      setCameraErrorNotice(null);
      initSelections();
    }
  }, [isOpen, user?.id]);

  // Sync filtered list selection
  useEffect(() => {
    if (filteredProducts.length > 0 && !filteredProducts.some((p) => p.id === Number(selectedProductId))) {
      setSelectedProductId(filteredProducts[0].id);
      applyProductMode(filteredProducts[0]);
    }
  }, [filteredProducts, selectedProductId, applyProductMode]);

  useEffect(() => {
    if (currentProduct) {
      applyProductMode(currentProduct);
    }
  }, [currentProduct?.id, applyProductMode]);

  const handleProductChange = (prodId: number) => {
    setSelectedProductId(prodId);
    const p = contextProducts.find((item) => item.id === prodId);
    if (p) {
      applyProductMode(p);
    }
  };

  const isScanSn = currentProduct?.sumber_id === 'scan_sn';
  const productPolaRegex = isScanSn ? (currentProduct?.pola_id || '') : undefined;

  const queueScannedSN = async (cleanSN: string, source: 'camera' | 'photo') => {
    if (!cleanSN) return;

    if (scannedList.includes(cleanSN)) {
      showToast(`ID ${cleanSN} sudah ada di antrean scan.`, 'warning');
      return;
    }

    try {
      const dupCheck = await stockApi.checkDuplicateId(cleanSN);
      if (dupCheck.exists && dupCheck.item) {
        const it = dupCheck.item;
        showToast(`ID ${cleanSN} sudah terdaftar di ${it.nama_produk} (Box ${it.kode_box || it.box_id}). Gunakan ID lain.`, 'error');
        return;
      }

      setScannedList((prev) => [...prev, cleanSN]);
      showToast(
        source === 'photo'
          ? `SN [${cleanSN}] berhasil diekstrak dari foto.`
          : `[${cleanSN}] berhasil discan dari kamera.`,
        'success'
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const {
    videoRef,
    isCameraActive,
    isPhotoScanning,
    startCamera,
    stopCamera,
    handlePhotoUpload
  } = useBarcodeScanner({
    tipePolaRegex: productPolaRegex,
    onCameraStart: () => setCameraErrorNotice(null),
    onDetected: (filter) => queueScannedSN(filter.cleanValue.trim(), 'camera'),
    onIgnored: (ignored) => {
      if (isScanSn) {
        setCameraErrorNotice('SN tidak terbaca. Foto ulang dengan pencahayaan yang cukup.');
        showToast('SN tidak terbaca. Foto ulang dengan pencahayaan yang cukup.', 'warning');
      } else {
        showToast(`Barcode ${ignored.rawType} (${ignored.cleanValue}) diabaikan. Arahkan kamera ke barcode SN.`, 'warning');
      }
    },
    onCameraError: (diag) => {
      setCameraErrorNotice(diag.message);
      showToast(diag.message, diag.type === 'insecure' ? 'error' : 'warning');
    },
    onPhotoStart: () => setCameraErrorNotice(null),
    onPhotoDetected: (filter) => queueScannedSN(filter.cleanValue.trim(), 'photo'),
    onPhotoError: (msg) => {
      showToast(msg, 'error');
      setCameraErrorNotice(isScanSn ? msg : `Gagal scan foto: ${msg}`);
    }
  });

  if (!isOpen) return null;

  const handleAddSingleSN = async () => {
    const clean = isScanSn ? singleKodeInput.trim().toUpperCase() : singleKodeInput.trim();
    if (!clean) return;

    if (scannedList.includes(clean)) {
      showToast(`ID ${clean} sudah ada di antrean scan.`, 'warning');
      return;
    }

    try {
      const dupCheck = await stockApi.checkDuplicateId(clean);
      if (dupCheck.exists && dupCheck.item) {
        const it = dupCheck.item;
        showToast(`ID ${clean} sudah terdaftar di ${it.nama_produk} (Box ${it.kode_box || it.box_id}). Gunakan ID lain.`, 'error');
        return;
      }

      if (currentProduct?.pola_id) {
        try {
          const regex = isScanSn ? new RegExp(currentProduct.pola_id.trim(), 'i') : new RegExp(currentProduct.pola_id);
          if (!regex.test(clean)) {
            showToast(`Format ID tidak cocok dengan pola: ${currentProduct.pola_id}`, 'error');
            return;
          }
        } catch {
          showToast(`Pola ID produk tidak valid: ${currentProduct.pola_id}`, 'error');
          return;
        }
      }

      setScannedList((prev) => [...prev, clean]);
      setSingleKodeInput('');
      showToast(`${clean} ditambahkan ke antrean scan.`, 'success');
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const handleSubmitStock = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!selectedProductId || !selectedBoxId) {
      showToast('Lengkapi pilihan Produk dan Storage Box.', 'warning');
      shakeFormInvalidFields(form);
      return;
    }
    if (timeError) {
      showToast(timeError, 'error');
      shakeFormInvalidFields(form);
      return;
    }
    const isOnBehalf = Boolean(user && actorId && actorId !== user.id);
    if (isOnBehalf && onBehalfReason.trim().length < 3) {
      showToast('Tulis alasan mencatat atas nama orang lain, minimal 3 karakter.', 'warning');
      shakeFormInvalidFields(form);
      return;
    }

    const attribution = {
      actor_id: actorId || user?.id,
      on_behalf_reason: isOnBehalf ? onBehalfReason.trim() : undefined,
      occurred_at: wibLocalInputToUtcIso(occurredAtLocal)
    };

    setSubmitting(true);
    try {
      if (inputMode === 'single_scan') {
        if (scannedList.length === 0 && !singleKodeInput.trim()) {
          showToast('Isi minimal 1 ID atau nomor seri.', 'warning');
          triggerFieldShake(singleKodeRef.current, { focus: true, markInvalid: true });
          setSubmitting(false);
          return;
        }

        const finalSNs = [...scannedList];
        const typedTrimmed = isScanSn ? singleKodeInput.trim().toUpperCase() : singleKodeInput.trim();
        if (typedTrimmed && !finalSNs.includes(typedTrimmed)) {
          finalSNs.push(typedTrimmed);
        }

        if (finalSNs.length === 1) {
          const res = await stockApi.inputSingleStock({
            ...attribution,
            produk_id: Number(selectedProductId),
            box_id: selectedBoxId,
            kode_id: finalSNs[0],
            catatan: catatanInput.trim() || undefined
          });
          showToast(res.message, 'success');
        } else {
          const res = await stockApi.inputBulkStock({
            ...attribution,
            produk_id: Number(selectedProductId),
            box_id: selectedBoxId,
            kode_ids: finalSNs,
            catatan: catatanInput.trim() || undefined
          });
          showToast(res.message, 'success');
        }
      } else if (inputMode === 'bulk_auto') {
        const count = parseInt(autoCountInput, 10) || 0;
        if (count <= 0) {
          showToast('Isi jumlah unit lebih dari 0.', 'warning');
          triggerFieldShake(autoCountRef.current, { focus: true, markInvalid: true });
          setSubmitting(false);
          return;
        }

        const res = await stockApi.inputBulkStock({
          ...attribution,
          produk_id: Number(selectedProductId),
          box_id: selectedBoxId,
          auto_count: count,
          catatan: catatanInput.trim() || undefined
        });
        showToast(res.message, 'success');
      } else if (inputMode === 'quantity') {
        const qty = parseInt(quantityInput, 10) || 0;
        if (qty <= 0) {
          showToast('Isi jumlah unit lebih dari 0.', 'warning');
          triggerFieldShake(quantityRef.current, { focus: true, markInvalid: true });
          setSubmitting(false);
          return;
        }

        const res = await stockApi.inputQuantityStock({
          ...attribution,
          produk_id: Number(selectedProductId),
          box_id: selectedBoxId,
          jumlah: qty,
          catatan: catatanInput.trim() || undefined
        });
        showToast(res.message, 'success');
      } else if (inputMode === 'cable_roll') {
        const parsedCustomCodes = customRollCodes
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const parsedRollCount = parsedCustomCodes.length > 0 ? parsedCustomCodes.length : parseInt(rollCountInput, 10) || 0;
        const parsedRollLength = parseFloat(rollLengthInput) || 0;

        if (parsedRollCount <= 0) {
          showToast('Isi jumlah roll lebih dari 0.', 'warning');
          triggerFieldShake(rollCountRef.current, { focus: true, markInvalid: true });
          setSubmitting(false);
          return;
        }
        if (parsedRollLength <= 0) {
          showToast('Isi panjang per roll dengan angka lebih dari 0 meter.', 'warning');
          triggerFieldShake(rollLengthRef.current, { focus: true, markInvalid: true });
          setSubmitting(false);
          return;
        }

        const res = await stockApi.inputCableRolls({
          ...attribution,
          produk_id: Number(selectedProductId),
          box_id: selectedBoxId,
          roll_count: parsedRollCount,
          roll_length_meters: parsedRollLength,
          kode_ids: parsedCustomCodes.length > 0 ? parsedCustomCodes : undefined,
          catatan: catatanInput.trim() || undefined
        });
        showToast(res.message, 'success');
      }

      await refreshData();
      stopCamera();
      onClose();
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const examplePoYear = getCurrentWibYear();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
      <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-2xl w-full p-5 space-y-4 max-h-[92vh] overflow-y-auto transition-colors">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-[0.75rem]">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Catat Barang Masuk
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Setiap transaksi mencatat ID Aktivitas unik &amp; waktu kejadian (WIB)
              </p>
            </div>
          </div>

          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => { stopCamera(); onClose(); }}
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </IconButton>
        </div>

        {loadingInitial ? (
          <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-xs">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-500" />
            <span>Memuat daftar produk &amp; Storage Box...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmitStock} className="space-y-4 text-xs">
            {/* Searchable Produk Filter + Produk + Box */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Cari nama produk, prefix kode, atau jenis katalog..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    1. Pilih Produk *
                  </label>
                  <select
                    required
                    value={selectedProductId}
                    onChange={(e) => handleProductChange(Number(e.target.value))}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-medium"
                  >
                    {filteredProducts.length === 0 ? (
                      <option value="">Produk tidak ditemukan</option>
                    ) : (
                      filteredProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nama} ({p.jenis_nama || 'Umum'})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    2. Storage Box Tujuan *
                  </label>
                  <select
                    required
                    value={selectedBoxId}
                    onChange={(e) => setSelectedBoxId(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono font-bold"
                  >
                    {contextBoxes.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.kode}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Banner Aturan ID Produk */}
            {currentProduct && (
              <div className="p-3 bg-slate-50 ui-surface-modal-sub rounded-[0.75rem] border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    Aturan ID Produk: <code className="text-emerald-600 dark:text-emerald-400">{currentProduct.sumber_id || 'otomatis'}</code>
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Mode Stok:{' '}
                    {currentProduct.mode_stok === 'roll_meter'
                      ? `Roll Kabel (${currentProduct.roll_length_default || 1000} m/roll)`
                      : currentProduct.mode_stok === 'per_id'
                        ? 'Item Ber-ID Fisik'
                        : 'Stok Jumlah (Non-SN)'}
                    {currentProduct.pola_id ? ` · Pola ID: ${currentProduct.pola_id}` : ''}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {currentProduct.mode_stok === 'roll_meter' ? (
                    <button
                      type="button"
                      onClick={() => setInputMode('cable_roll')}
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-600 text-white"
                    >
                      Input Roll Kabel
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setInputMode('single_scan')}
                        disabled={currentProduct.sumber_id === 'tanpa_id'}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          inputMode === 'single_scan'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40'
                        }`}
                      >
                        Scan / Manual ID
                      </button>

                      <button
                        type="button"
                        onClick={() => setInputMode('bulk_auto')}
                        disabled={currentProduct.sumber_id !== 'otomatis'}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          inputMode === 'bulk_auto'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40'
                        }`}
                      >
                        Auto N-Unit
                      </button>

                      <button
                        type="button"
                        onClick={() => setInputMode('quantity')}
                        disabled={currentProduct.sumber_id !== 'tanpa_id'}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          inputMode === 'quantity'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40'
                        }`}
                      >
                        Stok Jumlah
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Mode 1: Scan Beruntun / Manual ID */}
            {inputMode === 'single_scan' && (
              <div className="space-y-3">
                <div className="p-3 bg-[#212834] dark:bg-[#252e3c] text-white rounded-[0.75rem] space-y-3 border border-slate-700 dark:border-slate-600/60 ui-shadow-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold flex items-center gap-1.5 text-xs text-emerald-400">
                      <QrCode className="w-4 h-4" /> Pemindai Barcode / QR Label
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full cursor-pointer transition-all flex items-center gap-1.5 shrink-0">
                        <Upload className="w-4 h-4" />
                        <span>{isPhotoScanning ? 'Membaca Foto...' : 'Scan dari Foto / Galeri'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePhotoUpload}
                          disabled={isPhotoScanning}
                          className="hidden"
                        />
                      </label>

                      {!isCameraActive ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={startCamera}
                          leftIcon={<Camera className="w-3.5 h-3.5" />}
                          className="!bg-[#2d3748] !text-slate-200 border border-slate-600/60 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-[var(--color-surface-elevated)] shrink-0"
                        >
                          Kamera Live
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="danger"
                          size="xs"
                          onClick={stopCamera}
                          leftIcon={<X className="w-3.5 h-3.5" />}
                          className="shrink-0"
                        >
                          Matikan Kamera
                        </Button>
                      )}
                    </div>
                  </div>

                  {cameraErrorNotice && (
                    <div className="px-3 py-2.5 rounded-[0.25rem] bg-rose-950/90 border border-rose-700 text-rose-200 text-[11px] flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div className="flex-1">{cameraErrorNotice}</div>
                    </div>
                  )}

                  {isCameraActive && (
                    <div className="relative aspect-video bg-black rounded-[0.25rem] overflow-hidden border border-slate-700">
                      <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
                      <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
                        <div className="w-full max-w-[280px] sm:max-w-xs h-24 sm:h-28 border-2 border-emerald-400 rounded-[0.25rem] relative overflow-hidden bg-emerald-950/10">
                          <div className="w-full h-0.5 bg-emerald-400 absolute top-1/2 -translate-y-1/2" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ketik ID / Nomor Seri (SN) (Tekan Enter atau klik Tambah untuk multi-item)
                  </label>
                  <div className="flex gap-2">
                    <input
                      ref={singleKodeRef}
                      type="text"
                      required={scannedList.length === 0}
                      placeholder="Masukkan SN atau scan barcode..."
                      value={singleKodeInput}
                      onChange={(e) => setSingleKodeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSingleSN();
                        }
                      }}
                      className="flex-1 px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono font-bold"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      onClick={handleAddSingleSN}
                      leftIcon={<Plus className="w-4 h-4" />}
                      className="shrink-0 font-bold"
                    >
                      Tambah
                    </Button>
                  </div>
                </div>

                {scannedList.length > 0 && (
                  <div className="p-3 bg-slate-50 ui-surface-modal-sub rounded-[0.75rem] border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                        Antrean Input ({scannedList.length} unit)
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() => setScannedList([])}
                        className="!text-rose-500 font-normal"
                      >
                        Kosongkan Antrean
                      </Button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1">
                      {scannedList.map((sn, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200"
                        >
                          {sn}
                          <IconButton
                            variant="ghost"
                            size="xs"
                            onClick={() => setScannedList((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label={`Hapus ${sn} dari antrean`}
                            className="!p-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-rose-500"
                          >
                            <X className="w-3 h-3" />
                          </IconButton>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mode 2: Bulk Auto N Units */}
            {inputMode === 'bulk_auto' && (
              <div className="p-3 bg-slate-50 ui-surface-modal-sub rounded-[0.75rem] border border-slate-200 space-y-2">
                <label className="block font-bold text-slate-800 dark:text-slate-200">
                  Jumlah Unit Otomatis Dihasilkan (N Unit)
                </label>
                <input
                  ref={autoCountRef}
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="[1-9][0-9]*"
                  value={autoCountInput}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setAutoCountInput(e.target.value.replace(/\D/g, ''))}
                  onBlur={() => { if (!autoCountInput || autoCountInput === '0') setAutoCountInput('10'); }}
                  className="w-full px-4 py-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono font-bold"
                />
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Sistem membuat {autoCountInput || '0'} ID berurutan dengan prefix &ldquo;{currentProduct?.prefix_id || 'ITEM-'}&rdquo; dalam 1 transaksi.
                </span>
              </div>
            )}

            {/* Mode 3: Quantity Non-SN */}
            {inputMode === 'quantity' && (
              <div className="p-3 bg-slate-50 ui-surface-modal-sub rounded-[0.75rem] border border-slate-200 space-y-2">
                <label className="block font-bold text-slate-800 dark:text-slate-200">
                  Jumlah Unit Masuk (Stok Jumlah)
                </label>
                <input
                  ref={quantityRef}
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="[1-9][0-9]*"
                  value={quantityInput}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setQuantityInput(e.target.value.replace(/\D/g, ''))}
                  onBlur={() => { if (!quantityInput || quantityInput === '0') setQuantityInput('10'); }}
                  className="w-full px-4 py-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono font-bold"
                />
              </div>
            )}

            {/* Mode 4: Cable Roll-Meter */}
            {inputMode === 'cable_roll' && (
              <div className="p-3 bg-slate-50 ui-surface-modal-sub rounded-[0.75rem] border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Jumlah Roll Kabel Masuk *
                    </label>
                    <input
                      ref={rollCountRef}
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="[1-9][0-9]*"
                      value={rollCountInput}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setRollCountInput(e.target.value.replace(/\D/g, ''))}
                      onBlur={() => { if (!rollCountInput || rollCountInput === '0') setRollCountInput('1'); }}
                      className="w-full px-4 py-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Panjang per Roll (meter) *
                    </label>
                    <input
                      ref={rollLengthRef}
                      type="number"
                      required
                      min="0.01"
                      step="0.01"
                      value={rollLengthInput}
                      onChange={(e) => setRollLengthInput(e.target.value)}
                      className="w-full px-4 py-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono font-bold tabular-nums"
                    />
                  </div>
                </div>

                {(currentProduct?.sumber_id === 'manual' || currentProduct?.sumber_id === 'scan_sn') && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Kode / Nomor Seri (SN) Roll Kustom (Opsional, pisahkan koma atau baris baru)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Kosongkan untuk dibuat otomatis dari prefix, atau ketik SN roll (contoh: ROLL-001, ROLL-002)"
                      value={customRollCodes}
                      onChange={(e) => setCustomRollCodes(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-[0.25rem] text-slate-900 dark:text-slate-100 font-mono"
                    />
                  </div>
                )}

                <div className="px-3 py-2.5 rounded-[0.25rem] bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    Estimasi Stok Kabel Masuk
                  </span>
                  {(() => {
                    const customCnt = customRollCodes.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean).length;
                    const cnt = customCnt > 0 ? customCnt : parseInt(rollCountInput, 10) || 0;
                    const len = parseFloat(rollLengthInput) || 0;
                    const totalM = Math.round(cnt * len * 100) / 100;
                    return (
                      <div className="text-right font-mono tabular-nums">
                        <div className="font-bold text-emerald-700 dark:text-emerald-400">
                          +{cnt} roll
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          +{totalM.toLocaleString('id-ID')} m · {len.toLocaleString('id-ID')} m/roll
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Attribution & WIB Time */}
            <TransactionAttributionFields
              mode="IN"
              actorId={actorId}
              onActorIdChange={setActorId}
              onBehalfReason={onBehalfReason}
              onBehalfReasonChange={setOnBehalfReason}
              occurredAtLocal={occurredAtLocal}
              onOccurredAtLocalChange={setOccurredAtLocal}
              onTimeValidationChange={setTimeError}
            />

            {/* Catatan Transaksi */}
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Catatan Transaksi / Nomor Surat Jalan PO (Opsional)
              </label>
              <input
                type="text"
                placeholder={`Contoh: Penerimaan PO-${examplePoYear}-001 dari Suplier Utama`}
                value={catatanInput}
                onChange={(e) => setCatatanInput(e.target.value)}
                className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-600/50">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => { stopCamera(); onClose(); }}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={submitting}
                className="px-5 font-bold"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Barang Masuk'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
