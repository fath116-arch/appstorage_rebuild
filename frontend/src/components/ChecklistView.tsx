/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ChecklistView — Tab Navbar Khusus Pengecekan Isi Tas Kerja Lapangan
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { TabSlideView } from './common/TabSlideView';
import { Segmented } from './common/Tabs';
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
import { Button, IconButton } from './common/Button';
import { Card, CardInset } from './common/Card';
import { Checkbox } from './common/Checkbox';
import { EmptyState } from './common/EmptyState';
import { Input, Select } from './common/FormControls';
import { useStaggerIn } from '../hooks/useStaggerIn';
import { MobileStaggeredGrid } from './common/MobileStaggeredGrid';
import { shakeFormInvalidFields, triggerFieldShake } from '../utils/formValidation';

export type ItemStatus = 'LENGKAP' | 'KETINGGALAN' | 'RUSAK';

export interface FieldToolCheckItem {
  id: string;
  toolName: string;
  category: string;
  departureStatus: ItemStatus | null;
  returnStatus: ItemStatus | null;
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
      departureStatus: null,
      returnStatus: null,
      notes: ''
    }));
  }
  return bag.items.map((it, idx) => ({
    id: `bag-${bag.id}-${it.produk_id}-${idx}`,
    toolName: `${it.nama_produk} (${it.jumlah} ${it.tipe_stok || 'unit'}${it.kode_id ? `, SN: ${it.kode_id}` : ''})`,
    category: it.kategori_barang || 'Alat',
    departureStatus: null,
    returnStatus: null,
    notes: ''
  }));
}

