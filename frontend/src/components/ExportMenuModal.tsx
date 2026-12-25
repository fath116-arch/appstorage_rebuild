/**
 * ExportMenuModal.tsx
 * Menu Export Terpadu Multi-Format (dipicu dari tombol Export di Sidebar).
 * Pilihan data terbatas pada 3 ekspor existing: Katalog Inventaris, Laporan Stok, dan Audit Mutasi.
 * Format file: PDF (.pdf unduh otomatis), CSV (.csv), Excel (.xlsx), dan Spreadsheet (.ods).
 */

import React, { useMemo, useState, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeftRight,
  BarChart3,
  CalendarRange,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Package,
  Table2,
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useToast } from '../context/ToastContext';
import { activityApi } from '../services/activityApi';
import { getErrorMessage } from '../utils/errorUtils';
import { getWibDateKey } from '../utils/timezone';
import {
  buildCatalogExportDoc,
  buildMutationAuditExportDoc,
  buildStockReportExportDoc,
  exportTabularDocument,
  getDefaultExportDateKeys,
  resolveExportPeriodRange,
  type ExportDatasetId,
  type ExportFormatId,
  type ExportPeriodPreset,
} from '../utils/multiFormatExporter';
import { Modal, ModalBody, ModalFooter, ModalHeader } from './common/Modal';
import { Button } from './common/Button';
import { AlertBanner } from './common/AlertBanner';
import { Input } from './common/FormControls';
import { SlidingTab, SlidingTabsTrack } from './common/SlidingTabs';

export interface ExportMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface DatasetOption {
  id: ExportDatasetId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  needsPeriod: boolean;
}

interface FormatOption {
  id: ExportFormatId;
  label: string;
  extension: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DATASET_OPTIONS: DatasetOption[] = [
  {
    id: 'catalog',
    label: 'Katalog Inventaris',
    description: 'Daftar produk aktif, stok Normal, Terpakai, Rusak, Dipesan, Total, & sebaran box.',
    icon: Package,
    needsPeriod: false,
  },
  {
    id: 'stock_report',
    label: 'Laporan Stok',
    description: 'Rekap stok awal estimasi, arus masuk, keluar, dan saldo akhir per periode WIB.',
    icon: BarChart3,
    needsPeriod: true,
  },
  {
    id: 'mutation_audit',
    label: 'Audit Mutasi',
    description: 'Riwayat lengkap transaksi masuk/keluar, kondisi barang, pelaku, & referensi tiket.',
    icon: ArrowLeftRight,
    needsPeriod: true,
  },
];

const FORMAT_OPTIONS: FormatOption[] = [
  {
    id: 'pdf',
    label: 'PDF',
    extension: '.pdf',
    description: 'Dokumen A4 lanskap, unduh otomatis',
    icon: FileText,
  },
  {
    id: 'csv',
    label: 'CSV',
    extension: '.csv',
    description: 'Teks koma UTF-8, siap impor ulang',
    icon: Table2,
  },
  {
    id: 'xlsx',
    label: 'Excel',
    extension: '.xlsx',
    description: 'Buku kerja Microsoft Excel terformat',
    icon: FileSpreadsheet,
  },
  {
    id: 'ods',
    label: 'Spreadsheet',
    extension: '.ods',
    description: 'OpenDocument lintas aplikasi',
    icon: FileSpreadsheet,
  },
];

const PERIOD_PRESETS: Array<{ id: ExportPeriodPreset; label: string }> = [
  { id: 'week', label: 'Minggu Ini' },
  { id: 'month', label: 'Bulan Ini' },
  { id: 'custom', label: 'Rentang Kustom' },
];

export const ExportMenuModal: React.FC<ExportMenuModalProps> = ({ isOpen, onClose }) => {
  const { products } = useInventory();
  const { showToast } = useToast();
  const reduceMotion = useReducedMotion();

  const [dataset, setDataset] = useState<ExportDatasetId>('catalog');
  const [format, setFormat] = useState<ExportFormatId>('xlsx');
  const [periodPreset, setPeriodPreset] = useState<ExportPeriodPreset>('week');
  const [customStart, setCustomStart] = useState<string>(() => getDefaultExportDateKeys('week').startDateKey);
  const [customEnd, setCustomEnd] = useState<string>(() => getDefaultExportDateKeys('week').endDateKey);
  const [isExporting, setIsExporting] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [emptyNotice, setEmptyNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setInlineError(null);
    setEmptyNotice(null);
  }, [isOpen, dataset, periodPreset, customStart, customEnd, format]);

