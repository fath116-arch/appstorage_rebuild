/**
 * Stock Output Modal (Catat Barang Keluar — Canonical Single Catalog v1.4.0)
 * Mendukung pencarian 300ms (SN/Produk/Box), Scan Foto/Kamera, Keranjang Keluar Multi-Item,
 * Mode Stok Jumlah (TANPA_ID), Pengeluaran Kabel (Roll Utuh atau Meter FIFO), Atas Nama + Alasan, & Waktu Kejadian WIB.
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { SlidingTab, SlidingTabsTrack } from './common/SlidingTabs';
import {
  X,
  ArrowUpRight,
  AlertCircle,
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
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import { extractSNFromBarcode } from '../utils/scannerUtils';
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

  const handleScannedCode = useCallback(async (rawCode: string) => {
    const filter = extractSNFromBarcode(rawCode);
    const code = filter.isSN ? filter.cleanValue.trim() : rawCode.trim();
    if (!code) {
      const msg = 'SN tidak terbaca. Foto ulang dengan pencahayaan yang cukup.';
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
        const msg = matches.length === 0
          ? `SN "${code}" tidak ditemukan di database stok.`
          : `Ditemukan ${matches.length} kandidat untuk "${code}". Pilih langsung dari daftar di bawah.`;
        setScanFeedback({ type: matches.length === 0 ? 'error' : 'warning', message: msg });
        showToast(msg, matches.length === 0 ? 'error' : 'info');
        return;
      }

      addPerIdItemToCart(target);
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    }
  }, [addPerIdItemToCart, showToast]);

  const {
    videoRef,
    isCameraActive,
    isPhotoScanning,
    startCamera,
    stopCamera,
    handlePhotoUpload
  } = useBarcodeScanner({
    tipePolaRegex: '',
    stopOnDetect: true,
    onCameraStart: () => setScanFeedback(null),
    onDetected: (filter) => handleScannedCode(filter.cleanValue),
    onIgnored: () => {
      setScanFeedback({ type: 'error', message: 'SN tidak terbaca. Foto ulang dengan pencahayaan yang cukup.' });
    },
    onCameraError: (diag) => {
      showToast(diag.message, diag.type === 'insecure' ? 'error' : 'warning');
      setScanFeedback({ type: 'error', message: diag.message });
    },
    onPhotoStart: () => setScanFeedback(null),
    onPhotoDetected: (filter) => handleScannedCode(filter.cleanValue),
    onPhotoError: (msg) => {
      showToast(msg, 'error');
      setScanFeedback({ type: 'error', message: msg });
    }
  });

  if (!isOpen) return null;

  const handleClose = () => {
    stopCamera();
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
          catatan: notes.trim() || undefined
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
          catatan: notes.trim() || undefined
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

      stopCamera();
      onClose();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const availFullRolls = selectedCableProduct?.cable_summary?.roll_utuh ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
      <div className="ui-surface-modal rounded-3xl border border-slate-200 w-full max-w-3xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-600/50 bg-[#212834] dark:bg-[#2a3445] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[0.75rem] bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Catat Barang Keluar</h2>
              <p className="text-xs text-slate-300">
                Cari SN / Produk / Box atau pindai barcode · Hanya item tersedia &amp; non-rusak
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 text-xs overflow-y-auto">
          {/* Primary Search + Scan Module */}
          <div className="p-3 bg-slate-50 ui-surface-modal-sub rounded-[1rem] border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Cari Item Tersedia atau Scan SN</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="px-2.5 py-1.5 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full flex items-center gap-1.5 cursor-pointer">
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

                {!isCameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-200 dark:bg-[#2a3445] hover:bg-slate-300 dark:hover:bg-[#44526b] rounded-full flex items-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Kamera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-full flex items-center gap-1.5"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Matikan</span>
                  </button>
                )}
              </div>
            </div>

            {isCameraActive && (
              <div className="relative aspect-video bg-black rounded-[0.25rem] overflow-hidden border border-slate-700">
                <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
              </div>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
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
                className="w-full py-2 pl-9 pr-3 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono text-slate-900 dark:text-white"
              />
            </div>

            {scanFeedback && (
              <div
                className={`p-2.5 rounded-[0.25rem] border text-xs flex items-center justify-between gap-2 ${
                  scanFeedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : scanFeedback.type === 'error'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                }`}
              >
                <span>{scanFeedback.message}</span>
                <button type="button" onClick={() => setScanFeedback(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Search results table */}
            <div className="border border-slate-200 dark:border-slate-600/60 rounded-[0.25rem] bg-white dark:bg-[#2a3445] max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-600/50">
              {searching ? (
                <div className="p-4 text-center text-slate-500 dark:text-slate-400">Mencari item di katalog...</div>
              ) : searchResults.length === 0 ? (
                <div className="p-4 text-center text-slate-500 dark:text-slate-400">
                  {searchQuery.trim()
                    ? `Tidak ada item cocok untuk "${searchQuery}".`
                    : 'Ketik kata kunci atau pilih dari daftar item ber-ID.'}
                </div>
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
                      className={`p-2.5 flex items-center justify-between gap-2 ${
                        !item.selectable ? 'opacity-70 bg-slate-50 dark:bg-[#252e3c]' : 'hover:bg-slate-50 dark:hover:bg-[#3a465c]/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">{item.kode_id}</span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            · Box {item.box_kode}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold ${
                              item.selectable
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            · {statusLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                          {item.nama_produk} · Kondisi: {item.kondisi}
                        </div>
                        {!item.selectable && item.unselectableReason && (
                          <div className="text-[10px] text-rose-600 dark:text-rose-400">
                            {item.unselectableReason}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!item.selectable || inCart}
                        onClick={() => addPerIdItemToCart(item)}
                        className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold shrink-0 flex items-center gap-1 ${
                          inCart
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : item.selectable
                            ? 'bg-slate-900 dark:bg-emerald-600 text-white hover:bg-slate-800 dark:hover:bg-emerald-500 ui-shadow-1'
                            : 'bg-slate-200 dark:bg-[#252e3c] text-slate-500 dark:text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{inCart ? 'Di Keranjang' : 'Pilih'}</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Non-SN / TANPA_ID Alternative Selector */}
          {quantityProducts.length > 0 && (
            <div className="p-3 rounded-[1rem] border border-slate-200 bg-white ui-surface-modal-sub space-y-2.5">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Tambah Item Tanpa SN (Mode Stok Jumlah)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Produk</label>
                  <select
                    value={nonSnProductId}
                    onChange={(e) => setNonSnProductId(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  >
                    {quantityProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama} (Sisa: {p.total_stok ?? 0})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Box</label>
                  <select
                    value={nonSnBoxId}
                    onChange={(e) => setNonSnBoxId(e.target.value)}
                    className="w-full px-2 py-1.5 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono text-slate-900 dark:text-slate-100"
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
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="flex-1">
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Qty (Maks {maxAvailNonSnBox})
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={nonSnQty}
                      onChange={(e) => setNonSnQty(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-2 py-1.5 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddNonSnToCart}
                    disabled={maxAvailNonSnBox <= 0}
                    className="mt-4 px-2.5 py-1.5 font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-40 rounded-full shrink-0"
                  >
                    + Keranjang
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Cable Roll-Meter Selector (Roll Utuh vs Meter FIFO) */}
          {cableProducts.length > 0 && (
            <div className="p-3 rounded-[1rem] border border-slate-200 bg-white ui-surface-modal-sub space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Ruler className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Pengeluaran Kabel (Roll Utuh atau Meter FIFO)</span>
                </span>
                {selectedCableProduct?.cable_summary && (
                  <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {selectedCableProduct.cable_summary.roll_utuh} roll utuh · {selectedCableProduct.cable_summary.roll_terbuka} terbuka ·{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {selectedCableProduct.cable_summary.total_meter.toLocaleString('id-ID')} m
                    </strong>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Produk Kabel</label>
                  <select
                    value={cableProdId}
                    onChange={(e) => setCableProdId(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  >
                    {cableProducts.map((p) => {
                      const totalM = p.cable_summary?.total_meter ?? 0;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.nama} ({p.total_stok ?? 0} roll · {totalM.toLocaleString('id-ID')} m)
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Cara Pengeluaran</label>
                  <SlidingTabsTrack
                    ariaLabel="Cara pengeluaran kabel"
                    className="grid grid-cols-2 gap-1 p-0.5 rounded-full bg-slate-100 dark:bg-[#252e3c] border border-slate-200 dark:border-slate-600/60"
                  >
                    <SlidingTab
                      active={cableOutMode === 'meter_fifo'}
                      ariaPressed={cableOutMode === 'meter_fifo'}
                      onClick={() => setCableOutMode('meter_fifo')}
                      className="py-1 px-2 rounded-full text-[11px] font-semibold whitespace-nowrap"
                      activeClassName="text-white"
                      inactiveClassName="text-slate-600 dark:text-slate-300"
                    >
                      Meter FIFO
                    </SlidingTab>
                    <SlidingTab
                      active={cableOutMode === 'roll_utuh'}
                      ariaPressed={cableOutMode === 'roll_utuh'}
                      onClick={() => setCableOutMode('roll_utuh')}
                      className="py-1 px-2 rounded-full text-[11px] font-semibold whitespace-nowrap"
                      activeClassName="text-white"
                      inactiveClassName="text-slate-600 dark:text-slate-300"
                    >
                      Full Roll
                    </SlidingTab>
                  </SlidingTabsTrack>
                </div>

                <div className="flex items-center gap-1.5">
                  {cableOutMode === 'meter_fifo' ? (
                    <div className="flex-1">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        Panjang Keluar (m)
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={cableMeters}
                        onChange={(e) => setCableMeters(e.target.value)}
                        className="w-full px-2 py-1.5 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono font-bold tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                  ) : (
                    <div className="flex-1">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        Roll Utuh (Tersedia: {availFullRolls})
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cableRollsCount}
                        onChange={(e) => setCableRollsCount(e.target.value.replace(/\D/g, ''))}
                        className="w-full px-2 py-1.5 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono font-bold tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleAddCableToCart}
                    disabled={cableOutMode === 'roll_utuh' && availFullRolls <= 0}
                    className="mt-4 px-2.5 py-1.5 font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded-full shrink-0"
                  >
                    + Keranjang
                  </button>
                </div>
              </div>

              {selectedCableProduct && (
                <div className="text-[11px] space-y-1">
                  <p className="text-slate-500 dark:text-slate-400">
                    {cableOutMode === 'roll_utuh'
                      ? 'Mengeluarkan roll kabel utuh secara penuh (status berubah menjadi keluar).'
                      : 'Sistem memotong otomatis dari roll terbuka terkecil terlebih dahulu, lalu roll utuh terlama (FIFO).'}
                  </p>
                  {cableOutMode === 'meter_fifo' &&
                    (parseFloat(cableMeters) || 0) >
                      (selectedCableProduct.cable_summary?.total_meter ?? Number(selectedCableProduct.total_stok || 0)) && (
                      <div className="px-3.5 py-2.5 rounded-[0.25rem] bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Panjang melebihi sisa stok saat ini. Transaksi tetap dicatat sebagai stok minus dan memicu peringatan koreksi untuk admin.
                        </span>
                      </div>
                    )}
                </div>
              )}
            </div>
          )}

          {/* Keranjang Keluar */}
          <div className="p-3 rounded-[1rem] border border-slate-200 bg-slate-50/70 ui-surface-modal-sub space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 tabular-nums">
                <ShoppingCart className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Keranjang Keluar ({cart.length} baris)</span>
              </span>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline"
                >
                  Kosongkan Keranjang
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-3 text-center text-slate-500 dark:text-slate-400 text-[11px]">
                Belum ada item di Keranjang Keluar. Pilih item dari pencarian di atas.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-600/50 border border-slate-200 dark:border-slate-600/60 rounded-[0.25rem] bg-white dark:bg-[#2a3445]">
                {cart.map((entry) => (
                  <div key={entry.key} className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {entry.namaProduk}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {entry.kind === 'cable_meter'
                          ? `Kabel Roll (FIFO Otomatis) · ${entry.jumlah} meter`
                          : entry.kind === 'cable_roll'
                          ? `Kabel Roll Utuh · ${entry.jumlah} roll`
                          : `${entry.kodeId ? `SN: ${entry.kodeId}` : 'Stok Jumlah'} · Box ${entry.boxKode} · Qty: ${entry.jumlah} ${entry.unit}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((c) => c.key !== entry.key))}
                      className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-full"
                      title="Hapus dari keranjang"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nomor Tiket / Referensi *
              </label>
              <input
                type="text"
                required
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder={`Contoh: TCK-${getCurrentWibYear()}-1042`}
                className="w-full py-2 px-4 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tujuan Pemasangan / Teknisi Penerima
              </label>
              <input
                type="text"
                value={recipientDestination}
                onChange={(e) => setRecipientDestination(e.target.value)}
                placeholder="Contoh: Pelanggan Cluster A / ODP Sektor 2"
                className="w-full py-2 px-4 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Keterangan / Catatan Lapangan
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Alasan pengeluaran barang atau detail perbaikan..."
              className="w-full py-2 px-3 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-[1rem] text-slate-900 dark:text-white"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-600/50">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#3a465c] hover:bg-slate-200 dark:hover:bg-[#44526b] rounded-full"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-40 rounded-full flex items-center gap-1.5 ui-shadow-1"
            >
              <FileCheck className="w-4 h-4" />
              <span>{submitting ? 'Memproses...' : `Catat Keluar (${cart.length} item)`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
