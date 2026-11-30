/**
 * Technician Requests, Reservation, Pickup, Mandatory Return & Held Tools View
 * FieldOps IT — Single Canonical Flow
 */

import React, { useState, useMemo } from 'react';
import {
  ClipboardList,
  Plus,
  CheckCircle2,
  XCircle,
  PackageCheck,
  RotateCcw,
  Clock,
  ChevronDown,
  ChevronUp,
  UserCheck,
  Wrench,
  Search,
  X,
  Briefcase,
  ShoppingCart
} from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { useAuth } from '../../context/AuthContext';
import { requestApi, RequestRecord, RequestTimelineEntry } from '../../services/requestApi';
import { canActOnBehalf, canManageRequests } from '../../utils/permissions';
import { formatDurationSince, formatWibDateTime, getCurrentWibDateTimeLocalInput, wibLocalInputToUtcIso } from '../../utils/timezone';
import { getErrorMessage } from '../../utils/errorUtils';

const STATUS_LABELS: Record<string, string> = {
  diajukan: 'Diajukan',
  menunggu: 'Menunggu',
  disetujui: 'Disetujui (Dipesan)',
  diambil: 'Diambil / Dipakai',
  selesai: 'Selesai (Terpakai Pelanggan)',
  dikembalikan: 'Dikembalikan',
  ditolak: 'Ditolak',
  dibatalkan: 'Dibatalkan'
};

const CONDITION_DISPLAY: Record<string, string> = {
  Baru: 'Belum Terpakai (Baru)',
  Baik: 'Normal (Baik)',
  Rusak: 'Rusak',
  'Perlu Perbaikan': 'Perlu Perbaikan'
};