  const selectedDataset = useMemo(
    () => DATASET_OPTIONS.find((d) => d.id === dataset) ?? DATASET_OPTIONS[0],
    [dataset]
  );

  const selectedFormat = useMemo(
    () => FORMAT_OPTIONS.find((f) => f.id === format) ?? FORMAT_OPTIONS[0],
    [format]
  );

  const resolvedPeriod = useMemo(
    () => resolveExportPeriodRange(periodPreset, customStart, customEnd),
    [periodPreset, customStart, customEnd]
  );

  const dateValidationError = useMemo(() => {
    if (!selectedDataset.needsPeriod || periodPreset !== 'custom') return null;
    if (!customStart || !customEnd) {
      return 'Pilih tanggal mulai dan tanggal selesai terlebih dahulu.';
    }
    if (customEnd < customStart) {
      return 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.';
    }
    return null;
  }, [selectedDataset.needsPeriod, periodPreset, customStart, customEnd]);

  const previewFilename = useMemo(() => {
    const todayKey = getWibDateKey(new Date());
    if (dataset === 'catalog') {
      return `katalog-inventaris-${todayKey}.${format}`;
    }
    const slug = resolvedPeriod?.slug ?? todayKey;
    const prefix = dataset === 'stock_report' ? 'laporan-stok' : 'audit-mutasi';
    return `${prefix}-${slug}-${todayKey}.${format}`;
  }, [dataset, format, resolvedPeriod]);

  const handleExport = async () => {
    setInlineError(null);
    setEmptyNotice(null);

    if (selectedDataset.needsPeriod && (!resolvedPeriod || dateValidationError)) {
      setInlineError(dateValidationError || 'Rentang tanggal tidak valid. Periksa kembali tanggal pilihan Anda.');
      return;
    }

    setIsExporting(true);
    try {
      if (dataset === 'catalog') {
        if (products.length === 0) {
          setEmptyNotice('Belum ada produk di katalog untuk diekspor. Tambahkan produk terlebih dahulu.');
          return;
        }
        const doc = buildCatalogExportDoc(products);
        const filename = await exportTabularDocument(doc, format);
        showToast(`Ekspor ${selectedDataset.label} (${selectedFormat.extension}) berhasil diunduh: ${filename}`, 'success');
        onClose();
        return;
      }

      if (!resolvedPeriod) {
        setInlineError('Rentang tanggal tidak valid.');
        return;
      }

      if (dataset === 'stock_report') {
        const rep = await activityApi.getWeeklyReport({
          dateFrom: resolvedPeriod.startUtcIso,
          dateTo: resolvedPeriod.endUtcIso,
          label: resolvedPeriod.label,
        });
        if (products.length === 0) {
          setEmptyNotice('Belum ada produk aktif pada katalog sehingga Laporan Stok kosong.');
          return;
        }
        const doc = buildStockReportExportDoc(products, rep.transactions || [], resolvedPeriod);
        const filename = await exportTabularDocument(doc, format);
        showToast(`Ekspor ${selectedDataset.label} (${selectedFormat.extension}) berhasil diunduh: ${filename}`, 'success');
        onClose();
        return;
      }

      // dataset === 'mutation_audit'
      const txList = await activityApi.getTransactions({
        dateFrom: resolvedPeriod.startUtcIso,
        dateTo: resolvedPeriod.endUtcIso,
        limit: 500,
      });
      if (txList.length === 0) {
        setEmptyNotice(
          `Belum ada catatan mutasi pada periode ${resolvedPeriod.label}. Ubah rentang tanggal untuk melihat data lain.`
        );
        return;
      }
      const doc = buildMutationAuditExportDoc(txList, resolvedPeriod);
      const filename = await exportTabularDocument(doc, format);
      showToast(
        txList.length >= 500
          ? `Ekspor Audit Mutasi (${selectedFormat.extension}) berhasil (dibatasi 500 entri terbaru): ${filename}`
          : `Ekspor ${selectedDataset.label} (${selectedFormat.extension}) berhasil diunduh: ${filename}`,
        'success'
      );
      onClose();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Ekspor berkas belum berhasil diproses. Coba beberapa saat lagi.');
      setInlineError(msg);
      showToast(msg, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const canSubmit = !isExporting && (!selectedDataset.needsPeriod || (!dateValidationError && Boolean(resolvedPeriod)));

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isExporting) onClose();
      }}
      size="lg"
      labelledBy="export-menu-modal-title"
      describedBy="export-menu-modal-desc"
    >
      <ModalHeader
        onClose={isExporting ? undefined : onClose}
        closeAriaLabel="Tutup menu export"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-accent-soft text-accent-text border border-accent-line flex items-center justify-center shrink-0">
            <Download className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 id="export-menu-modal-title" className="text-base font-semibold text-fg font-display leading-tight">
              Export Data Inventaris
            </h2>
            <p id="export-menu-modal-desc" className="text-xs text-fg-muted mt-0.5 leading-snug">
              Pilih data laporan yang tersedia dan format berkas unduhan Anda.
            </p>
          </div>
        </div>
      </ModalHeader>