export const ChecklistView: React.FC = () => {
  const { products, bags, checklistSubTab: activeView, setChecklistSubTab: setActiveView, refreshData, showToast } = useInventory();
  const { user } = useAuth();

  const [inspectionPhase, setInspectionPhase] = useState<'KEBERANGKATAN' | 'KEPULANGAN'>('KEBERANGKATAN');
  const [selectedBagId, setSelectedBagId] = useState<string>('');
  const [inspectorNote, setInspectorNote] = useState('');
  const [customToolName, setCustomToolName] = useState('');
  const [isAddingCustomTool, setIsAddingCustomTool] = useState(false);

  const [toolsChecklist, setToolsChecklist] = useState<FieldToolCheckItem[]>(() =>
    buildChecklistFromBag(null)
  );
  const [uncheckedAlertPhase, setUncheckedAlertPhase] = useState<'KEBERANGKATAN' | 'KEPULANGAN' | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const handleChange = (event: MediaQueryListEvent) => setIsMobileViewport(event.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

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
    setToolsChecklist(buildChecklistFromBag(bags.find(b => b.id === bagId) || null));
    setUncheckedAlertPhase(null);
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
          setUncheckedAlertPhase(null);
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
        setUncheckedAlertPhase(null);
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
      departureStatus: null,
      returnStatus: null,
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
  const departureUncheckedItems = toolsChecklist.filter(t => t.departureStatus === null);
  const departureCheckedCount = toolsChecklist.length - departureUncheckedItems.length;

  const returnLengkapCount = toolsChecklist.filter(t => t.returnStatus === 'LENGKAP').length;
  const returnMissingCount = toolsChecklist.filter(t => t.returnStatus === 'KETINGGALAN').length;
  const returnDamagedCount = toolsChecklist.filter(t => t.returnStatus === 'RUSAK').length;
  const returnUncheckedItems = toolsChecklist.filter(t => t.returnStatus === null);
  const returnCheckedCount = toolsChecklist.length - returnUncheckedItems.length;

  const activeUncheckedItems =
    inspectionPhase === 'KEBERANGKATAN' ? departureUncheckedItems : returnUncheckedItems;
  const activeCheckedCount =
    inspectionPhase === 'KEBERANGKATAN' ? departureCheckedCount : returnCheckedCount;
  const showUncheckedAlert =
    uncheckedAlertPhase === inspectionPhase && activeUncheckedItems.length > 0;

  const scrollToUncheckedItem = (itemId: string) => {
    const el = document.getElementById(`checklist-item-${itemId}`);
    if (!el) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  };

  const handleSaveDepartureInspection = async () => {
    if (departureUncheckedItems.length > 0) {
      setUncheckedAlertPhase('KEBERANGKATAN');
      const uncheckedNames = departureUncheckedItems.map(item => item.toolName).join(', ');
      showToast(
        `Belum bisa menyimpan. ${departureUncheckedItems.length} item belum diperiksa: ${uncheckedNames}.`,
        'warning'
      );
      scrollToUncheckedItem(departureUncheckedItems[0].id);
      return;
    }

    setUncheckedAlertPhase(null);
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
    if (returnUncheckedItems.length > 0) {
      setUncheckedAlertPhase('KEPULANGAN');
      const uncheckedNames = returnUncheckedItems.map(item => item.toolName).join(', ');
      showToast(
        `Belum bisa menyimpan. ${returnUncheckedItems.length} item belum diperiksa: ${uncheckedNames}.`,
        'warning'
      );
      scrollToUncheckedItem(returnUncheckedItems[0].id);
      return;
    }

    setUncheckedAlertPhase(null);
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
    <div ref={rootRef} className="space-y-5 pb-[calc(env(safe-area-inset-bottom,0px)+6.5rem)] md:pb-0">
      {/* Unified Hero Banner */}
      <PageHeroCard
        animated
        mobileCompact
        eyebrow={
          <>
            <span>Pengecekan Lapangan</span>
            <span aria-hidden="true">·</span>
            <span>Tanpa Potong Stok Gudang</span>
          </>
        }
        title={
          <>
            <span className="md:hidden">Bag Check</span>
            <span className="hidden md:inline">Checklist & Pengecekan Isi Tas Kerja</span>
          </>
        }
        subtitle={
          <>
            <span className="md:hidden">Cek isi tas sebelum berangkat dan setelah pulang.</span>
            <span className="hidden md:inline">
              Periksa kelengkapan isi tas sebelum berangkat maupun sesudah pulang tugas lapangan, serta atur daftar alat standar per tas kerja.
            </span>
          </>
        }
        tabs={
          <HeroTabsTrack ariaLabel="Bag Check views" fullWidthMobile>
            <HeroTab
              active={activeView === 'INSPECTION'}
              onClick={() => setActiveView('INSPECTION')}
              className="min-h-[44px] w-full min-w-0 px-1 py-2.5 text-xs font-semibold inline-flex flex-col items-center justify-center gap-1 whitespace-nowrap md:w-auto md:flex-row md:gap-1.5 md:px-4 md:py-3 md:shrink-0"
            >
              <CheckSquare className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
              <span>Bag Inspection</span>
            </HeroTab>

            <HeroTab
              active={activeView === 'BAGS'}
              onClick={() => setActiveView('BAGS')}
              className="min-h-[44px] w-full min-w-0 px-1 py-2.5 text-xs font-semibold inline-flex flex-col items-center justify-center gap-1 whitespace-nowrap md:w-auto md:flex-row md:gap-1.5 md:px-4 md:py-3 md:shrink-0"
            >
              <Package className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
              <span>Tool Bags ({bags.length})</span>
            </HeroTab>

            <HeroTab
              active={activeView === 'HISTORY'}
              onClick={() => setActiveView('HISTORY')}
              className="min-h-[44px] w-full min-w-0 px-1 py-2.5 text-xs font-semibold inline-flex flex-col items-center justify-center gap-1 whitespace-nowrap md:w-auto md:flex-row md:gap-1.5 md:px-4 md:py-3 md:shrink-0"
            >
              <History className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
              <span>History ({historyLogs.length})</span>
            </HeroTab>
          </HeroTabsTrack>
        }
        actions={
          isMobileViewport && activeView !== 'BAGS' ? undefined : (
            <Button
              variant="primary"
              size="md"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setActiveView('BAGS');
                openCreateBagForm();
              }}
              className="min-h-[40px] shadow-soft active:shadow-soft-pressed transition"
            >
              <span>Buat Tas Baru</span>
            </Button>
          )
        }
      />

      {/* Mobile Compact Summary Row (replaces 4 KPI cards on < 768px) */}
      <div className="md:hidden ui-inset px-3 py-2 flex items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() => setActiveView('BAGS')}
          className={`whitespace-nowrap tabular-nums transition-colors ${
            activeView === 'BAGS' ? 'text-fg font-semibold' : 'text-fg-sub'
          }`}
        >
          <span className="font-semibold text-fg">{bags.length}</span> Tas
        </button>
        <span className="text-line-strong" aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => setActiveView('INSPECTION')}
          className={`whitespace-nowrap tabular-nums transition-colors ${
            activeView === 'INSPECTION' ? 'text-fg font-semibold' : 'text-fg-sub'
          }`}
        >
          <span className="font-semibold text-fg">
            {activeCheckedCount}/{toolsChecklist.length}
          </span>{' '}
          Diperiksa
        </button>
        <span className="text-line-strong" aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => setActiveView('HISTORY')}
          className={`whitespace-nowrap tabular-nums transition-colors ${
            activeIssueCount > 0
              ? 'text-warning font-semibold'
              : activeView === 'HISTORY'
              ? 'text-fg font-semibold'
              : 'text-fg-sub'
          }`}
        >
          {activeIssueCount > 0 ? (
            <>
              <span className="font-semibold">{activeIssueCount}</span> Kendala
            </>
          ) : (
            <>
              <span className="font-semibold text-fg">{historyLogs.length}</span> Riwayat
            </>
          )}
        </button>
      </div>

      {/* 4 Bento Summary Cards (Tablet & Desktop only) */}
      <div className="hidden md:block">
        <MobileStaggeredGrid
          breakpoint="sm"
          desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <BentoKpiTile
            soft
            label="Template Tas Kerja"
            value={bags.length}
            iconTone="accent"
            icon={<Package className="w-4 h-4" />}
            caption="Daftar tas standar siap pakai"
            onClick={() => setActiveView('BAGS')}
            active={activeView === 'BAGS'}
          />

          <BentoKpiTile
            soft
            label="Alat Dalam Tas Aktif"
            value={toolsChecklist.length}
            iconTone="inverse"
            icon={<Briefcase className="w-4 h-4" />}
            caption={selectedBag ? selectedBag.nama_tas : 'Daftar Alat Standar'}
            onClick={() => setActiveView('INSPECTION')}
            active={activeView === 'INSPECTION'}
          />

          <BentoKpiTile
            soft
            label={`Alat Lengkap (${inspectionPhase === 'KEBERANGKATAN' ? 'Berangkat' : 'Pulang'})`}
            value={activeCompleteCount}
            valueClass="text-fg"
            iconTone="success"
            icon={<CheckCircle2 className="w-4 h-4" />}
            badge={
              toolsChecklist.length > 0 && activeCompleteCount === toolsChecklist.length ? (
                <StatusPill tone="success">Siap 100%</StatusPill>
              ) : undefined
            }
            caption={`${activeCheckedCount} dari ${toolsChecklist.length} diperiksa`}
          />

          <BentoKpiTile
            soft
            label="Kendala / Riwayat Audit"
            value={activeIssueCount > 0 ? activeIssueCount : historyLogs.length}
            valueClass={
              activeIssueCount > 0
                ? 'text-warning'
                : 'text-fg'
            }
            iconTone={activeIssueCount > 0 ? 'warning' : 'neutral'}
            icon={activeIssueCount > 0 ? <AlertTriangle className="w-4 h-4" /> : <History className="w-4 h-4" />}
            badge={activeIssueCount > 0 ? <StatusPill tone="warning">Perlu cek</StatusPill> : undefined}
            caption={
              activeIssueCount > 0
                ? `${activeIssueCount} alat ketinggalan/rusak`
                : `${historyLogs.length} riwayat pengecekan tersimpan`
            }
            onClick={() => setActiveView('HISTORY')}
            active={activeView === 'HISTORY'}
          />
        </MobileStaggeredGrid>
      </div>

      <TabSlideView tabKey={activeView} order={['INSPECTION', 'BAGS', 'HISTORY']}>
      {/* VIEW 1: KELOLA DAFTAR TAS */}
      {activeView === 'BAGS' && (
        <Card data-anim-card padding="xl" className="space-y-4 text-xs shadow-soft">
          <CardHeader
            eyebrow="Template Peralatan Lapangan"
            title="Daftar Template Tas Kerja Lapangan"
            subtitle="Kelompokkan daftar alat per tas (contoh: Tas FO 1, Tas Maintenance) untuk mempermudah pengecekan isi tas sebelum dan sesudah tugas."
            right={
              !bagFormOpen ? (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={openCreateBagForm}
                  className="shadow-soft active:shadow-soft-pressed transition"
                >
                  <span>Buat Tas Baru</span>
                </Button>
              ) : undefined
            }
          />

          {bagFormOpen && (
            <CardInset
              as="form"
              onSubmit={handleSaveBag}
              padding="md"
              className="space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-fg">
                  {editingBagId ? 'Ubah Isi & Info Tas Kerja' : 'Buat Tas Kerja Baru'}
                </span>
                <IconButton
                  variant="ghost"
                  size="xs"
                  aria-label="Tutup formulir tas"
                  onClick={() => setBagFormOpen(false)}
                >
                  <X className="w-4 h-4" />
                </IconButton>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Nama Tas *
                  </label>
                  <Input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Contoh: Tas FO 1 - Splicing"
                    value={bagName}
                    onChange={e => setBagName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Keterangan / Lokasi Penyimpanan
                  </label>
                  <Input
                    type="text"
                    placeholder="Contoh: Rak Alat Tim Cluster Utara"
                    value={bagNotes}
                    onChange={e => setBagNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="p-3 rounded-[0.75rem] bg-control border border-line space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-fg-label">
                    Tambah Alat dari Katalog ke Tas
                  </span>
                  <Checkbox
                    size="sm"
                    checked={onlyToolCategory}
                    onChange={e => setOnlyToolCategory(e.target.checked)}
                    label="Hanya produk kategori Alat"
                    labelClassName="text-xs text-fg-sub"
                  />
                </div>

                <Input
                  size="sm"
                  type="text"
                  placeholder="Cari nama produk atau kode alat..."
                  value={catalogSearch}
                  onChange={e => setCatalogSearch(e.target.value)}
                />

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-semibold text-fg-muted mb-1">
                      Produk Katalog
                    </label>
                    <Select
                      value={pickProdukId}
                      onChange={e => setPickProdukId(e.target.value ? Number(e.target.value) : '')}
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
                    </Select>
                  </div>

                  <div className="sm:col-span-2">
                    {(() => {
                      const pickedOpt = catalogProductOptions.find(o => o.produk_id === Number(pickProdukId));
                      const isCablePick = pickedOpt?.mode_stok === 'roll_meter';
                      return (
                        <>
                          <label className="block text-xs font-semibold text-fg-muted mb-1">
                            {isCablePick ? 'Panjang (m)' : 'Jumlah'}
                          </label>
                          <Input
                            type="number"
                            min={isCablePick ? 0.01 : 1}
                            step={isCablePick ? '0.01' : 1}
                            value={pickQty}
                            onChange={e => setPickQty(e.target.value)}
                            mono
                            className="tabular-nums"
                          />
                        </>
                      );
                    })()}
                  </div>

                  <div className="sm:col-span-4 flex gap-2">
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-fg-muted mb-1">
                        SN Khusus (Opsional)
                      </label>
                      <Input
                        type="text"
                        placeholder="Kosongkan atau isi SN"
                        value={pickKodeId}
                        onChange={e => setPickKodeId(e.target.value)}
                        mono
                      />
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleAddCatalogToolToBag}
                      className="self-end py-2"
                    >
                      + Tambah
                    </Button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-fg-label">
                  Isi Alat dalam Tas ({bagDraftItems.length} jenis):
                </div>
                {bagDraftItems.length === 0 ? (
                  <EmptyState
                    size="sm"
                    className="border border-dashed border-line rounded-[var(--radius-inner)] py-3"
                    description="Belum ada alat ditambahkan ke tas ini."
                  />
                ) : (
                  <div className="divide-y divide-line-subtle border border-line rounded-[0.75rem] bg-control">
                    {bagDraftItems.map((it, idx) => (
                      <div key={`${it.produk_id}-${it.kode_id || idx}`} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-fg truncate">
                            {it.nama_produk}
                          </div>
                          <div className="text-xs text-fg-muted font-mono">
                            {it.kategori_barang} · {it.jumlah} {it.tipe_stok}
                            {it.kode_id ? ` · SN: ${it.kode_id}` : ''}
                          </div>
                        </div>
                        <IconButton
                          variant="ghost"
                          size="xs"
                          onClick={() => setBagDraftItems(prev => prev.filter((_, i) => i !== idx))}
                          className="[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-danger"
                          title="Keluarkan dari tas"
                          aria-label="Keluarkan dari tas"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-line">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setBagFormOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="accent"
                  size="md"
                  loading={savingBag}
                >
                  {savingBag ? 'Menyimpan...' : editingBagId ? 'Simpan Perubahan Tas' : 'Simpan Tas Baru'}
                </Button>
              </div>
            </CardInset>
          )}

          {bags.length === 0 && !bagFormOpen ? (
            <EmptyState
              size="md"
              className="ui-inset !border-dashed p-10"
              icon={<Briefcase className="w-8 h-8" />}
              title="Belum ada Tas Kerja Lapangan yang dibuat"
              description={<>Klik &ldquo;Buat Tas Baru&rdquo; untuk mengelompokkan daftar alat kerja per tas.</>}
            />
          ) : (
            <div className="space-y-3">
              {bags.map(bag => (
                <CardInset
                  key={bag.id}
                  padding="md"
                  className="space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-fg font-display">
                        {bag.nama_tas}
                      </div>
                      <div className="text-xs text-fg-muted flex flex-wrap items-center gap-2 mt-0.5">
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
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => {
                          handleSelectInspectionBag(bag.id);
                          setActiveView('INSPECTION');
                        }}
                        className="py-1.5"
                      >
                        Cek Tas Ini
                      </Button>
                      <Button
                        variant="outline"
                        size="xs"
                        leftIcon={<Pencil className="w-3 h-3" />}
                        onClick={() => openEditBagForm(bag)}
                        className="py-1.5"
                      >
                        <span>Ubah</span>
                      </Button>
                      {confirmDeleteBagId === bag.id ? (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="danger"
                            size="xs"
                            loading={deletingBag}
                            onClick={() => handleConfirmDeleteBag(bag.id)}
                            className="py-1.5"
                          >
                            {deletingBag ? 'Menghapus...' : 'Hapus Tas'}
                          </Button>
                          <Button
                            variant="secondary"
                            size="xs"
                            onClick={() => setConfirmDeleteBagId(null)}
                            className="py-1.5"
                          >
                            Batal
                          </Button>
                        </div>
                      ) : (
                        <IconButton
                          variant="danger-soft"
                          size="sm"
                          onClick={() => setConfirmDeleteBagId(bag.id)}
                          title="Hapus Tas"
                          aria-label="Hapus Tas"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-line-subtle grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {bag.items.map((it, idx) => (
                      <div
                        key={`${bag.id}-it-${idx}`}
                        className="px-2.5 py-1.5 rounded-[0.5rem] bg-control border border-line flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-fg-label truncate">
                          {it.nama_produk}
                          {it.kode_id ? ` (${it.kode_id})` : ''}
                        </span>
                        <span className="font-mono font-semibold shrink-0 tabular-nums text-fg-label">
                          {it.jumlah} {it.tipe_stok || 'unit'}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardInset>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* VIEW 2: RIWAYAT PENGECEKAN */}
      {activeView === 'HISTORY' && (
        <Card data-anim-card padding="xl" className="space-y-4 text-xs shadow-soft">
          <CardHeader
            eyebrow="Jejak Verifikasi Lapangan"
            title="Riwayat Audit Pengecekan Isi Tas"
            subtitle="Catatan pemeriksaan keberangkatan dan kepulangan tiap tas kerja teknisi."
            right={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveView('INSPECTION')}
              >
                + Buka Pengecekan Baru
              </Button>
            }
          />

          {historyLogs.length === 0 ? (
            <EmptyState
              size="md"
              className="ui-inset !border-dashed"
              icon={<Briefcase className="w-8 h-8" />}
              title="Belum ada riwayat pengecekan tas"
              description="Catat pemeriksaan dari tab Bag Inspection agar jejak kesiapan tiap tas kerja tersimpan di sini."
            />
          ) : (
            <div className="space-y-3">
              {historyLogs.map(log => (
                <CardInset
                  key={log.id}
                  padding="md"
                  className="space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-fg font-display text-sm">
                        {log.bagName}
                      </span>
                      {log.inspectionNote && (
                        <>
                          <span className="text-fg-muted">·</span>
                          <span className="font-medium text-fg-sub">{log.inspectionNote}</span>
                        </>
                      )}
                    </div>
                    <StatusPill tone={log.phase === 'SELESAI_KEPULANGAN' ? 'success' : 'warning'}>
                      {log.phase === 'SELESAI_KEPULANGAN' ? 'Selesai Pulang' : 'Sedang Bertugas'}
                    </StatusPill>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-fg-sub pt-2 border-t border-line-subtle">
                    <div>
                      <span className="text-fg-muted block">Pemeriksa:</span>
                      <strong className="text-fg-label">{log.technicianName}</strong>
                    </div>
                    <div>
                      <span className="text-fg-muted block">Waktu Berangkat:</span>
                      <span className="font-mono text-fg-label tabular-nums">{log.departureTime}</span>
                    </div>
                    <div>
                      <span className="text-fg-muted block">Keberangkatan:</span>
                      <span className={`tabular-nums font-semibold ${log.departureMissingCount > 0 ? 'text-warning' : 'text-success'}`}>
                        {log.departureCompleteCount}/{log.totalTools} Lengkap
                      </span>
                    </div>
                    <div>
                      <span className="text-fg-muted block">Kepulangan:</span>
                      {log.returnTime ? (
                        <span className={`tabular-nums font-semibold ${log.returnMissingCount > 0 ? 'text-danger' : 'text-success'}`}>
                          {log.returnCompleteCount}/{log.totalTools} Lengkap
                        </span>
                      ) : (
                        <span className="text-fg-muted italic">Belum diverifikasi</span>
                      )}
                    </div>
                  </div>
                </CardInset>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* VIEW 3: CEK ISI TAS (INSPECTION) */}
      {activeView === 'INSPECTION' && (
        <Card
          data-anim-card
          padding="xl"
          className="space-y-4 text-xs shadow-soft max-md:!bg-transparent max-md:!border-0 max-md:!shadow-none max-md:!p-0 max-md:!rounded-none"
        >
          <div className="hidden md:block">
            <CardHeader
              eyebrow="Inspeksi Harian Teknisi"
              title={`Lembar Pengecekan · ${selectedBag ? selectedBag.nama_tas : 'Standar'}`}
              subtitle="Pilih tas kerja, verifikasi kelengkapan pada fase keberangkatan atau kepulangan, lalu simpan hasil inspeksi."
            />
          </div>

          {/* Active Bag Selector (+ Note on tablet/desktop) */}
          <CardInset padding="md" className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 min-w-0 overflow-hidden">
              <label className="block text-xs font-semibold text-fg-sub mb-1">
                Pilih Tas Kerja
              </label>
              <Select
                value={selectedBagId}
                onChange={e => handleSelectInspectionBag(e.target.value)}
                className="font-semibold w-full min-w-0 max-w-full truncate pr-8"
              >
                {bags.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.nama_tas} ({b.items.length} jenis · {b.total_unit} unit)
                  </option>
                ))}
                <option value="">Daftar Alat Bawaan Standar</option>
              </Select>
            </div>

            {!isMobileViewport && (
              <div className="md:col-span-5 min-w-0">
                <label className="block text-xs font-semibold text-fg-sub mb-1">
                  Catatan Pengecekan / Tim / Lokasi (Opsional)
                </label>
                <Input
                  type="text"
                  value={inspectorNote}
                  onChange={e => setInspectorNote(e.target.value)}
                  placeholder="Contoh: Shift Pagi"
                  className="font-medium"
                />
              </div>
            )}

            <div className="hidden md:flex md:col-span-2 justify-end">
              <Button
                variant="outline"
                size="md"
                fullWidth
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => {
                  setActiveView('BAGS');
                  openCreateBagForm();
                }}
              >
                <span>Buat Tas</span>
              </Button>
            </div>
          </CardInset>

          {/* Phase Selector */}
          <Segmented<'KEBERANGKATAN' | 'KEPULANGAN'>
            surface="dark"
            size="md"
            fullWidth
            ariaLabel="Inspection phase"
            value={inspectionPhase}
            onChange={(phase) => {
              setInspectionPhase(phase);
              setUncheckedAlertPhase(null);
            }}
            className="!gap-2"
            itemClassName="!font-semibold !gap-1.5 sm:!gap-2 min-w-0"
            items={[
              {
                value: 'KEBERANGKATAN',
                label: 'Departure',
                icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
                highlightClassName: 'bg-slate-900 dark:bg-modal-elevated ui-shadow-1',
                activeClassName: 'text-white font-semibold',
              },
              {
                value: 'KEPULANGAN',
                label: 'Return',
                icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" />,
                highlightClassName: 'bg-accent-solid-hover ui-shadow-1',
                activeClassName: 'text-on-solid font-semibold',
              },
            ]}
          />

          {/* Summary Status Banner */}
          {inspectionPhase === 'KEBERANGKATAN' ? (
            <div
              className={`ui-inset p-3.5 flex flex-wrap items-center justify-between gap-2 ${
                departureMissingCount > 0 || departureDamagedCount > 0
                  ? '!bg-warning-soft !border-warning-line text-warning'
                  : departureUncheckedItems.length === 0 && toolsChecklist.length > 0
                  ? '!bg-success-soft !border-success-line text-success'
                  : 'text-fg-sub'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {departureMissingCount > 0 || departureDamagedCount > 0 ? (
                  <AlertTriangle className="w-5 h-5 text-warning shrink-0" />
                ) : departureUncheckedItems.length === 0 && toolsChecklist.length > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-success shrink-0" />
                ) : (
                  <CheckSquare className="w-5 h-5 text-fg-muted shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-xs">
                    {departureMissingCount > 0 || departureDamagedCount > 0
                      ? `Perhatian: ${departureMissingCount} alat ketinggalan, ${departureDamagedCount} rusak.`
                      : departureUncheckedItems.length === 0 && toolsChecklist.length > 0
                      ? 'Semua Isi Tas Kerja Siap & Lengkap.'
                      : 'Pilih status untuk setiap item sebelum menyimpan.'}
                  </div>
                  <div className="text-xs opacity-80 mt-0.5 tabular-nums">
                    {departureCheckedCount} dari {toolsChecklist.length} diperiksa
                    {departureLengkapCount > 0 ? ` · ${departureLengkapCount} lengkap` : ''}
                  </div>
                </div>
              </div>

              {!isMobileViewport && (
                <Button
                  variant="outline"
                  size="xs"
                  leftIcon={<Plus className="w-3 h-3" />}
                  onClick={() => setIsAddingCustomTool(v => !v)}
                  className="py-1.5"
                >
                  <span>Tambah Item Cek</span>
                </Button>
              )}
            </div>
          ) : (
            <div
              className={`ui-inset p-3.5 flex items-center justify-between ${
                returnMissingCount > 0 || returnDamagedCount > 0
                  ? '!bg-danger-soft !border-danger-line text-danger'
                  : returnUncheckedItems.length === 0 && toolsChecklist.length > 0
                  ? '!bg-success-soft !border-success-line text-success'
                  : 'text-fg-sub'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {returnMissingCount > 0 || returnDamagedCount > 0 ? (
                  <XCircle className="w-5 h-5 text-danger shrink-0" />
                ) : returnUncheckedItems.length === 0 && toolsChecklist.length > 0 ? (
                  <ShieldCheck className="w-5 h-5 text-success shrink-0" />
                ) : (
                  <CheckSquare className="w-5 h-5 text-fg-muted shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-xs">
                    {returnMissingCount > 0 || returnDamagedCount > 0
                      ? `Peringatan: ${returnMissingCount} alat tertinggal, ${returnDamagedCount} rusak.`
                      : returnUncheckedItems.length === 0 && toolsChecklist.length > 0
                      ? 'Semua Alat Kembali Utuh ke Tas.'
                      : 'Pilih status untuk setiap item sebelum menyimpan.'}
                  </div>
                  <div className="text-xs opacity-80 mt-0.5 tabular-nums">
                    {returnCheckedCount} dari {toolsChecklist.length} diperiksa
                    {returnLengkapCount > 0 ? ` · ${returnLengkapCount} lengkap` : ''}
                  </div>
                </div>
              </div>
            </div>
          )}

          {!isMobileViewport && isAddingCustomTool && (
            <CardInset as="form" onSubmit={handleConfirmAddCustomTool} padding="none" className="flex items-center gap-2 p-2.5">
              <Input
                size="sm"
                type="text"
                required
                value={customToolName}
                onChange={e => setCustomToolName(e.target.value)}
                placeholder="Nama alat/perlengkapan tambahan yang ikut dicek..."
                className="!w-auto flex-1 min-w-0"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
              >
                Tambahkan
              </Button>
            </CardInset>
          )}

          {/* Checklist Items */}
          <div className="space-y-2 md:space-y-1.5">
            <div className="font-semibold text-fg-label flex items-center justify-between gap-2 mb-1">
              <span className="flex items-center gap-1.5 min-w-0">
                <CheckSquare className="w-4 h-4 text-fg-muted shrink-0" />
                <span className="truncate">Daftar Isi Tas ({selectedBag ? selectedBag.nama_tas : 'Standar'})</span>
              </span>
              <span className="text-xs font-normal text-fg-muted tabular-nums shrink-0 md:hidden">
                {activeCheckedCount}/{toolsChecklist.length}
              </span>
            </div>

            {toolsChecklist.map(tool => {
              const currentStatus = inspectionPhase === 'KEBERANGKATAN' ? tool.departureStatus : tool.returnStatus;
              const isHighlightedUnchecked = showUncheckedAlert && currentStatus === null;
              return (
                <CardInset
                  key={tool.id}
                  id={`checklist-item-${tool.id}`}
                  padding="sm"
                  className={`transition-colors ${
                    currentStatus === 'KETINGGALAN'
                      ? '!bg-danger-soft !border-danger-line'
                      : currentStatus === 'RUSAK'
                      ? '!bg-warning-soft !border-warning-line'
                      : currentStatus === 'LENGKAP'
                      ? '!bg-success-soft !border-success-line'
                      : isHighlightedUnchecked
                      ? '!border-danger-line ring-1 ring-danger-line/60'
                      : ''
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-fg text-xs leading-snug break-words md:inline">
                        {tool.toolName}
                      </div>
                      <div className="text-xs font-normal text-fg-muted mt-0.5 md:inline md:mt-0 md:ml-2 md:font-mono">
                        {tool.category}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 w-full md:flex md:items-center md:gap-1 md:w-auto md:shrink-0">
                      {(['LENGKAP', 'KETINGGALAN', 'RUSAK'] as const).map(st => (
                        <Button
                          key={st}
                          variant={
                            currentStatus === st
                              ? st === 'LENGKAP'
                                ? 'accent'
                                : st === 'KETINGGALAN'
                                ? 'danger'
                                : 'warning'
                              : 'secondary'
                          }
                          size="xs"
                          aria-pressed={currentStatus === st}
                          className="!min-h-[44px] w-full flex-col !gap-1 !px-1.5 !py-2 !rounded-2xl md:!min-h-[28px] md:w-auto md:flex-row md:!px-2.5 md:!py-1 md:!rounded-full"
                          leftIcon={
                            st === 'LENGKAP' ? (
                              <CheckCircle2 className="w-4 h-4 md:w-3.5 md:h-3.5" />
                            ) : st === 'KETINGGALAN' ? (
                              <XCircle className="w-4 h-4 md:w-3.5 md:h-3.5" />
                            ) : (
                              <Wrench className="w-4 h-4 md:w-3.5 md:h-3.5" />
                            )
                          }
                          onClick={() =>
                            handleUpdateToolStatus(
                              tool.id,
                              inspectionPhase === 'KEBERANGKATAN' ? 'departure' : 'return',
                              st
                            )
                          }
                        >
                          <span className="text-xs leading-tight md:leading-normal">
                            {st === 'LENGKAP' ? 'Lengkap' : st === 'KETINGGALAN' ? 'Ketinggalan' : 'Rusak'}
                          </span>
                        </Button>
                      ))}
                    </div>
                  </div>
                </CardInset>
              );
            })}

            {/* Add custom checklist item at bottom on mobile */}
            {isMobileViewport && (
              <div className="pt-1 space-y-2">
                {isAddingCustomTool && (
                  <CardInset as="form" onSubmit={handleConfirmAddCustomTool} padding="none" className="flex items-center gap-2 p-2.5">
                    <Input
                      size="sm"
                      type="text"
                      required
                      value={customToolName}
                      onChange={e => setCustomToolName(e.target.value)}
                      placeholder="Contoh: Tang potong cadangan"
                      className="!w-auto flex-1 min-w-0"
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                    >
                      Tambah
                    </Button>
                  </CardInset>
                )}

                <Button
                  variant="outline"
                  size="md"
                  fullWidth
                  leftIcon={<Plus className="w-4 h-4" />}
                  onClick={() => setIsAddingCustomTool(v => !v)}
                >
                  <span>Tambah Item Cek</span>
                </Button>
              </div>
            )}
          </div>

          {/* Unchecked Items Validation List */}
          {showUncheckedAlert && (
            <div
              role="alert"
              className="ui-inset p-3.5 !bg-danger-soft !border-danger-line text-danger space-y-1.5"
            >
              <div className="flex items-center gap-2 font-semibold text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {activeUncheckedItems.length} item belum diperiksa. Pilih status untuk semua item berikut sebelum menyimpan:
                </span>
              </div>
              <ul className="list-disc pl-5 text-xs space-y-0.5 break-words">
                {activeUncheckedItems.map(item => (
                  <li key={item.id}>{item.toolName}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Submit Footer Bar (+ Note near save on mobile) */}
          <div className="pt-4 border-t border-line-subtle flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-end gap-3 md:gap-2">
            {isMobileViewport && (
              <div className="w-full min-w-0">
                <label className="block text-xs font-semibold text-fg-sub mb-1">
                  Catatan (Opsional)
                </label>
                <Input
                  type="text"
                  value={inspectorNote}
                  onChange={e => setInspectorNote(e.target.value)}
                  placeholder="Contoh: Shift Pagi"
                  className="font-medium"
                />
              </div>
            )}

            {inspectionPhase === 'KEBERANGKATAN' ? (
              <Button
                variant="primary"
                size="md"
                loading={submitting}
                leftIcon={<Send className="w-4 h-4" />}
                onClick={handleSaveDepartureInspection}
                className="w-full md:w-auto px-5 py-2.5 font-semibold shadow-soft active:shadow-soft-pressed transition"
              >
                <span className="md:hidden">{submitting ? 'Menyimpan...' : 'Simpan Pengecekan'}</span>
                <span className="hidden md:inline">
                  {submitting ? 'Menyimpan...' : 'Simpan Pengecekan Keberangkatan'}
                </span>
              </Button>
            ) : (
              <Button
                variant="accent"
                size="md"
                loading={submitting}
                leftIcon={<ShieldCheck className="w-4 h-4" />}
                onClick={handleSaveReturnInspection}
                className="w-full md:w-auto px-5 py-2.5 font-semibold shadow-soft active:shadow-soft-pressed transition"
              >
                <span className="md:hidden">{submitting ? 'Menyimpan...' : 'Simpan Verifikasi Pulang'}</span>
                <span className="hidden md:inline">
                  {submitting ? 'Menyimpan...' : 'Simpan & Selesaikan Verifikasi Kepulangan'}
                </span>
              </Button>
            )}
          </div>
        </Card>
      )}
      </TabSlideView>
    </div>
  );
};
