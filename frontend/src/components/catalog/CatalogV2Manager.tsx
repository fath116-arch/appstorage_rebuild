/**
 * Catalog V2 Manager (Kategori, Produk, Box, dan Rincian Kondisi)
 * FieldOps IT v1.4.0 — Produk-Only Model (Zero-Pill & Single-Elevation)
 */

import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { TabSlideView } from '../common/TabSlideView';
import {
  Plus,
  Tag,
  Sliders,
  ChevronDown,
  ChevronUp,
  Lock,
  Unlock,
  Box as BoxIcon,
  Camera,
  ArrowRightLeft,
  Folder,
  Trash2,
  Pencil,
  FileSpreadsheet,
  Upload,
  RotateCcw,
  AlertTriangle,
  Ruler,
  Package,
  CheckCircle2,
  QrCode,
  RefreshCw
} from 'lucide-react';
import { catalogApi, Jenis, Produk } from '../../services/catalogApi';
import { ConditionGroupTab, stockApi } from '../../services/stockApi';
import { api } from '../../services/api';
import { apiFetch } from '../../services/httpClient';
import type { SNPattern } from '../../utils/snPatternUtils';
import { useAuth } from '../../context/AuthContext';
import { Skeleton } from '../common/Skeleton';
import { AlertBanner } from '../common/AlertBanner';
import { EmptyState } from '../common/EmptyState';
import { Radio } from '../common/Radio';
import {
  HeroTab,
  HeroTabsTrack,
  PageHeroCard
} from '../common/CardKit';
import { SlidingTab, SlidingTabsTrack } from '../common/SlidingTabs';
import { useStaggerIn } from '../../hooks/useStaggerIn';
import { useHardwareBarcodeScanner } from '../../hooks/useHardwareBarcodeScanner';
import { useInventory } from '../../context/InventoryContext';
import { isFeatureEnabled } from '../../utils/permissions';
import { getErrorMessage } from '../../utils/errorUtils';
import { shakeFormInvalidFields, triggerFieldShake } from '../../utils/formValidation';
const StockInputModal = lazy(() =>
  import('../stock/StockInputModal').then((m) => ({ default: m.StockInputModal }))
);
import { BoxManagerModal } from '../stock/BoxManagerModal';
import { BoxContentModal } from '../stock/BoxContentModal';
import { CableRollsModal } from './CableRollsModal';
import { CatalogSummaryCards } from './CatalogSummaryCards';
import { CatalogBrowseCategoriesTab } from './CatalogBrowseCategoriesTab';
import { CatalogBoxesTab } from './CatalogBoxesTab';
import { CatalogManageTab } from './CatalogManageTab';
import { CatalogImportModal } from './CatalogImportModal';
import { AddProductModal, EditProductModal } from './CatalogProductModals';
import {
  AddCategoryModal,
  CategoryDeleteChoiceModal,
  EditCategoryModal,
  MoveProductModal
} from './CatalogCategoryModals';
import { ProductStockDetailScreen } from './ProductStockDetailScreen';
import {
  buildDeleteBoxTarget,
  buildDeleteBoxesBulkTarget,
  buildDeleteCategoriesBulkTarget,
  buildDeleteCategoryCascadeTarget,
  buildDeleteCategoryMoveTarget,
  buildDeleteEmptyCategoryTarget,
  buildDeleteProductTarget,
  buildDeleteProductsBulkTarget
} from './catalogDeleteBuilders';
import {
  CatalogDisplayToolbar,
  CatalogPaginationFooter,
  paginateBatch,
  useCatalogDisplayState
} from './CatalogDisplayControls';
import { TrashModal } from '../TrashModal';
import { SNPatternSettingsModal } from '../SNPatternSettingsModal';
import { ConfirmDeleteModal, DeleteConfirmTarget } from '../common/ConfirmDeleteModal';
import { Button, IconButton } from '../common/Button';
import { Card } from '../common/Card';
import { Input, PasswordInput, Select, Textarea } from '../common/FormControls';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../common/Modal';
import { ModalSkeleton } from '../common/Skeleton';
import { ProductTableHeader, ProductTableRow } from './ProductSummaryTable';

interface CatalogV2ManagerProps {
  onOpenStockInItem?: (item: any) => void;
  onOpenStockOutItem?: (item: any) => void;
}

