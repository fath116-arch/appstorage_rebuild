/**
 * SnLabelPrintModal.tsx
 * Fitur Print SN Labels di Sidebar (Alat Operasional) dengan gaya selaras Batch QR Labels:
 * - Header gelap `ui-modal-header` + tombol cetak langsung (Ctrl+P)
 * - Sidebar kontrol kiri (lg:col-span-4) + area pratinjau kanan (lg:col-span-8)
 * - Mode kode: QR Code (SVG vektor), Barcode 1D Code 128 (SVG vektor), atau Teks SN saja
 * - Format kertas: A4 Grid Stiker (3x8, 3x10, 2x6 + Slot Awal + Garis Potong) & Thermal Kecil (50x30, 40x30, 58x40, 33x15, Kustom mm)
 * - Isi label ringkas: hanya SN dan Nama Produk
 * - Zero dangerouslySetInnerHTML, isolasi @media print via portal terpisah
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckSquare,
  FileText,
  Grid,
  Minus,
  Plus,
  Printer,
  QrCode,
  ScanBarcode,
  Search,
  Square,
  StickyNote,
  Type,
  X
} from 'lucide-react';
import { api, SnLabelItem } from '../services/api';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/errorUtils';
import {
  A4_GRID_PRESETS,
  A4GridPreset,
  buildCode128Vector,
  buildQrVector,
  getA4CellSizeMm,
  isCode128Supported,
  isValidThermalDimension,
  MAX_COPIES_PER_LABEL,
  SnLabelCodeMode,
  SnLabelPaperMode,
  THERMAL_MAX_HEIGHT_MM,
  THERMAL_MAX_WIDTH_MM,
  THERMAL_MIN_HEIGHT_MM,
  THERMAL_MIN_WIDTH_MM,
  THERMAL_PRESETS,
  ThermalPreset
} from '../utils/snLabelRenderer';
import { Input, Select } from './common/FormControls';
import { Switch } from './common/Switch';
import { AlertBanner } from './common/AlertBanner';
import { Skeleton } from './common/Skeleton';
import { SlidingTab, SlidingTabsTrack } from './common/SlidingTabs';

export interface SnLabelPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface LabelRenderEntry {
  key: string;
  item: SnLabelItem;
}

const CODE_MODE_OPTIONS: Array<{
  id: SnLabelCodeMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'qr', label: 'QR Code', icon: QrCode },
  { id: 'barcode', label: 'Barcode 1D', icon: ScanBarcode },
  { id: 'text', label: 'Teks SN', icon: Type }
];

const PAPER_MODE_OPTIONS: Array<{
  id: SnLabelPaperMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'a4', label: 'Kertas A4', icon: FileText },
  { id: 'thermal', label: 'Thermal Kecil', icon: StickyNote }
];

function computeFontScale(heightMm: number, widthMm: number): {
  namePt: number;
  snPt: number;
  textOnlySnPt: number;
  qrMm: number;
  padMm: number;
  barcodeHeightMm: number;
} {
  const minDim = Math.min(heightMm, widthMm);
  if (heightMm <= 18) {
    return {
      namePt: 5.5,
      snPt: 6.5,
      textOnlySnPt: 9,
      qrMm: Math.max(9, heightMm - 3.5),
      padMm: 1.5,
      barcodeHeightMm: Math.max(6, heightMm - 8.5)
    };
  }
  if (minDim <= 30) {
    return {
      namePt: 6.5,
      snPt: 7.5,
      textOnlySnPt: 11,
      qrMm: Math.max(12, Math.min(20, heightMm - 6)),
      padMm: 2,
      barcodeHeightMm: Math.max(9, heightMm - 14)
    };
  }
  return {
    namePt: 8,
    snPt: 9.5,
    textOnlySnPt: 13.5,
    qrMm: Math.max(16, Math.min(24, heightMm - 8)),
    padMm: 2.5,
    barcodeHeightMm: Math.max(12, Math.min(18, heightMm - 17))
  };
}

interface SnLabelCardProps {
  item: SnLabelItem;
  codeMode: SnLabelCodeMode;
  widthMm: number;
  heightMm: number;
  showBorder?: boolean;
}

const SnLabelCard: React.FC<SnLabelCardProps> = ({
  item,
  codeMode,
  widthMm,
  heightMm,
  showBorder = false
}) => {
  const scale = computeFontScale(heightMm, widthMm);
  const qrData = codeMode === 'qr' ? buildQrVector(item.kode_id) : null;
  const barcodeData = codeMode === 'barcode' ? buildCode128Vector(item.kode_id) : null;
  const barcodeUnsupported = codeMode === 'barcode' && !barcodeData;

  const wrapperStyle: React.CSSProperties = {
    width: `${widthMm}mm`,
    height: `${heightMm}mm`,
    padding: `${scale.padMm}mm`,
    boxSizing: 'border-box'
  };

  const borderCls = showBorder
    ? 'border border-dashed border-slate-400'
    : 'border border-transparent';

  return (
    <div
      className={`bg-white text-black overflow-hidden flex items-center justify-center ${borderCls}`}
      style={wrapperStyle}
    >
      {codeMode === 'qr' && (
        <div className="w-full h-full flex items-center gap-[2mm] overflow-hidden">
          <div
            className="shrink-0 flex items-center justify-center bg-white"
            style={{ width: `${scale.qrMm}mm`, height: `${scale.qrMm}mm` }}
          >
            {qrData ? (
              <svg
                viewBox={`0 0 ${qrData.size} ${qrData.size}`}
                shapeRendering="crispEdges"
                className="w-full h-full block"
                role="img"
                aria-label={`QR ${item.kode_id}`}
              >
                <rect x="0" y="0" width={qrData.size} height={qrData.size} className="fill-white" />
                <path d={qrData.path} className="fill-black" />
              </svg>
            ) : (
              <span className="font-mono text-[6pt] text-black">QR</span>
            )}
          </div>
          <div className="min-w-0 flex-1 flex flex-col justify-center gap-[0.8mm]">
            <div
              className="font-semibold leading-[1.15] text-black break-words overflow-hidden"
              style={{
                fontSize: `${scale.namePt}pt`,
                display: '-webkit-box',
                WebkitLineClamp: heightMm <= 18 ? 1 : 2,
                WebkitBoxOrient: 'vertical'
              }}
            >
              {item.nama_produk}
            </div>
            <div
              className="font-mono font-bold leading-[1.1] text-black break-all tracking-tight"
              style={{ fontSize: `${scale.snPt}pt` }}
            >
              {item.kode_id}
            </div>
          </div>
        </div>
      )}

      {codeMode === 'barcode' && (
        <div className="w-full h-full flex flex-col items-center justify-center gap-[1mm] overflow-hidden text-center">
          <div
            className="w-full font-semibold leading-[1.1] text-black truncate"
            style={{ fontSize: `${scale.namePt}pt` }}
          >
            {item.nama_produk}
          </div>
          {barcodeData ? (
            <div
              className="w-full flex items-center justify-center px-[1mm] bg-white"
              style={{ height: `${scale.barcodeHeightMm}mm` }}
            >
              <svg
                viewBox={`0 0 ${barcodeData.width} 10`}
                preserveAspectRatio="none"
                shapeRendering="crispEdges"
                className="w-full h-full block"
                role="img"
                aria-label={`Barcode ${item.kode_id}`}
              >
                <rect x="0" y="0" width={barcodeData.width} height="10" className="fill-white" />
                {barcodeData.bars.map((bar, idx) => (
                  <rect
                    key={idx}
                    x={bar.x}
                    y={0}
                    width={bar.w}
                    height={10}
                    className="fill-black"
                  />
                ))}
              </svg>
            </div>
          ) : (
            <div className="text-[5.5pt] font-mono text-black leading-tight">
              {barcodeUnsupported ? 'Karakter non-ASCII' : ''}
            </div>
          )}
          <div
            className="w-full font-mono font-bold leading-[1.1] text-black truncate tracking-tight"
            style={{ fontSize: `${scale.snPt}pt` }}
          >
            {item.kode_id}
          </div>
        </div>
      )}

      {codeMode === 'text' && (
        <div className="w-full h-full flex flex-col items-center justify-center gap-[1.2mm] overflow-hidden text-center">
          <div
            className="w-full font-semibold leading-[1.15] text-black break-words overflow-hidden"
            style={{
              fontSize: `${scale.namePt + 0.5}pt`,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical'
            }}
          >
            {item.nama_produk}
          </div>
          <div
            className="w-full font-mono font-bold leading-[1.1] text-black break-all tracking-wide"
            style={{ fontSize: `${scale.textOnlySnPt}pt` }}
          >
            {item.kode_id}
          </div>
        </div>
      )}
    </div>
  );
};

export const SnLabelPrintModal: React.FC<SnLabelPrintModalProps> = ({ isOpen, onClose }) => {
  const { showToast } = useToast();
  const [items, setItems] = useState<SnLabelItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJenisId, setSelectedJenisId] = useState<string>('all');
  const [selectedProdukId, setSelectedProdukId] = useState<string>('all');
  const [conditionGroup, setConditionGroup] = useState<'all' | 'normal' | 'rusak'>('all');

  // Selection & copies
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copiesMap, setCopiesMap] = useState<Record<string, number>>({});

  // Label config
  const [codeMode, setCodeMode] = useState<SnLabelCodeMode>('qr');
  const [paperMode, setPaperMode] = useState<SnLabelPaperMode>('a4');
  const [a4PresetId, setA4PresetId] = useState<A4GridPreset['id']>('3x8');
  const [startSlot, setStartSlot] = useState<number>(1);
  const [showCutGuides, setShowCutGuides] = useState<boolean>(true);
  const [thermalPresetId, setThermalPresetId] = useState<ThermalPreset['id']>('50x30');
  const [customWidthMm, setCustomWidthMm] = useState<number>(50);
  const [customHeightMm, setCustomHeightMm] = useState<number>(30);

  // Mobile tab view switcher
  const [mobilePane, setMobilePane] = useState<'select' | 'preview'>('select');
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState<number>(0.72);

  // Load SN items from backend when modal opens
  const loadSnItems = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await api.getSnLabelItems({ limit: 1000 });
      setItems(list);
      setSelectedIds((prev) => (prev.size > 0 ? prev : new Set()));
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, 'Daftar label SN belum bisa dimuat. Coba lagi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadSnItems();
  }, [isOpen, loadSnItems]);

  // Body print isolation class
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('sn-label-print-active');
    return () => {
      document.body.classList.remove('sn-label-print-active');
    };
  }, [isOpen]);

  const activeA4Preset = useMemo(
    () => A4_GRID_PRESETS.find((p) => p.id === a4PresetId) || A4_GRID_PRESETS[0],
    [a4PresetId]
  );

  const activeThermalPreset = useMemo(
    () => THERMAL_PRESETS.find((p) => p.id === thermalPresetId) || THERMAL_PRESETS[0],
    [thermalPresetId]
  );

  const thermalWidthMm = thermalPresetId === 'custom' ? customWidthMm : activeThermalPreset.widthMm;
  const thermalHeightMm = thermalPresetId === 'custom' ? customHeightMm : activeThermalPreset.heightMm;
  const thermalValid = isValidThermalDimension(thermalWidthMm, thermalHeightMm);

  const a4CellSize = useMemo(() => getA4CellSizeMm(activeA4Preset), [activeA4Preset]);
  const a4SlotsPerSheet = activeA4Preset.cols * activeA4Preset.rows;

  // Clamp startSlot when grid preset changes
  useEffect(() => {
    if (startSlot > a4SlotsPerSheet) setStartSlot(1);
  }, [a4SlotsPerSheet, startSlot]);

  // Dynamic @page stylesheet injected cleanly via DOM API (no raw HTML injection)
  useEffect(() => {
    if (!isOpen) return;
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-sn-label-print-style', '1');
    const pageSize = paperMode === 'a4'
      ? 'A4 portrait'
      : `${thermalWidthMm}mm ${thermalHeightMm}mm`;

    styleEl.textContent = `
      @media print {
        @page {
          size: ${pageSize};
          margin: 0mm;
        }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: white !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body.sn-label-print-active > *:not(.sn-label-print-portal) {
          display: none !important;
        }
        .sn-label-print-portal {
          display: block !important;
          position: static !important;
          margin: 0 !important;
          padding: 0 !important;
          background: white !important;
        }
        .sn-label-print-page {
          page-break-after: always;
          break-after: page;
        }
        .sn-label-print-page:last-child {
          page-break-after: auto;
          break-after: auto;
        }
      }
      @media screen {
        .sn-label-print-portal {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(styleEl);
    return () => {
      styleEl.remove();
    };
  }, [isOpen, paperMode, thermalWidthMm, thermalHeightMm]);

  // Auto-scale preview container cleanly
  useEffect(() => {
    if (!isOpen) return;
    const updateScale = () => {
      const el = previewWrapRef.current;
      if (!el) return;
      const availW = Math.max(240, el.clientWidth - 40);
      if (paperMode === 'a4') {
        const pagePx = 793.7; // 210mm @ 96dpi
        setPreviewScale(Number(Math.min(0.86, availW / pagePx).toFixed(3)));
      } else {
        const labelPx = Math.max(1, thermalWidthMm * 3.7795);
        setPreviewScale(Number(Math.min(1.65, Math.max(0.85, availW / (labelPx * 1.45))).toFixed(3)));
      }
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [isOpen, paperMode, thermalWidthMm, mobilePane]);

  // Derived filter options
  const jenisOptions = useMemo(() => {
    const map = new Map<number, string>();
    items.forEach((it) => map.set(it.jenis_id, it.jenis_nama));
    return Array.from(map.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([id, nama]) => ({ id, nama }));
  }, [items]);

  const produkOptions = useMemo(() => {
    const map = new Map<number, { nama: string; jenisId: number }>();
    items.forEach((it) => {
      if (selectedJenisId === 'all' || String(it.jenis_id) === selectedJenisId) {
        map.set(it.produk_id, { nama: it.nama_produk, jenisId: it.jenis_id });
      }
    });
    return Array.from(map.entries())
      .sort((a, b) => a[1].nama.localeCompare(b[1].nama))
      .map(([id, info]) => ({ id, nama: info.nama }));
  }, [items, selectedJenisId]);

  // Filtered list
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (selectedJenisId !== 'all' && String(it.jenis_id) !== selectedJenisId) return false;
      if (selectedProdukId !== 'all' && String(it.produk_id) !== selectedProdukId) return false;
      if (conditionGroup === 'normal' && it.kondisi === 'Rusak') return false;
      if (conditionGroup === 'rusak' && it.kondisi !== 'Rusak') return false;
      if (q) {
        const hay = `${it.kode_id} ${it.nama_produk} ${it.jenis_nama}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, searchQuery, selectedJenisId, selectedProdukId, conditionGroup]);

  // Expanded labels list honoring copies
  const expandedLabels = useMemo<LabelRenderEntry[]>(() => {
    const out: LabelRenderEntry[] = [];
    for (const item of items) {
      if (!selectedIds.has(item.id)) continue;
      const copies = Math.min(MAX_COPIES_PER_LABEL, Math.max(1, copiesMap[item.id] ?? 1));
      for (let i = 0; i < copies; i++) {
        out.push({ key: `${item.id}-${i}`, item });
      }
    }
    return out;
  }, [items, selectedIds, copiesMap]);

  const unsupportedBarcodeCount = useMemo(() => {
    if (codeMode !== 'barcode') return 0;
    return items.filter((it) => selectedIds.has(it.id) && !isCode128Supported(it.kode_id)).length;
  }, [codeMode, items, selectedIds]);

  // Paginated A4 sheets with startSlot empty cells
  const a4Pages = useMemo<Array<Array<LabelRenderEntry | null>>>(() => {
    if (expandedLabels.length === 0) return [];
    const offset = Math.min(a4SlotsPerSheet - 1, Math.max(0, startSlot - 1));
    const padded: Array<LabelRenderEntry | null> = [
      ...Array.from({ length: offset }, () => null),
      ...expandedLabels
    ];
    const pages: Array<Array<LabelRenderEntry | null>> = [];
    for (let i = 0; i < padded.length; i += a4SlotsPerSheet) {
      const slice = padded.slice(i, i + a4SlotsPerSheet);
      while (slice.length < a4SlotsPerSheet) slice.push(null);
      pages.push(slice);
    }
    return pages;
  }, [expandedLabels, a4SlotsPerSheet, startSlot]);

  const canPrint = expandedLabels.length > 0 && (paperMode === 'a4' || thermalValid);

  const handlePrint = useCallback(() => {
    if (!canPrint) return;
    if (typeof window === 'undefined' || typeof window.print !== 'function') {
      showToast('Browser ini belum mendukung dialog cetak otomatis.', 'error');
      return;
    }
    window.print();
  }, [canPrint, showToast]);

  // Keyboard shortcuts: Escape closes modal, Ctrl/Cmd+P triggers label print
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && canPrint) {
        e.preventDefault();
        handlePrint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, canPrint, handlePrint]);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredItems.forEach((it) => next.add(it.id));
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const adjustCopies = (id: string, delta: number) => {
    setCopiesMap((prev) => {
      const current = prev[id] ?? 1;
      const updated = Math.min(MAX_COPIES_PER_LABEL, Math.max(1, current + delta));
      return { ...prev, [id]: updated };
    });
  };

  const handleJenisChange = (value: string) => {
    setSelectedJenisId(value);
    setSelectedProdukId('all');
  };

  if (!isOpen) return null;

  const activeSizeChip = paperMode === 'a4'
    ? `A4 ${activeA4Preset.cols}×${activeA4Preset.rows}`
    : `${thermalWidthMm} × ${thermalHeightMm} mm`;

  const printFooterHint = paperMode === 'a4'
    ? `Skala Cetak: 100% (A4 Portrait) · Grid ${activeA4Preset.cols}×${activeA4Preset.rows} (${a4CellSize.widthMm.toFixed(1)} × ${a4CellSize.heightMm.toFixed(1)} mm) · Isi: SN & Nama Produk`
    : `Skala Cetak: 100% (Thermal ${thermalWidthMm} × ${thermalHeightMm} mm) · Margin 0 mm · Isi: SN & Nama Produk`;

  const printPortal = (
    <div className="sn-label-print-portal" aria-hidden="true">
      {paperMode === 'a4' ? (
        a4Pages.map((page, pageIdx) => (
          <div
            key={`a4-page-${pageIdx}`}
            className="sn-label-print-page bg-white"
            style={{
              width: '210mm',
              height: '296mm',
              padding: `${activeA4Preset.marginYmm}mm ${activeA4Preset.marginXmm}mm`,
              boxSizing: 'border-box',
              display: 'grid',
              gridTemplateColumns: `repeat(${activeA4Preset.cols}, ${a4CellSize.widthMm}mm)`,
              gridTemplateRows: `repeat(${activeA4Preset.rows}, ${a4CellSize.heightMm}mm)`,
              columnGap: `${activeA4Preset.gapXmm}mm`,
              rowGap: `${activeA4Preset.gapYmm}mm`,
              alignContent: 'start'
            }}
          >
            {page.map((entry, slotIdx) =>
              entry ? (
                <SnLabelCard
                  key={entry.key}
                  item={entry.item}
                  codeMode={codeMode}
                  widthMm={a4CellSize.widthMm}
                  heightMm={a4CellSize.heightMm}
                  showBorder={showCutGuides}
                />
              ) : (
                <div
                  key={`empty-${pageIdx}-${slotIdx}`}
                  style={{ width: `${a4CellSize.widthMm}mm`, height: `${a4CellSize.heightMm}mm` }}
                />
              )
            )}
          </div>
        ))
      ) : (
        expandedLabels.map((entry) => (
          <div
            key={`th-${entry.key}`}
            className="sn-label-print-page bg-white"
            style={{ width: `${thermalWidthMm}mm`, height: `${thermalHeightMm}mm` }}
          >
            <SnLabelCard
              item={entry.item}
              codeMode={codeMode}
              widthMm={thermalWidthMm}
              heightMm={thermalHeightMm}
              showBorder={false}
            />
          </div>
        ))
      )}
    </div>
  );

  return (
    <>
      <div
        className="no-print fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto"
        role="presentation"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Print SN Labels"
          className="relative w-full max-w-6xl max-h-[92vh] flex flex-col bg-card border border-line rounded-2xl shadow-2xl overflow-hidden text-fg"
        >
          {/* Header Modal gelap selaras Batch QR Labels */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 p-4 border-b ui-modal-header shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl border ui-header-icon flex items-center justify-center font-bold shadow-md shrink-0">
                <Printer className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-extrabold text-white dark:text-fg font-display">
                    Print SN Labels
                  </h2>
                  <span className="font-mono text-[10px] font-bold border ui-header-chip px-2 py-0.5 rounded-full whitespace-nowrap">
                    {activeSizeChip}
                  </span>
                </div>
                <p className="text-xs text-slate-300 dark:text-fg-muted mt-0.5 truncate">
                  Cetak label SN katalog dalam format QR Code, Barcode 1D, atau teks SN · hanya SN &amp; Nama Produk.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrint}
                disabled={!canPrint}
                className="px-3.5 sm:px-4 py-2 bg-accent-solid-hover hover:bg-accent-solid disabled:opacity-40 text-on-solid font-bold rounded-xl text-xs flex items-center gap-2 transition duration-150 enabled:active:shadow-press-solid shadow-md cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Cetak Sekarang (Ctrl+P)</span>
                <span className="sm:hidden">Cetak ({expandedLabels.length})</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup jendela cetak label SN"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 dark:text-fg-muted dark:hover:text-fg dark:hover:bg-hover transition duration-150 enabled:active:shadow-soft-pressed cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Switcher tab khusus mobile */}
          <div className="no-print lg:hidden px-4 py-2.5 border-b border-line bg-inset shrink-0">
            <SlidingTabsTrack
              variant="pill"
              role="tablist"
              ariaLabel="Tampilan mobile Print SN Labels"
              highlightClassName="bg-accent-solid-hover ui-shadow-1"
              className="grid grid-cols-2 w-full p-1 rounded-full bg-control border border-line"
            >
              <SlidingTab
                role="tab"
                ariaSelected={mobilePane === 'select'}
                active={mobilePane === 'select'}
                onClick={() => setMobilePane('select')}
                activeClassName="text-on-solid font-bold"
                inactiveClassName="text-fg-sub hover:text-fg font-semibold"
                className="flex items-center justify-center gap-1.5 text-xs py-2 px-3 rounded-full min-h-[36px] whitespace-nowrap cursor-pointer"
              >
                <span>Pilih SN ({selectedIds.size})</span>
              </SlidingTab>
              <SlidingTab
                role="tab"
                ariaSelected={mobilePane === 'preview'}
                active={mobilePane === 'preview'}
                onClick={() => setMobilePane('preview')}
                activeClassName="text-on-solid font-bold"
                inactiveClassName="text-fg-sub hover:text-fg font-semibold"
                className="flex items-center justify-center gap-1.5 text-xs py-2 px-3 rounded-full min-h-[36px] whitespace-nowrap cursor-pointer"
              >
                <span>Pratinjau ({expandedLabels.length})</span>
              </SlidingTab>
            </SlidingTabsTrack>
          </div>

          {/* Content Body */}
          <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-0">
            {/* Controls Sidebar (no-print) */}
            <div
              className={`no-print lg:col-span-4 p-5 border-b lg:border-b-0 lg:border-r border-line bg-inset space-y-5 text-xs lg:overflow-y-auto ${
                mobilePane === 'select' ? 'block' : 'hidden lg:block'
              }`}
            >
              {/* Format Kode Label */}
              <div className="space-y-2">
                <label className="block font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                  Format Kode Label
                </label>
                <SlidingTabsTrack
                  variant="pill"
                  role="radiogroup"
                  ariaLabel="Format kode label"
                  highlightClassName="bg-accent-solid-hover ui-shadow-1"
                  className="grid grid-cols-3 gap-0.5 w-full p-1 rounded-full bg-control border border-line"
                >
                  {CODE_MODE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <SlidingTab
                        key={opt.id}
                        role="radio"
                        ariaSelected={codeMode === opt.id}
                        active={codeMode === opt.id}
                        onClick={() => setCodeMode(opt.id)}
                        activeClassName="text-on-solid font-bold"
                        inactiveClassName="text-fg-sub hover:text-fg font-semibold"
                        className="flex items-center justify-center gap-1 px-1.5 py-2 rounded-full text-[11px] min-h-[36px] whitespace-nowrap cursor-pointer"
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{opt.label}</span>
                      </SlidingTab>
                    );
                  })}
                </SlidingTabsTrack>
              </div>

              {/* Jenis Kertas */}
              <div className="space-y-2">
                <label className="block font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                  Jenis Kertas
                </label>
                <SlidingTabsTrack
                  variant="pill"
                  role="radiogroup"
                  ariaLabel="Jenis kertas cetak"
                  highlightClassName="bg-accent-solid-hover ui-shadow-1"
                  className="grid grid-cols-2 gap-0.5 w-full p-1 rounded-full bg-control border border-line"
                >
                  {PAPER_MODE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <SlidingTab
                        key={opt.id}
                        role="radio"
                        ariaSelected={paperMode === opt.id}
                        active={paperMode === opt.id}
                        onClick={() => setPaperMode(opt.id)}
                        activeClassName="text-on-solid font-bold"
                        inactiveClassName="text-fg-sub hover:text-fg font-semibold"
                        className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-full text-[11px] min-h-[36px] whitespace-nowrap cursor-pointer"
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{opt.label}</span>
                      </SlidingTab>
                    );
                  })}
                </SlidingTabsTrack>
              </div>

              {/* Konfigurasi Kertas */}
              {paperMode === 'a4' ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="block font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                      Ukuran Grid A4
                    </label>
                    <Select
                      value={a4PresetId}
                      onChange={(e) => setA4PresetId(e.target.value as A4GridPreset['id'])}
                      className="w-full"
                    >
                      {A4_GRID_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                      Mulai Dari Slot A4 (1–{a4SlotsPerSheet})
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={a4SlotsPerSheet}
                      value={startSlot}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isFinite(n)) setStartSlot(1);
                        else setStartSlot(Math.min(a4SlotsPerSheet, Math.max(1, n)));
                      }}
                    />
                    <p className="text-[10px] text-fg-muted">
                      Gunakan untuk mencetak ulang di kertas A4 stiker yang sudah terpakai sebagian.
                    </p>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl border border-line bg-control">
                    <span className="font-medium text-fg-sub">Tampilkan Garis Potong Stiker</span>
                    <Switch
                      checked={showCutGuides}
                      onChange={(e) => setShowCutGuides(e.target.checked)}
                      aria-label="Tampilkan garis potong stiker"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="block font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                      Ukuran Label Thermal
                    </label>
                    <Select
                      value={thermalPresetId}
                      onChange={(e) => setThermalPresetId(e.target.value as ThermalPreset['id'])}
                      className="w-full"
                    >
                      {THERMAL_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {thermalPresetId === 'custom' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-fg-sub">
                          Lebar ({THERMAL_MIN_WIDTH_MM}–{THERMAL_MAX_WIDTH_MM} mm)
                        </label>
                        <Input
                          type="number"
                          min={THERMAL_MIN_WIDTH_MM}
                          max={THERMAL_MAX_WIDTH_MM}
                          value={customWidthMm}
                          onChange={(e) => setCustomWidthMm(parseInt(e.target.value, 10) || 0)}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-fg-sub">
                          Tinggi ({THERMAL_MIN_HEIGHT_MM}–{THERMAL_MAX_HEIGHT_MM} mm)
                        </label>
                        <Input
                          type="number"
                          min={THERMAL_MIN_HEIGHT_MM}
                          max={THERMAL_MAX_HEIGHT_MM}
                          value={customHeightMm}
                          onChange={(e) => setCustomHeightMm(parseInt(e.target.value, 10) || 0)}
                        />
                      </div>
                    </div>
                  )}

                  {!thermalValid && (
                    <AlertBanner variant="danger">
                      Ukuran thermal harus antara {THERMAL_MIN_WIDTH_MM}–{THERMAL_MAX_WIDTH_MM} mm (lebar) dan {THERMAL_MIN_HEIGHT_MM}–{THERMAL_MAX_HEIGHT_MM} mm (tinggi).
                    </AlertBanner>
                  )}
                </div>
              )}

              {/* Pilih SN dari Katalog */}
              <div className="space-y-2.5 pt-1 border-t border-line-subtle">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                    Pilih SN dari Katalog
                  </label>
                  <div className="flex items-center gap-2.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={selectAllFiltered}
                      disabled={filteredItems.length === 0}
                      className="text-accent-text hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Pilih Hasil ({filteredItems.length})
                    </button>
                    <button
                      type="button"
                      onClick={clearSelection}
                      disabled={selectedIds.size === 0}
                      className="text-fg-muted hover:text-fg hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                {/* Pencarian */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    type="text"
                    placeholder="Cari SN atau nama produk..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 w-full"
                  />
                </div>

                {/* Filter disusun penuh agar tidak terpotong */}
                <div className="grid grid-cols-1 gap-2">
                  <Select
                    value={selectedJenisId}
                    onChange={(e) => handleJenisChange(e.target.value)}
                    aria-label="Filter kategori"
                    className="w-full"
                  >
                    <option value="all">Semua Kategori</option>
                    {jenisOptions.map((j) => (
                      <option key={j.id} value={String(j.id)}>
                        {j.nama}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={selectedProdukId}
                    onChange={(e) => setSelectedProdukId(e.target.value)}
                    aria-label="Filter produk"
                    className="w-full"
                  >
                    <option value="all">Semua Produk</option>
                    {produkOptions.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.nama}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={conditionGroup}
                    onChange={(e) => setConditionGroup(e.target.value as 'all' | 'normal' | 'rusak')}
                    aria-label="Filter kondisi"
                    className="w-full"
                  >
                    <option value="all">Semua Kondisi</option>
                    <option value="normal">Normal / Baru</option>
                    <option value="rusak">Rusak</option>
                  </Select>
                </div>

                {errorMsg && <AlertBanner variant="danger">{errorMsg}</AlertBanner>}

                {/* Daftar SN */}
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {loading ? (
                    Array.from({ length: 4 }).map((_, idx) => (
                      <Skeleton key={idx} className="h-12 w-full rounded-xl" />
                    ))
                  ) : filteredItems.length === 0 ? (
                    <div className="py-6 px-3 text-center text-xs text-fg-muted rounded-xl border border-dashed border-line bg-control">
                      {items.length === 0
                        ? 'Belum ada unit ber-SN aktif di katalog. Catat barang masuk terlebih dahulu.'
                        : 'Tidak ada SN yang cocok dengan filter saat ini. Ubah pencarian atau filter kategori.'}
                    </div>
                  ) : (
                    filteredItems.map((item) => {
                      const isChecked = selectedIds.has(item.id);
                      const copies = copiesMap[item.id] ?? 1;
                      return (
                        <div
                          key={item.id}
                          role="checkbox"
                          aria-checked={isChecked}
                          tabIndex={0}
                          onClick={() => toggleItem(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === ' ' || e.key === 'Enter') {
                              e.preventDefault();
                              toggleItem(item.id);
                            }
                          }}
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-accent-soft border-accent text-accent-text'
                              : 'bg-control border-line text-fg-sub hover:bg-hover'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-accent-text shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-fg-muted shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className={`font-mono text-[11px] font-bold truncate ${isChecked ? 'text-accent-text' : 'text-fg'}`}>
                                {item.kode_id}
                              </div>
                              <div className="text-[10px] text-fg-muted truncate">
                                {item.nama_produk}
                              </div>
                            </div>
                          </div>

                          {isChecked && (
                            <div
                              className="flex items-center gap-1 shrink-0 bg-inset border border-line rounded-full px-1 py-0.5"
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                aria-label={`Kurangi salinan ${item.kode_id}`}
                                onClick={() => adjustCopies(item.id, -1)}
                                disabled={copies <= 1}
                                className="w-5 h-5 rounded-full flex items-center justify-center text-fg-sub hover:text-fg hover:bg-hover transition duration-150 enabled:active:shadow-soft-pressed disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-5 text-center text-[11px] font-mono font-bold text-fg">
                                {copies}
                              </span>
                              <button
                                type="button"
                                aria-label={`Tambah salinan ${item.kode_id}`}
                                onClick={() => adjustCopies(item.id, 1)}
                                disabled={copies >= MAX_COPIES_PER_LABEL}
                                className="w-5 h-5 rounded-full flex items-center justify-center text-fg-sub hover:text-fg hover:bg-hover transition duration-150 enabled:active:shadow-soft-pressed disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {unsupportedBarcodeCount > 0 && (
                <AlertBanner variant="warning">
                  {unsupportedBarcodeCount} SN terpilih berisi karakter di luar standar Barcode 1D (Code 128) dan akan dicetak sebagai teks SN agar tetap terbaca.
                </AlertBanner>
              )}

              {/* Ringkasan Cetak */}
              <div className="p-3.5 rounded-xl border border-line bg-control text-fg space-y-1">
                <div className="text-[11px] text-fg-sub flex items-center justify-between">
                  <span>Total SN Dipilih:</span>
                  <span className="font-mono text-xs font-semibold text-fg">{selectedIds.size} Unit</span>
                </div>
                <div className="font-bold flex items-center justify-between">
                  <span>Total Label Dicetak:</span>
                  <span className="font-mono text-sm">{expandedLabels.length} Label</span>
                </div>
                <div className="text-[11px] text-fg-sub flex items-center justify-between">
                  <span>{paperMode === 'a4' ? 'Total Lembar Kertas A4:' : 'Ukuran Label Thermal:'}</span>
                  <span className="font-mono text-sm font-bold text-fg">
                    {paperMode === 'a4' ? `${a4Pages.length} Lembar` : `${thermalWidthMm} × ${thermalHeightMm} mm`}
                  </span>
                </div>
              </div>
            </div>

            {/* Print Preview Area */}
            <div
              ref={previewWrapRef}
              className={`lg:col-span-8 p-4 sm:p-6 bg-page flex flex-col items-center justify-start overflow-auto min-h-[420px] lg:min-h-[500px] ${
                mobilePane === 'preview' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {expandedLabels.length === 0 ? (
                <div className="my-auto text-center space-y-3 p-8 text-fg-muted max-w-sm">
                  <Grid className="w-12 h-12 mx-auto text-fg-muted" />
                  <p className="text-sm font-medium">
                    Pilih minimal 1 SN di panel sebelah kiri untuk melihat pratinjau label siap cetak.
                  </p>
                </div>
              ) : paperMode === 'a4' ? (
                <div className="space-y-6 w-full flex flex-col items-center">
                  {a4Pages.slice(0, 3).map((page, pageIdx) => (
                    <div
                      key={`prev-a4-${pageIdx}`}
                      className="relative shrink-0 overflow-hidden shadow-2xl border border-slate-700/60 bg-white"
                      style={{
                        width: `${793.7 * previewScale}px`,
                        height: `${1122.5 * previewScale}px`
                      }}
                    >
                      <div
                        className="bg-white origin-top-left"
                        style={{
                          width: '210mm',
                          height: '297mm',
                          transform: `scale(${previewScale})`,
                          padding: `${activeA4Preset.marginYmm}mm ${activeA4Preset.marginXmm}mm`,
                          boxSizing: 'border-box',
                          display: 'grid',
                          gridTemplateColumns: `repeat(${activeA4Preset.cols}, ${a4CellSize.widthMm}mm)`,
                          gridTemplateRows: `repeat(${activeA4Preset.rows}, ${a4CellSize.heightMm}mm)`,
                          columnGap: `${activeA4Preset.gapXmm}mm`,
                          rowGap: `${activeA4Preset.gapYmm}mm`,
                          alignContent: 'start'
                        }}
                      >
                        {page.map((entry, slotIdx) =>
                          entry ? (
                            <SnLabelCard
                              key={entry.key}
                              item={entry.item}
                              codeMode={codeMode}
                              widthMm={a4CellSize.widthMm}
                              heightMm={a4CellSize.heightMm}
                              showBorder={showCutGuides}
                            />
                          ) : (
                            <div
                              key={`prev-empty-${pageIdx}-${slotIdx}`}
                              className="border border-dashed border-slate-200"
                              style={{ width: `${a4CellSize.widthMm}mm`, height: `${a4CellSize.heightMm}mm` }}
                            />
                          )
                        )}
                      </div>
                    </div>
                  ))}
                  {a4Pages.length > 3 && (
                    <span className="text-xs text-fg-muted">
                      Menampilkan 3 lembar pertama dari total {a4Pages.length} lembar. Semua lembar akan ikut tercetak.
                    </span>
                  )}
                </div>
              ) : (
                <div className="w-full flex flex-col items-center gap-4">
                  <div className="flex flex-wrap items-center justify-center gap-4 w-full">
                    {expandedLabels.slice(0, 12).map((entry) => (
                      <div
                        key={`prev-th-${entry.key}`}
                        className="shrink-0 overflow-hidden shadow-2xl border border-slate-700/60 bg-white rounded-sm"
                        style={{
                          width: `${thermalWidthMm * 3.7795 * previewScale}px`,
                          height: `${thermalHeightMm * 3.7795 * previewScale}px`
                        }}
                      >
                        <div
                          className="bg-white origin-top-left"
                          style={{
                            width: `${thermalWidthMm}mm`,
                            height: `${thermalHeightMm}mm`,
                            transform: `scale(${previewScale})`
                          }}
                        >
                          <SnLabelCard
                            item={entry.item}
                            codeMode={codeMode}
                            widthMm={thermalWidthMm}
                            heightMm={thermalHeightMm}
                            showBorder={false}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  {expandedLabels.length > 12 && (
                    <span className="text-xs text-fg-muted">
                      Menampilkan 12 label pertama dari total {expandedLabels.length} label. Semua label akan ikut tercetak.
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="no-print px-5 py-3 border-t border-line bg-card flex flex-wrap justify-between items-center gap-2 text-xs text-fg-muted shrink-0">
            <span>{printFooterHint}</span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-elevated border border-line text-fg-label font-semibold hover:bg-hover transition duration-150 enabled:active:shadow-soft-pressed cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>

      {createPortal(printPortal, document.body)}
    </>
  );
};
