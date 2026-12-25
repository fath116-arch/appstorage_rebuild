/**
 * Stock Output Modal (Catat Barang Keluar — Canonical Single Catalog v1.4.0)
 * Mendukung pencarian 300ms (SN/Produk/Box), Scan Foto/Kamera, Keranjang Keluar Multi-Item,
 * Mode Stok Jumlah (TANPA_ID), Pengeluaran Kabel (Roll Utuh atau Meter FIFO), Atas Nama + Alasan, & Waktu Kejadian WIB.
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Segmented } from './common/Tabs';
import { AlertBanner } from './common/AlertBanner';
import { Button, IconButton } from './common/Button';
import { EmptyState } from './common/EmptyState';
import { Input, Select, Textarea } from './common/FormControls';
import { Modal, ModalBody, ModalFooter } from './common/Modal';
import {
  X,
  ArrowUpRight,
  FileCheck,
  Camera,
  QrCode,
  Search,
  Upload,
  Plus,
  Trash2,
  ShoppingCart,
  Package,
  Ruler
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { SearchStockItemResult, stockApi } from '../services/stockApi';
import { useSmartBarcodeScanner } from '../hooks/useSmartBarcodeScanner';
import { useHardwareBarcodeScanner } from '../hooks/useHardwareBarcodeScanner';
import { QuickBarcodeScanModal } from './common/QuickBarcodeScanModal';
import { ScanCandidateBar } from './common/ScanCandidateBar';
import { RawBarcodeCandidate, SmartSNCandidate } from '../utils/scannerUtils';
import { getErrorMessage } from '../utils/errorUtils';
import { getCurrentWibDateTimeLocalInput, getCurrentWibYear, wibLocalInputToUtcIso } from '../utils/timezone';
import { TransactionAttributionFields } from './stock/TransactionAttributionFields';
import { shakeFormInvalidFields } from '../utils/formValidation';

interface OutputCartEntry {
  key: string;
  kind: 'per_id' | 'quantity' | 'cable_meter' | 'cable_roll';
  itemId?: string;
  kodeId?: string;
  produkId: number;
  boxId?: string;
  boxKode?: string;
  namaProduk: string;
  jumlah: number;
  unit: string;
}

interface StockInOutModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialItem?: { kode_id?: string; produk_id?: number } | null;
  onSuccessPrint?: (txData: {
    type: 'IN' | 'OUT';
    itemName: string;
    itemSku: string;
    quantity: number;
    unit: string;
    referenceNumber: string;
    recipientOrDestination: string;
    performedBy: string;
    notes: string;
    date: string;
  }) => void;
}

export const StockInOutModal: React.FC<StockInOutModalProps> = ({
  isOpen,
  onClose,
  initialItem,
  onSuccessPrint
}) => {
  const { user } = useAuth();
  const { products, boxes, refreshData, showToast } = useInventory();

  // Primary search (300ms debounce)
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchStockItemResult[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);

  // Output Cart
  const [cart, setCart] = useState<OutputCartEntry[]>([]);

  // Non-SN / TANPA_ID alternative selector
  const [nonSnProductId, setNonSnProductId] = useState<number | ''>('');
  const [nonSnBoxId, setNonSnBoxId] = useState<string>('');
  const [nonSnQty, setNonSnQty] = useState<string>('1');

  // Cable roll-meter selector (Roll Utuh vs Meter FIFO)
  const [cableProdId, setCableProdId] = useState<number | ''>('');
  const [cableOutMode, setCableOutMode] = useState<'meter_fifo' | 'roll_utuh'>('meter_fifo');
  const [cableMeters, setCableMeters] = useState<string>('10');
  const [cableRollsCount, setCableRollsCount] = useState<string>('1');

  // Metadata & Attribution
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [recipientDestination, setRecipientDestination] = useState<string>('');
  const [outKondisi, setOutKondisi] = useState<'Baik' | 'Terpakai' | 'Rusak'>('Baik');
  const [outCatatanKondisi, setOutCatatanKondisi] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [actorId, setActorId] = useState<string>('');
  const [onBehalfReason, setOnBehalfReason] = useState<string>('');
  const [occurredAtLocal, setOccurredAtLocal] = useState<string>(() => getCurrentWibDateTimeLocalInput());
  const [timeError, setTimeError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Products with mode_stok === 'jumlah' (or sumber_id === 'tanpa_id')
  const quantityProducts = useMemo(() => {
    return products.filter((p) => p.mode_stok === 'jumlah' || p.sumber_id === 'tanpa_id');
  }, [products]);

  const cableProducts = useMemo(() => {
    return products.filter((p) => p.mode_stok === 'roll_meter');
  }, [products]);

  const selectedCableProduct = useMemo(() => {
    return cableProducts.find((p) => p.id === Number(cableProdId)) || null;
  }, [cableProducts, cableProdId]);

  const selectedNonSnProduct = useMemo(() => {
    return quantityProducts.find((p) => p.id === Number(nonSnProductId)) || null;
  }, [quantityProducts, nonSnProductId]);

  const availableBoxesForNonSn = useMemo(() => {
    if (!selectedNonSnProduct) return [];
    return selectedNonSnProduct.sebaran_box || [];
  }, [selectedNonSnProduct]);

  const maxAvailNonSnBox = useMemo(() => {
    if (!selectedNonSnProduct) return 0;
    if (nonSnBoxId && availableBoxesForNonSn.length > 0) {
      const b = availableBoxesForNonSn.find((sb) => sb.box_id === nonSnBoxId);
      return b ? Number(b.jumlah || 0) : 0;
    }
    return Number(selectedNonSnProduct.total_stok || 0);
  }, [selectedNonSnProduct, nonSnBoxId, availableBoxesForNonSn]);

  // Reset form on open
  useEffect(() => {
    if (!isOpen) return;
    const year = getCurrentWibYear();
    setSearchQuery(initialItem?.kode_id || '');
    setSearchResults([]);
    setCart([]);
    setScanFeedback(null);
    setReferenceNumber(`TCK-${year}-${Math.floor(1000 + Math.random() * 9000)}`);
    setRecipientDestination('');
    setOutKondisi('Baik');
    setOutCatatanKondisi('');
    setNotes('');
    setActorId(user?.id || '');
    setOnBehalfReason('');
    setOccurredAtLocal(getCurrentWibDateTimeLocalInput());
    setNonSnQty('1');
    setCableMeters('10');
    setCableRollsCount('1');
    setCableOutMode('meter_fifo');

    if (initialItem?.produk_id) {
      const initProd = products.find((p) => p.id === initialItem.produk_id);
      if (initProd?.mode_stok === 'roll_meter') {
        setCableProdId(initProd.id);
      } else if (initProd && (initProd.mode_stok === 'jumlah' || initProd.sumber_id === 'tanpa_id')) {
        setNonSnProductId(initProd.id);
      }
    }

    if (quantityProducts.length > 0 && !initialItem?.produk_id) {
      setNonSnProductId(quantityProducts[0].id);
    } else if (quantityProducts.length === 0) {
      setNonSnProductId('');
    }

    if (cableProducts.length > 0 && (!initialItem?.produk_id || !cableProducts.some((c) => c.id === initialItem.produk_id))) {
      setCableProdId(cableProducts[0].id);
    } else if (cableProducts.length === 0) {
      setCableProdId('');
    }
  }, [isOpen, initialItem?.kode_id, initialItem?.produk_id, user?.id, quantityProducts.length, cableProducts.length]);

  useEffect(() => {
    if (availableBoxesForNonSn.length > 0) {
      setNonSnBoxId(availableBoxesForNonSn[0].box_id);
    } else if (boxes.length > 0) {
      setNonSnBoxId(boxes[0].id);
    } else {
      setNonSnBoxId('');
    }
  }, [selectedNonSnProduct?.id, availableBoxesForNonSn.length]);

  // 300ms debounced search
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await stockApi.searchItems(searchQuery.trim());
        setSearchResults(res);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [isOpen, searchQuery]);

  const addPerIdItemToCart = useCallback((item: SearchStockItemResult) => {
    if (!item.selectable) {
      const reason = item.unselectableReason || `Item "${item.kode_id}" tidak tersedia (${item.status}).`;
      setScanFeedback({ type: 'error', message: reason });
      showToast(reason, 'error');
      return;
    }

    const key = `id-${item.id}`;
    if (cart.some((c) => c.key === key)) {
      showToast(`SN ${item.kode_id} sudah ada di Keranjang Keluar.`, 'warning');
      return;
    }

    setCart((prev) => [
      ...prev,
      {
        key,
        kind: 'per_id',
        itemId: item.id,
        kodeId: item.kode_id,
        produkId: item.produk_id,
        boxId: item.box_id,
        boxKode: item.box_kode,
        namaProduk: item.nama_produk,
        jumlah: 1,
        unit: item.tipe_stok || 'unit'
      }
    ]);
    setScanFeedback({
      type: 'success',
      message: `[${item.kode_id}] ${item.nama_produk} ditambahkan ke Keranjang Keluar.`
    });
  }, [cart, showToast]);

  const lookupAndAddCode = useCallback(async (cleanCode: string, warningMessage?: string) => {
    const code = cleanCode.trim();
    if (!code) {
      const msg = 'Barcode tidak terbaca. Foto ulang dengan pencahayaan yang cukup.';
      setScanFeedback({ type: 'error', message: msg });
      showToast(msg, 'error');
      return;
    }

    setSearchQuery(code);
    try {
      const matches = await stockApi.searchItems(code);
      setSearchResults(matches);

      const exact = matches.find((m) => m.kode_id.toLowerCase() === code.toLowerCase());
      const target = exact || (matches.length === 1 ? matches[0] : null);

      if (!target) {
        const baseMsg = matches.length === 0
          ? `SN "${code}" tidak ditemukan di database stok.`
          : `Ditemukan ${matches.length} kandidat untuk "${code}". Pilih langsung dari daftar di bawah.`;
        const msg = warningMessage ? `${warningMessage} (${baseMsg})` : baseMsg;
        setScanFeedback({ type: matches.length === 0 ? 'warning' : 'warning', message: msg });
        showToast(msg, matches.length === 0 ? 'warning' : 'info');
        return;
      }

      addPerIdItemToCart(target);
      if (warningMessage) {
        setScanFeedback({ type: 'warning', message: `${warningMessage} Item [${target.kode_id}] tetap ditambahkan ke Keranjang Keluar.` });
        showToast(warningMessage, 'warning');
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    }
  }, [addPerIdItemToCart, showToast]);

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
    isProductContext: false,
    stopOnDetect: true,
    onSelectResult: (result) => {
      void lookupAndAddCode(result.selected.cleanValue, result.warningMessage);
    },
    onPhotoStart: () => setScanFeedback(null),
    onScanError: (msg) => {
      showToast(msg, 'error');
      setScanFeedback({ type: 'error', message: msg });
    }
  });

  const handlePopupCandidates = useCallback((candidates: RawBarcodeCandidate[]) => {
    const result = evaluateCandidates(candidates);
    if (!result) return;
    setLastCandidates(result.candidates);
    setSelectedCandidateValue(result.selected.cleanValue);
    void lookupAndAddCode(result.selected.cleanValue, result.warningMessage);
  }, [evaluateCandidates, lookupAndAddCode, setLastCandidates, setSelectedCandidateValue]);

  const handleScannedCode = useCallback(async (rawCode: string) => {
    const smart = evaluateRawCode(rawCode);
    if (smart) {
      setSelectedCandidateValue(smart.selected.cleanValue);
      await lookupAndAddCode(smart.selected.cleanValue, smart.warningMessage);
      return;
    }
    await lookupAndAddCode(rawCode);
  }, [evaluateRawCode, lookupAndAddCode, setSelectedCandidateValue]);

  const handleSwitchCandidate = useCallback(async (candidate: SmartSNCandidate) => {
    setSelectedCandidateValue(candidate.cleanValue);
    let warning: string | undefined;
    if (candidate.matchLevel === 'heuristic_sn') {
      warning = `Barcode "${candidate.cleanValue}" belum cocok dengan pola aktif di SN Patterns — tetap digunakan.`;
    } else if (candidate.matchLevel === 'fallback_raw') {
      warning = `Barcode "${candidate.cleanValue}" terlihat seperti ${candidate.hintLabel.toLowerCase()}, namun tetap digunakan.`;
    }
    await lookupAndAddCode(candidate.cleanValue, warning);
  }, [lookupAndAddCode, setSelectedCandidateValue]);

  useHardwareBarcodeScanner({
    enabled: isOpen && !isCameraModalOpen,
    beepOnScan: beepEnabled,
    ignoreInsideInputs: false,
    onScan: (code) => {
      const cleaned = code.trim();
      if (cleaned) {
        void handleScannedCode(cleaned);
      }
    }
  });

  if (!isOpen) return null;

  const handleClose = () => {
    setIsCameraModalOpen(false);
    onClose();
  };

  const handleAddNonSnToCart = () => {
    if (!selectedNonSnProduct || !nonSnBoxId) {
      showToast('Pilih Produk dan Box untuk mode tanpa SN.', 'warning');
      return;
    }
    const qty = parseInt(nonSnQty, 10) || 0;
    if (qty <= 0) {
      showToast('Isi jumlah keluar lebih dari 0.', 'warning');
      return;
    }

    const alreadyInCart = cart
      .filter((c) => c.kind === 'quantity' && c.produkId === selectedNonSnProduct.id && c.boxId === nonSnBoxId)
      .reduce((sum, c) => sum + c.jumlah, 0);

    if (qty + alreadyInCart > maxAvailNonSnBox) {
      showToast(`Stok tidak cukup. Tersedia ${maxAvailNonSnBox} ${selectedNonSnProduct.tipe_stok || 'unit'}.`, 'error');
      return;
    }

    const boxObj = boxes.find((b) => b.id === nonSnBoxId);
    const key = `qty-${selectedNonSnProduct.id}-${nonSnBoxId}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, jumlah: c.jumlah + qty } : c));
      }
      return [
        ...prev,
        {
          key,
          kind: 'quantity',
          produkId: selectedNonSnProduct.id,
          boxId: nonSnBoxId,
          boxKode: boxObj?.kode || nonSnBoxId,
          namaProduk: selectedNonSnProduct.nama,
          jumlah: qty,
          unit: selectedNonSnProduct.tipe_stok || 'unit'
        }
      ];
    });
    setNonSnQty('1');
  };

  const handleAddCableToCart = () => {
    if (!selectedCableProduct) {
      showToast('Pilih Produk Kabel terlebih dahulu.', 'warning');
      return;
    }

    if (cableOutMode === 'roll_utuh') {
      const rollCount = parseInt(cableRollsCount, 10) || 0;
      const availFullRolls = selectedCableProduct.cable_summary?.roll_utuh ?? 0;
      if (rollCount <= 0) {
        showToast('Jumlah roll utuh keluar harus lebih besar dari 0.', 'warning');
        return;
      }
      const alreadyRolls = cart
        .filter((c) => c.kind === 'cable_roll' && c.produkId === selectedCableProduct.id)
        .reduce((sum, c) => sum + c.jumlah, 0);
      if (availFullRolls > 0 && rollCount + alreadyRolls > availFullRolls) {
        showToast(`Hanya tersedia ${availFullRolls} roll utuh siap keluar.`, 'error');
        return;
      }

      const key = `cable-roll-${selectedCableProduct.id}`;
      setCart((prev) => {
        const existing = prev.find((c) => c.key === key);
        if (existing) {
          return prev.map((c) => (c.key === key ? { ...c, jumlah: c.jumlah + rollCount } : c));
        }
        return [
          ...prev,
          {
            key,
            kind: 'cable_roll',
            produkId: selectedCableProduct.id,
            boxKode: 'Roll Utuh',
            namaProduk: selectedCableProduct.nama,
            jumlah: rollCount,
            unit: 'roll'
          }
        ];
      });
      setCableRollsCount('1');
      return;
    }

    const rawMeters = parseFloat(cableMeters);
    const meters = Math.round((Number.isFinite(rawMeters) ? rawMeters : 0) * 100) / 100;
    if (meters <= 0) {
      showToast('Isi panjang kabel keluar dengan angka lebih dari 0 meter.', 'warning');
      return;
    }

    const key = `cable-meter-${selectedCableProduct.id}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) =>
          c.key === key ? { ...c, jumlah: Math.round((c.jumlah + meters) * 100) / 100 } : c
        );
      }
      return [
        ...prev,
        {
          key,
          kind: 'cable_meter',
          produkId: selectedCableProduct.id,
          boxKode: 'FIFO Otomatis',
          namaProduk: selectedCableProduct.nama,
          jumlah: meters,
          unit: 'meter'
        }
      ];
    });
    setCableMeters('10');
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (cart.length === 0) {
      showToast('Keranjang Keluar masih kosong. Tambahkan minimal 1 barang.', 'warning');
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

    const occurredIso = wibLocalInputToUtcIso(occurredAtLocal);
    const standardEntries = cart.filter((c) => c.kind === 'per_id' || c.kind === 'quantity');
    const cableMeterEntries = cart.filter((c) => c.kind === 'cable_meter');
    const cableRollEntries = cart.filter((c) => c.kind === 'cable_roll');

    setSubmitting(true);
    try {
      let lastActivityId = '';
      let anyAlert = false;
      const messages: string[] = [];

      const conditionLabel = outKondisi === 'Baik' ? 'Normal' : outKondisi;
      const mergedNote = [
        notes.trim(),
        outKondisi !== 'Baik'
          ? `[Kondisi: ${conditionLabel}${outCatatanKondisi.trim() ? ` — ${outCatatanKondisi.trim()}` : ''}]`
          : ''
      ].filter(Boolean).join(' ') || undefined;

      if (standardEntries.length > 0) {
        const payloadItems = standardEntries.map((c) =>
          c.kind === 'per_id'
            ? { itemId: c.itemId, kodeId: c.kodeId, produkId: c.produkId }
            : { produkId: c.produkId, boxId: c.boxId, jumlah: c.jumlah }
        );
        const res = await stockApi.outBulk({
          items: payloadItems,
          actor_id: actorId || user?.id,
          on_behalf_reason: isOnBehalf ? onBehalfReason.trim() : undefined,
          occurred_at: occurredIso,
          reference_number: referenceNumber.trim() || undefined,
          recipient_destination: recipientDestination.trim() || 'Pekerjaan Lapangan',
          kondisi: outKondisi,
          catatan_kondisi: outCatatanKondisi.trim() || undefined,
          catatan: notes.trim() || undefined
        });
        if (res.activityId) lastActivityId = res.activityId;
        if (res.lowStockAlert) anyAlert = true;
        if (res.message) messages.push(res.message);
      }

      for (const ce of cableMeterEntries) {
        const res = await stockApi.consumeCable({
          produk_id: ce.produkId,
          meters: ce.jumlah,
          actor_id: actorId || user?.id,
          on_behalf_reason: isOnBehalf ? onBehalfReason.trim() : undefined,
          occurred_at: occurredIso,
          reference_number: referenceNumber.trim() || undefined,
          recipient_destination: recipientDestination.trim() || 'Pekerjaan Lapangan',
          catatan: mergedNote
        });
        if (res.id_aktivitas) lastActivityId = res.id_aktivitas;
        if (res.stok_minus) {
          anyAlert = true;
          messages.push(
            `Pemakaian ${ce.namaProduk} (${res.requested_meters} m) dicatat dengan DEFISIT -${res.deficit_meters} m.`
          );
        } else {
          messages.push(`Pemakaian ${ce.namaProduk} (${res.requested_meters} m) berhasil dipotong FIFO.`);
        }
      }

      for (const cr of cableRollEntries) {
        const res = await stockApi.issueCableRolls({
          produk_id: cr.produkId,
          roll_count: cr.jumlah,
          actor_id: actorId || user?.id,
          on_behalf_reason: isOnBehalf ? onBehalfReason.trim() : undefined,
          occurred_at: occurredIso,
          reference_number: referenceNumber.trim() || undefined,
          recipient_destination: recipientDestination.trim() || 'Pekerjaan Lapangan',
          catatan: mergedNote
        });
        if (res.activityId) lastActivityId = res.activityId;
        messages.push(res.message || `Pengeluaran ${cr.jumlah} roll utuh ${cr.namaProduk} berhasil dicatat.`);
      }

      showToast(messages.join(' ') || 'Barang keluar berhasil dicatat.', anyAlert ? 'warning' : 'success');
      await refreshData();

      if (onSuccessPrint) {
        const first = cart[0];
        const totalQty = Math.round(cart.reduce((s, c) => s + c.jumlah, 0) * 100) / 100;
        const actorName = actorId && actorId !== user?.id ? recipientDestination || actorId : user?.name || 'Petugas IT';
        onSuccessPrint({
          type: 'OUT',
          itemName: cart.length === 1 ? first.namaProduk : `${cart.length} Item Data Barang`,
          itemSku: cart.length === 1 ? (first.kodeId || `PROD-${first.produkId}`) : `BULK-${cart.length}`,
          quantity: totalQty,
          unit: first.unit,
          referenceNumber: referenceNumber.trim() || lastActivityId || '-',
          recipientOrDestination: recipientDestination.trim() || 'Lokasi Lapangan',
          performedBy: actorName,
          notes: notes.trim(),
          date: occurredIso
        });
      }

      setIsCameraModalOpen(false);
      onClose();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const availFullRolls = selectedCableProduct?.cable_summary?.roll_utuh ?? 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      size="lg"
      className="!max-w-3xl"
      closeOnBackdrop={false}
      closeOnEsc={false}
      labelledBy="stock-inout-modal-title"
    >
      {/* Header */}
      <div className="px-5 sm:px-6 py-4 ui-modal-header border-b flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[0.75rem] border ui-header-icon flex items-center justify-center">
            <ArrowUpRight className="w-5 h-5" />
          </div>
          <div>
            <h2 id="stock-inout-modal-title" className="text-base font-semibold">Catat Barang Keluar</h2>
            <p className="text-xs text-slate-300">
              Cari SN / Produk / Box atau pindai barcode · Hanya item tersedia &amp; non-rusak
            </p>
          </div>
        </div>
        <IconButton
          variant="ghost"
          size="sm"
          onClick={handleClose}
          aria-label="Tutup"
          className="!text-slate-300 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-white [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-white/10"
        >
          <X className="w-5 h-5" />
        </IconButton>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-xs">
        <ModalBody className="space-y-4">
          {/* Primary Search + Scan Module */}
          <div className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-fg-label flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-fg-muted" />
                <span>Cari Item Tersedia atau Scan SN</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="px-2.5 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-on-solid bg-accent-solid hover:bg-accent-solid-hover rounded-full flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isPhotoScanning ? 'Membaca Foto...' : 'Scan Foto'}</span>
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
                    setScanFeedback(null);
                    setIsCameraModalOpen(true);
                  }}
                  leftIcon={<Camera className="w-3.5 h-3.5" />}
                >
                  Kamera Live
                </Button>
              </div>
            </div>

            <QuickBarcodeScanModal
              isOpen={isCameraModalOpen}
              onClose={() => setIsCameraModalOpen(false)}
              captureRawMode
              autoStartCamera
              showSnapshotButton
              allowHardwareScanner={false}
              title="Kamera Live — Barang Keluar"
              subtitle="Arahkan label ke kamera atau tekan Potret & Baca untuk label banyak barcode"
              onDetectedCandidates={handlePopupCandidates}
            />

            <ScanCandidateBar
              candidates={lastCandidates}
              selectedValue={selectedCandidateValue}
              onSelect={(cand) => void handleSwitchCandidate(cand)}
              onDismiss={clearCandidates}
            />

            <div className="relative">
              <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                type="text"
                placeholder="Ketik SN (contoh: ZTEGD...), nama produk, atau kode box..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (searchQuery.trim()) handleScannedCode(searchQuery);
                  }
                }}
                mono
                className="!pl-9 !pr-3"
              />
            </div>

            {scanFeedback && (
              <AlertBanner
                variant={
                  scanFeedback.type === 'success'
                    ? 'success'
                    : scanFeedback.type === 'error'
                    ? 'danger'
                    : 'warning'
                }
                icon={false}
                onDismiss={() => setScanFeedback(null)}
                dismissAriaLabel="Tutup notifikasi scan"
                className="p-2.5 items-center"
              >
                {scanFeedback.message}
              </AlertBanner>
            )}

            {/* Search results table */}
            <div className="border border-line rounded-[var(--radius-inner)] bg-surface-nested max-h-44 overflow-y-auto divide-y divide-line-subtle">
              {searching ? (
                <div className="p-4 text-center text-fg-muted">Mencari item di katalog...</div>
              ) : searchResults.length === 0 ? (
                <EmptyState
                  size="sm"
                  description={
                    searchQuery.trim()
                      ? `Tidak ada item cocok untuk "${searchQuery}".`
                      : 'Ketik kata kunci atau pilih dari daftar item ber-ID.'
                  }
                />
              ) : (
                searchResults.map((item) => {
                  const statusLabel =
                    item.status === 'aktif'
                      ? item.kondisi === 'Rusak'
                        ? 'Rusak'
                        : 'Tersedia'
                      : item.status === 'dipesan'
                      ? 'Dipesan'
                      : item.status === 'keluar'
                      ? 'Sudah Keluar'
                      : item.status;

                  const inCart = cart.some((c) => c.itemId === item.id);

                  return (
                    <div
                      key={item.id}
                      className={`p-2.5 flex items-center justify-between gap-2 transition-colors ${
                        !item.selectable ? 'opacity-70 bg-inset' : 'hover:bg-hover'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-fg">{item.kode_id}</span>
                          <span className="text-xs font-mono text-fg-muted">
                            · Box {item.box_kode}
                          </span>
                          <span
                            className={`text-xs font-mono font-semibold ${
                              item.selectable
                                ? 'text-success'
                                : 'text-danger'
                            }`}
                          >
                            · {statusLabel}
                          </span>
                        </div>
                        <div className="text-xs text-fg-sub truncate">
                          {item.nama_produk} · Kondisi: {item.kondisi}
                        </div>
                        {!item.selectable && item.unselectableReason && (
                          <div className="text-xs text-danger">
                            {item.unselectableReason}
                          </div>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant={inCart ? 'accent-soft' : item.selectable ? 'primary' : 'secondary'}
                        size="xs"
                        disabled={!item.selectable || inCart}
                        onClick={() => addPerIdItemToCart(item)}
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                        className="shrink-0 font-semibold"
                      >
                        {inCart ? 'Di Keranjang' : 'Pilih'}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Non-SN / TANPA_ID Alternative Selector */}
          {quantityProducts.length > 0 && (
            <div className="p-3 rounded-[var(--radius-inner)] border border-line-subtle ui-surface-modal-sub space-y-2.5">
              <div className="font-semibold text-fg-label flex items-center gap-1.5">
                <Package className="w-4 h-4 text-fg-muted" />
                <span>Tambah Item Tanpa SN (Mode Stok Jumlah)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <div>
                  <label className="block text-xs text-fg-muted mb-1">Produk</label>
                  <Select
                    size="sm"
                    value={nonSnProductId}
                    onChange={(e) => setNonSnProductId(Number(e.target.value))}
                  >
                    {quantityProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama} (Sisa: {p.total_stok ?? 0})
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs text-fg-muted mb-1">Box</label>
                  <Select
                    size="sm"
                    mono
                    value={nonSnBoxId}
                    onChange={(e) => setNonSnBoxId(e.target.value)}
                  >
                    {availableBoxesForNonSn.length > 0 ? (
                      availableBoxesForNonSn.map((sb) => (
                        <option key={sb.box_id} value={sb.box_id}>
                          {sb.box_kode} ({sb.jumlah})
                        </option>
                      ))
                    ) : (
                      <option value="">Stok box kosong</option>
                    )}
                  </Select>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="flex-1">
                    <label className="block text-xs text-fg-muted mb-1">
                      Qty (Maks {maxAvailNonSnBox})
                    </label>
                    <Input
                      size="sm"
                      mono
                      type="text"
                      inputMode="numeric"
                      value={nonSnQty}
                      onChange={(e) => setNonSnQty(e.target.value.replace(/\D/g, ''))}
                      className="font-semibold"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleAddNonSnToCart}
                    disabled={maxAvailNonSnBox <= 0}
                    className="mt-4 shrink-0 font-semibold"
                  >
                    + Keranjang
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Cable Roll-Meter Selector (Roll Utuh vs Meter FIFO) */}
          {cableProducts.length > 0 && (
            <div className="p-3 rounded-[var(--radius-inner)] border border-line-subtle ui-surface-modal-sub space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-fg-label flex items-center gap-1.5">
                  <Ruler className="w-4 h-4 text-fg-muted" />
                  <span>Pengeluaran Kabel (Roll Utuh atau Meter FIFO)</span>
                </span>
                {selectedCableProduct?.cable_summary && (
                  <span className="text-xs font-mono tabular-nums text-fg-sub">
                    {selectedCableProduct.cable_summary.roll_utuh} roll utuh · {selectedCableProduct.cable_summary.roll_terbuka} terbuka ·{' '}
                    <strong className="text-fg">
                      {selectedCableProduct.cable_summary.total_meter.toLocaleString('id-ID')} m
                    </strong>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <div>
                  <label className="block text-xs text-fg-muted mb-1">Produk Kabel</label>
                  <Select
                    size="sm"
                    value={cableProdId}
                    onChange={(e) => setCableProdId(Number(e.target.value))}
                  >
                    {cableProducts.map((p) => {
                      const totalM = p.cable_summary?.total_meter ?? 0;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.nama} ({p.total_stok ?? 0} roll · {totalM.toLocaleString('id-ID')} m)
                        </option>
                      );
                    })}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs text-fg-muted mb-1">Cara Pengeluaran</label>
                  <Segmented<'meter_fifo' | 'roll_utuh'>
                    surface="dark"
                    size="xs"
                    fullWidth
                    ariaLabel="Cara pengeluaran kabel"
                    value={cableOutMode}
                    onChange={setCableOutMode}
                    className="!bg-inset"
                    items={[
                      { value: 'meter_fifo', label: 'Meter FIFO' },
                      { value: 'roll_utuh', label: 'Full Roll' },
                    ]}
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  {cableOutMode === 'meter_fifo' ? (
                    <div className="flex-1">
                      <label className="block text-xs text-fg-muted mb-1">
                        Panjang Keluar (m)
                      </label>
                      <Input
                        size="sm"
                        mono
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={cableMeters}
                        onChange={(e) => setCableMeters(e.target.value)}
                        className="font-semibold tabular-nums"
                      />
                    </div>
                  ) : (
                    <div className="flex-1">
                      <label className="block text-xs text-fg-muted mb-1">
                        Roll Utuh (Tersedia: {availFullRolls})
                      </label>
                      <Input
                        size="sm"
                        mono
                        type="text"
                        inputMode="numeric"
                        value={cableRollsCount}
                        onChange={(e) => setCableRollsCount(e.target.value.replace(/\D/g, ''))}
                        className="font-semibold tabular-nums"
                      />
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleAddCableToCart}
                    disabled={cableOutMode === 'roll_utuh' && availFullRolls <= 0}
                    className="mt-4 shrink-0 font-semibold"
                  >
                    + Keranjang
                  </Button>
                </div>
              </div>

              {selectedCableProduct && (
                <div className="text-xs space-y-1">
                  <p className="text-fg-muted">
                    {cableOutMode === 'roll_utuh'
                      ? 'Mengeluarkan roll kabel utuh secara penuh (status berubah menjadi keluar).'
                      : 'Sistem memotong otomatis dari roll terbuka terkecil terlebih dahulu, lalu roll utuh terlama (FIFO).'}
                  </p>
                  {cableOutMode === 'meter_fifo' &&
                    (parseFloat(cableMeters) || 0) >
                      (selectedCableProduct.cable_summary?.total_meter ?? Number(selectedCableProduct.total_stok || 0)) && (
                      <AlertBanner variant="warning" className="px-3.5 py-2.5">
                        Panjang melebihi sisa stok saat ini. Transaksi tetap dicatat sebagai stok minus dan memicu peringatan koreksi untuk admin.
                      </AlertBanner>
                    )}
                </div>
              )}
            </div>
          )}

          {/* Keranjang Keluar */}
          <div className="p-3 rounded-[var(--radius-inner)] border border-line-subtle ui-surface-modal-sub space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-fg flex items-center gap-1.5 tabular-nums">
                <ShoppingCart className="w-4 h-4 text-fg-muted" />
                <span>Keranjang Keluar ({cart.length} baris)</span>
              </span>
              {cart.length > 0 && (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => setCart([])}
                  className="!text-danger font-normal"
                >
                  Kosongkan Keranjang
                </Button>
              )}
            </div>

            {cart.length === 0 ? (
              <EmptyState
                size="sm"
                className="py-3"
                description="Belum ada item di Keranjang Keluar. Pilih item dari pencarian di atas."
              />
            ) : (
              <div className="divide-y divide-line-subtle border border-line rounded-[var(--radius-inner)] bg-surface-nested">
                {cart.map((entry) => (
                  <div key={entry.key} className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-fg truncate">
                        {entry.namaProduk}
                      </div>
                      <div className="text-xs font-mono text-fg-muted">
                        {entry.kind === 'cable_meter'
                          ? `Kabel Roll (FIFO Otomatis) · ${entry.jumlah} meter`
                          : entry.kind === 'cable_roll'
                          ? `Kabel Roll Utuh · ${entry.jumlah} roll`
                          : `${entry.kodeId ? `SN: ${entry.kodeId}` : 'Stok Jumlah'} · Box ${entry.boxKode} · Qty: ${entry.jumlah} ${entry.unit}`}
                      </div>
                    </div>
                    <IconButton
                      variant="ghost"
                      size="xs"
                      onClick={() => setCart((prev) => prev.filter((c) => c.key !== entry.key))}
                      className="[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-danger"
                      title="Hapus dari keranjang"
                      aria-label="Hapus dari keranjang"
                    >
                      <Trash2 className="w-4 h-4" />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Attribution & WIB Time */}
          <TransactionAttributionFields
            mode="OUT"
            actorId={actorId}
            onActorIdChange={setActorId}
            onBehalfReason={onBehalfReason}
            onBehalfReasonChange={setOnBehalfReason}
            occurredAtLocal={occurredAtLocal}
            onOccurredAtLocalChange={setOccurredAtLocal}
            onTimeValidationChange={setTimeError}
          />

          {/* Reference & Destination */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-fg-label mb-1">
                Nomor Tiket / Referensi *
              </label>
              <Input
                mono
                type="text"
                required
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder={`Contoh: TCK-${getCurrentWibYear()}-1042`}
              />
            </div>

            <div>
              <label className="block font-semibold text-fg-label mb-1">
                Tujuan Pemasangan / Teknisi Penerima
              </label>
              <Input
                type="text"
                value={recipientDestination}
                onChange={(e) => setRecipientDestination(e.target.value)}
                placeholder="Contoh: Pelanggan Cluster A / ODP Sektor 2"
              />
            </div>
          </div>

          {/* Kondisi Barang Keluar */}
          <div className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <label className="block font-semibold text-fg-label">
                  Kondisi Barang Keluar *
                </label>
                <span className="text-xs text-fg-muted">
                  Tentukan kondisi barang saat dikeluarkan (Normal / Terpakai / Rusak).
                </span>
              </div>
              <Segmented<'Baik' | 'Terpakai' | 'Rusak'>
                surface="inset"
                size="xs"
                ariaLabel="Kondisi barang keluar"
                value={outKondisi}
                onChange={setOutKondisi}
                items={[
                  { value: 'Baik', label: 'Normal' },
                  { value: 'Terpakai', label: 'Terpakai' },
                  { value: 'Rusak', label: 'Rusak' }
                ]}
              />
            </div>

            {(outKondisi === 'Terpakai' || outKondisi === 'Rusak') && (
              <div>
                <label className="block font-semibold text-fg-label mb-1">
                  Catatan Kondisi ({outKondisi}) — Opsional
                </label>
                <Input
                  type="text"
                  placeholder={
                    outKondisi === 'Rusak'
                      ? 'Contoh: Dikeluarkan untuk servis / RMA vendor'
                      : 'Contoh: Unit terpakai dipasang ulang ke pelanggan'
                  }
                  value={outCatatanKondisi}
                  onChange={(e) => setOutCatatanKondisi(e.target.value)}
                />
              </div>
            )}
          </div>

          <div>
            <label className="block font-semibold text-fg-label mb-1">
              Keterangan / Catatan Lapangan
            </label>
            <Textarea
              radius="modal"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Alasan pengeluaran barang atau detail perbaikan..."
            />
          </div>

        </ModalBody>

        <ModalFooter className="gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={handleClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={submitting}
            disabled={cart.length === 0}
            leftIcon={<FileCheck className="w-4 h-4" />}
          >
            {submitting ? 'Memproses...' : `Catat Keluar (${cart.length} item)`}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
};