export const CatalogV2Manager: React.FC<CatalogV2ManagerProps> = ({
  onOpenStockInItem,
  onOpenStockOutItem,
}) => {
  const { user } = useAuth();
  const {
    showToast,
    trashItems,
    refreshData,
    globalSearchQuery: searchQuery,
    setGlobalSearchQuery,
    catalogJumpTarget,
    setCatalogJumpTarget,
    catalogSubTab: activeSubTab,
    setCatalogSubTab: setActiveSubTab,
    catalogDetailTarget,
    setCatalogDetailTarget,
    syncRevision,
  } = useInventory();

  const canManageCatalog = isFeatureEnabled(user, 'catalog_manage');
  const canImportCatalog = isFeatureEnabled(user, 'catalog_import');
  const canManageStock = isFeatureEnabled(user, 'stock_in_out');
  const canManageSnPatterns = isFeatureEnabled(user, 'sn_patterns');

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'aman' | 'menipis' | 'habis'>('ALL');
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importModalMode, setImportModalMode] = useState<'xlsx' | 'csv'>('xlsx');

  useHardwareBarcodeScanner({
    enabled: !isImportModalOpen && !isTrashOpen,
    onScan: (code) => {
      const cleaned = code.trim();
      if (!cleaned) return;
      setGlobalSearchQuery(cleaned);
      setActiveSubTab('produk');
      setCatalogDetailTarget(null);
      showToast(`Barcode terdeteksi: ${cleaned}`, 'info');
    }
  });

  const [jenisList, setJenisList] = useState<Jenis[]>([]);
  const [products, setProducts] = useState<Produk[]>([]);
  const [boxesList, setBoxesList] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filter Produk
  const [selectedJenisId, setSelectedJenisId] = useState<string>('ALL');
  const [selectedKategori, setSelectedKategori] = useState<string>('ALL');
  const [selectedKategoriBarang, setSelectedKategoriBarang] = useState<string>('ALL');
  const [expandedProductIds, setExpandedProductIds] = useState<{ [id: number]: boolean }>({});
  const [openProductMenuId, setOpenProductMenuId] = useState<number | null>(null);

  // Multi-select state for Kelola & Pengaturan
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [selectedBoxIds, setSelectedBoxIds] = useState<string[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);

  // Modals & Manage sub-tab
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [isAddJenisOpen, setIsAddJenisOpen] = useState(false);
  const [manageSubTab, setManageSubTab] = useState<'catalog' | 'sn-patterns'>(() =>
    !canManageCatalog && canManageSnPatterns ? 'sn-patterns' : 'catalog'
  );
  const [focusManageCategoryId, setFocusManageCategoryId] = useState<number | null>(null);

  // SN Patterns catalog state (single source of truth for scan_sn product selector)
  const [snPatterns, setSnPatterns] = useState<SNPattern[]>([]);
  const [snPatternsLoading, setSnPatternsLoading] = useState<boolean>(false);
  const [snPatternsError, setSnPatternsError] = useState<string | null>(null);

  // Edit Produk & Aturan ID Modal
  const [editingProductTarget, setEditingProductTarget] = useState<Produk | null>(null);
  const [editProdNama, setEditProdNama] = useState('');
  const [editProdKategori, setEditProdKategori] = useState<'fast_moving' | 'recycle'>('fast_moving');
  const [editProdKategoriBarang, setEditProdKategoriBarang] = useState<'Alat' | 'Barang Habis Pakai'>('Barang Habis Pakai');
  const [editProdTipeStok, setEditProdTipeStok] = useState('unit');
  const [editProdCatatan, setEditProdCatatan] = useState('');
  const [editProdSumberId, setEditProdSumberId] = useState<'scan_sn' | 'otomatis'>('otomatis');
  const [editProdModeStok, setEditProdModeStok] = useState<'per_id' | 'jumlah' | 'roll_meter'>('per_id');
  const [editProdRollLen, setEditProdRollLen] = useState('1000');
  const [editProdPrefixId, setEditProdPrefixId] = useState('');
  const [editProdPolaId, setEditProdPolaId] = useState('');
  const [editProdPolaIdError, setEditProdPolaIdError] = useState<string | null>(null);
  const [editProdTestSn, setEditProdTestSn] = useState('');
  const [editProdAlasan, setEditProdAlasan] = useState('');
  const [editProdConfirmTyped, setEditProdConfirmTyped] = useState('');
  const [editProdReauthPassword, setEditProdReauthPassword] = useState('');
  const [editProdNeedsReauth, setEditProdNeedsReauth] = useState(false);
  const [savingProductEdit, setSavingProductEdit] = useState(false);

  // Move single Product & Category Delete Choice Modals
  const [movingProductTarget, setMovingProductTarget] = useState<Produk | null>(null);
  const [moveProdTargetJenisId, setMoveProdTargetJenisId] = useState<string>('');
  const [movingProdSubmitting, setMovingProdSubmitting] = useState(false);

  const [categoryDeleteChoice, setCategoryDeleteChoice] = useState<{
    category: Jenis;
    activeProducts: Produk[];
  } | null>(null);
  const [catDeleteMode, setCatDeleteMode] = useState<'move_products' | 'cascade'>('move_products');
  const [catDeleteMoveTargetId, setCatDeleteMoveTargetId] = useState<string>('');

  // Stock & Box Modals
  const [isStockInputOpen, setIsStockInputOpen] = useState(false);
  const [isBoxManagerOpen, setIsBoxManagerOpen] = useState(false);
  const [selectedBoxForContent, setSelectedBoxForContent] = useState<string | null>(null);
  const [selectedCableProduk, setSelectedCableProduk] = useState<Produk | null>(null);

  // Form Buat Produk Baru
  const [newProdJenisId, setNewProdJenisId] = useState<number | ''>('');
  const [newProdNama, setNewProdNama] = useState('');
  const [newProdKategori, setNewProdKategori] = useState<'fast_moving' | 'recycle'>('fast_moving');
  const [newProdKategoriBarang, setNewProdKategoriBarang] = useState<'Alat' | 'Barang Habis Pakai'>('Barang Habis Pakai');
  const [newProdTipeStok, setNewProdTipeStok] = useState<string>('unit');
  const [newProdSumberId, setNewProdSumberId] = useState<'scan_sn' | 'otomatis'>('otomatis');
  const [newProdModeStok, setNewProdModeStok] = useState<'per_id' | 'jumlah' | 'roll_meter'>('per_id');
  const [newProdRollLen, setNewProdRollLen] = useState<string>('1000');
  const [newProdPrefixId, setNewProdPrefixId] = useState('');
  const [newProdPolaId, setNewProdPolaId] = useState('');
  const [newProdPolaIdError, setNewProdPolaIdError] = useState<string | null>(null);
  const [newProdTestSn, setNewProdTestSn] = useState('');
  const [newProdCatatan, setNewProdCatatan] = useState('');
  const [newProdStokAwal, setNewProdStokAwal] = useState<string>('0');
  const [newProdBoxId, setNewProdBoxId] = useState<string>('');
  const [tipeStokSuggestions, setTipeStokSuggestions] = useState<string[]>(['unit', 'roll', 'meter', 'pcs', 'box', 'set']);

  // Form Buat Jenis
  const [newJenisNama, setNewJenisNama] = useState('');
  const [newJenisSumberId, setNewJenisSumberId] = useState<'scan_sn' | 'otomatis'>('otomatis');
  const [newJenisPrefix, setNewJenisPrefix] = useState('');

  // Tier-3 Delete Modal Target
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(null);

  // Form Edit Kategori (Jenis)
  const [editingJenis, setEditingJenis] = useState<Jenis | null>(null);
  const [editJenisNama, setEditJenisNama] = useState('');
  const [editJenisSumberId, setEditJenisSumberId] = useState<'scan_sn' | 'otomatis'>('otomatis');
  const [editJenisPrefix, setEditJenisPrefix] = useState('');
  const [savingJenis, setSavingJenis] = useState(false);

  // Load Data (mendukung silent reload untuk auto-refresh 5 menit tanpa flicker)
  const loadData = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    try {
      if (!silent) {
        setLoading(true);
      }
      const [jList, pList, bList, suggestions] = await Promise.all([
        catalogApi.listJenis(),
        catalogApi.listProduk(),
        stockApi.listBoxes().catch(() => []),
        catalogApi.getTipeStokSuggestions().catch(() => ['unit', 'roll', 'meter', 'pcs', 'box', 'set'])
      ]);
      setJenisList(jList);
      setProducts(pList);
      setBoxesList(bList || []);
      if (suggestions && suggestions.length > 0) {
        setTipeStokSuggestions(suggestions);
      }
    } catch (err: unknown) {
      if (!silent) {
        showToast(getErrorMessage(err, 'Data katalog belum bisa dimuat. Coba lagi.'), 'error');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [showToast]);

  const loadSnPatterns = useCallback(async () => {
    setSnPatternsLoading(true);
    setSnPatternsError(null);
    try {
      const data = await apiFetch<{ success: boolean; patterns?: SNPattern[] }>('/api/sn-patterns');
      setSnPatterns(Array.isArray(data.patterns) ? data.patterns : []);
    } catch (err: unknown) {
      setSnPatternsError(getErrorMessage(err, 'Daftar pola SN belum bisa dimuat. Coba muat ulang.'));
    } finally {
      setSnPatternsLoading(false);
    }
  }, []);

  const activeSnPatterns = useMemo(
    () => snPatterns.filter((p) => Boolean(p.aktif)),
    [snPatterns]
  );

  const findActivePatternByRegex = useCallback(
    (regexStr?: string | null): SNPattern | undefined => {
      const clean = (regexStr || '').trim();
      if (!clean) return undefined;
      return activeSnPatterns.find((p) => (p.pola_regex || '').trim() === clean);
    },
    [activeSnPatterns]
  );

  useEffect(() => {
    void loadData();
    void loadSnPatterns();
  }, [loadData, loadSnPatterns]);

  const prevSyncRevisionRef = useRef<number>(syncRevision);
  useEffect(() => {
    if (syncRevision > 0 && syncRevision !== prevSyncRevisionRef.current) {
      prevSyncRevisionRef.current = syncRevision;
      void loadData({ silent: true });
    }
  }, [syncRevision, loadData]);

  // Handle jump target from Dashboard / Navbar search / SN Patterns redirect
  useEffect(() => {
    if (!catalogJumpTarget) return;
    if (catalogJumpTarget.boxId) {
      setSelectedBoxForContent(catalogJumpTarget.boxId);
    }
    if (catalogJumpTarget.manageSubTab) {
      setManageSubTab(
        catalogJumpTarget.manageSubTab === 'sn-patterns' && canManageSnPatterns
          ? 'sn-patterns'
          : 'catalog'
      );
    }
    if (catalogJumpTarget.produkId && products.length > 0) {
      const targetProd = products.find((p) => p.id === catalogJumpTarget.produkId);
      if (targetProd) {
        if (catalogJumpTarget.conditionTab) {
          setCatalogDetailTarget({
            produkId: targetProd.id,
            conditionTab: catalogJumpTarget.conditionTab
          });
        } else {
          setActiveSubTab(catalogJumpTarget.subTab);
          setExpandedProductIds((prev) => ({ ...prev, [targetProd.id]: true }));
        }
      } else {
        setActiveSubTab(catalogJumpTarget.subTab);
      }
    } else {
      setActiveSubTab(catalogJumpTarget.subTab);
    }
    setCatalogJumpTarget(null);
  }, [catalogJumpTarget, products, canManageSnPatterns, setActiveSubTab, setCatalogDetailTarget, setCatalogJumpTarget]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return products.filter((p) => {
      if (statusFilter !== 'ALL' && (p.status_stok || 'aman') !== statusFilter) {
        return false;
      }
      if (selectedJenisId !== 'ALL' && p.jenis_id !== parseInt(selectedJenisId, 10)) {
        return false;
      }
      if (selectedKategori !== 'ALL' && p.kategori !== selectedKategori) {
        return false;
      }
      if (
        selectedKategoriBarang !== 'ALL' &&
        (p.kategori_barang || 'Barang Habis Pakai') !== selectedKategoriBarang
      ) {
        return false;
      }
      if (q !== '') {
        const matchName = p.nama.toLowerCase().includes(q);
        const matchJenis = (p.jenis_nama || '').toLowerCase().includes(q);
        const matchPrefix = (p.prefix_id || '').toLowerCase().includes(q);
        if (!matchName && !matchJenis && !matchPrefix) return false;
      }
      return true;
    });
  }, [products, statusFilter, selectedJenisId, selectedKategori, selectedKategoriBarang, searchQuery]);

  const produkDisplay = useCatalogDisplayState('catalog_produk_v2', 25);

  useEffect(() => {
    produkDisplay.resetPage();
    setOpenProductMenuId(null);
  }, [statusFilter, selectedJenisId, selectedKategori, selectedKategoriBarang, searchQuery, produkDisplay.resetPage]);

  useEffect(() => {
    setOpenProductMenuId(null);
  }, [produkDisplay.page, produkDisplay.batchSize]);

  const produkPagination = useMemo(
    () => paginateBatch(filteredProducts, produkDisplay.page, produkDisplay.batchSize),
    [filteredProducts, produkDisplay.page, produkDisplay.batchSize]
  );

  const toggleProductDropdown = (productId: number) => {
    setExpandedProductIds((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const openProductDetailScreen = (produk: Produk, initialTab: ConditionGroupTab = 'all') => {
    setCatalogDetailTarget({ produkId: produk.id, conditionTab: initialTab });
  };

  const openAddProductModal = () => {
    if (jenisList.length === 0) {
      showToast('Belum ada kategori. Buat kategori dulu, lalu tambahkan produk.', 'warning');
      setActiveSubTab('kelola');
      setIsAddJenisOpen(true);
      return;
    }
    const defaultJenis = jenisList[0];
    setNewProdJenisId(defaultJenis.id);
    setNewProdNama('');
    setNewProdKategori('fast_moving');
    setNewProdKategoriBarang('Barang Habis Pakai');
    setNewProdTipeStok('unit');
    const inheritedSumber: 'scan_sn' | 'otomatis' =
      defaultJenis.sumber_id_bawaan === 'scan_sn' ? 'scan_sn' : 'otomatis';
    setNewProdSumberId(inheritedSumber);
    setNewProdModeStok('per_id');
    setNewProdRollLen('1000');
    setNewProdPrefixId(defaultJenis.prefix_id_bawaan || '');
    setNewProdPolaId('');
    setNewProdPolaIdError(null);
    setNewProdTestSn('');
    setNewProdCatatan('');
    setNewProdStokAwal('0');
    setNewProdBoxId(boxesList[0]?.id || '');
    setIsAddProductOpen(true);
    void loadSnPatterns();
  };

  const handleJenisSelectionInCreate = (jenisIdVal: number) => {
    setNewProdJenisId(jenisIdVal);
    const j = jenisList.find((item) => item.id === jenisIdVal);
    if (j) {
      const inheritedSumber: 'scan_sn' | 'otomatis' =
        j.sumber_id_bawaan === 'scan_sn' ? 'scan_sn' : 'otomatis';
      if (newProdModeStok !== 'roll_meter') {
        setNewProdSumberId(inheritedSumber);
        setNewProdModeStok('per_id');
      }
      if (j.prefix_id_bawaan && !newProdPrefixId.trim()) {
        setNewProdPrefixId(j.prefix_id_bawaan);
      }
    }
  };

  const openEditProductAndIdRule = (prod: Produk) => {
    setEditingProductTarget(prod);
    setEditProdNama(prod.nama);
    setEditProdKategori(prod.kategori || 'fast_moving');
    setEditProdKategoriBarang(prod.kategori_barang || 'Barang Habis Pakai');
    setEditProdTipeStok(prod.tipe_stok || 'unit');
    setEditProdCatatan(prod.catatan || '');
    const normalizedMode: 'per_id' | 'roll_meter' =
      prod.mode_stok === 'roll_meter' ? 'roll_meter' : 'per_id';
    const normalizedSumber: 'scan_sn' | 'otomatis' =
      normalizedMode === 'roll_meter'
        ? 'otomatis'
        : prod.sumber_id === 'scan_sn'
        ? 'scan_sn'
        : 'otomatis';
    setEditProdSumberId(normalizedSumber);
    setEditProdModeStok(normalizedMode);
    setEditProdRollLen(String(prod.roll_length_default || 1000));
    setEditProdPrefixId(prod.prefix_id || '');
    const initialPola = prod.pola_id || '';
    if (normalizedMode !== 'roll_meter') {
      const matched = findActivePatternByRegex(initialPola);
      setEditProdPolaId(matched ? matched.pola_regex.trim() : '');
    } else {
      setEditProdPolaId(initialPola);
    }
    setEditProdPolaIdError(null);
    setEditProdTestSn('');
    setEditProdAlasan('');
    setEditProdConfirmTyped('');
    setEditProdReauthPassword('');
    setEditProdNeedsReauth(false);
    void loadSnPatterns();
  };

  const newProdPolaRef = useRef<HTMLInputElement>(null);
  const newProdScanPatternRef = useRef<HTMLSelectElement>(null);
  const editProdPolaRef = useRef<HTMLInputElement>(null);
  const editProdScanPatternRef = useRef<HTMLSelectElement>(null);
  const editProdConfirmRef = useRef<HTMLInputElement>(null);
  const editProdReauthRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = editProdConfirmRef.current;
    if (!el || !editingProductTarget) return;
    if (
      editProdConfirmTyped.length > 0 &&
      editProdConfirmTyped.trim() !== editingProductTarget.nama.trim()
    ) {
      el.setCustomValidity(`Ketik persis "${editingProductTarget.nama}" untuk konfirmasi.`);
    } else {
      el.setCustomValidity('');
    }
  }, [editProdConfirmTyped, editingProductTarget]);

  const handleCreateProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!newProdJenisId || !newProdNama.trim()) {
      showToast('Pilih Kategori dan masukkan nama produk.', 'warning');
      shakeFormInvalidFields(form);
      return;
    }

    const isCableMode = newProdModeStok === 'roll_meter';
    const trimmedPola = newProdPolaId.trim();
    if (!isCableMode) {
      const matched = findActivePatternByRegex(trimmedPola);
      if (!trimmedPola || !matched) {
        const msg =
          activeSnPatterns.length === 0
            ? 'Belum ada template SN aktif. Buat atau aktifkan template di Catalog → Manage & Settings → SN Patterns terlebih dahulu.'
            : `Wajib pilih salah satu template aktif dari SN Patterns untuk mode ${
                newProdSumberId === 'scan_sn' ? 'Scan SN' : 'Auto Generate SN'
              }.`;
        setNewProdPolaIdError(msg);
        showToast(msg, 'warning');
        triggerFieldShake(newProdScanPatternRef.current, { focus: true, markInvalid: true });
        return;
      }
    } else if (trimmedPola) {
      try {
        new RegExp(trimmedPola, 'i');
      } catch {
        setNewProdPolaIdError('Format pola validasi ID tidak valid. Periksa kembali penulisan pola Anda.');
        triggerFieldShake(newProdPolaRef.current, { focus: true, markInvalid: true });
        return;
      }
    }
    setNewProdPolaIdError(null);

    const parsedRollLen = Number(newProdRollLen);
    if (isCableMode && (!Number.isFinite(parsedRollLen) || parsedRollLen <= 0)) {
      showToast('Isi panjang standar per roll dengan angka lebih dari 0 meter.', 'warning');
      shakeFormInvalidFields(form);
      return;
    }

    const effectiveSumber: 'scan_sn' | 'otomatis' = isCableMode ? 'otomatis' : newProdSumberId;
    const effectiveMode: 'per_id' | 'roll_meter' = isCableMode ? 'roll_meter' : 'per_id';

    try {
      await catalogApi.createProduk({
        jenis_id: Number(newProdJenisId),
        nama: newProdNama.trim(),
        kategori: newProdKategori,
        kategori_barang: newProdKategoriBarang,
        tipe_stok: (isCableMode ? 'roll' : newProdTipeStok.trim().toLowerCase()) || 'unit',
        catatan: newProdCatatan.trim() || undefined,
        sumber_id: effectiveSumber,
        mode_stok: effectiveMode,
        roll_length_default: isCableMode ? parsedRollLen : undefined,
        prefix_id: effectiveSumber === 'otomatis' ? newProdPrefixId.trim() || undefined : undefined,
        pola_id: trimmedPola || undefined,
        stok_awal: parseInt(newProdStokAwal, 10) || 0,
        box_id: newProdBoxId || undefined
      });

      showToast(`Produk "${newProdNama.trim()}" berhasil dibuat.`, 'success');
      setIsAddProductOpen(false);
      await Promise.all([loadData(), refreshData()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Produk baru belum bisa dibuat. Coba lagi.'), 'error');
    }
  };

  const handleSaveProductAndIdRule = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!editingProductTarget) return;

    const cleanNama = editProdNama.trim();
    if (!cleanNama) {
      showToast('Nama produk wajib diisi.', 'warning');
      shakeFormInvalidFields(form);
      return;
    }

    const isCableMode = editProdModeStok === 'roll_meter';
    const trimmedPola = editProdPolaId.trim();
    if (!isCableMode) {
      const matched = findActivePatternByRegex(trimmedPola);
      if (!trimmedPola || !matched) {
        const msg =
          activeSnPatterns.length === 0
            ? 'Belum ada template SN aktif. Buat atau aktifkan template di menu SN Patterns terlebih dahulu.'
            : `Produk mode ${
                editProdSumberId === 'scan_sn' ? 'Scan SN' : 'Auto Generate SN'
              } wajib menggunakan template aktif dari menu SN Patterns.`;
        setEditProdPolaIdError(msg);
        showToast(msg, 'warning');
        triggerFieldShake(editProdScanPatternRef.current, { focus: true, markInvalid: true });
        return;
      }
    } else if (trimmedPola) {
      try {
        new RegExp(trimmedPola, 'i');
      } catch {
        setEditProdPolaIdError('Format pola validasi ID tidak valid. Periksa kembali penulisan pola Anda.');
        triggerFieldShake(editProdPolaRef.current, { focus: true, markInvalid: true });
        return;
      }
    }
    setEditProdPolaIdError(null);

    const parsedRollLen = Number(editProdRollLen);
    if (isCableMode && (!Number.isFinite(parsedRollLen) || parsedRollLen <= 0)) {
      showToast('Isi panjang standar per roll dengan angka lebih dari 0 meter.', 'warning');
      shakeFormInvalidFields(form);
      return;
    }

    const effectiveSumber: 'scan_sn' | 'otomatis' = isCableMode ? 'otomatis' : editProdSumberId;
    const effectiveMode: 'per_id' | 'roll_meter' = isCableMode ? 'roll_meter' : 'per_id';

    const ruleChanged =
      effectiveSumber !== editingProductTarget.sumber_id ||
      effectiveMode !== editingProductTarget.mode_stok ||
      (editProdPrefixId.trim() || '') !== (editingProductTarget.prefix_id || '') ||
      trimmedPola !== (editingProductTarget.pola_id || '') ||
      (isCableMode && parsedRollLen !== Number(editingProductTarget.roll_length_default || 0));

    const isLocked = Boolean(editingProductTarget.id_dikunci);

    setSavingProductEdit(true);
    try {
      let regenCount = 0;
      if (isLocked && ruleChanged) {
        if (!editProdAlasan.trim()) {
          showToast('Alasan koreksi wajib diisi karena aturan ID sudah terkunci.', 'warning');
          shakeFormInvalidFields(form);
          setSavingProductEdit(false);
          return;
        }
        if (editProdConfirmTyped.trim() !== editingProductTarget.nama.trim()) {
          showToast(
            `Ketik nama produk "${editingProductTarget.nama}" secara persis untuk konfirmasi.`,
            'warning'
          );
          triggerFieldShake(editProdConfirmRef.current, { focus: true, markInvalid: true });
          setSavingProductEdit(false);
          return;
        }

        const tokenRes = await api.requestConfirmationToken({
          actionType: 'change_id_rule',
          targetId: String(editingProductTarget.id),
          targetName: editingProductTarget.nama,
          objectNameTyped: editProdConfirmTyped.trim(),
          reauthPassword: editProdReauthPassword || undefined
        });

        if (!tokenRes.success) {
          if (tokenRes.requiresReauth) {
            setEditProdNeedsReauth(true);
            window.setTimeout(() => {
              triggerFieldShake(editProdReauthRef.current, { focus: true, markInvalid: true });
            }, 0);
          }
          showToast(tokenRes.message || 'Konfirmasi perubahan aturan ID gagal. Periksa nama yang diketik, lalu coba lagi.', 'error');
          setSavingProductEdit(false);
          return;
        }

        const ruleUpdated = await catalogApi.updateProdukIdRule(editingProductTarget.id, {
          nama: cleanNama,
          sumber_id: effectiveSumber,
          mode_stok: effectiveMode,
          roll_length_default: isCableMode ? parsedRollLen : undefined,
          prefix_id: effectiveSumber === 'otomatis' ? editProdPrefixId.trim() || undefined : undefined,
          pola_id: trimmedPola || undefined,
          alasan: editProdAlasan.trim(),
          confirmation_token: tokenRes.token
        });
        regenCount = Number(ruleUpdated.regeneratedCount || 0);

        await catalogApi.updateProduk(editingProductTarget.id, {
          nama: cleanNama,
          kategori: editProdKategori,
          kategori_barang: editProdKategoriBarang,
          tipe_stok: editProdTipeStok.trim().toLowerCase() || 'unit',
          catatan: editProdCatatan.trim() || undefined
        });
      } else {
        const updatedProd = await catalogApi.updateProduk(editingProductTarget.id, {
          nama: cleanNama,
          kategori: editProdKategori,
          kategori_barang: editProdKategoriBarang,
          tipe_stok: editProdTipeStok.trim().toLowerCase() || 'unit',
          catatan: editProdCatatan.trim() || undefined,
          ...(isLocked
            ? {}
            : {
                sumber_id: effectiveSumber,
                mode_stok: effectiveMode,
                roll_length_default: isCableMode ? parsedRollLen : null,
                prefix_id: effectiveSumber === 'otomatis' ? editProdPrefixId.trim() || undefined : undefined,
                pola_id: trimmedPola || undefined
              })
        });
        regenCount = Number(updatedProd.regeneratedCount || 0);
      }

      showToast(
        regenCount > 0
          ? `Produk "${cleanNama}" diperbarui dan ${regenCount} SN aktif di gudang telah di-generate ulang.`
          : `Produk "${cleanNama}" berhasil diperbarui.`,
        'success'
      );
      setEditingProductTarget(null);
      await Promise.all([loadData(), refreshData()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Produk belum bisa diperbarui. Coba lagi.'), 'error');
    } finally {
      setSavingProductEdit(false);
    }
  };

  // Simpan Jenis Baru
  const handleCreateJenis = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newJenisNama.trim()) {
      showToast('Nama Kategori wajib diisi.', 'warning');
      shakeFormInvalidFields(e.currentTarget);
      return;
    }

    try {
      await catalogApi.createJenis({
        nama: newJenisNama.trim(),
        sumber_id_bawaan: newJenisSumberId,
        prefix_id_bawaan: newJenisPrefix.trim() || undefined
      });

      showToast(`Kategori "${newJenisNama.trim()}" berhasil dibuat.`, 'success');
      setIsAddJenisOpen(false);
      setNewJenisNama('');
      setNewJenisPrefix('');
      await Promise.all([loadData(), refreshData()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Kategori belum bisa dibuat. Coba lagi.'), 'error');
    }
  };

  // Edit Kategori
  const openEditCategory = (cat: Jenis) => {
    setEditingJenis(cat);
    setEditJenisNama(cat.nama);
    setEditJenisSumberId(cat.sumber_id_bawaan === 'scan_sn' ? 'scan_sn' : 'otomatis');
    setEditJenisPrefix(cat.prefix_id_bawaan || '');
  };

  const handleUpdateJenis = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingJenis || !editJenisNama.trim()) {
      showToast('Isi nama kategori untuk melanjutkan.', 'warning');
      shakeFormInvalidFields(e.currentTarget);
      return;
    }
    setSavingJenis(true);
    try {
      await catalogApi.updateJenis(editingJenis.id, {
        nama: editJenisNama.trim(),
        sumber_id_bawaan: editJenisSumberId,
        prefix_id_bawaan: editJenisPrefix.trim() || undefined
      });
      showToast(`Kategori "${editJenisNama.trim()}" berhasil diperbarui.`, 'success');
      setEditingJenis(null);
      await Promise.all([loadData(), refreshData()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Kategori belum bisa diperbarui. Coba lagi.'), 'error');
    } finally {
      setSavingJenis(false);
    }
  };

  // Pindah Produk Tunggal / Massal antar Kategori
  const openMoveSingleProduct = (prod: Produk) => {
    setMovingProductTarget(prod);
    const otherCat = jenisList.find((j) => j.id !== prod.jenis_id);
    setMoveProdTargetJenisId(otherCat ? String(otherCat.id) : '');
  };

  const handleExecuteMoveSingleProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!movingProductTarget || !moveProdTargetJenisId) {
      shakeFormInvalidFields(e.currentTarget);
      return;
    }
    setMovingProdSubmitting(true);
    try {
      const res = await catalogApi.moveProduk([movingProductTarget.id], Number(moveProdTargetJenisId));
      showToast(res.message, 'success');
      setMovingProductTarget(null);
      await Promise.all([loadData(), refreshData()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Produk belum bisa dipindahkan. Coba lagi.'), 'error');
    } finally {
      setMovingProdSubmitting(false);
    }
  };

  const handleMoveProductsBulk = async (produkIds: number[], targetJenisId: number) => {
    try {
      const res = await catalogApi.moveProduk(produkIds, targetJenisId);
      showToast(res.message, 'success');
      setSelectedProductIds((prev) => prev.filter((id) => !produkIds.includes(id)));
      await Promise.all([loadData(), refreshData()]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Produk belum bisa dipindahkan ke kategori tujuan. Coba lagi.'), 'error');
    }
  };

  // Delete Builders
  const deleteHooks = {
    showToast,
    refreshAll: async () => {
      await Promise.all([loadData(), refreshData()]);
    }
  };

  const handleRequestDeleteProduct = (prod: Produk) => {
    setDeleteTarget(
      buildDeleteProductTarget(prod, {
        ...deleteHooks,
        onAfterDelete: () => {
          setSelectedProductIds((prev) => prev.filter((id) => id !== prod.id));
          if (catalogDetailTarget?.produkId === prod.id) {
            setCatalogDetailTarget(null);
          }
        }
      })
    );
  };

  const handleRequestDeleteProductsBulk = (chosenProducts: Produk[]) => {
    if (chosenProducts.length === 0) return;
    setDeleteTarget(
      buildDeleteProductsBulkTarget(chosenProducts, {
        ...deleteHooks,
        onAfterDelete: () => setSelectedProductIds([])
      })
    );
  };

  const handleRequestDeleteBox = (box: any) => {
    setDeleteTarget(
      buildDeleteBoxTarget(box, {
        ...deleteHooks,
        onAfterDelete: () => setSelectedBoxIds((prev) => prev.filter((id) => id !== box.id))
      })
    );
  };

  const handleRequestDeleteBoxesBulk = (chosenBoxes: any[]) => {
    if (chosenBoxes.length === 0) return;
    setDeleteTarget(
      buildDeleteBoxesBulkTarget(chosenBoxes, {
        ...deleteHooks,
        onAfterDelete: () => setSelectedBoxIds([])
      })
    );
  };

  const handleRequestDeleteCategory = (cat: Jenis) => {
    const activeProds = products.filter((p) => p.jenis_id === cat.id);
    if (activeProds.length === 0) {
      setDeleteTarget(
        buildDeleteEmptyCategoryTarget(cat, {
          ...deleteHooks,
          onAfterDelete: () => setSelectedCategoryIds((prev) => prev.filter((id) => id !== cat.id))
        })
      );
      return;
    }

    const otherCats = jenisList.filter((j) => j.id !== cat.id);
    setCategoryDeleteChoice({ category: cat, activeProducts: activeProds });
    setCatDeleteMode(otherCats.length > 0 ? 'move_products' : 'cascade');
    setCatDeleteMoveTargetId(otherCats.length > 0 ? String(otherCats[0].id) : '');
  };

  const handleConfirmCategoryDeleteChoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryDeleteChoice) return;
    const { category, activeProducts } = categoryDeleteChoice;

    if (catDeleteMode === 'move_products') {
      const targetId = Number(catDeleteMoveTargetId);
      const targetCat = jenisList.find((j) => j.id === targetId);
      if (!targetId || !targetCat) {
        showToast('Pilih kategori tujuan untuk memindahkan produk.', 'warning');
        return;
      }
      setCategoryDeleteChoice(null);
      setDeleteTarget(
        buildDeleteCategoryMoveTarget(category, activeProducts, targetCat, {
          ...deleteHooks,
          onAfterDelete: () => setSelectedCategoryIds((prev) => prev.filter((id) => id !== category.id))
        })
      );
      return;
    }

    setCategoryDeleteChoice(null);
    setDeleteTarget(
      buildDeleteCategoryCascadeTarget(category, activeProducts, {
        ...deleteHooks,
        onAfterDelete: () => setSelectedCategoryIds((prev) => prev.filter((id) => id !== category.id))
      })
    );
  };

  const handleRequestDeleteCategoriesBulk = (chosenCats: Jenis[]) => {
    if (chosenCats.length === 0) return;
    setDeleteTarget(
      buildDeleteCategoriesBulkTarget(chosenCats, products, {
        ...deleteHooks,
        onAfterDelete: () => setSelectedCategoryIds([])
      })
    );
  };

  const renderProductStockMain = (prod: Produk) => {
    if (prod.mode_stok === 'roll_meter' && prod.cable_summary) {
      const activeRolls = prod.cable_summary.roll_utuh + prod.cable_summary.roll_terbuka;
      return (
        <div className="font-mono tabular-nums">
          <div className="font-semibold text-fg">
            {activeRolls} Roll
          </div>
          <div className="text-xs text-fg-muted">
            {prod.cable_summary.total_meter.toLocaleString('id-ID')} m · {prod.roll_length_default || 1000}m/roll
          </div>
        </div>
      );
    }
    const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
    return (
      <div className="font-mono tabular-nums">
        <span className="font-semibold text-fg">
          {avail} {prod.tipe_stok || 'unit'}
        </span>
      </div>
    );
  };

  // Inline 3-Card Dropdown Panel Rendered on Product Click
  const renderThreeCardDropdown = (prod: Produk) => {
    const isCable = prod.mode_stok === 'roll_meter';
    const unitLabel = isCable ? 'Roll' : prod.tipe_stok || 'Unit';
    const totalVal = Number(prod.stok_total ?? prod.total_stok ?? 0);
    const normalVal = Number(prod.stok_baru_normal ?? totalVal);
    const terpakaiVal = Number(prod.stok_terpakai ?? prod.stok_per_kondisi?.terpakai ?? 0);
    const rusakVal = Number(prod.stok_rusak ?? 0);

    return (
      <div className="bg-inset p-3 sm:p-4 border-t border-line-subtle space-y-3">
        {/* 4 Clickable Condition Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {/* Card 1: Jumlah Total */}
          <button
            type="button"
            onClick={() => openProductDetailScreen(prod, 'all')}
            className="text-left p-3.5 rounded-[1rem] bg-elevated border border-line hover:border-line-strong ui-shadow-1 ui-card-interactive flex flex-col justify-between gap-2 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-fg-sub">
                Jumlah Total
              </span>
              <Package className="w-4 h-4 text-fg-muted group-hover:text-fg-label" />
            </div>
            <div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-fg">
                {totalVal} <span className="text-xs font-normal text-fg-muted">{unitLabel}</span>
              </div>
              <div className="text-xs text-fg-muted mt-0.5">
                {isCable && prod.cable_summary
                  ? `${prod.cable_summary.roll_utuh} Utuh · ${prod.cable_summary.roll_terbuka} Terbuka · ${prod.cable_summary.total_meter.toLocaleString('id-ID')} m`
                  : 'Seluruh stok aktif & dipesan · Klik untuk rincian'}
              </div>
            </div>
          </button>

          {/* Card 2: Baru / Normal */}
          <button
            type="button"
            onClick={() => openProductDetailScreen(prod, 'normal')}
            className="text-left p-3.5 rounded-[1rem] bg-elevated border border-line hover:border-success-line ui-shadow-1 ui-card-interactive flex flex-col justify-between gap-2 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-success">
                Baru / Normal
              </span>
              <CheckCircle2 className="w-4 h-4 text-success" />
            </div>
            <div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-success">
                {normalVal} <span className="text-xs font-normal text-fg-muted">{unitLabel}</span>
              </div>
              <div className="text-xs text-fg-muted mt-0.5">
                Kondisi Baru &amp; Baik saja · Klik untuk rincian
              </div>
            </div>
          </button>

          {/* Card 3: Terpakai */}
          <button
            type="button"
            onClick={() => openProductDetailScreen(prod, 'terpakai')}
            className="text-left p-3.5 rounded-[1rem] bg-elevated border border-line hover:border-warning-line ui-shadow-1 ui-card-interactive flex flex-col justify-between gap-2 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-warning">
                Terpakai
              </span>
              <RotateCcw className="w-4 h-4 text-warning" />
            </div>
            <div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-warning">
                {terpakaiVal} <span className="text-xs font-normal text-fg-muted">{unitLabel}</span>
              </div>
              <div className="text-xs text-fg-muted mt-0.5">
                Masuk Total, terpisah dari Normal/Rusak · Klik rincian
              </div>
            </div>
          </button>

          {/* Card 4: Rusak */}
          <button
            type="button"
            onClick={() => openProductDetailScreen(prod, 'rusak')}
            className="text-left p-3.5 rounded-[1rem] bg-elevated border border-line hover:border-danger-line ui-shadow-1 ui-card-interactive flex flex-col justify-between gap-2 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-danger">
                Rusak
              </span>
              <AlertTriangle className="w-4 h-4 text-danger" />
            </div>
            <div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-danger">
                {rusakVal} <span className="text-xs font-normal text-fg-muted">{unitLabel}</span>
              </div>
              <div className="text-xs text-fg-muted mt-0.5">
                Unit / item berkondisi Rusak · Klik untuk rincian
              </div>
            </div>
          </button>
        </div>

        {/* Compact Config, Box Spread & Action Strip (Zero Pills) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2 border-t border-line-subtle text-xs text-fg-sub">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono">
            <span className="inline-flex items-center gap-1">
              {prod.id_dikunci ? (
                <Lock className="w-3 h-3 text-warning" />
              ) : (
                <Unlock className="w-3 h-3 text-fg-muted" />
              )}
              <span>
                {isCable
                  ? `Roll (${prod.roll_length_default || 1000}m/roll)`
                  : prod.mode_stok === 'jumlah'
                  ? 'Stok Jumlah (Bulk)'
                  : 'Item Ber-ID'}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Sumber: {prod.sumber_id}</span>
            {prod.prefix_id && (
              <>
                <span aria-hidden="true">·</span>
                <span>Prefix: {prod.prefix_id}</span>
              </>
            )}
            {prod.pola_id && (
              <>
                <span aria-hidden="true">·</span>
                <span>Pola ID: <code className="text-fg-label">{prod.pola_id}</code></span>
              </>
            )}
            {prod.sebaran_box && prod.sebaran_box.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Box: {prod.sebaran_box.map((sb) => `${sb.box_kode} (${sb.jumlah})`).join(', ')}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isCable && (
              <Button
                variant="secondary"
                size="xs"
                onClick={() => setSelectedCableProduk(prod)}
                leftIcon={<Ruler className="w-3 h-3" />}
              >
                Kelola Roll Kabel
              </Button>
            )}
            {canManageCatalog && (
              <Button
                variant="outline"
                size="xs"
                onClick={() => openEditProductAndIdRule(prod)}
                leftIcon={<Pencil className="w-3 h-3" />}
                className="!font-medium"
              >
                Ubah Produk &amp; ID
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Resolve fresh product instance if open in Detail Screen
  const activeDetailProduk = useMemo(() => {
    if (!catalogDetailTarget) return null;
    return products.find((p) => p.id === catalogDetailTarget.produkId) || null;
  }, [catalogDetailTarget, products]);

  useEffect(() => {
    if (catalogDetailTarget && !loading && products.length > 0 && !activeDetailProduk) {
      setCatalogDetailTarget(null);
    }
  }, [catalogDetailTarget, loading, products.length, activeDetailProduk, setCatalogDetailTarget]);

  // Animasi masuk halaman Produk: kartu ringkasan saat tab dibuka, baris tabel produk setiap halaman atau filter berganti.
  const produkRef = useRef<HTMLDivElement>(null);
  const pagedProductKey = produkPagination.pagedItems.map((p) => p.id).join(',');
  useStaggerIn(produkRef, '[data-anim-card]', [activeSubTab, loading], { y: 18, duration: 0.5 });
  useStaggerIn(produkRef, '[data-anim-item]', [activeSubTab, loading, pagedProductKey]);

  return (
    <div className="space-y-5">
      {/* Unified Hero Banner */}
      <PageHeroCard
        eyebrow={
          <>
            <span>Catalog</span>
            <span aria-hidden="true">·</span>
            <span>Inventaris Gudang</span>
          </>
        }
        title="Katalog Barang"
        subtitle="Klik produk untuk melihat stok Total, Baru/Normal, Terpakai, dan Rusak, lengkap dengan daftar barang fisik dan lokasi Storage Box."
        tabs={
          <HeroTabsTrack ariaLabel="Catalog sub-menu">
            <HeroTab
              active={activeSubTab === 'produk'}
              onClick={() => {
                setActiveSubTab('produk');
              }}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Products</span>
            </HeroTab>

            <HeroTab
              active={activeSubTab === 'kategori'}
              onClick={() => {
                setActiveSubTab('kategori');
              }}
            >
              <Folder className="w-3.5 h-3.5" />
              <span>Categories</span>
            </HeroTab>

            <HeroTab
              active={activeSubTab === 'boxes'}
              onClick={() => {
                setActiveSubTab('boxes');
              }}
            >
              <BoxIcon className="w-3.5 h-3.5" />
              <span>Storage Boxes ({boxesList.length})</span>
            </HeroTab>

            {(canManageCatalog || canManageSnPatterns) && (
              <HeroTab
                active={activeSubTab === 'kelola'}
                onClick={() => {
                  setActiveSubTab('kelola');
                }}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Manage &amp; Settings</span>
              </HeroTab>
            )}
          </HeroTabsTrack>
        }
        actions={
          (canImportCatalog || canManageStock || canManageCatalog) ? (
            <>
              {canImportCatalog && (
                <>
                  <Button
                    variant="accent-soft"
                    size="md"
                    onClick={() => {
                      setImportModalMode('csv');
                      setIsImportModalOpen(true);
                    }}
                    leftIcon={<Upload className="w-4 h-4" />}
                    className="min-h-[40px] !px-3.5 shrink-0"
                  >
                    Impor CSV
                  </Button>
                  <Button
                    variant="outline"
                    size="md"
                    onClick={() => {
                      setImportModalMode('xlsx');
                      setIsImportModalOpen(true);
                    }}
                    leftIcon={<FileSpreadsheet className="w-4 h-4" />}
                    className="min-h-[40px] !px-3.5 shrink-0"
                  >
                    Impor Excel
                  </Button>
                </>
              )}

              {(canManageStock || canManageCatalog) && (
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setIsStockInputOpen(true)}
                  leftIcon={<Camera className="w-4 h-4" />}
                  className="min-h-[40px] shadow-soft active:shadow-soft-pressed transition active:scale-95 shrink-0"
                >
                  Catat Barang Masuk
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      <TabSlideView tabKey={activeSubTab} order={['produk', 'kategori', 'boxes', 'kelola']}>
      {/* ========================================================================= */}
      {/* SUBTAB 1: DAFTAR PRODUK ATAU FULL-PAGE 3-TAB DETAIL SCREEN               */}
      {/* ========================================================================= */}
      {activeSubTab === 'produk' && activeDetailProduk && catalogDetailTarget ? (
        <ProductStockDetailScreen
          produk={activeDetailProduk}
          initialTab={catalogDetailTarget.conditionTab}
          boxesList={boxesList}
          allProducts={products}
          canManageCatalog={canManageCatalog}
          canManageStock={canManageStock}
          onBack={() => setCatalogDetailTarget(null)}
          onTabChange={(nextCond) => {
            setCatalogDetailTarget({ produkId: activeDetailProduk.id, conditionTab: nextCond });
          }}
          onEditProductAndIdRule={openEditProductAndIdRule}
          onOpenStockIn={(p) => {
            if (onOpenStockInItem) {
              onOpenStockInItem({ produk_id: p.id });
            } else {
              setIsStockInputOpen(true);
            }
          }}
          onOpenStockOut={(p) => {
            if (onOpenStockOutItem) {
              onOpenStockOutItem({ produk_id: p.id });
            }
          }}
          onOpenCableRolls={(p) => setSelectedCableProduk(p)}
          onParentRefresh={async () => {
            await Promise.all([loadData({ silent: true }), refreshData({ source: 'manual' })]);
          }}
        />
      ) : activeSubTab === 'produk' ? (
        <div ref={produkRef} className="space-y-4">
          <CatalogSummaryCards
            products={products}
            selectedStatus={statusFilter}
            onSelectStatus={setStatusFilter}
          />

          <Card padding="md" className="sm:p-5 shadow-soft space-y-3">
            {searchQuery.trim() !== '' && (
              <AlertBanner
                variant="info"
                icon={false}
                className="px-3.5 py-2.5"
                action={
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => setGlobalSearchQuery('')}
                  >
                    Reset
                  </Button>
                }
              >
                Menampilkan produk cocok dengan: <strong className="font-semibold">&ldquo;{searchQuery}&rdquo;</strong>
              </AlertBanner>
            )}

            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <Select
                  value={selectedJenisId}
                  onChange={(e) => setSelectedJenisId(e.target.value)}
                  className="!w-auto"
                >
                  <option value="ALL">Semua Kategori ({jenisList.length})</option>
                  {jenisList.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nama} ({j.total_produk || 0} produk)
                    </option>
                  ))}
                </Select>

                <Select
                  value={selectedKategori}
                  onChange={(e) => setSelectedKategori(e.target.value)}
                  className="!w-auto"
                >
                  <option value="ALL">Semua Perputaran</option>
                  <option value="fast_moving">Fast Moving</option>
                  <option value="recycle">Recycle</option>
                </Select>

                <Select
                  value={selectedKategoriBarang}
                  onChange={(e) => setSelectedKategoriBarang(e.target.value)}
                  className="!w-auto font-medium"
                >
                  <option value="ALL">Semua Jenis Barang</option>
                  <option value="Alat">Alat (Tools)</option>
                  <option value="Barang Habis Pakai">Barang Habis Pakai</option>
                </Select>

                {canManageCatalog && (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={openAddProductModal}
                    leftIcon={<Plus className="w-4 h-4" />}
                    className="shrink-0 shadow-soft active:shadow-soft-pressed transition"
                  >
                    Buat Produk
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {!loading && (
            <CatalogDisplayToolbar
              batchSize={produkDisplay.batchSize}
              onChangeBatchSize={produkDisplay.setBatchSize}
              totalItems={produkPagination.totalItems}
              startIndex={produkPagination.startIndex}
              endIndex={produkPagination.endIndex}
              itemLabel="produk"
            />
          )}

          {loading ? (
            <Card padding="none" className="overflow-hidden shadow-soft" role="status" aria-live="polite" aria-busy="true">
              <span className="sr-only">Memuat katalog...</span>
              <ProductTableHeader />
              <div className="divide-y divide-line-subtle">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_44px] items-center gap-2.5 md:gap-4 px-4 sm:px-5 py-3.5"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <Skeleton className="h-4 w-2/3 ui-skeleton-nested" />
                      <Skeleton className="h-3 w-1/3 !rounded-full" />
                    </div>
                    <div className="flex justify-end">
                      <Skeleton className="h-4 w-16 !rounded-full" />
                    </div>
                    <div className="hidden md:flex justify-end">
                      <Skeleton className="h-4 w-12 !rounded-full" />
                    </div>
                    <div className="hidden md:flex justify-end">
                      <Skeleton className="h-4 w-10 !rounded-full" />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <div className="md:hidden space-y-1">
                        <Skeleton className="h-3 w-14 !rounded-full" />
                        <Skeleton className="h-3 w-12 !rounded-full" />
                      </div>
                      <Skeleton className="w-9 h-9 !rounded-full shrink-0" />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              size="lg"
              className="glass shadow-soft"
              icon={<Tag className="w-10 h-10" />}
              title="Produk tidak ditemukan"
              description="Sesuaikan kata kunci pencarian atau buat produk baru untuk memulai katalog."
            />
          ) : (
            <Card padding="none" className="overflow-visible shadow-soft" role="table" aria-label="Daftar produk katalog">
              <ProductTableHeader />
              <div role="rowgroup">
                {produkPagination.pagedItems.map((prod, idx) => {
                  const isExpanded = !!expandedProductIds[prod.id];
                  const isLast = idx === produkPagination.pagedItems.length - 1;
                  return (
                    <ProductTableRow
                      key={prod.id}
                      produk={prod}
                      isExpanded={isExpanded}
                      isLast={isLast}
                      isMenuOpen={openProductMenuId === prod.id}
                      canEdit={canManageCatalog}
                      canMove={canManageCatalog}
                      canDelete={canManageCatalog}
                      onToggleExpand={() => toggleProductDropdown(prod.id)}
                      onOpenDetailTab={(tab) => openProductDetailScreen(prod, tab)}
                      onToggleMenu={() =>
                        setOpenProductMenuId((prev) => (prev === prod.id ? null : prod.id))
                      }
                      onCloseMenu={() => setOpenProductMenuId((prev) => (prev === prod.id ? null : prev))}
                      onEdit={() => openEditProductAndIdRule(prod)}
                      onMove={() => openMoveSingleProduct(prod)}
                      onDelete={() => handleRequestDeleteProduct(prod)}
                      expandedContent={renderThreeCardDropdown(prod)}
                    />
                  );
                })}
              </div>
            </Card>
          )}

          {!loading && filteredProducts.length > 0 && (
            <CatalogPaginationFooter
              currentPage={produkPagination.currentPage}
              totalPages={produkPagination.totalPages}
              totalItems={produkPagination.totalItems}
              startIndex={produkPagination.startIndex}
              endIndex={produkPagination.endIndex}
              onPageChange={produkDisplay.setPage}
              itemLabel="produk"
            />
          )}
        </div>
      ) : null}

      {/* ========================================================================= */}
      {/* SUBTAB 2: JELAJAH KATEGORI                                                */}
      {/* ========================================================================= */}
      {activeSubTab === 'kategori' && (
        <CatalogBrowseCategoriesTab
          categories={jenisList}
          products={products}
          canManageCatalog={canManageCatalog}
          onOpenProductDetail={(prod, initialTab = 'all') => openProductDetailScreen(prod, initialTab)}
          onOpenStockOut={(prod) => {
            if (onOpenStockOutItem) {
              onOpenStockOutItem({ produk_id: prod.id });
            } else {
              setIsStockInputOpen(true);
            }
          }}
          onDeleteCategory={handleRequestDeleteCategory}
          onMoveProduct={openMoveSingleProduct}
          onOpenManageCategoryMembers={(cat) => {
            setFocusManageCategoryId(cat.id);
            setActiveSubTab('kelola');
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 3: DAFTAR STORAGE BOX                                              */}
      {/* ========================================================================= */}
      {activeSubTab === 'boxes' && (
        <CatalogBoxesTab
          boxesList={boxesList}
          loading={loading}
          canManageCatalog={canManageCatalog}
          onOpenCreateBox={() => setIsBoxManagerOpen(true)}
          onSelectBox={(boxId) => setSelectedBoxForContent(boxId)}
          onDeleteBox={handleRequestDeleteBox}
        />
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 4: KELOLA & PENGATURAN (DENGAN SUB-TAB SN PATTERNS)                */}
      {/* ========================================================================= */}
      {activeSubTab === 'kelola' && (canManageCatalog || canManageSnPatterns) && (
        <div className="space-y-4">
          {canManageCatalog && canManageSnPatterns && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SlidingTabsTrack
                role="tablist"
                ariaLabel="Panel Manage & Settings"
                className="inline-flex items-center gap-1 p-1 rounded-full bg-card border border-line-subtle ui-shadow-1"
              >
                <SlidingTab
                  active={manageSubTab === 'catalog'}
                  ariaPressed={manageSubTab === 'catalog'}
                  onClick={() => setManageSubTab('catalog')}
                  highlightClassName="bg-cta ui-shadow-1"
                  activeClassName="text-on-cta font-semibold"
                  inactiveClassName="text-fg-sub hover:text-fg"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs whitespace-nowrap"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Kelola Katalog</span>
                </SlidingTab>
                <SlidingTab
                  active={manageSubTab === 'sn-patterns'}
                  ariaPressed={manageSubTab === 'sn-patterns'}
                  onClick={() => setManageSubTab('sn-patterns')}
                  highlightClassName="bg-cta ui-shadow-1"
                  activeClassName="text-on-cta font-semibold"
                  inactiveClassName="text-fg-sub hover:text-fg"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>SN Patterns</span>
                </SlidingTab>
              </SlidingTabsTrack>
            </div>
          )}

          {(!canManageCatalog || manageSubTab === 'sn-patterns') && canManageSnPatterns ? (
            <SNPatternSettingsModal
              embedded
              isOpen
              onClose={() => {
                if (canManageCatalog) setManageSubTab('catalog');
              }}
              onPatternsUpdated={() => {
                void loadSnPatterns();
              }}
            />
          ) : (
            canManageCatalog && (
              <CatalogManageTab
                categories={jenisList}
                products={products}
                boxesList={boxesList}
                canManageCatalog={canManageCatalog}
                canImportCatalog={canImportCatalog}
                initialFocusCategoryId={focusManageCategoryId}
                selectedProductIds={selectedProductIds}
                onToggleProductSelect={(prodId) => {
                  setSelectedProductIds((prev) =>
                    prev.includes(prodId) ? prev.filter((id) => id !== prodId) : [...prev, prodId]
                  );
                }}
                onToggleSelectAllProducts={(filteredIds) => {
                  const allSelected =
                    filteredIds.length > 0 && filteredIds.every((id) => selectedProductIds.includes(id));
                  if (allSelected) {
                    setSelectedProductIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
                  } else {
                    setSelectedProductIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
                  }
                }}
                onMoveProductsBulk={handleMoveProductsBulk}
                onDeleteProductsBulk={handleRequestDeleteProductsBulk}
                onMoveSingleProduct={openMoveSingleProduct}
                onEditProductAndIdRule={openEditProductAndIdRule}
                onDeleteSingleProduct={handleRequestDeleteProduct}
                onOpenAddCategory={() => setIsAddJenisOpen(true)}
                onEditCategory={openEditCategory}
                onDeleteCategory={handleRequestDeleteCategory}
                selectedCategoryIds={selectedCategoryIds}
                onToggleCategorySelect={(catId) => {
                  setSelectedCategoryIds((prev) =>
                    prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
                  );
                }}
                onToggleSelectAllCategories={() => {
                  if (selectedCategoryIds.length === jenisList.length) {
                    setSelectedCategoryIds([]);
                  } else {
                    setSelectedCategoryIds(jenisList.map((c) => c.id));
                  }
                }}
                onDeleteCategoriesBulk={handleRequestDeleteCategoriesBulk}
                onOpenCreateBox={() => setIsBoxManagerOpen(true)}
                onOpenBoxContents={(boxId) => setSelectedBoxForContent(boxId)}
                onDeleteBox={handleRequestDeleteBox}
                selectedBoxIds={selectedBoxIds}
                onToggleBoxSelect={(boxId) => {
                  setSelectedBoxIds((prev) =>
                    prev.includes(boxId) ? prev.filter((id) => id !== boxId) : [...prev, boxId]
                  );
                }}
                onToggleSelectAllBoxes={() => {
                  if (selectedBoxIds.length === boxesList.length) {
                    setSelectedBoxIds([]);
                  } else {
                    setSelectedBoxIds(boxesList.map((b: any) => b.id));
                  }
                }}
                onDeleteBoxesBulk={handleRequestDeleteBoxesBulk}
                onOpenImportModal={() => setIsImportModalOpen(true)}
                onOpenTrash={() => setIsTrashOpen(true)}
                trashCount={trashItems?.length || 0}
              />
            )
          )}
        </div>
      )}
      </TabSlideView>


      <AddProductModal
        isOpen={isAddProductOpen}
        onClose={() => setIsAddProductOpen(false)}
        canManageSnPatterns={canManageSnPatterns}
        jenisList={jenisList}
        boxesList={boxesList}
        activeSnPatterns={activeSnPatterns}
        snPatternsLoading={snPatternsLoading}
        snPatternsError={snPatternsError}
        loadSnPatterns={loadSnPatterns}
        findActivePatternByRegex={findActivePatternByRegex}
        onOpenSnPatternsTab={() => {
          setActiveSubTab('kelola');
          setManageSubTab('sn-patterns');
        }}
        newProdJenisId={newProdJenisId}
        handleJenisSelectionInCreate={handleJenisSelectionInCreate}
        newProdNama={newProdNama}
        setNewProdNama={setNewProdNama}
        newProdKategori={newProdKategori}
        setNewProdKategori={setNewProdKategori}
        newProdKategoriBarang={newProdKategoriBarang}
        setNewProdKategoriBarang={setNewProdKategoriBarang}
        newProdTipeStok={newProdTipeStok}
        setNewProdTipeStok={setNewProdTipeStok}
        newProdSumberId={newProdSumberId}
        setNewProdSumberId={setNewProdSumberId}
        newProdModeStok={newProdModeStok}
        setNewProdModeStok={setNewProdModeStok}
        newProdRollLen={newProdRollLen}
        setNewProdRollLen={setNewProdRollLen}
        newProdPrefixId={newProdPrefixId}
        setNewProdPrefixId={setNewProdPrefixId}
        newProdPolaId={newProdPolaId}
        setNewProdPolaId={setNewProdPolaId}
        newProdPolaIdError={newProdPolaIdError}
        setNewProdPolaIdError={setNewProdPolaIdError}
        newProdTestSn={newProdTestSn}
        setNewProdTestSn={setNewProdTestSn}
        newProdCatatan={newProdCatatan}
        setNewProdCatatan={setNewProdCatatan}
        newProdStokAwal={newProdStokAwal}
        setNewProdStokAwal={setNewProdStokAwal}
        newProdBoxId={newProdBoxId}
        setNewProdBoxId={setNewProdBoxId}
        tipeStokSuggestions={tipeStokSuggestions}
        newProdPolaRef={newProdPolaRef}
        newProdScanPatternRef={newProdScanPatternRef}
        handleCreateProduct={handleCreateProduct}
      />

      <EditProductModal
        editingProductTarget={editingProductTarget}
        onClose={() => setEditingProductTarget(null)}
        canManageSnPatterns={canManageSnPatterns}
        activeSnPatterns={activeSnPatterns}
        snPatternsLoading={snPatternsLoading}
        snPatternsError={snPatternsError}
        loadSnPatterns={loadSnPatterns}
        findActivePatternByRegex={findActivePatternByRegex}
        onOpenSnPatternsTab={() => {
          setActiveSubTab('kelola');
          setManageSubTab('sn-patterns');
        }}
        editProdNama={editProdNama}
        setEditProdNama={setEditProdNama}
        editProdKategori={editProdKategori}
        setEditProdKategori={setEditProdKategori}
        editProdKategoriBarang={editProdKategoriBarang}
        setEditProdKategoriBarang={setEditProdKategoriBarang}
        editProdTipeStok={editProdTipeStok}
        setEditProdTipeStok={setEditProdTipeStok}
        editProdCatatan={editProdCatatan}
        setEditProdCatatan={setEditProdCatatan}
        editProdSumberId={editProdSumberId}
        setEditProdSumberId={setEditProdSumberId}
        editProdModeStok={editProdModeStok}
        setEditProdModeStok={setEditProdModeStok}
        editProdRollLen={editProdRollLen}
        setEditProdRollLen={setEditProdRollLen}
        editProdPrefixId={editProdPrefixId}
        setEditProdPrefixId={setEditProdPrefixId}
        editProdPolaId={editProdPolaId}
        setEditProdPolaId={setEditProdPolaId}
        editProdPolaIdError={editProdPolaIdError}
        setEditProdPolaIdError={setEditProdPolaIdError}
        editProdTestSn={editProdTestSn}
        setEditProdTestSn={setEditProdTestSn}
        editProdAlasan={editProdAlasan}
        setEditProdAlasan={setEditProdAlasan}
        editProdConfirmTyped={editProdConfirmTyped}
        setEditProdConfirmTyped={setEditProdConfirmTyped}
        editProdReauthPassword={editProdReauthPassword}
        setEditProdReauthPassword={setEditProdReauthPassword}
        editProdNeedsReauth={editProdNeedsReauth}
        savingProductEdit={savingProductEdit}
        editProdPolaRef={editProdPolaRef}
        editProdScanPatternRef={editProdScanPatternRef}
        editProdConfirmRef={editProdConfirmRef}
        editProdReauthRef={editProdReauthRef}
        handleSaveProductAndIdRule={handleSaveProductAndIdRule}
      />

      <AddCategoryModal
        isOpen={isAddJenisOpen}
        onClose={() => setIsAddJenisOpen(false)}
        newJenisNama={newJenisNama}
        setNewJenisNama={setNewJenisNama}
        newJenisSumberId={newJenisSumberId}
        setNewJenisSumberId={setNewJenisSumberId}
        newJenisPrefix={newJenisPrefix}
        setNewJenisPrefix={setNewJenisPrefix}
        handleCreateJenis={handleCreateJenis}
      />

      {/* Stock & Box Modals */}
      {isStockInputOpen && (
        <Suspense fallback={<ModalSkeleton />}>
          <StockInputModal
            isOpen={isStockInputOpen}
            onClose={() => setIsStockInputOpen(false)}
            onSuccess={() => {
              loadData();
              refreshData();
            }}
          />
        </Suspense>
      )}

      <BoxManagerModal
        isOpen={isBoxManagerOpen}
        onClose={() => setIsBoxManagerOpen(false)}
        onSelectBox={(b) => setSelectedBoxForContent(b.id)}
      />

      <BoxContentModal
        isOpen={!!selectedBoxForContent}
        boxIdOrKode={selectedBoxForContent}
        onClose={() => setSelectedBoxForContent(null)}
        onRefreshParent={() => {
          loadData();
          refreshData();
        }}
      />

      <TrashModal isOpen={isTrashOpen} onClose={() => setIsTrashOpen(false)} />


      <EditCategoryModal
        editingJenis={editingJenis}
        onClose={() => setEditingJenis(null)}
        editJenisNama={editJenisNama}
        setEditJenisNama={setEditJenisNama}
        editJenisSumberId={editJenisSumberId}
        setEditJenisSumberId={setEditJenisSumberId}
        editJenisPrefix={editJenisPrefix}
        setEditJenisPrefix={setEditJenisPrefix}
        savingJenis={savingJenis}
        handleUpdateJenis={handleUpdateJenis}
      />

      <MoveProductModal
        movingProductTarget={movingProductTarget}
        onClose={() => setMovingProductTarget(null)}
        jenisList={jenisList}
        moveProdTargetJenisId={moveProdTargetJenisId}
        setMoveProdTargetJenisId={setMoveProdTargetJenisId}
        movingProdSubmitting={movingProdSubmitting}
        handleExecuteMoveSingleProduct={handleExecuteMoveSingleProduct}
      />

      <CategoryDeleteChoiceModal
        categoryDeleteChoice={categoryDeleteChoice}
        onClose={() => setCategoryDeleteChoice(null)}
        jenisList={jenisList}
        catDeleteMode={catDeleteMode}
        setCatDeleteMode={setCatDeleteMode}
        catDeleteMoveTargetId={catDeleteMoveTargetId}
        setCatDeleteMoveTargetId={setCatDeleteMoveTargetId}
        handleConfirmCategoryDeleteChoice={handleConfirmCategoryDeleteChoice}
      />

      <ConfirmDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />

      <CatalogImportModal
        isOpen={isImportModalOpen}
        initialMode={importModalMode}
        onClose={() => setIsImportModalOpen(false)}
        onImported={async () => {
          await Promise.all([loadData(), refreshData()]);
        }}
      />

      <CableRollsModal
        isOpen={Boolean(selectedCableProduk)}
        produk={selectedCableProduk}
        canManage={canManageCatalog || canManageStock}
        onClose={() => setSelectedCableProduk(null)}
        onSuccess={async () => {
          await Promise.all([loadData(), refreshData()]);
        }}
      />
    </div>
  );
};