export const TechnicianRequestsView: React.FC = () => {
  const { user } = useAuth();
  const { products, boxes, requests, heldItems, actors, bags, refreshData, showToast } = useInventory();

  const isManager = canManageRequests(user?.role);
  const allowOnBehalf = canActOnBehalf(user?.role);

  const [subTab, setSubTab] = useState<'requests' | 'held'>('requests');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Timeline expand cache
  const [expandedTimelineId, setExpandedTimelineId] = useState<string | null>(null);
  const [timelines, setTimelines] = useState<Record<string, RequestTimelineEntry[]>>({});
  const [loadingTimelineId, setLoadingTimelineId] = useState<string | null>(null);

  // Create Request Modal (Ambil vs Kembalikan vs Beli; Satuan vs Paket Tas)
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [reqMode, setReqMode] = useState<'ambil' | 'kembalikan' | 'beli'>('ambil');
  const [takeScope, setTakeScope] = useState<'satuan' | 'tas'>('satuan');
  const [purchaseSource, setPurchaseSource] = useState<'katalog' | 'baru'>('katalog');
  const [purchaseItemName, setPurchaseItemName] = useState<string>('');
  const [purchaseEstimatedPrice, setPurchaseEstimatedPrice] = useState<string>('');
  const [reqBagId, setReqBagId] = useState<string>('');
  const [reqProdId, setReqProdId] = useState<number | ''>('');
  const [reqTipeId, setReqTipeId] = useState<number | ''>('');
  const [reqBoxId, setReqBoxId] = useState<string>('');
  const [reqKodeId, setReqKodeId] = useState<string>('');
  const [reqJumlah, setReqJumlah] = useState<string>('1');
  const [reqOriginId, setReqOriginId] = useState<string>('');
  const [reqReturnCondition, setReqReturnCondition] = useState<'Baru' | 'Baik' | 'Rusak'>('Baik');
  const [reqReturnBoxId, setReqReturnBoxId] = useState<string>('');
  const [reqAlasan, setReqAlasan] = useState<string>('');
  const [reqActorId, setReqActorId] = useState<string>('');
  const [reqOnBehalfReason, setReqOnBehalfReason] = useState<string>('');
  const [creating, setCreating] = useState(false);

  // Return Verification Modal
  const [returnTarget, setReturnTarget] = useState<RequestRecord | null>(null);
  const [returnBoxId, setReturnBoxId] = useState<string>('');
  const [returnCondition, setReturnCondition] = useState<'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak'>('Baik');
  const [returnNotes, setReturnNotes] = useState<string>('');
  const [returnOccurredLocal, setReturnOccurredLocal] = useState<string>(() => getCurrentWibDateTimeLocalInput());
  const [returning, setReturning] = useState(false);

  // Pickup Modal (confirm WIB time)
  const [pickupTarget, setPickupTarget] = useState<RequestRecord | null>(null);
  const [pickupOccurredLocal, setPickupOccurredLocal] = useState<string>(() => getCurrentWibDateTimeLocalInput());
  const [pickupNotes, setPickupNotes] = useState<string>('');
  const [pickingUp, setPickingUp] = useState(false);

  // Complete Modal (Selesai Terpakai Pelanggan OR Pembelian Selesai)
  const [completeTarget, setCompleteTarget] = useState<RequestRecord | null>(null);
  const [customerName, setCustomerName] = useState<string>('');
  const [usageNotes, setUsageNotes] = useState<string>('');
  const [completeOccurredLocal, setCompleteOccurredLocal] = useState<string>(() => getCurrentWibDateTimeLocalInput());
  const [completing, setCompleting] = useState(false);

  // Reject Reason Modal
  const [rejectTarget, setRejectTarget] = useState<RequestRecord | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [rejecting, setRejecting] = useState(false);

  const selectedProduct = useMemo(() => {
    return products.find((p) => p.id === Number(reqProdId)) || null;
  }, [products, reqProdId]);

  const tipesForProduct = useMemo(() => selectedProduct?.tipes || [], [selectedProduct]);
  const selectedTipe = useMemo(
    () => tipesForProduct.find((t) => t.id === Number(reqTipeId)) || null,
    [tipesForProduct, reqTipeId]
  );

  const selectedBag = useMemo(() => bags.find((b) => b.id === reqBagId) || null, [bags, reqBagId]);
  const bagHasInsufficientStock = useMemo(() => {
    if (!selectedBag) return false;
    return selectedBag.items.some((it) => Number(it.stok_tersedia ?? 0) < (it.jumlah || 1));
  }, [selectedBag]);

  const pendingReturnOriginIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of requests) {
      if (
        r.request_type === 'kembalikan' &&
        r.origin_request_id &&
        (r.status === 'diajukan' || r.status === 'menunggu' || r.status === 'disetujui')
      ) {
        set.add(r.origin_request_id);
      }
    }
    for (const h of heldItems) {
      if (h.has_pending_return) set.add(h.id);
    }
    return set;
  }, [requests, heldItems]);

  const effectiveActorForForm = reqActorId || user?.id || '';
  const actorHeldItems = useMemo(() => {
    return heldItems.filter((h) => (h.actor_id || h.pemohon_id) === effectiveActorForForm);
  }, [heldItems, effectiveActorForForm]);
  const eligibleReturnItems = useMemo(() => {
    return actorHeldItems.filter((h) => !h.has_pending_return);
  }, [actorHeldItems]);

  const openCreateModal = () => {
    const firstProd = products[0];
    const firstTipe = firstProd?.tipes?.[0];
    const actorId = user?.id || '';
    const firstHeld = heldItems.find((h) => (h.actor_id || h.pemohon_id) === actorId && !h.has_pending_return);
    setReqMode('ambil');
    setTakeScope('satuan');
    setPurchaseSource(products.length > 0 ? 'katalog' : 'baru');
    setPurchaseItemName('');
    setPurchaseEstimatedPrice('');
    setReqBagId(bags[0]?.id || '');
    setReqProdId(firstProd?.id || '');
    setReqTipeId(firstTipe?.id || '');
    setReqBoxId(firstTipe?.sebaran_box?.[0]?.box_id || boxes[0]?.id || '');
    setReqKodeId('');
    setReqJumlah('1');
    setReqOriginId(firstHeld?.id || '');
    setReqReturnCondition('Baik');
    setReqReturnBoxId(firstHeld?.box_id || boxes[0]?.id || '');
    setReqAlasan('');
    setReqActorId(actorId);
    setReqOnBehalfReason('');
    setIsCreateOpen(true);
  };

  const handleToggleTimeline = async (reqId: string) => {
    if (expandedTimelineId === reqId) {
      setExpandedTimelineId(null);
      return;
    }
    setExpandedTimelineId(reqId);
    setLoadingTimelineId(reqId);
    try {
      const data = await requestApi.getTimeline(reqId);
      setTimelines((prev) => ({ ...prev, [reqId]: data }));
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setLoadingTimelineId(null);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isOnBehalf = Boolean(allowOnBehalf && user && reqActorId && reqActorId !== user.id);
    if (isOnBehalf && reqOnBehalfReason.trim().length < 3) {
      showToast('Alasan pengajuan atas nama teknisi lain wajib diisi.', 'warning');
      return;
    }

    if (reqMode === 'kembalikan') {
      if (!reqOriginId) {
        showToast('Pilih barang yang sedang dibawa untuk dikembalikan.', 'warning');
        return;
      }
      if (!reqReturnBoxId) {
        showToast('Pilih Storage Box tujuan pengembalian.', 'warning');
        return;
      }
      if (!reqAlasan.trim()) {
        showToast('Isi catatan atau alasan pengembalian barang.', 'warning');
        return;
      }

      setCreating(true);
      try {
        await requestApi.create({
          request_type: 'kembalikan',
          origin_request_id: reqOriginId,
          return_condition: reqReturnCondition,
          return_box_id: reqReturnBoxId,
          return_notes: reqAlasan.trim(),
          alasan: reqAlasan.trim(),
          actor_id: isOnBehalf ? reqActorId : undefined,
          on_behalf_reason: isOnBehalf ? reqOnBehalfReason.trim() : undefined
        });
        showToast('Pengajuan pengembalian berhasil dikirim dan menunggu verifikasi gudang.', 'success');
        setIsCreateOpen(false);
        await refreshData();
      } catch (err: unknown) {
        showToast(getErrorMessage(err), 'error');
      } finally {
        setCreating(false);
      }
      return;
    }

    if (reqMode === 'beli') {
      const isCablePurchase = purchaseSource === 'katalog' && selectedTipe?.mode_stok === 'roll_meter';
      const qty = isCablePurchase
        ? Math.round((parseFloat(reqJumlah.replace(',', '.')) || 0) * 100) / 100
        : parseInt(reqJumlah, 10) || 0;
      if ((isCablePurchase && (!Number.isFinite(qty) || qty <= 0)) || (!isCablePurchase && qty < 1)) {
        showToast(
          isCablePurchase
            ? 'Panjang kabel yang diajukan harus lebih dari 0 meter.'
            : 'Jumlah barang yang diajukan minimal 1.',
          'warning'
        );
        return;
      }
      if (purchaseSource === 'katalog' && !reqTipeId) {
        showToast('Pilih produk dan tipe dari katalog, atau ubah ke Ketik Barang Baru.', 'warning');
        return;
      }
      if (purchaseSource === 'baru' && purchaseItemName.trim().length < 2) {
        showToast('Nama barang baru wajib diisi minimal 2 karakter.', 'warning');
        return;
      }
      if (reqAlasan.trim().length < 3) {
        showToast('Alasan pengajuan pembelian barang wajib diisi (minimal 3 karakter).', 'warning');
        return;
      }

      const rawPriceDigits = purchaseEstimatedPrice.replace(/\D/g, '');
      const parsedPrice = rawPriceDigits ? parseInt(rawPriceDigits, 10) : null;

      setCreating(true);
      try {
        await requestApi.create({
          request_type: 'beli',
          tipe_id: purchaseSource === 'katalog' ? Number(reqTipeId) : undefined,
          purchase_item_name: purchaseSource === 'baru' ? purchaseItemName.trim() : undefined,
          jumlah: qty,
          purchase_estimated_price: parsedPrice && parsedPrice > 0 ? parsedPrice : null,
          alasan: reqAlasan.trim(),
          actor_id: isOnBehalf ? reqActorId : undefined,
          on_behalf_reason: isOnBehalf ? reqOnBehalfReason.trim() : undefined
        });
        showToast('Pengajuan pembelian barang berhasil dikirim & notifikasi WhatsApp diproses.', 'success');
        setIsCreateOpen(false);
        await refreshData();
      } catch (err: unknown) {
        showToast(getErrorMessage(err), 'error');
      } finally {
        setCreating(false);
      }
      return;
    }

    if (takeScope === 'tas') {
      if (!reqBagId || !selectedBag) {
        showToast('Pilih paket Tas Kerja terlebih dahulu.', 'warning');
        return;
      }
      if (!reqAlasan.trim()) {
        showToast('Alasan atau nomor tiket penggunaan tas wajib diisi.', 'warning');
        return;
      }
      setCreating(true);
      try {
        const res = await requestApi.createBagRequest({
          bag_id: reqBagId,
          alasan: reqAlasan.trim(),
          actor_id: isOnBehalf ? reqActorId : undefined,
          on_behalf_reason: isOnBehalf ? reqOnBehalfReason.trim() : undefined
        });
        showToast(res.message || `Permohonan untuk Tas "${selectedBag.nama_tas}" berhasil diajukan.`, 'success');
        setIsCreateOpen(false);
        await refreshData();
      } catch (err: unknown) {
        showToast(getErrorMessage(err), 'error');
      } finally {
        setCreating(false);
      }
      return;
    }

    if (!reqTipeId || !reqAlasan.trim()) {
      showToast('Pilih produk/tipe dan isi alasan permohonan.', 'warning');
      return;
    }

    const isCableTake = selectedTipe?.mode_stok === 'roll_meter';
    const takeQty = isCableTake
      ? Math.round((parseFloat(reqJumlah.replace(',', '.')) || 0) * 100) / 100
      : parseInt(reqJumlah, 10) || 1;
    if (isCableTake && (!Number.isFinite(takeQty) || takeQty <= 0)) {
      showToast('Panjang kabel yang dibutuhkan harus lebih dari 0 meter.', 'warning');
      return;
    }

    setCreating(true);
    try {
      await requestApi.create({
        request_type: 'ambil',
        tipe_id: Number(reqTipeId),
        box_id: isCableTake ? undefined : (reqBoxId || undefined),
        kode_id: isCableTake ? undefined : (reqKodeId.trim() || undefined),
        jumlah: takeQty,
        alasan: reqAlasan.trim(),
        actor_id: isOnBehalf ? reqActorId : undefined,
        on_behalf_reason: isOnBehalf ? reqOnBehalfReason.trim() : undefined
      });
      showToast('Permohonan pengambilan barang berhasil diajukan.', 'success');
      setIsCreateOpen(false);
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleApprove = async (req: RequestRecord) => {
    setBusyId(req.id);
    try {
      const res = await requestApi.approve(req.id, {
        target_box_id: req.box_id || boxes[0]?.id
      });
      showToast(
        res.message || (req.request_type === 'beli' ? 'Pengajuan pembelian barang disetujui.' : 'Request disetujui dan stok direservasi.'),
        'success'
      );
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = (req: RequestRecord) => {
    setRejectTarget(req);
    setRejectReason('');
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setRejecting(true);
    try {
      const res = await requestApi.reject(rejectTarget.id, { catatan_penolakan: rejectReason.trim() || undefined });
      showToast(res.message || 'Request ditolak.', 'info');
      setRejectTarget(null);
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setRejecting(false);
    }
  };

  const handleCancel = async (req: RequestRecord) => {
    setBusyId(req.id);
    try {
      const res = await requestApi.cancel(req.id, 'Dibatalkan oleh pengguna');
      showToast(res.message || 'Request dibatalkan dan reservasi dilepaskan.', 'info');
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupTarget) return;
    setPickingUp(true);
    try {
      const res = await requestApi.pickup(pickupTarget.id, {
        occurred_at: wibLocalInputToUtcIso(pickupOccurredLocal),
        catatan: pickupNotes.trim() || undefined
      });
      showToast(res.message || 'Pengambilan barang berhasil dicatat.', 'success');
      setPickupTarget(null);
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setPickingUp(false);
    }
  };

  const openReturnDialog = (req: RequestRecord) => {
    setReturnTarget(req);
    setReturnBoxId(req.return_box_id || req.box_id || boxes[0]?.id || '');
    setReturnCondition((req.return_condition as any) || 'Baik');
    setReturnNotes(req.return_notes || '');
    setReturnOccurredLocal(getCurrentWibDateTimeLocalInput());
  };

  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget || !returnBoxId) {
      showToast('Pilih storage box tujuan pengembalian.', 'warning');
      return;
    }
    setReturning(true);
    try {
      const res = await requestApi.returnRequest(returnTarget.id, {
        return_box_id: returnBoxId,
        return_condition: returnCondition,
        return_notes: returnNotes.trim() || undefined,
        occurred_at: wibLocalInputToUtcIso(returnOccurredLocal)
      });
      showToast(res.message || 'Pengembalian barang berhasil dicatat.', 'success');
      setReturnTarget(null);
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setReturning(false);
    }
  };

  const openCompleteDialog = (req: RequestRecord) => {
    setCompleteTarget(req);
    setCustomerName('');
    setUsageNotes('');
    setCompleteOccurredLocal(getCurrentWibDateTimeLocalInput());
  };

  const handleConfirmComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    const isPurchaseComplete = completeTarget.request_type === 'beli';

    if (!isPurchaseComplete) {
      if (customerName.trim().length < 2) {
        showToast('Nama atau ID Pelanggan wajib diisi (minimal 2 karakter).', 'warning');
        return;
      }
      if (usageNotes.trim().length < 3) {
        showToast('Catatan pemasangan pada pelanggan wajib diisi.', 'warning');
        return;
      }
    }

    setCompleting(true);
    try {
      const res = await requestApi.completeRequest(completeTarget.id, {
        customer_name: isPurchaseComplete ? undefined : customerName.trim(),
        usage_notes: isPurchaseComplete
          ? (usageNotes.trim() || 'Pembelian barang telah selesai diproses.')
          : usageNotes.trim(),
        occurred_at: wibLocalInputToUtcIso(completeOccurredLocal)
      });
      showToast(
        res.message || (isPurchaseComplete ? 'Pengajuan pembelian ditandai selesai (Sudah Dibeli).' : 'Barang ditandai selesai terpakai untuk pelanggan.'),
        'success'
      );
      setCompleteTarget(null);
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setCompleting(false);
    }
  };

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (typeFilter !== 'all') {
        const effectiveType = r.request_type || 'ambil';
        if (effectiveType !== typeFilter) return false;
      }
      if (statusFilter !== 'all') {
        if (statusFilter === 'diajukan') {
          if (r.status !== 'diajukan' && r.status !== 'menunggu') return false;
        } else if (r.status !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        (r.nama_produk && r.nama_produk.toLowerCase().includes(q)) ||
        (r.nama_tipe && r.nama_tipe.toLowerCase().includes(q)) ||
        (r.purchase_item_name && r.purchase_item_name.toLowerCase().includes(q)) ||
        (r.kode_id && r.kode_id.toLowerCase().includes(q)) ||
        (r.nama_pemohon && r.nama_pemohon.toLowerCase().includes(q)) ||
        (r.alasan && r.alasan.toLowerCase().includes(q)) ||
        (r.bag_name && r.bag_name.toLowerCase().includes(q)) ||
        (r.return_notes && r.return_notes.toLowerCase().includes(q))
      );
    });
  }, [requests, typeFilter, statusFilter, searchQuery]);

  const filteredHeld = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return heldItems;
    return heldItems.filter(
      (h) =>
        h.id.toLowerCase().includes(q) ||
        (h.nama_produk && h.nama_produk.toLowerCase().includes(q)) ||
        (h.nama_tipe && h.nama_tipe.toLowerCase().includes(q)) ||
        (h.kode_id && h.kode_id.toLowerCase().includes(q)) ||
        (h.nama_pemohon && h.nama_pemohon.toLowerCase().includes(q)) ||
        (h.bag_name && h.bag_name.toLowerCase().includes(q))
    );
  }, [heldItems, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>Permohonan Barang &amp; Alat di Tangan Teknisi</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Alur terpadu: Ajukan · Reservasi Stok (Dipesan) · Ambil · Pengembalian Alat · Audit Timeline (WIB)
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 text-xs font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-lg flex items-center gap-1.5 self-start sm:self-center shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajukan Barang / Alat</span>
        </button>
      </div>

      {/* Subtab Bar & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-800 self-start">
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              subTab === 'requests'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Daftar Request ({requests.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('held')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              subTab === 'held'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Barang di Tangan Teknisi ({heldItems.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari ID request, teknisi, SN, produk..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 w-64"
            />
          </div>

          {subTab === 'requests' && (
            <>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">Semua Jenis</option>
                <option value="ambil">Ambil Barang</option>
                <option value="kembalikan">Pengembalian</option>
                <option value="beli">Pengajuan Pembelian</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">Semua Status</option>
                <option value="diajukan">Diajukan</option>
                <option value="disetujui">Disetujui</option>
                <option value="diambil">Diambil</option>
                <option value="selesai">Selesai</option>
                <option value="dikembalikan">Dikembalikan</option>
                <option value="ditolak">Ditolak</option>
                <option value="dibatalkan">Dibatalkan</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* Subtab 1: Daftar Request & Timeline */}
      {subTab === 'requests' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
          {filteredRequests.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada data permohonan yang sesuai filter.
            </div>
          ) : (
            filteredRequests.map((req) => {
              const isOpenTimeline = expandedTimelineId === req.id;
              const isBusy = busyId === req.id;
              const isPending = req.status === 'diajukan' || req.status === 'menunggu';
              const isReturnReq = req.request_type === 'kembalikan';
              const isPurchaseReq = req.request_type === 'beli';
              const isApproved = req.status === 'disetujui';
              const isPickedUp = req.status === 'diambil';
              const isOwner = user && (req.pemohon_id === user.id || req.actor_id === user.id);

              const statusDisplay = isPurchaseReq
                ? req.status === 'disetujui'
                  ? 'Disetujui (Siap Dibeli)'
                  : req.status === 'selesai'
                  ? 'Selesai (Sudah Dibeli)'
                  : STATUS_LABELS[req.status] || req.status.toUpperCase()
                : STATUS_LABELS[req.status] || req.status.toUpperCase();

              const itemHeading = isPurchaseReq && !req.tipe_id
                ? req.purchase_item_name || 'Usulan Barang Baru'
                : `${req.nama_produk} — ${req.nama_tipe}`;

              return (
                <div key={req.id} className="p-4 space-y-3 text-xs">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className="font-bold text-slate-900 dark:text-slate-100">{req.id}</span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={`font-sans font-semibold ${
                            isPurchaseReq
                              ? 'text-amber-700 dark:text-amber-400'
                              : isReturnReq
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {isPurchaseReq
                            ? 'Pengajuan Pembelian'
                            : isReturnReq
                            ? 'Pengajuan Pengembalian'
                            : 'Permohonan Ambil'}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={`font-bold ${
                            isPending
                              ? 'text-amber-600 dark:text-amber-400'
                              : isApproved
                              ? 'text-sky-600 dark:text-sky-400'
                              : isPickedUp
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : req.status === 'selesai'
                              ? 'text-teal-600 dark:text-teal-400'
                              : req.status === 'dikembalikan'
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {statusDisplay}
                        </span>
                        {isPurchaseReq && !req.tipe_id && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="font-sans font-semibold text-amber-700 dark:text-amber-300">
                              Barang Baru (Non-Katalog)
                            </span>
                          </>
                        )}
                        {req.bag_name && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="font-sans font-semibold text-sky-600 dark:text-sky-400">
                              Tas: {req.bag_name}
                            </span>
                          </>
                        )}
                        {!isPurchaseReq && req.kategori_barang === 'Alat' && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="font-sans font-semibold text-amber-700 dark:text-amber-300">
                              Alat (Wajib Kembali)
                            </span>
                          </>
                        )}
                      </div>

                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {itemHeading}
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          {req.kode_id ? `SN: ${req.kode_id}` : `${req.jumlah} ${req.tipe_stok || 'unit'}`}
                        </span>
                        {isPurchaseReq && req.purchase_estimated_price != null && Number(req.purchase_estimated_price) > 0 && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              Estimasi: Rp {Number(req.purchase_estimated_price).toLocaleString('id-ID')}
                            </span>
                          </>
                        )}
                        <span className="text-slate-400">·</span>
                        <span>
                          Pemohon: <strong className="text-slate-800 dark:text-slate-200">{req.nama_pemohon || req.pemohon_id}</strong>
                        </span>
                        {isReturnReq && req.origin_request_id && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-indigo-600 dark:text-indigo-400">
                              Asal: {req.origin_request_id}
                            </span>
                          </>
                        )}
                        <span className="text-slate-400">·</span>
                        <span className="font-mono tabular-nums">{formatWibDateTime(req.dibuat_pada)}</span>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isReturnReq ? 'Catatan Kembali: ' : isPurchaseReq ? 'Kebutuhan: ' : 'Alasan: '}{req.alasan}
                        {req.catatan_penolakan ? ` · Catatan Tolak: ${req.catatan_penolakan}` : ''}
                        {req.status === 'selesai' && req.return_notes
                          ? isPurchaseReq
                            ? ` · Catatan Beli: ${req.return_notes}`
                            : ` · Pemakaian: ${req.return_notes}`
                          : ''}
                        {req.status !== 'selesai' && req.return_condition
                          ? ` · Kondisi: ${CONDITION_DISPLAY[req.return_condition] || req.return_condition} (Box ${req.return_box_kode || req.return_box_id})`
                          : ''}
                      </p>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isManager && isPending && isReturnReq && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openReturnDialog(req)}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1 disabled:opacity-50 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Verifikasi &amp; Terima</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReject(req)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1 disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Tolak</span>
                          </button>
                        </>
                      )}

                      {isManager && isPending && isPurchaseReq && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApprove(req)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-1 disabled:opacity-50 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Setujui Pembelian</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReject(req)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1 disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Tolak</span>
                          </button>
                        </>
                      )}

                      {isManager && isPending && !isReturnReq && !isPurchaseReq && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApprove(req)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 disabled:opacity-50 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Setujui &amp; Reservasi</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReject(req)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1 disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Tolak</span>
                          </button>
                        </>
                      )}

                      {isManager && isApproved && isPurchaseReq && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openCompleteDialog(req)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Tandai Sudah Dibeli</span>
                        </button>
                      )}

                      {isManager && isApproved && !isPurchaseReq && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setPickupTarget(req);
                            setPickupOccurredLocal(getCurrentWibDateTimeLocalInput());
                            setPickupNotes('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Catat Pengambilan</span>
                        </button>
                      )}

                      {isPickedUp && req.kategori_barang !== 'Alat' && (isManager || isOwner) && !pendingReturnOriginIds.has(req.id) && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openCompleteDialog(req)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Selesai (Terpakai)</span>
                        </button>
                      )}

                      {isManager && isPickedUp && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openReturnDialog(req)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Kembalikan Barang</span>
                        </button>
                      )}

                      {(isManager || isOwner) && (isPending || isApproved) && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCancel(req)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium"
                        >
                          Batalkan
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleTimeline(req.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium flex items-center gap-1"
                      >
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>Timeline</span>
                        {isOpenTimeline ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Expandable Timeline */}
                  {isOpenTimeline && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                        Riwayat Aktivitas Request {req.id} (WIB)
                      </div>
                      {loadingTimelineId === req.id ? (
                        <div className="text-[11px] text-slate-400">Memuat timeline...</div>
                      ) : (timelines[req.id] || []).length === 0 ? (
                        <div className="text-[11px] text-slate-400">Belum ada log aktivitas tercatat.</div>
                      ) : (
                        <div className="space-y-1.5">
                          {(timelines[req.id] || []).map((entry) => (
                            <div
                              key={entry.id_aktivitas}
                              className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]"
                            >
                              <div>
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                  {entry.id_aktivitas}
                                </span>{' '}
                                <span className="text-slate-400">·</span>{' '}
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400 uppercase">
                                  {entry.aksi.replace(/_/g, ' ')}
                                </span>
                                <span className="text-slate-400"> · </span>
                                <span className="text-slate-700 dark:text-slate-300">
                                  Pelaku: <strong>{entry.actor_nama || entry.nama_pelaku || '-'}</strong>
                                  {entry.is_on_behalf && entry.recorded_by_nama
                                    ? ` (Dicatat oleh ${entry.recorded_by_nama})`
                                    : ''}
                                </span>
                                {entry.catatan && (
                                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">{entry.catatan}</div>
                                )}
                              </div>
                              <div className="font-mono text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                                {formatWibDateTime(entry.occurred_at || entry.waktu)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Subtab 2: Barang di Tangan Teknisi */}
      {subTab === 'held' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {filteredHeld.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Tidak ada alat atau barang yang sedang dipegang teknisi saat ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase">
                  <tr>
                    <th className="py-3 px-4">Teknisi</th>
                    <th className="py-3 px-4">Produk &amp; Tipe</th>
                    <th className="py-3 px-4">SN / Jumlah</th>
                    <th className="py-3 px-4">Diambil (WIB)</th>
                    <th className="py-3 px-4">Durasi Pegang</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredHeld.map((h) => {
                    const isHeldOwner = Boolean(user && (h.pemohon_id === user.id || h.actor_id === user.id));
                    return (
                      <tr key={h.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-slate-100">{h.nama_pemohon || h.pemohon_id}</div>
                          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">{h.id}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {h.nama_produk} — {h.nama_tipe}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {h.kategori_barang || 'Barang Habis Pakai'}
                            {h.bag_name ? ` · Tas: ${h.bag_name}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          {h.kode_id || `${h.jumlah} ${h.tipe_stok || 'unit'}`}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                          {formatWibDateTime(h.taken_at || h.diproses_pada || h.dibuat_pada)}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                          {formatDurationSince(h.taken_at || h.diproses_pada, h.held_duration_ms)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {h.has_pending_return && (
                              <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mr-1">
                                Menunggu Verifikasi
                              </span>
                            )}
                            {!h.has_pending_return && h.kategori_barang !== 'Alat' && (isManager || isHeldOwner) && (
                              <button
                                type="button"
                                onClick={() => openCompleteDialog(h)}
                                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Selesai (Terpakai)</span>
                              </button>
                            )}
                            {isManager ? (
                              <button
                                type="button"
                                onClick={() => openReturnDialog(h)}
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Kembalikan</span>
                              </button>
                            ) : !h.has_pending_return && h.kategori_barang === 'Alat' ? (
                              <span className="text-[11px] text-slate-400">Ajukan via Kembalikan Barang</span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal: Ajukan Barang / Pengembalian Alat */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                {reqMode === 'kembalikan'
                  ? 'Ajukan Pengembalian Barang / Alat'
                  : reqMode === 'beli'
                  ? 'Ajukan Pembelian Barang Baru / Restock'
                  : 'Ajukan Permohonan Ambil Barang / Alat'}
              </h3>
              <button type="button" onClick={() => setIsCreateOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3.5 text-xs">
              {/* Pilihan Mode Request: Ambil vs Kembalikan vs Beli */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Jenis Pengajuan *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setReqMode('ambil')}
                    className={`py-2 px-2.5 rounded-md font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      reqMode === 'ambil'
                        ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>Ambil Barang</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReqMode('kembalikan');
                      const firstHeld = eligibleReturnItems[0];
                      setReqOriginId(firstHeld?.id || '');
                      setReqReturnBoxId(firstHeld?.box_id || boxes[0]?.id || '');
                    }}
                    className={`py-2 px-2.5 rounded-md font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      reqMode === 'kembalikan'
                        ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Kembalikan ({eligibleReturnItems.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReqMode('beli')}
                    className={`py-2 px-2.5 rounded-md font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      reqMode === 'beli'
                        ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Ajukan Pembelian</span>
                  </button>
                </div>
              </div>

              {allowOnBehalf && (
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Atas Nama Teknisi</span>
                  </label>
                  <select
                    value={reqActorId}
                    onChange={(e) => {
                      const nextActor = e.target.value;
                      setReqActorId(nextActor);
                      const nextHeld = heldItems.find(
                        (h) => (h.actor_id || h.pemohon_id) === (nextActor || user?.id) && !h.has_pending_return
                      );
                      setReqOriginId(nextHeld?.id || '');
                      if (nextHeld?.box_id) setReqReturnBoxId(nextHeld.box_id);
                    }}
                    className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value={user?.id || ''}>{user?.name} (Diri Sendiri)</option>
                    {actors
                      .filter((a) => a.id !== user?.id)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.role})
                        </option>
                      ))}
                  </select>
                  {user && reqActorId && reqActorId !== user.id && (
                    <input
                      type="text"
                      required
                      placeholder="Alasan membuat request atas nama teknisi ini..."
                      value={reqOnBehalfReason}
                      onChange={(e) => setReqOnBehalfReason(e.target.value)}
                      className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  )}
                </div>
              )}

              {reqMode === 'kembalikan' ? (
                <div className="space-y-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Pilih Barang / Alat yang Sedang Dibawa *
                    </label>
                    {eligibleReturnItems.length === 0 ? (
                      <div className="p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                        {actorHeldItems.length > 0
                          ? 'Semua barang yang dibawa sudah memiliki pengajuan pengembalian menunggu verifikasi gudang.'
                          : 'Tidak ada barang atau alat berstatus Diambil pada akun ini.'}
                      </div>
                    ) : (
                      <select
                        value={reqOriginId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setReqOriginId(id);
                          const chosen = eligibleReturnItems.find((h) => h.id === id);
                          if (chosen?.box_id) setReqReturnBoxId(chosen.box_id);
                        }}
                        className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                      >
                        {eligibleReturnItems.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.nama_produk} — {h.nama_tipe} ({h.kode_id ? `SN: ${h.kode_id}` : `${h.jumlah} ${h.tipe_stok || 'unit'}`}) · {h.id}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Kondisi Barang Saat Dikembalikan *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { value: 'Baru', label: 'Belum Terpakai', desc: 'Baru / Utuh' },
                          { value: 'Baik', label: 'Normal', desc: 'Terpakai & Baik' },
                          { value: 'Rusak', label: 'Rusak', desc: 'Perlu Tindakan' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setReqReturnCondition(opt.value)}
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
                            reqReturnCondition === opt.value
                              ? opt.value === 'Rusak'
                                ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                : opt.value === 'Baru'
                                ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                                : 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="font-bold">{opt.label}</div>
                          <div className="text-[10px] opacity-80 mt-0.5">{opt.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Storage Box Tujuan Pengembalian *
                    </label>
                    <select
                      value={reqReturnBoxId}
                      onChange={(e) => setReqReturnBoxId(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                    >
                      {boxes.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.kode} {b.keterangan ? `- ${b.keterangan}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : reqMode === 'beli' ? (
                <div className="space-y-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Sumber Barang yang Diajukan *
                    </label>
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setPurchaseSource('katalog')}
                        className={`py-2 px-3 rounded-md font-bold transition-colors whitespace-nowrap ${
                          purchaseSource === 'katalog'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        Pilih dari Katalog
                      </button>
                      <button
                        type="button"
                        onClick={() => setPurchaseSource('baru')}
                        className={`py-2 px-3 rounded-md font-bold transition-colors whitespace-nowrap ${
                          purchaseSource === 'baru'
                            ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        Ketik Barang Baru
                      </button>
                    </div>
                  </div>

                  {purchaseSource === 'katalog' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Produk *</label>
                        <select
                          value={reqProdId}
                          onChange={(e) => {
                            const pId = Number(e.target.value);
                            setReqProdId(pId);
                            const prod = products.find((p) => p.id === pId);
                            const firstT = prod?.tipes?.[0];
                            setReqTipeId(firstT?.id || '');
                          }}
                          className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nama}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Tipe *</label>
                        <select
                          value={reqTipeId}
                          onChange={(e) => setReqTipeId(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          {tipesForProduct.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nama_tipe} (Sisa: {t.mode_stok === 'roll_meter' && t.cable_summary ? `${t.cable_summary.total_meter} m` : (t.stok_tersedia ?? 0)})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Nama &amp; Spesifikasi Barang Baru *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Misal: MikroTik RB5009UG+S+IN / Kabel Dropcore 2 Core 1000m"
                        value={purchaseItemName}
                        onChange={(e) => setPurchaseItemName(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {purchaseSource === 'katalog' && selectedTipe?.mode_stok === 'roll_meter'
                          ? 'Panjang Diajukan (meter) *'
                          : 'Jumlah Diajukan *'}
                      </label>
                      {purchaseSource === 'katalog' && selectedTipe?.mode_stok === 'roll_meter' ? (
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          required
                          value={reqJumlah}
                          onChange={(e) => setReqJumlah(e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums"
                        />
                      ) : (
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          value={reqJumlah}
                          onChange={(e) => setReqJumlah(e.target.value.replace(/\D/g, ''))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-slate-900 dark:text-slate-100"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Estimasi Harga (Rp) · Opsional
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Kosongkan jika belum tahu"
                        value={
                          purchaseEstimatedPrice
                            ? Number(purchaseEstimatedPrice).toLocaleString('id-ID')
                            : ''
                        }
                        onChange={(e) => setPurchaseEstimatedPrice(e.target.value.replace(/\D/g, ''))}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Pilih Kebutuhan Pengambilan *
                    </label>
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setTakeScope('satuan')}
                        className={`py-2 px-3 rounded-md font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          takeScope === 'satuan'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Alat / Barang Satuan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTakeScope('tas');
                          if (!reqBagId && bags[0]?.id) setReqBagId(bags[0].id);
                        }}
                        className={`py-2 px-3 rounded-md font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          takeScope === 'tas'
                            ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <Briefcase className="w-3.5 h-3.5" />
                        <span>Pilih Paket Tas ({bags.length})</span>
                      </button>
                    </div>
                  </div>

                  {takeScope === 'tas' ? (
                    <div className="space-y-3">
                      {bags.length === 0 ? (
                        <div className="p-3.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                          Belum ada Tas Kerja Lapangan terdaftar di kantor. Buat paket tas terlebih dahulu lewat menu{' '}
                          <strong className="text-slate-700 dark:text-slate-200">Cek Tas Kerja → Kelola Tas</strong>.
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Pilih Tas Lapangan *
                            </label>
                            <select
                              value={reqBagId}
                              onChange={(e) => setReqBagId(e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                            >
                              {bags.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.nama_tas} ({b.items.length} jenis · {b.total_unit} unit)
                                </option>
                              ))}
                            </select>
                          </div>

                          {selectedBag && (
                            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 dark:text-slate-100">
                                  Isi {selectedBag.nama_tas}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {selectedBag.total_unit} total unit
                                </span>
                              </div>
                              {selectedBag.keterangan && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">{selectedBag.keterangan}</p>
                              )}
                              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-1">
                                {selectedBag.items.map((it, idx) => {
                                  const avail = Number(it.stok_tersedia ?? 0);
                                  const enough = avail >= (it.jumlah || 1);
                                  return (
                                    <div key={`${it.tipe_id}-${idx}`} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                                      <div className="min-w-0">
                                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                                          {it.nama_produk} — {it.nama_tipe}
                                        </span>
                                        {it.kode_id && (
                                          <span className="ml-1.5 font-mono text-slate-500 dark:text-slate-400">
                                            (SN: {it.kode_id})
                                          </span>
                                        )}
                                      </div>
                                      <div className="shrink-0 font-mono tabular-nums flex items-center gap-2">
                                        <span className="font-bold text-slate-900 dark:text-slate-100">
                                          ×{it.jumlah} {it.tipe_stok || 'unit'}
                                        </span>
                                        <span className={enough ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-rose-600 dark:text-rose-400 font-bold'}>
                                          {enough ? `Stok: ${avail}` : `Kurang (Sisa ${avail})`}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              {bagHasInsufficientStock && (
                                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 pt-1">
                                  Sebagian alat di dalam tas ini stoknya belum mencukupi untuk diajukan penuh.
                                </p>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Produk *</label>
                          <select
                            value={reqProdId}
                            onChange={(e) => {
                              const pId = Number(e.target.value);
                              setReqProdId(pId);
                              const prod = products.find((p) => p.id === pId);
                              const firstT = prod?.tipes?.[0];
                              setReqTipeId(firstT?.id || '');
                              setReqBoxId(firstT?.sebaran_box?.[0]?.box_id || boxes[0]?.id || '');
                            }}
                            className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.nama} ({p.kategori_barang || 'Habis Pakai'})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Tipe *</label>
                          <select
                            value={reqTipeId}
                            onChange={(e) => {
                              const tId = Number(e.target.value);
                              setReqTipeId(tId);
                              const t = tipesForProduct.find((x) => x.id === tId);
                              if (t?.sebaran_box?.[0]?.box_id) setReqBoxId(t.sebaran_box[0].box_id);
                            }}
                            className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                          >
                            {tipesForProduct.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.nama_tipe} (Tersedia: {t.mode_stok === 'roll_meter' && t.cable_summary ? `${t.cable_summary.total_meter} m` : (t.stok_tersedia ?? 0)})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {selectedTipe?.mode_stok === 'per_id' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              SN Spesifik (Opsional — kosongkan untuk alokasi otomatis saat disetujui)
                            </label>
                            <input
                              type="text"
                              placeholder="Contoh: ZTEGD1234567"
                              value={reqKodeId}
                              onChange={(e) => setReqKodeId(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Jumlah Unit</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              disabled={Boolean(reqKodeId.trim())}
                              value={reqKodeId.trim() ? '1' : reqJumlah}
                              onChange={(e) => setReqJumlah(e.target.value.replace(/\D/g, ''))}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-slate-900 dark:text-slate-100"
                            />
                          </div>
                        </div>
                      ) : selectedTipe?.mode_stok === 'roll_meter' ? (
                        <div className="space-y-2.5">
                          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                Ringkasan Roll Kabel Tersedia
                              </span>
                              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {selectedTipe.cable_summary
                                  ? `${selectedTipe.cable_summary.total_meter} m (${selectedTipe.cable_summary.roll_utuh} utuh · ${selectedTipe.cable_summary.roll_terbuka} terbuka)`
                                  : `${selectedTipe.stok_tersedia ?? 0} m`}
                              </span>
                            </div>
                            {selectedTipe.cable_summary && selectedTipe.cable_summary.open_rolls.length > 0 && (
                              <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                                Roll terbuka: {selectedTipe.cable_summary.open_rolls.map((r) => `${r.kode_id} (${r.length_remaining} m)`).join(', ')}
                              </p>
                            )}
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Sistem otomatis memotong secara FIFO dari roll terbuka dengan sisa terkecil dahulu, lalu roll utuh terlama.
                            </p>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Panjang Dibutuhkan (meter) *
                            </label>
                            <input
                              type="number"
                              min={0.01}
                              step="0.01"
                              required
                              placeholder="Contoh: 85.5"
                              value={reqJumlah}
                              onChange={(e) => setReqJumlah(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Box Asal</label>
                            <select
                              value={reqBoxId}
                              onChange={(e) => setReqBoxId(e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                            >
                              {boxes.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.kode}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Jumlah</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={reqJumlah}
                              onChange={(e) => setReqJumlah(e.target.value.replace(/\D/g, ''))}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-slate-900 dark:text-slate-100"
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {reqMode === 'kembalikan'
                    ? 'Catatan Kondisi / Alasan Pengembalian *'
                    : reqMode === 'beli'
                    ? 'Alasan / Kebutuhan Pembelian *'
                    : 'Alasan / Nomor Tiket Pemakaian *'}
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder={
                    reqMode === 'kembalikan'
                      ? 'Misal: Pekerjaan selesai, barang tidak terpakai dan masih utuh / kabel bodi normal...'
                      : reqMode === 'beli'
                      ? 'Misal: Stok gudang habis / kebutuhan proyek perluasan ODP cluster selatan...'
                      : takeScope === 'tas'
                      ? 'Misal: Tiket #INC-4092 · Aktivasi & splicing cluster utara...'
                      : 'Misal: Pemasangan pelanggan baru Cluster Melati / Peminjaman splicer lapangan...'
                  }
                  value={reqAlasan}
                  onChange={(e) => setReqAlasan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {reqMode === 'beli'
                  ? 'Notifikasi WhatsApp ke penerima aktif akan dikirim otomatis khusus untuk pengajuan pembelian barang ini.'
                  : 'Pengambilan dan pengembalian barang dicatat di sistem tanpa mengirim notifikasi WhatsApp.'}
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    creating ||
                    (reqMode === 'kembalikan' && eligibleReturnItems.length === 0) ||
                    (reqMode === 'ambil' && takeScope === 'tas' && (!reqBagId || bags.length === 0 || bagHasInsufficientStock))
                  }
                  className={`px-4 py-2 font-bold text-white rounded-lg disabled:opacity-50 ${
                    reqMode === 'kembalikan'
                      ? 'bg-indigo-600 hover:bg-indigo-500'
                      : reqMode === 'beli'
                      ? 'bg-amber-600 hover:bg-amber-500'
                      : 'bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500'
                  }`}
                >
                  {creating
                    ? 'Mengirim...'
                    : reqMode === 'kembalikan'
                    ? 'Ajukan Pengembalian'
                    : reqMode === 'beli'
                    ? 'Ajukan Pembelian'
                    : takeScope === 'tas'
                    ? 'Ajukan Paket Tas'
                    : 'Kirim Permohonan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Catat Pengambilan Barang */}
      {pickupTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                Konfirmasi Pengambilan ({pickupTarget.id})
              </h3>
              <button type="button" onClick={() => setPickupTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmPickup} className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  {pickupTarget.nama_produk} — {pickupTarget.nama_tipe}
                </div>
                <div className="font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  Pemohon: {pickupTarget.nama_pemohon} · {pickupTarget.kode_id || `${pickupTarget.jumlah} ${pickupTarget.tipe_stok || 'unit'}`}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Waktu Penyerahan (WIB) *
                </label>
                <input
                  type="datetime-local"
                  value={pickupOccurredLocal}
                  onChange={(e) => setPickupOccurredLocal(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Penyerahan (Opsional)
                </label>
                <input
                  type="text"
                  value={pickupNotes}
                  onChange={(e) => setPickupNotes(e.target.value)}
                  placeholder="Misal: Diserahkan langsung di meja gudang..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPickupTarget(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pickingUp}
                  className="px-4 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg disabled:opacity-50"
                >
                  {pickingUp ? 'Menyimpan...' : 'Konfirmasi Diambil'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Verifikasi & Pengembalian Alat / Barang */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                {returnTarget.request_type === 'kembalikan'
                  ? `Verifikasi Pengembalian (${returnTarget.id})`
                  : `Catat Pengembalian (${returnTarget.id})`}
              </h3>
              <button type="button" onClick={() => setReturnTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmReturn} className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  {returnTarget.nama_produk} — {returnTarget.nama_tipe}
                </div>
                <div className="font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  Pemegang: {returnTarget.nama_pemohon} · {returnTarget.kode_id || `${returnTarget.jumlah} unit`}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Storage Box Tujuan *
                  </label>
                  <select
                    value={returnBoxId}
                    onChange={(e) => setReturnBoxId(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                  >
                    {boxes.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.kode}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kondisi Saat Kembali *
                  </label>
                  <select
                    value={returnCondition}
                    onChange={(e) => setReturnCondition(e.target.value as any)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="Baik">Normal (Baik)</option>
                    <option value="Baru">Belum Terpakai (Baru)</option>
                    <option value="Rusak">Rusak</option>
                    <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Waktu Pengembalian (WIB) *
                </label>
                <input
                  type="datetime-local"
                  value={returnOccurredLocal}
                  onChange={(e) => setReturnOccurredLocal(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Pemeriksaan Kondisi
                </label>
                <textarea
                  rows={2}
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder="Misal: Kondisi lengkap, baterai normal, kabel bersih..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReturnTarget(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={returning}
                  className="px-4 py-2 font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg disabled:opacity-50"
                >
                  {returning ? 'Menyimpan...' : returnTarget.request_type === 'kembalikan' ? 'Verifikasi & Terima' : 'Simpan Pengembalian'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Tandai Selesai — Terpakai Pelanggan atau Pembelian Selesai */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                {completeTarget.request_type === 'beli'
                  ? `Tandai Sudah Dibeli (${completeTarget.id})`
                  : `Tandai Selesai — Terpakai Pelanggan (${completeTarget.id})`}
              </h3>
              <button type="button" onClick={() => setCompleteTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmComplete} className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  {completeTarget.request_type === 'beli' && !completeTarget.tipe_id
                    ? completeTarget.purchase_item_name || 'Usulan Barang Baru'
                    : `${completeTarget.nama_produk} — ${completeTarget.nama_tipe}`}
                </div>
                <div className="font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  Pemohon: {completeTarget.nama_pemohon} ·{' '}
                  {completeTarget.kode_id
                    ? `SN: ${completeTarget.kode_id}`
                    : `${completeTarget.jumlah} ${completeTarget.tipe_stok || 'unit'}`}
                </div>
              </div>

              {completeTarget.request_type !== 'beli' && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama / ID Pelanggan *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Misal: Budi Santoso / CID-20418"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {completeTarget.request_type === 'beli'
                    ? 'Catatan Pembelian / No. PO / Vendor (Opsional)'
                    : 'Catatan Pemasangan pada Pelanggan *'}
                </label>
                <textarea
                  rows={2}
                  required={completeTarget.request_type !== 'beli'}
                  value={usageNotes}
                  onChange={(e) => setUsageNotes(e.target.value)}
                  placeholder={
                    completeTarget.request_type === 'beli'
                      ? 'Misal: Dibeli via vendor ABC · No. PO-2026-114'
                      : 'Misal: Terpasang aktivasi baru Cluster Melati Blok B4, redaman -18 dBm'
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Waktu Penyelesaian (WIB) *
                </label>
                <input
                  type="datetime-local"
                  value={completeOccurredLocal}
                  onChange={(e) => setCompleteOccurredLocal(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompleteTarget(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={completing}
                  className="px-4 py-2 font-bold text-white bg-teal-600 hover:bg-teal-500 rounded-lg disabled:opacity-50"
                >
                  {completing
                    ? 'Menyimpan...'
                    : completeTarget.request_type === 'beli'
                    ? 'Konfirmasi Sudah Dibeli'
                    : 'Konfirmasi Selesai Terpakai'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Alasan Penolakan Request */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                Tolak Request ({rejectTarget.id})
              </h3>
              <button type="button" onClick={() => setRejectTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmReject} className="space-y-3 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                {rejectTarget.request_type === 'beli' && !rejectTarget.tipe_id
                  ? rejectTarget.purchase_item_name || 'Usulan Barang Baru'
                  : `${rejectTarget.nama_produk} — ${rejectTarget.nama_tipe}`}{' '}
                ({rejectTarget.nama_pemohon})
              </p>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Alasan Penolakan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Tulis alasan penolakan untuk teknisi..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={rejecting}
                  className="px-4 py-2 font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg disabled:opacity-50"
                >
                  {rejecting ? 'Memproses...' : 'Tolak Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
