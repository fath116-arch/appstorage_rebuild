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
  Upload,
  Search
} from 'lucide-react';
import { stockApi } from '../../services/stockApi';
import { catalogApi, Produk } from '../../services/catalogApi';
import { useInventory } from '../../context/InventoryContext';
import { useAuth } from '../../context/AuthContext';
import { useSmartBarcodeScanner } from '../../hooks/useSmartBarcodeScanner';
import { useHardwareBarcodeScanner } from '../../hooks/useHardwareBarcodeScanner';
import { QuickBarcodeScanModal } from '../common/QuickBarcodeScanModal';
import { ScanCandidateBar } from '../common/ScanCandidateBar';
import { RawBarcodeCandidate, SmartSNCandidate } from '../../utils/scannerUtils';
import { getErrorMessage } from '../../utils/errorUtils';
import { getCurrentWibDateTimeLocalInput, getCurrentWibYear, wibLocalInputToUtcIso } from '../../utils/timezone';
import { TransactionAttributionFields } from './TransactionAttributionFields';
import { shakeFormInvalidFields, triggerFieldShake } from '../../utils/formValidation';
import { AlertBanner } from '../common/AlertBanner';
import { Button, IconButton } from '../common/Button';
import { Input, Select, Textarea } from '../common/FormControls';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../common/Modal';
import { Spinner } from '../common/Spinner';
import { Segmented } from '../common/Tabs';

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
  const [kondisiInput, setKondisiInput] = useState<'Baik' | 'Terpakai' | 'Rusak'>('Baik');
  const [catatanKondisiInput, setCatatanKondisiInput] = useState<string>('');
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
      setKondisiInput('Baik');
      setCatatanKondisiInput('');
      setCameraErrorNotice(null);
      setIsCameraModalOpen(false);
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
    clearCandidates();
    setCameraErrorNotice(null);
    const p = contextProducts.find((item) => item.id === prodId);
    if (p) {
      applyProductMode(p);
    }
  };

  const isScanSn = currentProduct?.sumber_id === 'scan_sn';
  const productPolaRegex = isScanSn ? (currentProduct?.pola_id || '') : undefined;

  const queueScannedSN = async (
    cleanSN: string,
    source: 'camera' | 'photo',
    warningMessage?: string,
    replacePreviousSN?: string | null
  ) => {
    if (!cleanSN) return;

    if (scannedList.includes(cleanSN) && cleanSN !== replacePreviousSN) {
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

      setScannedList((prev) => {
        const filtered = replacePreviousSN ? prev.filter((item) => item !== replacePreviousSN) : prev;
        return filtered.includes(cleanSN) ? filtered : [...filtered, cleanSN];
      });

      if (warningMessage) {
        setCameraErrorNotice(warningMessage);
        showToast(warningMessage, 'warning');
      } else {
        setCameraErrorNotice(null);
        showToast(
          source === 'photo'
            ? `SN [${cleanSN}] berhasil diekstrak dari foto.`
            : `[${cleanSN}] berhasil discan dari kamera.`,
          'success'
        );
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);

  const {
    isPhotoScanning,
    beepEnabled,
    lastCandidates,
    setLastCandidates,
    selectedCandidateValue,
    setSelectedCandidateValue,
    clearCandidates,
    evaluateCandidates,
    evaluateRawCode,
    handlePhotoUpload
  } = useSmartBarcodeScanner({
    isOpen,
    productPolaRegex,
    productName: currentProduct?.nama,
    isProductContext: Boolean(currentProduct),
    onSelectResult: (result, source) => {
      void queueScannedSN(result.selected.cleanValue, source, result.warningMessage);
    },
    onPhotoStart: () => setCameraErrorNotice(null),
    onScanError: (msg) => {
      showToast(msg, 'error');
      setCameraErrorNotice(msg);
    }
  });

  const handlePopupCandidates = (candidates: RawBarcodeCandidate[], source: 'camera' | 'photo') => {
    const result = evaluateCandidates(candidates);
    if (!result) return;
    setLastCandidates(result.candidates);
    setSelectedCandidateValue(result.selected.cleanValue);
    void queueScannedSN(result.selected.cleanValue, source, result.warningMessage);
  };

  const handleSwitchCandidate = async (candidate: SmartSNCandidate) => {
    const previous = selectedCandidateValue;
    setSelectedCandidateValue(candidate.cleanValue);
    let warning: string | undefined;
    if (candidate.matchLevel === 'sn_pattern' && isScanSn && productPolaRegex) {
      warning = `Barcode "${candidate.cleanValue}" cocok dengan pola "${candidate.matchedPatternName}", berbeda dari pola produk ini — tetap diterima.`;
    } else if (candidate.matchLevel === 'heuristic_sn') {
      warning = isScanSn && productPolaRegex
        ? `Barcode "${candidate.cleanValue}" berbeda dari pola SN produk — tetap diterima. Periksa kembali kode sebelum menyimpan.`
        : `Barcode "${candidate.cleanValue}" belum cocok dengan pola aktif di SN Patterns — tetap diterima.`;
    } else if (candidate.matchLevel === 'fallback_raw') {
      warning = `Barcode "${candidate.cleanValue}" terlihat seperti ${candidate.hintLabel.toLowerCase()}, namun tetap diterima. Pastikan ini memang SN produk.`;
    }
    await queueScannedSN(candidate.cleanValue, 'photo', warning, previous);
  };

  useHardwareBarcodeScanner({
    enabled: isOpen && !isCameraModalOpen && inputMode === 'single_scan',
    beepOnScan: beepEnabled,
    ignoreInsideInputs: false,
    onScan: (code) => {
      const smart = evaluateRawCode(code);
      if (smart) {
        setSelectedCandidateValue(smart.selected.cleanValue);
        void queueScannedSN(smart.selected.cleanValue, 'camera', smart.warningMessage);
        return;
      }
      const cleaned = isScanSn ? code.trim().toUpperCase() : code.trim();
      if (cleaned) {
        void queueScannedSN(cleaned, 'camera');
      }
    }
  });

  if (!isOpen) return null;

  const handleAddSingleSN = async () => {
    const raw = singleKodeInput.trim();
    if (!raw) return;
    const clean = isScanSn ? raw.toUpperCase() : raw;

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

      let patternWarning: string | null = null;
      if (currentProduct?.pola_id) {
        try {
          const regex = isScanSn ? new RegExp(currentProduct.pola_id.trim(), 'i') : new RegExp(currentProduct.pola_id);
          if (!regex.test(clean)) {
            if (isScanSn) {
              patternWarning = `ID "${clean}" berbeda dari pola SN produk (${currentProduct.pola_id}) — tetap diterima.`;
            } else {
              showToast(`Format ID tidak cocok dengan pola: ${currentProduct.pola_id}`, 'error');
              return;
            }
          }
        } catch {
          if (isScanSn) {
            patternWarning = `Pola ID produk tidak valid (${currentProduct.pola_id}) — ID "${clean}" tetap diterima.`;
          } else {
            showToast(`Pola ID produk tidak valid: ${currentProduct.pola_id}`, 'error');
            return;
          }
        }
      }

      setScannedList((prev) => [...prev, clean]);
      setSingleKodeInput('');
      if (patternWarning) {
        setCameraErrorNotice(patternWarning);
        showToast(patternWarning, 'warning');
      } else {
        showToast(`${clean} ditambahkan ke antrean scan.`, 'success');
      }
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

        const conditionPayload = {
          kondisi: kondisiInput,
          catatan_kondisi: catatanKondisiInput.trim() || undefined
        };

        if (finalSNs.length === 1) {
          const res = await stockApi.inputSingleStock({
            ...attribution,
            ...conditionPayload,
            produk_id: Number(selectedProductId),
            box_id: selectedBoxId,
            kode_id: finalSNs[0],
            catatan: catatanInput.trim() || undefined
          });
          showToast(res.message, 'success');
        } else {
          const res = await stockApi.inputBulkStock({
            ...attribution,
            ...conditionPayload,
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
          kondisi: kondisiInput,
          catatan_kondisi: catatanKondisiInput.trim() || undefined,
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
          kondisi: kondisiInput,
          catatan_kondisi: catatanKondisiInput.trim() || undefined,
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
          kondisi: kondisiInput,
          catatan_kondisi: catatanKondisiInput.trim() || undefined,
          catatan: catatanInput.trim() || undefined
        });
        showToast(res.message, 'success');
      }

      await refreshData();
      setIsCameraModalOpen(false);
      onClose();
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const examplePoYear = getCurrentWibYear();

  const handleCloseModal = () => {
    setIsCameraModalOpen(false);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleCloseModal}
      size="lg"
      closeOnBackdrop={false}
      closeOnEsc={false}
      labelledBy="stock-input-modal-title"
    >
      <ModalHeader onClose={handleCloseModal}>
        <div className="flex items-center gap-2.5">
          <div className="p-2 ui-icon-tile border rounded-[0.75rem]">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h3 id="stock-input-modal-title" className="font-semibold text-fg text-base">
              Catat Barang Masuk
            </h3>
            <p className="text-xs text-fg-muted">
              Setiap transaksi mencatat ID Aktivitas unik &amp; waktu kejadian (WIB)
            </p>
          </div>
        </div>
      </ModalHeader>

      {loadingInitial ? (
        <ModalBody>
          <div className="p-8 text-center text-fg-muted text-xs">
            <Spinner size="lg" className="mx-auto mb-2 text-fg-muted" label="" />
            <span>Memuat daftar produk &amp; Storage Box...</span>
          </div>
        </ModalBody>
      ) : (
        <form onSubmit={handleSubmitStock} className="flex flex-col flex-1 min-h-0 text-xs">
          <ModalBody className="space-y-4">
            {/* Searchable Produk Filter + Produk + Box */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  size="sm"
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Cari nama produk, prefix kode, atau jenis katalog..."
                  className="pl-8 pr-3"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    1. Pilih Produk *
                  </label>
                  <Select
                    required
                    value={selectedProductId}
                    onChange={(e) => handleProductChange(Number(e.target.value))}
                    className="font-medium"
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
                  </Select>
                </div>

                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    2. Storage Box Tujuan *
                  </label>
                  <Select
                    mono
                    required
                    value={selectedBoxId}
                    onChange={(e) => setSelectedBoxId(e.target.value)}
                    className="font-semibold"
                  >
                    {contextBoxes.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.kode}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            {/* Banner Aturan ID Produk */}
            {currentProduct && (
              <div className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-fg block">
                    Aturan ID Produk: <code className="text-fg-sub">{currentProduct.sumber_id || 'otomatis'}</code>
                  </span>
                  <span className="text-xs text-fg-muted">
                    Mode Stok:{' '}
                    {currentProduct.mode_stok === 'roll_meter'
                      ? `Roll Kabel (${currentProduct.roll_length_default || 1000} m/roll)`
                      : currentProduct.mode_stok === 'per_id'
                        ? 'Item Ber-ID Fisik'
                        : 'Stok Jumlah (Non-SN)'}
                    {currentProduct.pola_id ? ` · Pola ID: ${currentProduct.pola_id}` : ''}
                  </span>
                </div>

                <Segmented<'single_scan' | 'bulk_auto' | 'quantity' | 'cable_roll'>
                  surface="dark"
                  size="xs"
                  ariaLabel="Mode input stok"
                  value={inputMode}
                  onChange={setInputMode}
                  highlightClassName="bg-accent-solid ui-shadow-1"
                  itemClassName="!text-xs !font-semibold"
                  items={
                    currentProduct.mode_stok === 'roll_meter'
                      ? [{ value: 'cable_roll', label: 'Input Roll Kabel' }]
                      : [
                          {
                            value: 'single_scan',
                            label: 'Scan / Manual ID',
                            disabled: currentProduct.sumber_id === 'tanpa_id',
                          },
                          {
                            value: 'bulk_auto',
                            label: 'Auto N-Unit',
                            disabled: currentProduct.sumber_id !== 'otomatis',
                          },
                          {
                            value: 'quantity',
                            label: 'Stok Jumlah',
                            disabled: currentProduct.sumber_id !== 'tanpa_id',
                          },
                        ]
                  }
                />
              </div>
            )}

            {/* Mode 1: Scan Beruntun / Manual ID */}
            {inputMode === 'single_scan' && (
              <div className="space-y-3">
                <div className="p-3 bg-modal-header-bg text-on-modal-header rounded-[var(--radius-inner)] space-y-3 border border-modal-header-border ui-shadow-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold flex items-center gap-1.5 text-xs text-on-modal-header">
                      <QrCode className="w-4 h-4" /> Pemindai Barcode / QR Label
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-on-solid bg-accent-solid hover:bg-accent-solid-hover rounded-full cursor-pointer transition-all flex items-center gap-1.5 shrink-0">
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

                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => {
                          setCameraErrorNotice(null);
                          setIsCameraModalOpen(true);
                        }}
                        leftIcon={<Camera className="w-3.5 h-3.5" />}
                        className="!bg-header-chip-bg !text-header-chip-fg border !border-header-chip-border [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!brightness-125 shrink-0"
                      >
                        Kamera Live
                      </Button>
                    </div>
                  </div>

                  {cameraErrorNotice && (
                    <AlertBanner
                      variant={cameraErrorNotice.includes('tetap diterima') ? 'warning' : 'danger'}
                      onDismiss={() => setCameraErrorNotice(null)}
                      dismissAriaLabel="Tutup pesan scan"
                      className="px-3 py-2.5 text-xs"
                    >
                      {cameraErrorNotice}
                    </AlertBanner>
                  )}
                </div>

                <QuickBarcodeScanModal
                  isOpen={isCameraModalOpen}
                  onClose={() => setIsCameraModalOpen(false)}
                  captureRawMode
                  autoStartCamera
                  showSnapshotButton
                  allowHardwareScanner={false}
                  title="Kamera Live — Barang Masuk"
                  subtitle="Arahkan label ke kamera atau tekan Potret & Baca untuk label banyak barcode"
                  onDetectedCandidates={handlePopupCandidates}
                />

                <ScanCandidateBar
                  candidates={lastCandidates}
                  selectedValue={selectedCandidateValue}
                  onSelect={(cand) => void handleSwitchCandidate(cand)}
                  onDismiss={clearCandidates}
                />

                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Ketik ID / Nomor Seri (SN) (Tekan Enter atau klik Tambah untuk multi-item)
                  </label>
                  <div className="flex gap-2">
                    <Input
                      ref={singleKodeRef}
                      mono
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
                      className="flex-1 min-w-0 font-semibold"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      onClick={handleAddSingleSN}
                      leftIcon={<Plus className="w-4 h-4" />}
                      className="shrink-0 font-semibold"
                    >
                      Tambah
                    </Button>
                  </div>
                </div>

                {scannedList.length > 0 && (
                  <div className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-fg tabular-nums">
                        Antrean Input ({scannedList.length} unit)
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() => setScannedList([])}
                        className="!text-danger font-normal"
                      >
                        Kosongkan Antrean
                      </Button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1">
                      {scannedList.map((sn, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-nested border border-line font-mono text-xs font-semibold text-fg"
                        >
                          {sn}
                          <IconButton
                            variant="ghost"
                            size="xs"
                            onClick={() => setScannedList((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label={`Hapus ${sn} dari antrean`}
                            className="!p-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-danger"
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
              <div className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle space-y-2">
                <label className="block font-semibold text-fg-label">
                  Jumlah Unit Otomatis Dihasilkan (N Unit)
                </label>
                <Input
                  ref={autoCountRef}
                  mono
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="[1-9][0-9]*"
                  value={autoCountInput}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setAutoCountInput(e.target.value.replace(/\D/g, ''))}
                  onBlur={() => { if (!autoCountInput || autoCountInput === '0') setAutoCountInput('10'); }}
                  className="font-semibold"
                />
                <span className="text-xs text-fg-muted block">
                  Sistem membuat {autoCountInput || '0'} ID berurutan dengan prefix &ldquo;{currentProduct?.prefix_id || 'ITEM-'}&rdquo; dalam 1 transaksi.
                </span>
              </div>
            )}

            {/* Mode 3: Quantity Non-SN */}
            {inputMode === 'quantity' && (
              <div className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle space-y-2">
                <label className="block font-semibold text-fg-label">
                  Jumlah Unit Masuk (Stok Jumlah)
                </label>
                <Input
                  ref={quantityRef}
                  mono
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="[1-9][0-9]*"
                  value={quantityInput}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setQuantityInput(e.target.value.replace(/\D/g, ''))}
                  onBlur={() => { if (!quantityInput || quantityInput === '0') setQuantityInput('10'); }}
                  className="font-semibold"
                />
              </div>
            )}

            {/* Mode 4: Cable Roll-Meter */}
            {inputMode === 'cable_roll' && (
              <div className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-fg-label mb-1">
                      Jumlah Roll Kabel Masuk *
                    </label>
                    <Input
                      ref={rollCountRef}
                      mono
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="[1-9][0-9]*"
                      value={rollCountInput}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setRollCountInput(e.target.value.replace(/\D/g, ''))}
                      onBlur={() => { if (!rollCountInput || rollCountInput === '0') setRollCountInput('1'); }}
                      className="font-semibold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-fg-label mb-1">
                      Panjang per Roll (meter) *
                    </label>
                    <Input
                      ref={rollLengthRef}
                      mono
                      type="number"
                      required
                      min="0.01"
                      step="0.01"
                      value={rollLengthInput}
                      onChange={(e) => setRollLengthInput(e.target.value)}
                      className="font-semibold tabular-nums"
                    />
                  </div>
                </div>

                {(currentProduct?.sumber_id === 'manual' || currentProduct?.sumber_id === 'scan_sn') && (
                  <div>
                    <label className="block font-semibold text-fg-label mb-1">
                      Kode / Nomor Seri (SN) Roll Kustom (Opsional, pisahkan koma atau baris baru)
                    </label>
                    <Textarea
                      mono
                      radius="sm"
                      rows={2}
                      placeholder="Kosongkan untuk dibuat otomatis dari prefix, atau ketik SN roll (contoh: ROLL-001, ROLL-002)"
                      value={customRollCodes}
                      onChange={(e) => setCustomRollCodes(e.target.value)}
                    />
                  </div>
                )}

                <div className="px-3 py-2.5 rounded-[0.25rem] bg-inset border border-line flex items-center justify-between gap-2 text-xs">
                  <span className="text-fg-label font-medium">
                    Estimasi Stok Kabel Masuk
                  </span>
                  {(() => {
                    const customCnt = customRollCodes.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean).length;
                    const cnt = customCnt > 0 ? customCnt : parseInt(rollCountInput, 10) || 0;
                    const len = parseFloat(rollLengthInput) || 0;
                    const totalM = Math.round(cnt * len * 100) / 100;
                    return (
                      <div className="text-right font-mono tabular-nums">
                        <div className="font-semibold text-inflow">
                          +{cnt} roll
                        </div>
                        <div className="text-xs text-fg-muted">
                          +{totalM.toLocaleString('id-ID')} m · {len.toLocaleString('id-ID')} m/roll
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Kondisi Barang Masuk */}
            <div className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="block font-semibold text-fg-label">
                    Kondisi Barang Masuk *
                  </label>
                  <span className="text-xs text-fg-muted">
                    Pilih Normal, Terpakai, atau Rusak saat barang dicatat masuk.
                  </span>
                </div>
                <Segmented<'Baik' | 'Terpakai' | 'Rusak'>
                  surface="inset"
                  size="xs"
                  ariaLabel="Kondisi barang masuk"
                  value={kondisiInput}
                  onChange={setKondisiInput}
                  items={[
                    { value: 'Baik', label: 'Normal' },
                    { value: 'Terpakai', label: 'Terpakai' },
                    { value: 'Rusak', label: 'Rusak' }
                  ]}
                />
              </div>

              {(kondisiInput === 'Terpakai' || kondisiInput === 'Rusak') && (
                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Catatan Kondisi ({kondisiInput}) — Opsional
                  </label>
                  <Input
                    type="text"
                    placeholder={
                      kondisiInput === 'Rusak'
                        ? 'Contoh: Adaptor mati / port LAN tidak berfungsi'
                        : 'Contoh: Bekas proyek cluster A, siap pakai ulang'
                    }
                    value={catatanKondisiInput}
                    onChange={(e) => setCatatanKondisiInput(e.target.value)}
                  />
                </div>
              )}
            </div>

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
              <label className="block font-semibold text-fg-label mb-1">
                Catatan Transaksi / Nomor Surat Jalan PO (Opsional)
              </label>
              <Input
                type="text"
                placeholder={`Contoh: Penerimaan PO-${examplePoYear}-001 dari Suplier Utama`}
                value={catatanInput}
                onChange={(e) => setCatatanInput(e.target.value)}
              />
            </div>

          </ModalBody>

          <ModalFooter>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleCloseModal}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={submitting}
              className="px-5 font-semibold"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Barang Masuk'}
            </Button>
          </ModalFooter>
        </form>
      )}
    </Modal>
  );
};
