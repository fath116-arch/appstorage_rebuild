/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ChecklistView — Tab Navbar Khusus Pengecekan Isi Tas Kerja Lapangan
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { TabSlideView } from './common/TabSlideView';
import { SlidingTab, SlidingTabsTrack } from './common/SlidingTabs';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { api, ToolBagRecord } from '../services/api';
import { formatWibDateTime } from '../utils/timezone';
import { getErrorMessage } from '../utils/errorUtils';
import {
  Briefcase,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  Trash2,
  Send,
  History,
  Wrench,
  CheckSquare,
  ShieldCheck,
  Pencil,
  Package,
  X
} from 'lucide-react';
import {
  BentoKpiTile,
  CardHeader,
  HeroTab,
  HeroTabsTrack,
  PageHeroCard,
  StatusPill
} from './common/CardKit';
import { useStaggerIn } from '../hooks/useStaggerIn';
import { shakeFormInvalidFields, triggerFieldShake } from '../utils/formValidation';

export type ItemStatus = 'LENGKAP' | 'KETINGGALAN' | 'RUSAK';

export interface FieldToolCheckItem {
  id: string;
  toolName: string;
  category: string;
  departureStatus: ItemStatus;
  returnStatus: ItemStatus;
  notes?: string;
}

export interface InspectionLog {
  id: string;
  bagName: string;
  inspectionNote?: string;
  technicianName: string;
  departureTime: string;
  returnTime?: string;
  phase: 'KEBERANGKATAN' | 'SELESAI_KEPULANGAN';
  totalTools: number;
  departureCompleteCount: number;
  departureMissingCount: number;
  returnCompleteCount: number;
  returnMissingCount: number;
  items: FieldToolCheckItem[];
}

interface BagDraftItem {
  produk_id: number;
  nama_produk: string;
  kategori_barang: 'Alat' | 'Barang Habis Pakai';
  tipe_stok: string;
  mode_stok: 'per_id' | 'jumlah' | 'roll_meter';
  jumlah: number;
  kode_id?: string | null;
}

const DEFAULT_FIELD_TOOLS: Omit<FieldToolCheckItem, 'departureStatus' | 'returnStatus'>[] = [
  { id: 'tool-1', toolName: 'Optical Power Meter (OPM) Fiber Optical', category: 'Alat Ukur FO' },
  { id: 'tool-2', toolName: 'Visual Fault Locator (VFL / Red Laser 10mW)', category: 'Alat Ukur FO' },
  { id: 'tool-3', toolName: 'Fusion Splicer Fiber & Cleaver Set', category: 'Alat Sambung FO' },
  { id: 'tool-4', toolName: 'Tang Crimping RJ45 & RJ11 Cat6', category: 'Perkakas LAN' },
  { id: 'tool-5', toolName: 'Digital Cable Tester LAN RJ45/RJ11', category: 'Alat Ukur LAN' },
  { id: 'tool-6', toolName: 'Kabel Console Cisco/Mikrotik (USB to RJ45)', category: 'Kabel Konfigurasi' },
  { id: 'tool-7', toolName: 'Multimeter Digital Sanwa CD800a', category: 'Alat Listrik' },
  { id: 'tool-8', toolName: 'Obeng Set Presisi & Tang Potong ESD', category: 'Perkakas Tangan' },
  { id: 'tool-9', toolName: 'Patch Cord FO SC-LC Duplex 3m (Cadangan Uji)', category: 'Aksesori Uji' },
  { id: 'tool-10', toolName: 'Helm Keselamatan K3 & Rompi K3 Lapangan', category: 'APD & Safety' }
];

const STORAGE_KEY = 'fieldops_inspection_history';

function buildChecklistFromBag(bag: ToolBagRecord | null): FieldToolCheckItem[] {
  if (!bag || bag.items.length === 0) {
    return DEFAULT_FIELD_TOOLS.map(t => ({
      ...t,
      departureStatus: 'LENGKAP',
      returnStatus: 'LENGKAP',
      notes: ''
    }));
  }
  return bag.items.map((it, idx) => ({
    id: `bag-${bag.id}-${it.produk_id}-${idx}`,
    toolName: `${it.nama_produk} (${it.jumlah} ${it.tipe_stok || 'unit'}${it.kode_id ? `, SN: ${it.kode_id}` : ''})`,
    category: it.kategori_barang || 'Alat',
    departureStatus: 'LENGKAP',
    returnStatus: 'LENGKAP',
    notes: ''
  }));
}

