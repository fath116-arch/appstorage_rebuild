/**
 * Catalog V2 Manager (Kategori, Produk, Box, dan Rincian Kondisi)
 * FieldOps IT v1.4.0 — Produk-Only Model (Zero-Pill & Single-Elevation)
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { TabSlideView } from '../common/TabSlideView';
import {
  Plus,
  Tag,
  Sliders,
  ChevronDown,
  ChevronUp,
  Lock,
  Unlock,
  X,
  RefreshCw,
  Box as BoxIcon,
  Camera,
  ArrowRightLeft,
  Folder,
  Trash2,
  Pencil,
  FileSpreadsheet,
  AlertTriangle,
  Ruler,
  Package,
  CheckCircle2
} from 'lucide-react';
import { catalogApi, Jenis, Produk } from '../../services/catalogApi';
import { ConditionGroupTab, stockApi } from '../../services/stockApi';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Skeleton } from '../common/Skeleton';
import {
  HeroTab,
  HeroTabsTrack,
  PageHeroCard
} from '../common/CardKit';
import { useStaggerIn } from '../../hooks/useStaggerIn';
import { useInventory } from '../../context/InventoryContext';
import { isFeatureEnabled } from '../../utils/permissions';
import { getErrorMessage } from '../../utils/errorUtils';
import { shakeFormInvalidFields, triggerFieldShake } from '../../utils/formValidation';
import { StockInputModal } from '../stock/StockInputModal';
import { BoxManagerModal } from '../stock/BoxManagerModal';
import { BoxContentModal } from '../stock/BoxContentModal';
import { CableRollsModal } from './CableRollsModal';
import { CatalogSummaryCards } from './CatalogSummaryCards';
import { CatalogBrowseCategoriesTab } from './CatalogBrowseCategoriesTab';
import { CatalogBoxesTab } from './CatalogBoxesTab';
import { CatalogManageTab } from './CatalogManageTab';
import { CatalogImportModal } from './CatalogImportModal';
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

interface CatalogV2ManagerProps {
  onOpenRestore?: () => void;
  onOpenStockInItem?: (item: any) => void;
  onOpenStockOutItem?: (item: any) => void;
}

export const CatalogV2Manager: React.FC<CatalogV2ManagerProps> = ({
  onOpenRestore,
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
  } = useInventory();

  const canManageCatalog = isFeatureEnabled(user, 'catalog_manage');
  const canImportCatalog = isFeatureEnabled(user, 'catalog_import');
  const canManageStock = isFeatureEnabled(user, 'stock_in_out');

  const [activeSubTab, setActiveSubTab] = useState<'produk' | 'kategori' | 'boxes' | 'kelola'>(
    canManageCatalog ? 'produk' : 'kategori'
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'aman' | 'menipis' | 'habis'>('ALL');
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [jenisList, setJenisList] = useState<Jenis[]>([]);
  const [products, setProducts] = useState<Produk[]>([]);
  const [boxesList, setBoxesList] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filter Produk
  const [selectedJenisId, setSelectedJenisId] = useState<string>('ALL');
  const [selectedKategori, setSelectedKategori] = useState<string>('ALL');
  const [selectedKategoriBarang, setSelectedKategoriBarang] = useState<string>('ALL');
  const [expandedProductIds, setExpandedProductIds] = useState<{ [id: number]: boolean }>({});

  // Full-Page 3-Tab Product Detail Screen State
  const [selectedProductDetail, setSelectedProductDetail] = useState<{
    produk: Produk;
    initialTab: ConditionGroupTab;
  } | null>(null);

  // Multi-select state for Kelola & Pengaturan
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [selectedBoxIds, setSelectedBoxIds] = useState<string[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);

  // Modals
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [isAddJenisOpen, setIsAddJenisOpen] = useState(false);
  const [isSNPatternsOpen, setIsSNPatternsOpen] = useState(false);
  const [focusManageCategoryId, setFocusManageCategoryId] = useState<number | null>(null);

  // Edit Produk & Aturan ID Modal
  const [editingProductTarget, setEditingProductTarget] = useState<Produk | null>(null);
  const [editProdNama, setEditProdNama] = useState('');
  const [editProdKategori, setEditProdKategori] = useState<'fast_moving' | 'recycle'>('fast_moving');
  const [editProdKategoriBarang, setEditProdKategoriBarang] = useState<'Alat' | 'Barang Habis Pakai'>('Barang Habis Pakai');
  const [editProdTipeStok, setEditProdTipeStok] = useState('unit');
  const [editProdCatatan, setEditProdCatatan] = useState('');
  const [editProdSumberId, setEditProdSumberId] = useState<'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id'>('manual');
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
  const [newProdSumberId, setNewProdSumberId] = useState<'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id'>('manual');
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
  const [newJenisSumberId, setNewJenisSumberId] = useState<'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id'>('manual');
  const [newJenisPrefix, setNewJenisPrefix] = useState('');

  // Tier-3 Delete Modal Target
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(null);

  // Form Edit Kategori (Jenis)
  const [editingJenis, setEditingJenis] = useState<Jenis | null>(null);
  const [editJenisNama, setEditJenisNama] = useState('');
  const [editJenisSumberId, setEditJenisSumberId] = useState<'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id'>('manual');
  const [editJenisPrefix, setEditJenisPrefix] = useState('');
  const [savingJenis, setSavingJenis] = useState(false);

  // Load Data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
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
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle jump target from Dashboard / Navbar search
  useEffect(() => {
    if (!catalogJumpTarget) return;
    setActiveSubTab(catalogJumpTarget.subTab);
    if (catalogJumpTarget.boxId) {
      setSelectedBoxForContent(catalogJumpTarget.boxId);
    }
    if (catalogJumpTarget.produkId && products.length > 0) {
      const targetProd = products.find((p) => p.id === catalogJumpTarget.produkId);
      if (targetProd) {
        if (catalogJumpTarget.conditionTab) {
          setSelectedProductDetail({
            produk: targetProd,
            initialTab: catalogJumpTarget.conditionTab
          });
        } else {
          setSelectedProductDetail(null);
          setExpandedProductIds((prev) => ({ ...prev, [targetProd.id]: true }));
        }
      }
    } else if (catalogJumpTarget.subTab !== 'produk') {
      setSelectedProductDetail(null);
    }
    setCatalogJumpTarget(null);
  }, [catalogJumpTarget, products, setCatalogJumpTarget]);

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

  const produkDisplay = useCatalogDisplayState('catalog_produk', 'card', 25);

  useEffect(() => {
    produkDisplay.resetPage();
  }, [statusFilter, selectedJenisId, selectedKategori, selectedKategoriBarang, searchQuery, produkDisplay.resetPage]);

  const produkPagination = useMemo(
    () => paginateBatch(filteredProducts, produkDisplay.page, produkDisplay.batchSize),
    [filteredProducts, produkDisplay.page, produkDisplay.batchSize]
  );

  const toggleProductDropdown = (productId: number) => {
    setExpandedProductIds((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const openProductDetailScreen = (produk: Produk, initialTab: ConditionGroupTab = 'all') => {
    setActiveSubTab('produk');
    setSelectedProductDetail({ produk, initialTab });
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
    const inheritedSumber = defaultJenis.sumber_id_bawaan || 'manual';
    setNewProdSumberId(inheritedSumber);
    setNewProdModeStok(inheritedSumber === 'tanpa_id' ? 'jumlah' : 'per_id');
    setNewProdRollLen('1000');
    setNewProdPrefixId(defaultJenis.prefix_id_bawaan || '');
    setNewProdPolaId('');
    setNewProdPolaIdError(null);
    setNewProdTestSn('');
    setNewProdCatatan('');
    setNewProdStokAwal('0');
    setNewProdBoxId(boxesList[0]?.id || '');
    setIsAddProductOpen(true);
  };

  const handleJenisSelectionInCreate = (jenisIdVal: number) => {
    setNewProdJenisId(jenisIdVal);
    const j = jenisList.find((item) => item.id === jenisIdVal);
    if (j) {
      const inheritedSumber = j.sumber_id_bawaan || 'manual';
      if (newProdModeStok !== 'roll_meter') {
        setNewProdSumberId(inheritedSumber);
        setNewProdModeStok(inheritedSumber === 'tanpa_id' ? 'jumlah' : 'per_id');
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
    setEditProdSumberId(prod.sumber_id || 'manual');
    setEditProdModeStok(prod.mode_stok || (prod.sumber_id === 'tanpa_id' ? 'jumlah' : 'per_id'));
    setEditProdRollLen(String(prod.roll_length_default || 1000));
    setEditProdPrefixId(prod.prefix_id || '');
    setEditProdPolaId(prod.pola_id || '');
    setEditProdPolaIdError(null);
    setEditProdTestSn('');
    setEditProdAlasan('');
    setEditProdConfirmTyped('');
    setEditProdReauthPassword('');
    setEditProdNeedsReauth(false);
  };

  const newProdPolaRef = useRef<HTMLInputElement>(null);
  const editProdPolaRef = useRef<HTMLInputElement>(null);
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

    const trimmedPola = newProdPolaId.trim();
    if (newProdSumberId !== 'tanpa_id' && trimmedPola) {
      try {
        new RegExp(trimmedPola);
      } catch {
        setNewProdPolaIdError('Format pola validasi ID tidak valid. Periksa kembali penulisan pola Anda.');
        triggerFieldShake(newProdPolaRef.current, { focus: true, markInvalid: true });
        return;
      }
    }
    setNewProdPolaIdError(null);

    const isCableMode = newProdModeStok === 'roll_meter';
    const parsedRollLen = Number(newProdRollLen);
    if (isCableMode && (!Number.isFinite(parsedRollLen) || parsedRollLen <= 0)) {
      showToast('Isi panjang standar per roll dengan angka lebih dari 0 meter.', 'warning');
      shakeFormInvalidFields(form);
      return;
    }

    const effectiveSumber =
      isCableMode && newProdSumberId === 'tanpa_id' ? 'otomatis' : newProdSumberId;
    const effectiveMode: 'per_id' | 'jumlah' | 'roll_meter' = isCableMode
      ? 'roll_meter'
      : effectiveSumber === 'tanpa_id'
      ? 'jumlah'
      : 'per_id';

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
        pola_id: effectiveSumber !== 'tanpa_id' ? trimmedPola || undefined : undefined,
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

    const trimmedPola = editProdPolaId.trim();
    if (editProdSumberId !== 'tanpa_id' && trimmedPola) {
      try {
        new RegExp(trimmedPola);
      } catch {
        setEditProdPolaIdError('Format pola validasi ID tidak valid. Periksa kembali penulisan pola Anda.');
        triggerFieldShake(editProdPolaRef.current, { focus: true, markInvalid: true });
        return;
      }
    }
    setEditProdPolaIdError(null);

    const isCableMode = editProdModeStok === 'roll_meter';
    const parsedRollLen = Number(editProdRollLen);
    if (isCableMode && (!Number.isFinite(parsedRollLen) || parsedRollLen <= 0)) {
      showToast('Isi panjang standar per roll dengan angka lebih dari 0 meter.', 'warning');
      shakeFormInvalidFields(form);
      return;
    }

    const effectiveSumber =
      isCableMode && editProdSumberId === 'tanpa_id' ? 'otomatis' : editProdSumberId;
    const effectiveMode: 'per_id' | 'jumlah' | 'roll_meter' = isCableMode
      ? 'roll_meter'
      : effectiveSumber === 'tanpa_id'
      ? 'jumlah'
      : 'per_id';

    const ruleChanged =
      effectiveSumber !== editingProductTarget.sumber_id ||
      effectiveMode !== editingProductTarget.mode_stok ||
      (editProdPrefixId.trim() || '') !== (editingProductTarget.prefix_id || '') ||
      trimmedPola !== (editingProductTarget.pola_id || '') ||
      (isCableMode && parsedRollLen !== Number(editingProductTarget.roll_length_default || 0));

    const isLocked = Boolean(editingProductTarget.id_dikunci);

    setSavingProductEdit(true);
    try {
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

        await catalogApi.updateProdukIdRule(editingProductTarget.id, {
          nama: cleanNama,
          sumber_id: effectiveSumber,
          mode_stok: effectiveMode,
          roll_length_default: isCableMode ? parsedRollLen : undefined,
          prefix_id: effectiveSumber === 'otomatis' ? editProdPrefixId.trim() || undefined : undefined,
          pola_id: effectiveSumber !== 'tanpa_id' ? trimmedPola || undefined : undefined,
          alasan: editProdAlasan.trim(),
          confirmation_token: tokenRes.token
        });

        await catalogApi.updateProduk(editingProductTarget.id, {
          nama: cleanNama,
          kategori: editProdKategori,
          kategori_barang: editProdKategoriBarang,
          tipe_stok: editProdTipeStok.trim().toLowerCase() || 'unit',
          catatan: editProdCatatan.trim() || undefined
        });
      } else {
        await catalogApi.updateProduk(editingProductTarget.id, {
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
                pola_id: effectiveSumber !== 'tanpa_id' ? trimmedPola || undefined : undefined
              })
        });
      }

      showToast(`Produk "${cleanNama}" berhasil diperbarui.`, 'success');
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
    setEditJenisSumberId(cat.sumber_id_bawaan || 'manual');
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
          if (selectedProductDetail?.produk.id === prod.id) {
            setSelectedProductDetail(null);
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
          <div className="font-bold text-emerald-700 dark:text-emerald-400">
            {activeRolls} Roll
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {prod.cable_summary.total_meter.toLocaleString('id-ID')} m · {prod.roll_length_default || 1000}m/roll
          </div>
        </div>
      );
    }
    const avail = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
    return (
      <div className="font-mono tabular-nums">
        <span className="font-bold text-emerald-700 dark:text-emerald-400">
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
    const rusakVal = Number(prod.stok_rusak ?? 0);

    return (
      <div className="bg-slate-50/80 dark:bg-[#252e3c] p-4 border-t border-slate-100 dark:border-slate-600/40 space-y-3">
        {/* 3 Clickable Condition Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Card 1: Jumlah Total */}
          <button
            type="button"
            onClick={() => openProductDetailScreen(prod, 'all')}
            className="text-left p-3.5 rounded-[1rem] bg-white dark:bg-[#28303f] border border-slate-200 dark:border-slate-600/50 hover:border-slate-400 dark:hover:border-slate-500 ui-shadow-1 ui-card-interactive flex flex-col justify-between gap-2 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Jumlah Total
              </span>
              <Package className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {totalVal} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{unitLabel}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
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
            className="text-left p-3.5 rounded-[1rem] bg-white dark:bg-[#28303f] border border-slate-200 dark:border-slate-600/50 hover:border-emerald-500 dark:hover:border-emerald-400 ui-shadow-1 ui-card-interactive flex flex-col justify-between gap-2 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Baru / Normal
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {normalVal} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{unitLabel}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Kondisi Baru &amp; Baik saja · Klik untuk rincian
              </div>
            </div>
          </button>

          {/* Card 3: Rusak */}
          <button
            type="button"
            onClick={() => openProductDetailScreen(prod, 'rusak')}
            className="text-left p-3.5 rounded-[1rem] bg-white dark:bg-[#28303f] border border-slate-200 dark:border-slate-600/50 hover:border-rose-500 dark:hover:border-rose-400 ui-shadow-1 ui-card-interactive flex flex-col justify-between gap-2 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                Rusak
              </span>
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400">
                {rusakVal} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{unitLabel}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Unit / item berkondisi Rusak · Klik untuk rincian
              </div>
            </div>
          </button>
        </div>

        {/* Compact Config, Box Spread & Action Strip (Zero Pills) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-600/50 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono">
            <span className="inline-flex items-center gap-1">
              {prod.id_dikunci ? (
                <Lock className="w-3 h-3 text-amber-500 dark:text-amber-400" />
              ) : (
                <Unlock className="w-3 h-3 text-slate-500 dark:text-slate-400" />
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
                <span>Pola ID: <code className="text-emerald-700 dark:text-emerald-400">{prod.pola_id}</code></span>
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
              <button
                type="button"
                onClick={() => setSelectedCableProduk(prod)}
                className="px-2.5 py-1 text-[11px] font-semibold text-cyan-800 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-700/50 rounded-full inline-flex items-center gap-1 hover:bg-cyan-100 dark:hover:bg-cyan-900/50 transition-colors"
              >
                <Ruler className="w-3 h-3" />
                <span>Kelola Roll Kabel</span>
              </button>
            )}
            {canManageCatalog && (
              <button
                type="button"
                onClick={() => openEditProductAndIdRule(prod)}
                className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#3a465c] border border-slate-200 dark:border-slate-600/60 rounded-full inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-[#44526b] transition-colors"
              >
                <Pencil className="w-3 h-3" />
                <span>Ubah Produk &amp; ID</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Resolve fresh product instance if open in Detail Screen
  const activeDetailProduk = useMemo(() => {
    if (!selectedProductDetail) return null;
    return (
      products.find((p) => p.id === selectedProductDetail.produk.id) ||
      selectedProductDetail.produk
    );
  }, [selectedProductDetail, products]);

  // Animasi masuk halaman Produk: kartu ringkasan saat tab dibuka, baris/kartu produk setiap halaman atau filter berganti.
  const produkRef = useRef<HTMLDivElement>(null);
  const pagedProductKey = produkPagination.pagedItems.map((p) => p.id).join(',');
  useStaggerIn(produkRef, '[data-anim-card]', [activeSubTab, loading], { y: 18, duration: 0.5 });
  useStaggerIn(produkRef, '[data-anim-item]', [activeSubTab, loading, produkDisplay.displayMode, pagedProductKey]);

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
        subtitle="Klik produk untuk melihat stok Total, Baru/Normal, dan Rusak, lengkap dengan daftar barang fisik dan lokasi Storage Box."
        tabs={
          <HeroTabsTrack ariaLabel="Catalog sub-menu">
            <HeroTab
              active={activeSubTab === 'produk'}
              onClick={() => {
                setActiveSubTab('produk');
                setSelectedProductDetail(null);
              }}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Products</span>
            </HeroTab>

            <HeroTab
              active={activeSubTab === 'kategori'}
              onClick={() => {
                setActiveSubTab('kategori');
                setSelectedProductDetail(null);
              }}
            >
              <Folder className="w-3.5 h-3.5" />
              <span>Categories</span>
            </HeroTab>

            <HeroTab
              active={activeSubTab === 'boxes'}
              onClick={() => {
                setActiveSubTab('boxes');
                setSelectedProductDetail(null);
              }}
            >
              <BoxIcon className="w-3.5 h-3.5" />
              <span>Storage Boxes ({boxesList.length})</span>
            </HeroTab>

            {canManageCatalog && (
              <HeroTab
                active={activeSubTab === 'kelola'}
                onClick={() => {
                  setActiveSubTab('kelola');
                  setSelectedProductDetail(null);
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
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(true)}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-700/50 rounded-full transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Impor Excel</span>
                </button>
              )}

              {(canManageStock || canManageCatalog) && (
                <button
                  type="button"
                  onClick={() => setIsStockInputOpen(true)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 transition-all flex items-center gap-1.5 active:scale-95 whitespace-nowrap shrink-0"
                >
                  <Camera className="w-4 h-4" />
                  <span>Catat Barang Masuk</span>
                </button>
              )}
            </>
          ) : undefined
        }
      />

      <TabSlideView tabKey={activeSubTab} order={['produk', 'kategori', 'boxes', 'kelola']}>
      {/* ========================================================================= */}
      {/* SUBTAB 1: DAFTAR PRODUK ATAU FULL-PAGE 3-TAB DETAIL SCREEN               */}
      {/* ========================================================================= */}
      {activeSubTab === 'produk' && activeDetailProduk && selectedProductDetail ? (
        <ProductStockDetailScreen
          produk={activeDetailProduk}
          initialTab={selectedProductDetail.initialTab}
          boxesList={boxesList}
          allProducts={products}
          canManageCatalog={canManageCatalog}
          canManageStock={canManageStock}
          onBack={() => setSelectedProductDetail(null)}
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
            await Promise.all([loadData(), refreshData()]);
          }}
        />
      ) : activeSubTab === 'produk' ? (
        <div ref={produkRef} className="space-y-4">
          <CatalogSummaryCards
            products={products}
            selectedStatus={statusFilter}
            onSelectStatus={setStatusFilter}
          />

          <div className="glass p-4 sm:p-5 space-y-3">
            {searchQuery.trim() !== '' && (
              <div className="ui-inset flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs !bg-emerald-50/70 dark:!bg-emerald-950/40 !border-emerald-200 dark:!border-emerald-700/50 text-emerald-800 dark:text-emerald-300">
                <span>
                  Menampilkan produk cocok dengan: <strong className="font-semibold">&ldquo;{searchQuery}&rdquo;</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setGlobalSearchQuery('')}
                  className="px-2.5 py-1 font-semibold bg-white dark:bg-[#2a3445] border border-emerald-200 dark:border-emerald-700/60 rounded-full hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                >
                  Reset
                </button>
              </div>
            )}

            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={selectedJenisId}
                  onChange={(e) => setSelectedJenisId(e.target.value)}
                  className="px-4 py-2 text-xs bg-slate-50 dark:bg-[#252e3c] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Semua Kategori ({jenisList.length})</option>
                  {jenisList.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nama} ({j.total_produk || 0} produk)
                    </option>
                  ))}
                </select>

                <select
                  value={selectedKategori}
                  onChange={(e) => setSelectedKategori(e.target.value)}
                  className="px-4 py-2 text-xs bg-slate-50 dark:bg-[#252e3c] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Semua Perputaran</option>
                  <option value="fast_moving">Fast Moving</option>
                  <option value="recycle">Recycle</option>
                </select>

                <select
                  value={selectedKategoriBarang}
                  onChange={(e) => setSelectedKategoriBarang(e.target.value)}
                  className="px-4 py-2 text-xs bg-slate-50 dark:bg-[#252e3c] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-medium"
                >
                  <option value="ALL">Semua Jenis Barang</option>
                  <option value="Alat">Alat (Tools)</option>
                  <option value="Barang Habis Pakai">Barang Habis Pakai</option>
                </select>

                {canManageCatalog && (
                  <button
                    type="button"
                    onClick={openAddProductModal}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Buat Produk</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {!loading && (
            <CatalogDisplayToolbar
              displayMode={produkDisplay.displayMode}
              onChangeDisplayMode={produkDisplay.setDisplayMode}
              batchSize={produkDisplay.batchSize}
              onChangeBatchSize={produkDisplay.setBatchSize}
              totalItems={produkPagination.totalItems}
              startIndex={produkPagination.startIndex}
              endIndex={produkPagination.endIndex}
              itemLabel="produk"
            />
          )}

          {loading ? (
            <div className="space-y-3" role="status" aria-live="polite" aria-busy="true">
              <span className="sr-only">Memuat katalog...</span>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="glass p-4 flex items-center gap-3">
                  <Skeleton className="w-10 h-10 !rounded-full shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/3 ui-skeleton-nested" />
                    <Skeleton className="h-3 w-2/3 !rounded-full" />
                  </div>
                  <Skeleton className="h-8 w-24 !rounded-full hidden sm:block" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="glass p-12 text-center">
              <Tag className="w-10 h-10 text-slate-500 dark:text-slate-400 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Produk tidak ditemukan</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Sesuaikan kata kunci pencarian atau buat produk baru untuk memulai katalog.
              </p>
            </div>
          ) : produkDisplay.displayMode === 'table' ? (
            <div className="glass overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#252e3c] border-b border-slate-200 dark:border-slate-600/50 text-slate-600 dark:text-slate-300 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3.5">Produk</th>
                      <th className="py-2.5 px-3.5">Kategori</th>
                      <th className="py-2.5 px-3.5">Mode &amp; Aturan ID</th>
                      <th className="py-2.5 px-3.5 text-right">Stok Tersedia</th>
                      <th className="py-2.5 px-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40">
                    {produkPagination.pagedItems.map((prod) => {
                      const isExpanded = !!expandedProductIds[prod.id];
                      return (
                        <React.Fragment key={prod.id}>
                          <tr
                            data-anim-item
                            onClick={() => toggleProductDropdown(prod.id)}
                            className="hover:bg-slate-50/80 dark:hover:bg-[#28303f]/70 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3.5">
                              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <span>{prod.nama}</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                )}
                              </div>
                              {prod.catatan && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                                  {prod.catatan}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {prod.jenis_nama || '-'}
                            </td>
                            <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {prod.mode_stok === 'roll_meter'
                                ? `Roll (${prod.roll_length_default || 1000}m) · ${prod.sumber_id}`
                                : `${prod.mode_stok === 'jumlah' ? 'Bulk' : 'Ber-ID'} · ${prod.sumber_id}`}
                              {prod.prefix_id ? ` (${prod.prefix_id})` : ''}
                            </td>
                            <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                              {renderProductStockMain(prod)}
                            </td>
                            <td className="py-2.5 px-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleProductDropdown(prod.id)}
                                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full flex items-center gap-1 whitespace-nowrap transition-colors"
                                >
                                  <span>{isExpanded ? 'Tutup' : 'Ringkasan'}</span>
                                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                </button>
                                {canManageCatalog && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditProductAndIdRule(prod)}
                                      className="p-1.5 text-slate-600 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors"
                                      title={`Ubah Produk & ID ${prod.nama}`}
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openMoveSingleProduct(prod)}
                                      className="p-1.5 text-slate-600 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors"
                                      title={`Pindah produk ${prod.nama}`}
                                    >
                                      <ArrowRightLeft className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRequestDeleteProduct(prod)}
                                      className="p-1.5 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-full transition-colors"
                                      title={`Hapus Produk ${prod.nama}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr>
                              <td colSpan={5} className="p-0">
                                {renderThreeCardDropdown(prod)}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : produkDisplay.displayMode === 'list' ? (
            <div className="glass divide-y divide-slate-100 dark:divide-slate-600/40 overflow-hidden">
              {produkPagination.pagedItems.map((prod) => {
                const isExpanded = !!expandedProductIds[prod.id];
                return (
                  <div key={prod.id} data-anim-item>
                    <div
                      onClick={() => toggleProductDropdown(prod.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleProductDropdown(prod.id);
                        }
                      }}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-[#28303f]/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">{prod.nama}</span>
                          {renderProductStockMain(prod)}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="text-slate-700 dark:text-slate-300 font-medium">{prod.jenis_nama}</span>
                          <span aria-hidden="true">·</span>
                          <span>{prod.kategori === 'fast_moving' ? 'Fast Moving' : 'Recycle'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{prod.kategori_barang || 'Barang Habis Pakai'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{prod.sumber_id}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => toggleProductDropdown(prod.id)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full flex items-center gap-1 whitespace-nowrap transition-colors"
                        >
                          <span>{isExpanded ? 'Tutup' : '3 Kartu Stok'}</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        {canManageCatalog && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditProductAndIdRule(prod)}
                              className="p-1.5 text-slate-600 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors"
                              title={`Ubah Produk & ID ${prod.nama}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openMoveSingleProduct(prod)}
                              className="p-1.5 text-slate-600 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors"
                              title={`Pindah produk ${prod.nama}`}
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRequestDeleteProduct(prod)}
                              className="p-1.5 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-full transition-colors"
                              title={`Hapus Produk ${prod.nama}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isExpanded && renderThreeCardDropdown(prod)}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {produkPagination.pagedItems.map((prod) => {
                const isExpanded = !!expandedProductIds[prod.id];
                const isCable = prod.mode_stok === 'roll_meter';
                const unitLabel = isCable ? 'Roll' : prod.tipe_stok || 'Unit';
                return (
                  <div
                    key={prod.id}
                    data-anim-item
                    className="glass ui-card-interactive overflow-hidden"
                  >
                    <div
                      onClick={() => toggleProductDropdown(prod.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleProductDropdown(prod.id);
                        }
                      }}
                      className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-[#28303f]/60 transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 bg-slate-100 dark:bg-[#252e3c] rounded-[1rem] text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                          {isCable ? <Ruler className="w-5 h-5" /> : <Tag className="w-5 h-5" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 dark:text-white text-base">
                              {prod.nama}
                            </span>
                            <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              · {isCable && prod.cable_summary
                                ? `${prod.cable_summary.roll_utuh + prod.cable_summary.roll_terbuka} Roll (${prod.cable_summary.total_meter.toLocaleString('id-ID')} m)`
                                : `${prod.stok_tersedia ?? prod.total_stok ?? 0} ${unitLabel}`}
                            </span>
                            {Number(prod.stok_dipesan || 0) > 0 && (
                              <span className="text-xs font-mono tabular-nums text-amber-600 dark:text-amber-400">
                                · Dipesan {prod.stok_dipesan}
                              </span>
                            )}
                            {Number(prod.stok_rusak || 0) > 0 && (
                              <span className="text-xs font-mono tabular-nums text-rose-600 dark:text-rose-400">
                                · Rusak {prod.stok_rusak}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-500 dark:text-slate-400 mt-1">
                            <span className="font-medium text-slate-700 dark:text-slate-300">{prod.jenis_nama}</span>
                            <span aria-hidden="true">·</span>
                            <span>{prod.kategori === 'fast_moving' ? 'Fast Moving' : 'Recycle'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{prod.kategori_barang || 'Barang Habis Pakai'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{prod.sumber_id}</span>
                          </div>
                          {prod.catatan && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{prod.catatan}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end md:self-center flex-wrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => toggleProductDropdown(prod.id)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>{isExpanded ? 'Tutup Ringkasan' : 'Lihat 3 Kartu Stok'}</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>

                        {canManageCatalog && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditProductAndIdRule(prod)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Produk &amp; ID</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openMoveSingleProduct(prod)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#2d3748] hover:bg-slate-200 dark:hover:bg-[#3a465c] rounded-full transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span>Pindah</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRequestDeleteProduct(prod)}
                              className="p-1.5 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-full transition-colors shrink-0"
                              title={`Hapus Produk ${prod.nama}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isExpanded && renderThreeCardDropdown(prod)}
                  </div>
                );
              })}
            </div>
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
      {/* SUBTAB 4: KELOLA & PENGATURAN                                             */}
      {/* ========================================================================= */}
      {activeSubTab === 'kelola' && canManageCatalog && (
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
          onOpenSNPatterns={() => setIsSNPatternsOpen(true)}
          onOpenTrash={() => setIsTrashOpen(true)}
          onOpenRestore={onOpenRestore}
          trashCount={trashItems?.length || 0}
        />
      )}
      </TabSlideView>

      {/* ========================================================================= */}
      {/* MODAL: BUAT PRODUK BARU (DENGAN MODE STOK & ATURAN ID LANGSUNG)           */}
      {/* ========================================================================= */}
      {isAddProductOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
          <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-xl w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Buat Produk Baru
              </h3>
              <button type="button" onClick={() => setIsAddProductOpen(false)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pilih Kategori Katalog *
                </label>
                <select
                  required
                  value={newProdJenisId}
                  onChange={(e) => handleJenisSelectionInCreate(Number(e.target.value))}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                >
                  {jenisList.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Produk * (Contoh: Adaptor 12V 2A, ONT ZTE F609, Kabel UTP Cat6)
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: ONT ZTE F609 V3"
                  value={newProdNama}
                  onChange={(e) => setNewProdNama(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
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
                      name="newProdKategori"
                      checked={newProdKategori === 'fast_moving'}
                      onChange={() => setNewProdKategori('fast_moving')}
                    />
                    <span className="text-slate-800 dark:text-slate-200">Fast Moving (Pengadaan Baru)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="newProdKategori"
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
                    Jenis Barang *
                  </label>
                  <select
                    value={newProdKategoriBarang}
                    onChange={(e) => setNewProdKategoriBarang(e.target.value as any)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-semibold"
                  >
                    <option value="Barang Habis Pakai">Barang Habis Pakai</option>
                    <option value="Alat">Alat (Toolkit / Equipment)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Satuan Stok *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={newProdModeStok === 'roll_meter'}
                    value={newProdModeStok === 'roll_meter' ? 'roll' : newProdTipeStok}
                    onChange={(e) => setNewProdTipeStok(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono disabled:opacity-60"
                  />
                  {newProdModeStok !== 'roll_meter' && (
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      {tipeStokSuggestions.map((sug) => (
                        <button
                          type="button"
                          key={sug}
                          onClick={() => setNewProdTipeStok(sug)}
                          className={`text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                            newProdTipeStok.toLowerCase() === sug.toLowerCase()
                              ? 'bg-emerald-600 text-white font-bold'
                              : 'bg-slate-100 dark:bg-[#3a465c] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#44526b]'
                          }`}
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Mode Stok & Aturan ID */}
              <div className="p-3.5 ui-surface-modal-sub rounded-[0.5rem] border border-slate-200 space-y-3">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block mb-1.5">
                    Mode Pelacakan Stok:
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewProdModeStok(newProdSumberId === 'tanpa_id' ? 'jumlah' : 'per_id')}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        newProdModeStok !== 'roll_meter'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold'
                          : 'border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#3a465c]/60'
                      }`}
                    >
                      <span className="block text-[11px]">Standar (Unit / Qty / SN)</span>
                      <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        Per item ber-ID atau stok jumlah bulk
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewProdModeStok('roll_meter');
                        if (newProdSumberId === 'tanpa_id') setNewProdSumberId('otomatis');
                      }}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        newProdModeStok === 'roll_meter'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold'
                          : 'border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#3a465c]/60'
                      }`}
                    >
                      <span className="flex items-center gap-1 text-[11px]">
                        <Ruler className="w-3.5 h-3.5" />
                        <span>Roll (meter) — Kabel</span>
                      </span>
                      <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        Lacak per roll (UTUH/TERBUKA/HABIS) &amp; sisa meter
                      </span>
                    </button>
                  </div>
                </div>

                {newProdModeStok === 'roll_meter' && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Panjang per Roll Standar (meter) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={newProdRollLen}
                      onChange={(e) => setNewProdRollLen(e.target.value)}
                      className="w-full px-4 py-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono tabular-nums font-bold"
                    />
                  </div>
                )}

                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block mb-1.5">
                    Aturan Identitas Fisik Item (ID Rule):
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(['scan_sn', 'otomatis', 'manual', 'tanpa_id'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        disabled={newProdModeStok === 'roll_meter' && mode === 'tanpa_id'}
                        onClick={() => {
                          setNewProdSumberId(mode);
                          if (newProdModeStok !== 'roll_meter') {
                            setNewProdModeStok(mode === 'tanpa_id' ? 'jumlah' : 'per_id');
                          }
                          setNewProdPolaIdError(null);
                        }}
                        className={`p-2 rounded-lg border text-left flex flex-col justify-between disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${
                          newProdSumberId === mode
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold'
                            : 'border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#3a465c]/60'
                        }`}
                      >
                        <span className="uppercase text-[10px] tracking-wider font-mono">{mode}</span>
                        <span className="text-[9px] text-slate-500 dark:text-slate-400 mt-1">
                          {mode === 'scan_sn' && 'Barcode / SN Pabrik'}
                          {mode === 'otomatis' && 'Auto-generate QR'}
                          {mode === 'manual' && 'Ketik Bebas'}
                          {mode === 'tanpa_id' && 'Mode Jumlah'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {newProdSumberId === 'otomatis' && (
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Prefix ID Otomatis (Contoh: {newProdModeStok === 'roll_meter' ? 'CAT6, DC1K' : 'ADP12, CAB'})
                    </label>
                    <input
                      type="text"
                      placeholder={newProdModeStok === 'roll_meter' ? 'Contoh: CAT6' : 'Contoh: ADP12-'}
                      value={newProdPrefixId}
                      onChange={(e) => setNewProdPrefixId(e.target.value)}
                      className="w-full px-4 py-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono"
                    />
                  </div>
                )}

                {newProdSumberId !== 'tanpa_id' && (
                  <div className="space-y-1.5">
                    <label className="block font-medium text-slate-600 dark:text-slate-300">
                      Pola Validasi ID (Opsional)
                    </label>
                    <input
                      ref={newProdPolaRef}
                      type="text"
                      aria-invalid={Boolean(newProdPolaIdError)}
                      placeholder={newProdSumberId === 'scan_sn' ? 'Contoh: ^ZTEGD[0-9A-Fa-f]{7}$' : 'Contoh: ^SN[0-9]{8}$'}
                      value={newProdPolaId}
                      onChange={(e) => {
                        setNewProdPolaId(e.target.value);
                        if (newProdPolaIdError) setNewProdPolaIdError(null);
                      }}
                      className={`w-full px-4 py-2 bg-white dark:bg-[#2a3445] border rounded-full text-slate-900 dark:text-slate-100 font-mono ${
                        newProdPolaIdError ? 'border-rose-500' : 'border-slate-200 dark:border-slate-600/60'
                      }`}
                    />
                    {newProdPolaIdError && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">{newProdPolaIdError}</p>
                    )}
                    {newProdPolaId.trim() && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <input
                          type="text"
                          placeholder="Tempel contoh SN untuk menguji pola"
                          value={newProdTestSn}
                          onChange={(e) => setNewProdTestSn(e.target.value)}
                          className="flex-1 px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-[11px] font-mono text-slate-900 dark:text-slate-100"
                        />
                        {newProdTestSn.trim() && (() => {
                          try {
                            const ok = new RegExp(newProdPolaId.trim(), 'i').test(newProdTestSn.trim());
                            return (
                              <span className={`text-[11px] font-bold shrink-0 ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                {ok ? 'Cocok' : 'Tidak cocok'}
                              </span>
                            );
                          } catch {
                            return <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">Format pola tidak valid</span>;
                          }
                        })()}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Stok Awal Fisik (Opsional)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={newProdStokAwal}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setNewProdStokAwal(e.target.value.replace(/\D/g, ''))}
                      onBlur={() => { if (!newProdStokAwal) setNewProdStokAwal('0'); }}
                      className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono font-bold"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 text-xs">
                      {newProdModeStok === 'roll_meter' ? 'roll' : newProdTipeStok || 'unit'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Box Tujuan Stok Awal
                  </label>
                  <select
                    value={newProdBoxId}
                    onChange={(e) => setNewProdBoxId(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  >
                    <option value="">-- Otomatis / Gudang Utama --</option>
                    {boxesList.map((b: any) => (
                      <option key={b.id} value={b.id}>
                        {b.kode} {b.keterangan ? `(${b.keterangan})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan / Keterangan Tambahan
                </label>
                <textarea
                  rows={2}
                  placeholder="Keterangan data barang atau peruntukan..."
                  value={newProdCatatan}
                  onChange={(e) => setNewProdCatatan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-[0.5rem] text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-600/50">
                <button
                  type="button"
                  onClick={() => setIsAddProductOpen(false)}
                  className="px-4 py-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#3a465c] hover:bg-slate-200 dark:hover:bg-[#44526b] rounded-full transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 transition-colors"
                >
                  Simpan Produk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: UBAH PRODUK & KOREKSI ATURAN ID                                    */}
      {/* ========================================================================= */}
      {editingProductTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
          <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-lg w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Ubah Produk &amp; Aturan ID
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Produk saat ini: <strong>{editingProductTarget.nama}</strong>
                </span>
              </div>
              <button type="button" onClick={() => setEditingProductTarget(null)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProductAndIdRule} className="space-y-3.5 text-xs">
              {Boolean(editingProductTarget.id_dikunci) && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/50 rounded-[0.5rem] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Aturan ID produk ini sudah <strong>dikunci</strong> karena stok fisik pernah tercatat. Perubahan aturan ID memerlukan alasan dan ketik ulang nama produk.
                  </span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Produk *
                </label>
                <input
                  type="text"
                  required
                  value={editProdNama}
                  onChange={(e) => setEditProdNama(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Perputaran
                  </label>
                  <select
                    value={editProdKategori}
                    onChange={(e) => setEditProdKategori(e.target.value as any)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  >
                    <option value="fast_moving">Fast Moving</option>
                    <option value="recycle">Recycle</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Jenis Barang
                  </label>
                  <select
                    value={editProdKategoriBarang}
                    onChange={(e) => setEditProdKategoriBarang(e.target.value as any)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                  >
                    <option value="Barang Habis Pakai">Habis Pakai</option>
                    <option value="Alat">Alat</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Satuan Stok
                  </label>
                  <input
                    type="text"
                    required
                    value={editProdTipeStok}
                    onChange={(e) => setEditProdTipeStok(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mode Stok Produk
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={Boolean(editingProductTarget.id_dikunci) && editingProductTarget.mode_stok === 'roll_meter'}
                    onClick={() => setEditProdModeStok(editProdSumberId === 'tanpa_id' ? 'jumlah' : 'per_id')}
                    className={`py-1.5 px-2.5 rounded-lg border text-left text-[11px] disabled:opacity-40 transition-colors ${
                      editProdModeStok !== 'roll_meter'
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold'
                        : 'border-slate-200 dark:border-slate-600/60 bg-slate-50 dark:bg-[#2a3445] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#3a465c]/60'
                    }`}
                  >
                    Standar (Ber-ID / Bulk)
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(editingProductTarget.id_dikunci) && editingProductTarget.mode_stok !== 'roll_meter'}
                    onClick={() => {
                      setEditProdModeStok('roll_meter');
                      if (editProdSumberId === 'tanpa_id') setEditProdSumberId('otomatis');
                    }}
                    className={`py-1.5 px-2.5 rounded-lg border text-left text-[11px] flex items-center gap-1 disabled:opacity-40 transition-colors ${
                      editProdModeStok === 'roll_meter'
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold'
                        : 'border-slate-200 dark:border-slate-600/60 bg-slate-50 dark:bg-[#2a3445] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#3a465c]/60'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5 shrink-0" />
                    <span>Roll (meter)</span>
                  </button>
                </div>
              </div>

              {editProdModeStok === 'roll_meter' && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Panjang per Roll Standar (meter) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={editProdRollLen}
                    onChange={(e) => setEditProdRollLen(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono tabular-nums font-bold"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sumber ID Item
                </label>
                <select
                  value={editProdSumberId}
                  onChange={(e) => {
                    const next = e.target.value as 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
                    setEditProdSumberId(next);
                    if (editProdModeStok !== 'roll_meter') {
                      setEditProdModeStok(next === 'tanpa_id' ? 'jumlah' : 'per_id');
                    }
                    setEditProdPolaIdError(null);
                  }}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                >
                  <option value="scan_sn">scan_sn (Barcode / SN Pabrik)</option>
                  <option value="otomatis">otomatis (Generate Nomor Seri Sistem &amp; QR)</option>
                  <option value="manual">manual (Ketik Manual Pengguna)</option>
                  {editProdModeStok !== 'roll_meter' && (
                    <option value="tanpa_id">tanpa_id (Mode Stok Jumlah)</option>
                  )}
                </select>
              </div>

              {editProdSumberId === 'otomatis' && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Prefix ID (Jika otomatis)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: ADP12-"
                    value={editProdPrefixId}
                    onChange={(e) => setEditProdPrefixId(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              )}

              {editProdSumberId !== 'tanpa_id' && (
                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300">
                    Pola Validasi ID (Opsional)
                  </label>
                  <input
                    ref={editProdPolaRef}
                    type="text"
                    aria-invalid={Boolean(editProdPolaIdError)}
                    placeholder={editProdSumberId === 'scan_sn' ? 'Contoh: ^ZTEGD[0-9A-Fa-f]{7}$' : 'Contoh: ^SN[0-9]{8}$'}
                    value={editProdPolaId}
                    onChange={(e) => {
                      setEditProdPolaId(e.target.value);
                      if (editProdPolaIdError) setEditProdPolaIdError(null);
                    }}
                    className={`w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border rounded-full text-slate-900 dark:text-slate-100 font-mono ${
                      editProdPolaIdError ? 'border-rose-500' : 'border-slate-200 dark:border-slate-600/60'
                    }`}
                  />
                  {editProdPolaIdError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">{editProdPolaIdError}</p>
                  )}
                  {editProdPolaId.trim() && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Tempel contoh SN untuk menguji pola"
                        value={editProdTestSn}
                        onChange={(e) => setEditProdTestSn(e.target.value)}
                        className="flex-1 px-4 py-1.5 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-[11px] font-mono text-slate-900 dark:text-slate-100"
                      />
                      {editProdTestSn.trim() && (() => {
                        try {
                          const ok = new RegExp(editProdPolaId.trim(), 'i').test(editProdTestSn.trim());
                          return (
                            <span className={`text-[11px] font-bold shrink-0 ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              {ok ? 'Cocok' : 'Tidak cocok'}
                            </span>
                          );
                        } catch {
                          return <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">Format pola tidak valid</span>;
                        }
                      })()}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Produk
                </label>
                <textarea
                  rows={2}
                  value={editProdCatatan}
                  onChange={(e) => setEditProdCatatan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-[0.5rem] text-slate-900 dark:text-slate-100"
                />
              </div>

              {Boolean(editingProductTarget.id_dikunci) &&
                (editProdSumberId !== editingProductTarget.sumber_id ||
                  editProdModeStok !== editingProductTarget.mode_stok ||
                  (editProdPrefixId.trim() || '') !== (editingProductTarget.prefix_id || '') ||
                  editProdPolaId.trim() !== (editingProductTarget.pola_id || '') ||
                  (editProdModeStok === 'roll_meter' &&
                    Number(editProdRollLen) !== Number(editingProductTarget.roll_length_default || 0))) && (
                  <div className="p-3 ui-surface-modal-sub border border-slate-200 rounded-[0.5rem] space-y-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Alasan Perubahan Aturan ID *
                      </label>
                      <input
                        type="text"
                        required
                        value={editProdAlasan}
                        onChange={(e) => setEditProdAlasan(e.target.value)}
                        placeholder="Jelaskan alasan perubahan aturan ID..."
                        className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Ketik ulang nama produk persis <code className="font-mono text-amber-700 dark:text-amber-300">{editingProductTarget.nama}</code> *
                      </label>
                      <input
                        ref={editProdConfirmRef}
                        type="text"
                        required
                        placeholder={editingProductTarget.nama}
                        value={editProdConfirmTyped}
                        onChange={(e) => setEditProdConfirmTyped(e.target.value)}
                        className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono"
                      />
                    </div>
                    {editProdNeedsReauth && (
                      <div>
                        <label className="block font-semibold text-rose-700 dark:text-rose-300 mb-1">
                          Verifikasi Kata Sandi Akun Anda *
                        </label>
                        <input
                          ref={editProdReauthRef}
                          type="password"
                          required
                          placeholder="Masukkan kata sandi Anda"
                          value={editProdReauthPassword}
                          onChange={(e) => setEditProdReauthPassword(e.target.value)}
                          className="w-full px-4 py-1.5 bg-white dark:bg-[#2a3445] border border-rose-300 dark:border-rose-700/60 rounded-full text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    )}
                  </div>
                )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-600/50">
                <button
                  type="button"
                  onClick={() => setEditingProductTarget(null)}
                  className="px-4 py-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#3a465c] hover:bg-slate-200 dark:hover:bg-[#44526b] rounded-full transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProductEdit}
                  className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 disabled:opacity-50 transition-colors"
                >
                  {savingProductEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: BUAT JENIS / KATEGORI BARU                                         */}
      {/* ========================================================================= */}
      {isAddJenisOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
          <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Tambah Kategori Baru
              </h3>
              <button type="button" onClick={() => setIsAddJenisOpen(false)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateJenis} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Kategori * (Contoh: Adaptor, Modem/ONU, Router, SFP, Kabel)
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Adaptor"
                  value={newJenisNama}
                  onChange={(e) => setNewJenisNama(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sumber ID Bawaan untuk Kategori Ini
                </label>
                <select
                  value={newJenisSumberId}
                  onChange={(e) => setNewJenisSumberId(e.target.value as any)}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                >
                  <option value="scan_sn">scan_sn (Barcode / Nomor Seri (SN) Pabrik)</option>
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
                  placeholder="Contoh: ADP"
                  value={newJenisPrefix}
                  onChange={(e) => setNewJenisPrefix(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-600/50">
                <button
                  type="button"
                  onClick={() => setIsAddJenisOpen(false)}
                  className="px-4 py-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#3a465c] hover:bg-slate-200 dark:hover:bg-[#44526b] rounded-full transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 transition-colors"
                >
                  Simpan Kategori
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock & Box Modals */}
      <StockInputModal
        isOpen={isStockInputOpen}
        onClose={() => setIsStockInputOpen(false)}
        onSuccess={() => {
          loadData();
          refreshData();
        }}
      />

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

      {/* Modal Ubah Kategori */}
      {editingJenis && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
          <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
                <Pencil className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                <span>Ubah Kategori</span>
              </h3>
              <button type="button" onClick={() => setEditingJenis(null)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateJenis} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Kategori *
                </label>
                <input
                  type="text"
                  required
                  value={editJenisNama}
                  onChange={(e) => setEditJenisNama(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sumber ID Bawaan
                </label>
                <select
                  value={editJenisSumberId}
                  onChange={(e) => setEditJenisSumberId(e.target.value as any)}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                >
                  <option value="scan_sn">scan_sn (Barcode / Nomor Seri (SN) Pabrik)</option>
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
                  placeholder="Contoh: ADP"
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-600/50">
                <button
                  type="button"
                  onClick={() => setEditingJenis(null)}
                  className="px-4 py-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#3a465c] hover:bg-slate-200 dark:hover:bg-[#44526b] rounded-full transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingJenis}
                  className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 disabled:opacity-50 transition-colors"
                >
                  {savingJenis ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pindah Produk Tunggal ke Kategori Lain */}
      {movingProductTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
          <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                  <span>Pindah Produk ke Kategori Lain</span>
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Produk: <strong>{movingProductTarget.nama}</strong> ({movingProductTarget.jenis_nama})
                </span>
              </div>
              <button type="button" onClick={() => setMovingProductTarget(null)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteMoveSingleProduct} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Kategori Tujuan *
                </label>
                <select
                  required
                  value={moveProdTargetJenisId}
                  onChange={(e) => setMoveProdTargetJenisId(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100"
                >
                  <option value="">-- Pilih Kategori Tujuan --</option>
                  {jenisList
                    .filter((j) => j.id !== movingProductTarget.jenis_id)
                    .map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.nama} ({j.total_produk || 0} produk)
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-600/50">
                <button
                  type="button"
                  onClick={() => setMovingProductTarget(null)}
                  className="px-4 py-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#3a465c] hover:bg-slate-200 dark:hover:bg-[#44526b] rounded-full transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={movingProdSubmitting}
                  className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 disabled:opacity-50 transition-colors"
                >
                  {movingProdSubmitting ? 'Memindahkan...' : 'Pindahkan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pilihan Hapus Kategori (Saat Masih Ada Produk Aktif) */}
      {categoryDeleteChoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
          <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-500 dark:text-amber-400" />
                  <span>Hapus Kategori &ldquo;{categoryDeleteChoice.category.nama}&rdquo;</span>
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Masih terdapat {categoryDeleteChoice.activeProducts.length} produk aktif di kategori ini.
                </span>
              </div>
              <button type="button" onClick={() => setCategoryDeleteChoice(null)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCategoryDeleteChoice} className="space-y-3.5 text-xs">
              <div className="space-y-2">
                {jenisList.some((j) => j.id !== categoryDeleteChoice.category.id) && (
                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-[0.5rem] border cursor-pointer transition-colors ${
                      catDeleteMode === 'move_products'
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/40'
                        : 'border-slate-200 dark:border-slate-600/60 bg-slate-50 dark:bg-[#2a3445]/60'
                    }`}
                  >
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
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-[#2a3445] border border-slate-300 dark:border-slate-600/60 rounded text-slate-900 dark:text-slate-100"
                        >
                          {jenisList
                            .filter((j) => j.id !== categoryDeleteChoice.category.id)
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

                <label
                  className={`flex items-start gap-2.5 p-3 rounded-[0.5rem] border cursor-pointer transition-colors ${
                    catDeleteMode === 'cascade'
                      ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/40'
                      : 'border-slate-200 dark:border-slate-600/60 bg-slate-50 dark:bg-[#2a3445]/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="catDeleteMode"
                    checked={catDeleteMode === 'cascade'}
                    onChange={() => setCatDeleteMode('cascade')}
                    className="mt-0.5"
                  />
                  <div>
                    <span className="font-bold text-rose-800 dark:text-rose-300 block">
                      Hapus kategori beserta seluruh produknya (Cascade)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Hanya diizinkan jika seluruh produk di dalamnya sudah ber-stok 0 (tidak ada stok aktif/dipesan/rusak).
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-600/50">
                <button
                  type="button"
                  onClick={() => setCategoryDeleteChoice(null)}
                  className="px-4 py-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#3a465c] hover:bg-slate-200 dark:hover:bg-[#44526b] rounded-full transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 transition-colors"
                >
                  Lanjutkan Konfirmasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <SNPatternSettingsModal isOpen={isSNPatternsOpen} onClose={() => setIsSNPatternsOpen(false)} />

      <ConfirmDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />

      <CatalogImportModal
        isOpen={isImportModalOpen}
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