      <ModalBody className="space-y-5">
        {/* Step 1: Pilih Data */}
        <section aria-labelledby="export-step-dataset" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 id="export-step-dataset" className="text-xs font-semibold text-fg-label">
              1. Pilih Data yang Ingin Diekspor
            </h3>
            <span className="text-xs text-fg-muted">3 pilihan tersedia</span>
          </div>

          <div
            role="radiogroup"
            aria-label="Pilihan data ekspor"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
          >
            {DATASET_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = dataset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setDataset(opt.id)}
                  className={`relative text-left p-3.5 rounded-2xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent flex flex-col gap-2 ${
                    active
                      ? 'bg-accent-soft border-accent-line text-fg ui-shadow-1'
                      : 'bg-inset border-line-subtle text-fg-sub hover:bg-hover hover:border-line'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-cta text-on-cta'
                          : 'bg-card text-fg-muted border border-line-subtle'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-cta text-on-cta flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-semibold text-fg leading-snug">
                      {opt.label}
                    </div>
                    <p className="text-xs text-fg-muted leading-relaxed">
                      {opt.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 1b: Filter Periode (Kondisional untuk Laporan Stok & Audit Mutasi) */}
        <AnimatePresence initial={false}>
          {selectedDataset.needsPeriod && (
            <motion.section
              key="export-period-panel"
              initial={reduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="p-4 rounded-2xl bg-inset border border-line-subtle space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-fg-label">
                    <CalendarRange className="w-4 h-4 text-fg-muted shrink-0" />
                    <span>Periode Laporan (WIB)</span>
                  </div>
                  {resolvedPeriod && (
                    <span className="text-xs font-mono text-fg-sub tabular-nums">
                      {resolvedPeriod.label}
                    </span>
                  )}
                </div>

                <SlidingTabsTrack
                  role="radiogroup"
                  ariaLabel="Pilihan periode ekspor"
                  className="grid grid-cols-3 gap-1 p-1 rounded-full bg-card border border-line-subtle text-xs font-medium"
                >
                  {PERIOD_PRESETS.map((preset) => {
                    const active = periodPreset === preset.id;
                    return (
                      <SlidingTab
                        key={preset.id}
                        active={active}
                        ariaPressed={active}
                        onClick={() => setPeriodPreset(preset.id)}
                        highlightClassName="bg-cta ui-shadow-1"
                        activeClassName="text-on-cta font-semibold"
                        inactiveClassName="text-fg-sub hover:text-fg"
                        className="py-1.5 px-2 rounded-full text-center whitespace-nowrap"
                      >
                        {preset.label}
                      </SlidingTab>
                    );
                  })}
                </SlidingTabsTrack>

                {periodPreset === 'custom' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label
                        htmlFor="export-date-start"
                        className="block text-xs font-semibold text-fg-label mb-1"
                      >
                        Tanggal Mulai (WIB)
                      </label>
                      <Input
                        id="export-date-start"
                        type="date"
                        mono
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="export-date-end"
                        className="block text-xs font-semibold text-fg-label mb-1"
                      >
                        Tanggal Selesai (WIB)
                      </label>
                      <Input
                        id="export-date-end"
                        type="date"
                        mono
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {dateValidationError && (
                  <AlertBanner variant="danger" role="alert">
                    {dateValidationError}
                  </AlertBanner>
                )}

                {dataset === 'mutation_audit' && (
                  <p className="text-xs text-fg-muted">
                    Audit Mutasi mencakup maksimal 500 entri terbaru dalam rentang tanggal yang dipilih.
                  </p>
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Step 2: Pilih Format File */}
        <section aria-labelledby="export-step-format" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 id="export-step-format" className="text-xs font-semibold text-fg-label">
              2. Pilih Format Berkas
            </h3>
            <span className="text-xs text-fg-muted">Unduhan otomatis</span>
          </div>

          <div
            role="radiogroup"
            aria-label="Pilihan format file ekspor"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
          >
            {FORMAT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = format === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setFormat(opt.id)}
                  className={`relative text-left p-3 rounded-2xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent flex flex-col gap-1.5 ${
                    active
                      ? 'bg-accent-soft border-accent-line text-fg ui-shadow-1'
                      : 'bg-inset border-line-subtle text-fg-sub hover:bg-hover hover:border-line'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-cta text-on-cta'
                          : 'bg-card text-fg-muted border border-line-subtle'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-fg-muted">
                      {opt.extension}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-fg leading-snug">
                    {opt.label}
                  </div>
                  <p className="text-xs text-fg-muted leading-snug">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Pratinjau Ringkas Nama Berkas & Data */}
        <div className="p-3.5 rounded-2xl bg-inset border border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="min-w-0 space-y-0.5">
            <div className="text-fg-muted font-medium">Nama berkas unduhan</div>
            <div className="font-mono text-fg font-semibold truncate">
              {previewFilename}
            </div>
          </div>
          {dataset === 'catalog' && (
            <div className="text-fg-sub shrink-0 sm:text-right tabular-nums">
              <span className="font-semibold text-fg">{products.length}</span> produk aktif
            </div>
          )}
        </div>

        {emptyNotice && (
          <AlertBanner variant="warning" role="status">
            {emptyNotice}
          </AlertBanner>
        )}

        {inlineError && (
          <AlertBanner variant="danger" role="alert">
            {inlineError}
          </AlertBanner>
        )}
      </ModalBody>

      <ModalFooter className="flex-col-reverse sm:flex-row sm:justify-between gap-2">
        <span className="text-xs text-fg-muted">
          Teks sel diamankan otomatis terhadap injeksi formula.
        </span>
        <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={onClose}
            disabled={isExporting}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="primary"
            size="md"
            loading={isExporting}
            disabled={!canSubmit}
            leftIcon={<Download className="w-4 h-4" />}
            onClick={() => void handleExport()}
          >
            {isExporting ? 'Menyiapkan Berkas...' : `Unduh ${selectedFormat.extension.toUpperCase()}`}
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  );
};
export default ExportMenuModal;