export const ChecklistView: React.FC = () => {
  const { products, bags, refreshData, showToast } = useInventory();
  const { user } = useAuth();

  const [activeView, setActiveView] = useState<'INSPECTION' | 'BAGS' | 'HISTORY'>('INSPECTION');
  const [inspectionPhase, setInspectionPhase] = useState<'KEBERANGKATAN' | 'KEPULANGAN'>('KEBERANGKATAN');
  const [selectedBagId, setSelectedBagId] = useState<string>('');
  const [inspectorNote, setInspectorNote] = useState('');
  const [customToolName, setCustomToolName] = useState('');
  const [isAddingCustomTool, setIsAddingCustomTool] = useState(false);

  const [toolsChecklist, setToolsChecklist] = useState<FieldToolCheckItem[]>(() =>
    buildChecklistFromBag(null)
  );

  // Kelola Daftar Tas
  const [editingBagId, setEditingBagId] = useState<string | null>(null);
  const [bagFormOpen, setBagFormOpen] = useState(false);
  const [bagName, setBagName] = useState('');
  const [bagNotes, setBagNotes] = useState('');
  const [bagDraftItems, setBagDraftItems] = useState<BagDraftItem[]>([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [onlyToolCategory, setOnlyToolCategory] = useState(true);
  const [pickProdukId, setPickProdukId] = useState<number | ''>('');
  const [pickQty, setPickQty] = useState('1');
  const [pickKodeId, setPickKodeId] = useState('');
  const [savingBag, setSavingBag] = useState(false);
  const [confirmDeleteBagId, setConfirmDeleteBagId] = useState<string | null>(null);
  const [deletingBag, setDeletingBag] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [historyLogs, setHistoryLogs] = useState<InspectionLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(historyLogs));
    } catch (e) {
      console.warn('Failed to save inspection logs history', e);
    }
  }, [historyLogs]);

  // Catalog Tool Options for Bag Builder
  const catalogProductOptions = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const list: Array<{
      produk_id: number;
      nama_produk: string;
      kategori_barang: 'Alat' | 'Barang Habis Pakai';
      tipe_stok: string;
      mode_stok: 'per_id' | 'jumlah' | 'roll_meter';
      stok_tersedia: number;
    }> = [];

    for (const p of products) {
      const katBarang = p.kategori_barang === 'Alat' ? 'Alat' : 'Barang Habis Pakai';
      if (onlyToolCategory && katBarang !== 'Alat') continue;
      const label = `${p.nama} ${p.jenis_nama || ''} ${p.prefix_id || ''}`.toLowerCase();
      if (q && !label.includes(q)) continue;
      const resolvedMode: 'per_id' | 'jumlah' | 'roll_meter' =
        p.mode_stok === 'roll_meter' ? 'roll_meter' : p.mode_stok === 'per_id' ? 'per_id' : 'jumlah';
      list.push({
        produk_id: p.id,
        nama_produk: p.nama,
        kategori_barang: katBarang,
        tipe_stok: resolvedMode === 'roll_meter' ? 'meter' : (p.tipe_stok || 'unit'),
        mode_stok: resolvedMode,
        stok_tersedia: resolvedMode === 'roll_meter' && p.cable_summary
          ? Number(p.cable_summary.total_meter || 0)
          : Number(p.total_stok || 0)
      });
    }
    return list;
  }, [products, catalogSearch, onlyToolCategory]);

  useEffect(() => {
    if (catalogProductOptions.length > 0 && !catalogProductOptions.some(o => o.produk_id === Number(pickProdukId))) {
      setPickProdukId(catalogProductOptions[0].produk_id);
    } else if (catalogProductOptions.length === 0) {
      setPickProdukId('');
    }
  }, [catalogProductOptions, pickProdukId]);

  const selectedBag = useMemo(
    () => bags.find(b => b.id === selectedBagId) || null,
    [bags, selectedBagId]
  );

  useEffect(() => {
    if (bags.length > 0 && !selectedBagId) {
      setSelectedBagId(bags[0].id);
      setToolsChecklist(buildChecklistFromBag(bags[0]));
    }
  }, [bags, selectedBagId]);

  const handleSelectInspectionBag = (bagId: string) => {
    setSelectedBagId(bagId);
    const bag = bags.find(b => b.id === bagId) || null;
    setToolsChecklist(buildChecklistFromBag(bag));
  };

  const openCreateBagForm = () => {
    setEditingBagId(null);
    setBagName('');
    setBagNotes('');
    setBagDraftItems([]);
    setCatalogSearch('');
    setOnlyToolCategory(true);
    setPickQty('1');
    setPickKodeId('');
    setBagFormOpen(true);
  };

  const openEditBagForm = (bag: ToolBagRecord) => {
    setEditingBagId(bag.id);
    setBagName(bag.nama_tas);
    setBagNotes(bag.keterangan || '');
    setBagDraftItems(
      bag.items.map(it => ({
        produk_id: it.produk_id,
        nama_produk: it.nama_produk,
        kategori_barang: it.kategori_barang || 'Alat',
        tipe_stok: it.tipe_stok || 'unit',
        mode_stok: it.mode_stok === 'roll_meter' ? 'roll_meter' : it.mode_stok === 'per_id' ? 'per_id' : 'jumlah',
        jumlah: it.jumlah || 1,
        kode_id: it.kode_id || null
      }))
    );
    setCatalogSearch('');
    setPickQty('1');
    setPickKodeId('');
    setBagFormOpen(true);
  };

  const handleAddCatalogToolToBag = () => {
    const matched = catalogProductOptions.find(o => o.produk_id === Number(pickProdukId));
    if (!matched) {
      showToast('Pilih produk alat dari katalog terlebih dahulu.', 'warning');
      return;
    }
    const isCable = matched.mode_stok === 'roll_meter';
    const qty = isCable
      ? Math.max(0.01, Math.round((parseFloat(pickQty.replace(',', '.')) || 1) * 100) / 100)
      : Math.max(1, parseInt(pickQty, 10) || 1);
    const cleanKode = pickKodeId.trim() || null;

    setBagDraftItems(prev => {
      const existingIdx = prev.findIndex(
        x => x.produk_id === matched.produk_id && (x.kode_id || null) === cleanKode
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        if (!cleanKode) {
          copy[existingIdx] = { ...copy[existingIdx], jumlah: copy[existingIdx].jumlah + qty };
        }
        return copy;
      }
      return [
        ...prev,
        {
          produk_id: matched.produk_id,
          nama_produk: matched.nama_produk,
          kategori_barang: matched.kategori_barang,
          tipe_stok: matched.tipe_stok,
          mode_stok: matched.mode_stok,
          jumlah: cleanKode ? 1 : qty,
          kode_id: cleanKode
        }
      ];
    });
    setPickQty('1');
    setPickKodeId('');
  };

  const handleSaveBag = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (bagName.trim().length < 2) {
      showToast('Isi nama tas, minimal 2 karakter.', 'warning');
      const nameInput = e.currentTarget.querySelector<HTMLElement>('input[required]');
      triggerFieldShake(nameInput, { focus: true, markInvalid: true });
      return;
    }
    if (bagDraftItems.length === 0) {
      showToast('Tambahkan minimal 1 alat ke dalam tas.', 'warning');
      return;
    }

    setSavingBag(true);
    try {
      const payload = {
        nama_tas: bagName.trim(),
        keterangan: bagNotes.trim(),
        items: bagDraftItems.map(it => ({
          produk_id: it.produk_id,
          jumlah: it.jumlah,
          kode_id: it.kode_id || null
        }))
      };

      if (editingBagId) {
        const res = await api.updateBag(editingBagId, payload);
        showToast(res.message || `Tas "${bagName.trim()}" berhasil diperbarui.`, 'success');
      } else {
        const res = await api.createBag(payload);
        showToast(res.message || `Tas "${bagName.trim()}" berhasil dibuat.`, 'success');
        if (res.bag?.id) {
          setSelectedBagId(res.bag.id);
          setToolsChecklist(buildChecklistFromBag(res.bag));
        }
      }
      setBagFormOpen(false);
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSavingBag(false);
    }
  };

  const handleConfirmDeleteBag = async (bagId: string) => {
    setDeletingBag(true);
    try {
      const res = await api.deleteBag(bagId);
      showToast(res.message || 'Tas berhasil dihapus.', 'info');
      setConfirmDeleteBagId(null);
      if (selectedBagId === bagId) {
        setSelectedBagId('');
        setToolsChecklist(buildChecklistFromBag(null));
      }
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setDeletingBag(false);
    }
  };

  const handleConfirmAddCustomTool = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!customToolName.trim()) {
      shakeFormInvalidFields(e.currentTarget);
      return;
    }
    const newTool: FieldToolCheckItem = {
      id: `custom_${Date.now()}`,
      toolName: customToolName.trim(),
      category: 'Peralatan Tambahan',
      departureStatus: 'LENGKAP',
      returnStatus: 'LENGKAP',
      notes: ''
    };
    setToolsChecklist(prev => [...prev, newTool]);
    setCustomToolName('');
    setIsAddingCustomTool(false);
  };

  const handleUpdateToolStatus = (id: string, phase: 'departure' | 'return', status: ItemStatus) => {
    setToolsChecklist(prev =>
      prev.map(t =>
        t.id === id
          ? phase === 'departure'
            ? { ...t, departureStatus: status }
            : { ...t, returnStatus: status }
          : t
      )
    );
  };

  const departureLengkapCount = toolsChecklist.filter(t => t.departureStatus === 'LENGKAP').length;
  const departureMissingCount = toolsChecklist.filter(t => t.departureStatus === 'KETINGGALAN').length;
  const departureDamagedCount = toolsChecklist.filter(t => t.departureStatus === 'RUSAK').length;

  const returnLengkapCount = toolsChecklist.filter(t => t.returnStatus === 'LENGKAP').length;
  const returnMissingCount = toolsChecklist.filter(t => t.returnStatus === 'KETINGGALAN').length;
  const returnDamagedCount = toolsChecklist.filter(t => t.returnStatus === 'RUSAK').length;

  const handleSaveDepartureInspection = async () => {
    setSubmitting(true);
    try {
      const activeBagLabel = selectedBag?.nama_tas || 'Tas Standar';
      const cleanNote = inspectorNote.trim() || undefined;
      const newLog: InspectionLog = {
        id: `insp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        bagName: activeBagLabel,
        inspectionNote: cleanNote,
        technicianName: user?.name || 'Teknisi IT',
        departureTime: formatWibDateTime(new Date()),
        phase: 'KEBERANGKATAN',
        totalTools: toolsChecklist.length,
        departureCompleteCount: departureLengkapCount,
        departureMissingCount: departureMissingCount + departureDamagedCount,
        returnCompleteCount: 0,
        returnMissingCount: 0,
        items: toolsChecklist
      };

      setHistoryLogs(prev => [newLog, ...prev]);

      await api.createChecklist({
        inspectionType: 'TOOLKIT_CHECK',
        vehicleOrKitName: activeBagLabel,
        items: toolsChecklist,
        notes: cleanNote ? `Cek Berangkat: ${cleanNote}` : 'Pengecekan Keberangkatan Isi Tas'
      }).catch(err => console.warn('Failed to save checklist to server:', err));

      showToast('Pengecekan isi tas (Keberangkatan) berhasil disimpan.', 'success');
      setInspectionPhase('KEPULANGAN');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Pengecekan isi tas belum bisa disimpan. Coba lagi.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveReturnInspection = async () => {
    setSubmitting(true);
    try {
      const returnTime = formatWibDateTime(new Date());
      const activeBagLabel = selectedBag?.nama_tas || 'Tas Standar';
      const cleanNote = inspectorNote.trim() || undefined;

      setHistoryLogs(prev => {
        const existingIdx = prev.findIndex(
          l => l.bagName === activeBagLabel && l.phase === 'KEBERANGKATAN'
        );
        if (existingIdx !== -1) {
          const copy = [...prev];
          copy[existingIdx] = {
            ...copy[existingIdx],
            returnTime,
            inspectionNote: cleanNote || copy[existingIdx].inspectionNote,
            phase: 'SELESAI_KEPULANGAN',
            returnCompleteCount: returnLengkapCount,
            returnMissingCount: returnMissingCount + returnDamagedCount,
            items: toolsChecklist
          };
          return copy;
        }
        const newLog: InspectionLog = {
          id: `insp_ret_${Date.now()}`,
          bagName: activeBagLabel,
          inspectionNote: cleanNote,
          technicianName: user?.name || 'Teknisi IT',
          departureTime: returnTime,
          returnTime,
          phase: 'SELESAI_KEPULANGAN',
          totalTools: toolsChecklist.length,
          departureCompleteCount: departureLengkapCount,
          departureMissingCount: departureMissingCount + departureDamagedCount,
          returnCompleteCount: returnLengkapCount,
          returnMissingCount: returnMissingCount + returnDamagedCount,
          items: toolsChecklist
        };
        return [newLog, ...prev];
      });

      await api.createChecklist({
        inspectionType: 'TOOLKIT_CHECK',
        vehicleOrKitName: activeBagLabel,
        items: toolsChecklist,
        notes: cleanNote ? `Cek Pulang: ${cleanNote}` : 'Verifikasi Kepulangan Isi Tas'
      }).catch(err => console.warn('Failed to save checklist to server:', err));

      showToast('Verifikasi kelengkapan tas (Kepulangan) berhasil disimpan.', 'success');
      setInspectorNote('');
      setInspectionPhase('KEBERANGKATAN');
      setActiveView('HISTORY');
    } finally {
      setSubmitting(false);
    }
  };

  const rootRef = useRef<HTMLDivElement>(null);
  useStaggerIn(rootRef, '[data-anim-card]', [activeView]);

  const activeCompleteCount =
    inspectionPhase === 'KEBERANGKATAN' ? departureLengkapCount : returnLengkapCount;
  const activeIssueCount =
    inspectionPhase === 'KEBERANGKATAN'
      ? departureMissingCount + departureDamagedCount
      : returnMissingCount + returnDamagedCount;

  return (
    <div ref={rootRef} className="space-y-5">
      {/* Unified Hero Banner */}
      <PageHeroCard
        animated
        eyebrow={
          <>
            <span>Pengecekan Lapangan</span>
            <span aria-hidden="true">·</span>
            <span>Tanpa Potong Stok Gudang</span>
          </>
        }
        title="Checklist & Pengecekan Isi Tas Kerja"
        subtitle="Periksa kelengkapan isi tas sebelum berangkat maupun sesudah pulang tugas lapangan, serta atur daftar alat standar per tas kerja."
        tabs={
          <HeroTabsTrack ariaLabel="Bag Check views">
            <HeroTab
              active={activeView === 'INSPECTION'}
              onClick={() => setActiveView('INSPECTION')}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Bag Inspection</span>
            </HeroTab>

            <HeroTab
              active={activeView === 'BAGS'}
              onClick={() => setActiveView('BAGS')}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Tool Bags ({bags.length})</span>
            </HeroTab>

            <HeroTab
              active={activeView === 'HISTORY'}
              onClick={() => setActiveView('HISTORY')}
            >
              <History className="w-3.5 h-3.5" />
              <span>History ({historyLogs.length})</span>
            </HeroTab>
          </HeroTabsTrack>
        }
        actions={
          <button
            type="button"
            onClick={() => {
              setActiveView('BAGS');
              openCreateBagForm();
            }}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-full transition-all flex items-center gap-1.5 ui-shadow-1 active:scale-95 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Tas Baru</span>
          </button>
        }
      />

      {/* 4 Bento Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <BentoKpiTile
          label="Template Tas Kerja"
          value={bags.length}
          iconTone="blue"
          icon={<Package className="w-4 h-4" />}
          caption="Daftar tas standar siap pakai"
          onClick={() => setActiveView('BAGS')}
          active={activeView === 'BAGS'}
        />

        <BentoKpiTile
          label="Alat Dalam Tas Aktif"
          value={toolsChecklist.length}
          iconTone="dark"
          icon={<Briefcase className="w-4 h-4" />}
          caption={selectedBag ? selectedBag.nama_tas : 'Daftar Alat Standar'}
          onClick={() => setActiveView('INSPECTION')}
          active={activeView === 'INSPECTION'}
        />

        <BentoKpiTile
          label={`Alat Lengkap (${inspectionPhase === 'KEBERANGKATAN' ? 'Berangkat' : 'Pulang'})`}
          value={activeCompleteCount}
          valueClass="text-emerald-600 dark:text-emerald-400"
          iconTone="emerald"
          icon={<CheckCircle2 className="w-4 h-4" />}
          badge={
            toolsChecklist.length > 0 && activeCompleteCount === toolsChecklist.length ? (
              <StatusPill tone="emerald">Siap 100%</StatusPill>
            ) : undefined
          }
          caption={`Dari ${toolsChecklist.length} alat diperiksa`}
        />

        <BentoKpiTile
          label="Kendala / Riwayat Audit"
          value={activeIssueCount > 0 ? activeIssueCount : historyLogs.length}
          valueClass={
            activeIssueCount > 0
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-slate-900 dark:text-white'
          }
          iconTone={activeIssueCount > 0 ? 'amber' : 'slate'}
          icon={activeIssueCount > 0 ? <AlertTriangle className="w-4 h-4" /> : <History className="w-4 h-4" />}
          badge={activeIssueCount > 0 ? <StatusPill tone="amber">Perlu cek</StatusPill> : undefined}
          caption={
            activeIssueCount > 0
              ? `${activeIssueCount} alat ketinggalan/rusak`
              : `${historyLogs.length} riwayat pengecekan tersimpan`
          }
          onClick={() => setActiveView('HISTORY')}
          active={activeView === 'HISTORY'}
        />
      </div>

      <TabSlideView tabKey={activeView} order={['INSPECTION', 'BAGS', 'HISTORY']}>
      {/* VIEW 1: KELOLA DAFTAR TAS */}
      {activeView === 'BAGS' && (
        <div data-anim-card className="glass p-5 sm:p-6 space-y-4 text-xs">
          <CardHeader
            eyebrow="Template Peralatan Lapangan"
            title="Daftar Template Tas Kerja Lapangan"
            subtitle="Kelompokkan daftar alat per tas (contoh: Tas FO 1, Tas Maintenance) untuk mempermudah pengecekan isi tas sebelum dan sesudah tugas."
            right={
              !bagFormOpen ? (
                <button
                  type="button"
                  onClick={openCreateBagForm}
                  className="px-3.5 py-2 rounded-full bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Buat Tas Baru</span>
                </button>
              ) : undefined
            }
          />

          {bagFormOpen && (
            <form
              onSubmit={handleSaveBag}
              className="ui-inset p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                  {editingBagId ? 'Ubah Isi & Info Tas Kerja' : 'Buat Tas Kerja Baru'}
                </span>
                <button
                  type="button"
                  onClick={() => setBagFormOpen(false)}
                  className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Tas *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Contoh: Tas FO 1 - Splicing"
                    value={bagName}
                    onChange={e => setBagName(e.target.value)}
                  className="w-full px-4 py-2 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Keterangan / Lokasi Penyimpanan
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Rak Alat Tim Cluster Utara"
                    value={bagNotes}
                    onChange={e => setBagNotes(e.target.value)}
                    className="w-full px-4 py-2 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="p-3 rounded-[0.75rem] bg-white dark:bg-[#2c3648] border border-slate-200 dark:border-slate-600/50 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Tambah Alat dari Katalog ke Tas
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyToolCategory}
                      onChange={e => setOnlyToolCategory(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Hanya produk kategori Alat</span>
                  </label>
                </div>

                <input
                  type="text"
                  placeholder="Cari nama produk atau kode alat..."
                  value={catalogSearch}
                  onChange={e => setCatalogSearch(e.target.value)}
                  className="w-full px-4 py-1.5 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                />

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Produk Katalog
                    </label>
                    <select
                      value={pickProdukId}
                      onChange={e => setPickProdukId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full px-4 py-2 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                    >
                      {catalogProductOptions.length === 0 ? (
                        <option value="">Item tidak ditemukan</option>
                      ) : (
                        catalogProductOptions.map(opt => (
                          <option key={opt.produk_id} value={opt.produk_id}>
                            {opt.nama_produk} (Stok: {opt.stok_tersedia} {opt.tipe_stok})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    {(() => {
                      const pickedOpt = catalogProductOptions.find(o => o.produk_id === Number(pickProdukId));
                      const isCablePick = pickedOpt?.mode_stok === 'roll_meter';
                      return (
                        <>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {isCablePick ? 'Panjang (m)' : 'Jumlah'}
                          </label>
                          <input
                            type="number"
                            min={isCablePick ? 0.01 : 1}
                            step={isCablePick ? '0.01' : 1}
                            value={pickQty}
                            onChange={e => setPickQty(e.target.value)}
                            className="w-full px-4 py-2 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono text-slate-900 dark:text-slate-100 tabular-nums"
                          />
                        </>
                      );
                    })()}
                  </div>

                  <div className="sm:col-span-4 flex gap-2">
                    <div className="flex-1">
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        SN Khusus (Opsional)
                      </label>
                      <input
                        type="text"
                        placeholder="Kosongkan atau isi SN"
                        value={pickKodeId}
                        onChange={e => setPickKodeId(e.target.value)}
                        className="w-full px-4 py-2 bg-slate-50 dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCatalogToolToBag}
                      className="px-3 py-2 self-end rounded-full bg-slate-900 dark:bg-emerald-600 text-white font-bold whitespace-nowrap"
                    >
                      + Tambah
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  Isi Alat dalam Tas ({bagDraftItems.length} jenis):
                </div>
                {bagDraftItems.length === 0 ? (
                  <div className="p-3 rounded-[0.75rem] border border-dashed border-slate-300 dark:border-slate-600/50 text-slate-500 dark:text-slate-400 text-center">
                    Belum ada alat ditambahkan ke tas ini.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-600/40 border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem] bg-white dark:bg-[#2c3648]">
                    {bagDraftItems.map((it, idx) => (
                      <div key={`${it.produk_id}-${it.kode_id || idx}`} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {it.nama_produk}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {it.kategori_barang} · {it.jumlah} {it.tipe_stok}
                            {it.kode_id ? ` · SN: ${it.kode_id}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setBagDraftItems(prev => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-full"
                          title="Keluarkan dari tas"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-600/50">
                <button
                  type="button"
                  onClick={() => setBagFormOpen(false)}
                  className="px-4 py-2 rounded-full bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] text-slate-700 dark:text-slate-200 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingBag}
                  className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50 ui-shadow-1"
                >
                  {savingBag ? 'Menyimpan...' : editingBagId ? 'Simpan Perubahan Tas' : 'Simpan Tas Baru'}
                </button>
              </div>
            </form>
          )}

          {bags.length === 0 && !bagFormOpen ? (
            <div className="ui-inset p-10 text-center !border-dashed space-y-2">
              <Briefcase className="w-8 h-8 text-slate-500 dark:text-slate-400 mx-auto" />
              <p className="font-bold text-slate-700 dark:text-slate-200">
                Belum ada Tas Kerja Lapangan yang dibuat
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Klik &ldquo;Buat Tas Baru&rdquo; untuk mengelompokkan daftar alat kerja per tas.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {bags.map(bag => (
                <div
                  key={bag.id}
                  className="ui-inset p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 font-display">
                        {bag.nama_tas}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="font-mono tabular-nums">{bag.items.length} jenis · {bag.total_unit} unit</span>
                        {bag.keterangan && (
                          <>
                            <span>·</span>
                            <span>{bag.keterangan}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>Dibuat oleh {bag.dibuat_oleh_nama}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectInspectionBag(bag.id);
                          setActiveView('INSPECTION');
                        }}
                        className="px-2.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold whitespace-nowrap"
                      >
                        Cek Tas Ini
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditBagForm(bag)}
                        className="px-2.5 py-1.5 rounded-full border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2d3748] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#3a465c] font-semibold flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Ubah</span>
                      </button>
                      {confirmDeleteBagId === bag.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingBag}
                            onClick={() => handleConfirmDeleteBag(bag.id)}
                            className="px-2.5 py-1.5 rounded-full bg-rose-600 text-white font-bold disabled:opacity-50"
                          >
                            {deletingBag ? 'Menghapus...' : 'Hapus Tas'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBagId(null)}
                            className="px-2 py-1.5 rounded-full bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] text-slate-700 dark:text-slate-200"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBagId(bag.id)}
                          className="p-1.5 rounded-full border border-slate-200 dark:border-slate-600/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Hapus Tas"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-600/50 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    {bag.items.map((it, idx) => (
                      <div
                        key={`${bag.id}-it-${idx}`}
                        className="px-2.5 py-1.5 rounded-[0.5rem] bg-white dark:bg-[#2c3648] border border-slate-200/70 dark:border-slate-600/50 flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {it.nama_produk}
                          {it.kode_id ? ` (${it.kode_id})` : ''}
                        </span>
                        <span className="font-mono font-bold shrink-0 tabular-nums text-emerald-700 dark:text-emerald-400">
                          {it.jumlah} {it.tipe_stok || 'unit'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: RIWAYAT PENGECEKAN */}
      {activeView === 'HISTORY' && (
        <div data-anim-card className="glass p-5 sm:p-6 space-y-4 text-xs">
          <CardHeader
            eyebrow="Jejak Verifikasi Lapangan"
            title="Riwayat Audit Pengecekan Isi Tas"
            subtitle="Catatan pemeriksaan keberangkatan dan kepulangan tiap tas kerja teknisi."
            right={
              <button
                type="button"
                onClick={() => setActiveView('INSPECTION')}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-[#2d3748] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#3a465c] whitespace-nowrap"
              >
                + Buka Pengecekan Baru
              </button>
            }
          />

          {historyLogs.length === 0 ? (
            <div className="ui-inset p-8 text-center !border-dashed space-y-1">
              <Briefcase className="w-8 h-8 text-slate-500 dark:text-slate-400 mx-auto mb-2" />
              <p className="font-semibold text-slate-700 dark:text-slate-200">Belum ada riwayat pengecekan tas</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Catat pemeriksaan dari tab Bag Inspection agar jejak kesiapan tiap tas kerja tersimpan di sini.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {historyLogs.map(log => (
                <div
                  key={log.id}
                  className="ui-inset p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white font-display text-sm">
                        {log.bagName}
                      </span>
                      {log.inspectionNote && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">{log.inspectionNote}</span>
                        </>
                      )}
                    </div>
                    <StatusPill tone={log.phase === 'SELESAI_KEPULANGAN' ? 'emerald' : 'amber'}>
                      {log.phase === 'SELESAI_KEPULANGAN' ? 'Selesai Pulang' : 'Sedang Bertugas'}
                    </StatusPill>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200/60 dark:border-slate-600/50">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Pemeriksa:</span>
                      <strong className="text-slate-800 dark:text-slate-200">{log.technicianName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Waktu Berangkat:</span>
                      <span className="font-mono dark:text-slate-200 tabular-nums">{log.departureTime}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Keberangkatan:</span>
                      <span className={`tabular-nums font-bold ${log.departureMissingCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {log.departureCompleteCount}/{log.totalTools} Lengkap
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Kepulangan:</span>
                      {log.returnTime ? (
                        <span className={`tabular-nums font-bold ${log.returnMissingCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                          {log.returnCompleteCount}/{log.totalTools} Lengkap
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400 italic">Belum diverifikasi</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: CEK ISI TAS (INSPECTION) */}
      {activeView === 'INSPECTION' && (
        <div data-anim-card className="glass p-5 sm:p-6 space-y-4 text-xs">
          <CardHeader
            eyebrow="Inspeksi Harian Teknisi"
            title={`Lembar Pengecekan · ${selectedBag ? selectedBag.nama_tas : 'Standar'}`}
            subtitle="Pilih tas kerja, verifikasi kelengkapan pada fase keberangkatan atau kepulangan, lalu simpan hasil inspeksi."
          />
          {/* Active Bag Selector + Note */}
          <div className="ui-inset grid grid-cols-1 md:grid-cols-12 gap-3 p-4 items-end">
            <div className="md:col-span-5 min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Pilih Tas Kerja yang Diperiksa
              </label>
              <select
                value={selectedBagId}
                onChange={e => handleSelectInspectionBag(e.target.value)}
                className="w-full py-2 px-4 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full font-semibold text-slate-900 dark:text-slate-100"
              >
                {bags.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.nama_tas} ({b.items.length} jenis · {b.total_unit} unit)
                  </option>
                ))}
                <option value="">Daftar Alat Bawaan Standar</option>
              </select>
            </div>

            <div className="md:col-span-5 min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Catatan Pengecekan / Tim / Lokasi (Opsional)
              </label>
              <input
                type="text"
                value={inspectorNote}
                onChange={e => setInspectorNote(e.target.value)}
                placeholder="Contoh: Tim Shift Pagi - Area Utara"
                className="w-full py-2 px-4 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full font-medium text-slate-900 dark:text-white text-xs outline-hidden"
              />
            </div>

            <div className="md:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setActiveView('BAGS');
                  openCreateBagForm();
                }}
                className="w-full px-3 py-2 rounded-full border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2c3648] hover:bg-slate-100 dark:hover:bg-[#354053] text-slate-700 dark:text-slate-200 font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Tas</span>
              </button>
            </div>
          </div>

          {/* Phase Selector */}
          <SlidingTabsTrack
            ariaLabel="Inspection phase"
            className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-[#28303f] rounded-full border border-slate-200 dark:border-slate-700/80"
          >
            <SlidingTab
              active={inspectionPhase === 'KEBERANGKATAN'}
              ariaPressed={inspectionPhase === 'KEBERANGKATAN'}
              onClick={() => setInspectionPhase('KEBERANGKATAN')}
              highlightClassName="bg-slate-900 dark:bg-[#354053] ui-shadow-1"
              className="py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-2"
              activeClassName="text-white"
              inactiveClassName="text-slate-600 dark:text-slate-300"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Phase 1: Departure Check</span>
            </SlidingTab>

            <SlidingTab
              active={inspectionPhase === 'KEPULANGAN'}
              ariaPressed={inspectionPhase === 'KEPULANGAN'}
              onClick={() => setInspectionPhase('KEPULANGAN')}
              highlightClassName="bg-emerald-700 dark:bg-emerald-600 ui-shadow-1"
              className="py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-2"
              activeClassName="text-white"
              inactiveClassName="text-slate-600 dark:text-slate-300"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-200" />
              <span>Phase 2: Return Check</span>
            </SlidingTab>
          </SlidingTabsTrack>

          {/* Summary Status Banner */}
          {inspectionPhase === 'KEBERANGKATAN' ? (
            <div
              className={`ui-inset p-3.5 flex flex-wrap items-center justify-between gap-2 ${
                departureMissingCount === 0 && departureDamagedCount === 0
                  ? '!bg-emerald-50 dark:!bg-emerald-950/40 !border-emerald-200 dark:!border-emerald-800 text-emerald-900 dark:text-emerald-300'
                  : '!bg-amber-50 dark:!bg-amber-950/40 !border-amber-200 dark:!border-amber-800 text-amber-900 dark:text-amber-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {departureMissingCount === 0 && departureDamagedCount === 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
                <div>
                  <div className="font-bold text-xs">
                    {departureMissingCount === 0 && departureDamagedCount === 0
                      ? 'Semua Isi Tas Kerja Siap & Lengkap.'
                      : `Perhatian: ${departureMissingCount} alat ketinggalan, ${departureDamagedCount} rusak.`}
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5 tabular-nums">
                    {departureLengkapCount} dari {toolsChecklist.length} isi tas diperiksa.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsAddingCustomTool(v => !v)}
                className="px-2.5 py-1.5 text-xs font-semibold bg-white dark:bg-[#2d3748] hover:bg-slate-50 dark:hover:bg-[#3a465c] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3 h-3" />
                <span>Tambah Item Cek</span>
              </button>
            </div>
          ) : (
            <div
              className={`ui-inset p-3.5 flex items-center justify-between ${
                returnMissingCount === 0 && returnDamagedCount === 0
                  ? '!bg-emerald-50 dark:!bg-emerald-950/40 !border-emerald-200 dark:!border-emerald-800 text-emerald-900 dark:text-emerald-300'
                  : '!bg-rose-50 dark:!bg-rose-950/40 !border-rose-200 dark:!border-rose-800 text-rose-900 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {returnMissingCount === 0 && returnDamagedCount === 0 ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
                <div>
                  <div className="font-bold text-xs">
                    {returnMissingCount === 0 && returnDamagedCount === 0
                      ? 'Semua Alat Kembali Utuh ke Tas.'
                      : `Peringatan: ${returnMissingCount} alat tertinggal, ${returnDamagedCount} rusak.`}
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5 tabular-nums">
                    {returnLengkapCount} dari {toolsChecklist.length} isi tas terverifikasi lengkap.
                  </div>
                </div>
              </div>
            </div>
          )}

          {isAddingCustomTool && (
            <form onSubmit={handleConfirmAddCustomTool} className="ui-inset flex items-center gap-2 p-2.5">
              <input
                type="text"
                required
                value={customToolName}
                onChange={e => setCustomToolName(e.target.value)}
                placeholder="Nama alat/perlengkapan tambahan yang ikut dicek..."
                className="flex-1 py-1.5 px-4 bg-white dark:bg-[var(--color-surface-input)] border border-slate-200 dark:border-slate-600/60 rounded-full text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 rounded-full ui-shadow-1"
              >
                Tambahkan
              </button>
            </form>
          )}

          {/* Checklist Items */}
          <div className="space-y-1.5">
            <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-1">
              <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Daftar Isi Tas ({selectedBag ? selectedBag.nama_tas : 'Standar'}):</span>
            </div>

            {toolsChecklist.map(tool => {
              const currentStatus = inspectionPhase === 'KEBERANGKATAN' ? tool.departureStatus : tool.returnStatus;
              return (
                <div
                  key={tool.id}
                  className={`ui-inset p-3.5 transition-all ${
                    currentStatus === 'LENGKAP'
                      ? ''
                      : currentStatus === 'KETINGGALAN'
                      ? '!bg-rose-50/70 dark:!bg-rose-950/40 !border-rose-200 dark:!border-rose-800/60'
                      : '!bg-amber-50/70 dark:!bg-amber-950/40 !border-amber-200 dark:!border-amber-800/60'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <span className="font-bold text-slate-900 dark:text-white text-xs">{tool.toolName}</span>
                      <span className="ml-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {tool.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {(['LENGKAP', 'KETINGGALAN', 'RUSAK'] as const).map(st => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            handleUpdateToolStatus(
                              tool.id,
                              inspectionPhase === 'KEBERANGKATAN' ? 'departure' : 'return',
                              st
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1 ${
                            currentStatus === st
                              ? st === 'LENGKAP'
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : st === 'KETINGGALAN'
                                ? 'bg-rose-600 text-white shadow-2xs'
                                : 'bg-amber-600 text-white shadow-2xs'
                              : 'bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {st === 'LENGKAP' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {st === 'KETINGGALAN' && <XCircle className="w-3.5 h-3.5" />}
                          {st === 'RUSAK' && <Wrench className="w-3.5 h-3.5" />}
                          <span>{st === 'LENGKAP' ? 'Lengkap' : st === 'KETINGGALAN' ? 'Ketinggalan' : 'Rusak'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Submit Footer Bar */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-600/50 flex flex-wrap items-center justify-end gap-2">
            {inspectionPhase === 'KEBERANGKATAN' ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSaveDepartureInspection}
                className="px-5 py-2.5 text-xs font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:bg-slate-400 rounded-full flex items-center gap-1.5 ui-shadow-1"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Menyimpan...' : 'Simpan Pengecekan Keberangkatan'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSaveReturnInspection}
                className="px-5 py-2.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 rounded-full flex items-center gap-1.5 ui-shadow-1"
              >
                <ShieldCheck className="w-4 h-4 text-white" />
                <span>{submitting ? 'Menyimpan...' : 'Simpan & Selesaikan Verifikasi Kepulangan'}</span>
              </button>
            )}
          </div>
        </div>
      )}
      </TabSlideView>
    </div>
  );
};
