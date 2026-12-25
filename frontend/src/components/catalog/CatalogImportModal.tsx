/**
 * Catalog & Initial Stock Bulk Import Modal (Excel .xlsx/.csv & Public Google Spreadsheet)
 * FieldOps IT v1.4.0 — Produk-Only Model
 */

import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  Link2,
  CheckCircle2,
  ArrowRight,
  Layers,
  Info
} from 'lucide-react';
import { catalogApi } from '../../services/catalogApi';
import { useInventory } from '../../context/InventoryContext';
import { AlertBanner } from '../common/AlertBanner';
import { Button } from '../common/Button';
import { Input } from '../common/FormControls';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../common/Modal';
import { Radio } from '../common/Radio';
import { Table, THead, TBody, Tr, Th, Td } from '../common/Table';
import { Segmented } from '../common/Tabs';

interface CatalogImportModalProps {
  isOpen: boolean;
  initialMode?: 'xlsx' | 'csv';
  onClose: () => void;
  onImported: () => Promise<void> | void;
}

type ImportPreviewData = Awaited<ReturnType<typeof catalogApi.previewImport>>;

export const CatalogImportModal: React.FC<CatalogImportModalProps> = ({
  isOpen,
  initialMode = 'xlsx',
  onClose,
  onImported
}) => {
  const { showToast } = useInventory();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceType, setSourceType] = useState<'file' | 'google_sheet'>('file');
  const [selectedFile, setSelectedFile] = useState<{ name: string; base64: string; size: number } | null>(null);
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [conflictMode, setConflictMode] = useState<'add_stock_only' | 'skip_existing'>('add_stock_only');

  const [previewData, setPreviewData] = useState<ImportPreviewData | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [downloadingCsvTemplate, setDownloadingCsvTemplate] = useState(false);
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const isCsvMode = initialMode === 'csv';

  const resetAllAndClose = () => {
    setPreviewData(null);
    setErrorMsg(null);
    setSelectedFile(null);
    setGoogleSheetUrl('');
    onClose();
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    setErrorMsg(null);
    try {
      await catalogApi.downloadImportTemplate();
      showToast('Template Excel (.xlsx) berhasil diunduh.', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Template impor belum bisa diunduh. Coba lagi.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleDownloadCsvTemplate = async () => {
    setDownloadingCsvTemplate(true);
    setErrorMsg(null);
    try {
      await catalogApi.downloadCsvImportTemplate();
      showToast('Template CSV (.csv) berhasil diunduh.', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Template CSV belum bisa diunduh. Coba lagi.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setDownloadingCsvTemplate(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setErrorMsg(null);
    setPreviewData(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
      setErrorMsg('Format berkas tidak didukung. Gunakan berkas Excel (.xlsx) atau CSV (.csv).');
      setSelectedFile(null);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawResult = typeof reader.result === 'string' ? reader.result : '';
      const base64 = rawResult.includes(',') ? rawResult.split(',')[1] : rawResult;
      if (!base64) {
        setErrorMsg('Gagal membaca isi berkas.');
        return;
      }
      setSelectedFile({
        name: file.name,
        base64,
        size: file.size
      });
    };
    reader.onerror = () => {
      setErrorMsg('Terjadi kesalahan saat membaca berkas dari perangkat.');
    };
    reader.readAsDataURL(file);
  };

  const handlePreview = async () => {
    setErrorMsg(null);
    if (sourceType === 'file' && !selectedFile) {
      setErrorMsg('Pilih berkas .xlsx atau .csv terlebih dahulu.');
      return;
    }
    if (sourceType === 'google_sheet' && !googleSheetUrl.trim()) {
      setErrorMsg('Tempel tautan Google Spreadsheet publik terlebih dahulu.');
      return;
    }

    setValidating(true);
    try {
      const res = await catalogApi.previewImport({
        sourceType,
        fileBase64: sourceType === 'file' ? selectedFile?.base64 : undefined,
        fileName: sourceType === 'file' ? selectedFile?.name : undefined,
        googleSheetUrl: sourceType === 'google_sheet' ? googleSheetUrl.trim() : undefined,
        conflictMode
      });
      setPreviewData(res);
      if (res.totalRows === 0) {
        setErrorMsg('Tidak ada baris data yang ditemukan pada sumber tersebut.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memvalidasi data impor.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setValidating(false);
    }
  };

  const handleCommit = async () => {
    if (!previewData) return;
    const rowsToCommit = previewData.rows.filter(
      (r) => r.rowState === 'new' || r.rowState === 'existing_add_stock'
    );
    if (rowsToCommit.length === 0) {
      setErrorMsg('Tidak ada baris valid yang siap diimpor. Periksa status error/lewati.');
      return;
    }

    setCommitting(true);
    setErrorMsg(null);
    try {
      const result = await catalogApi.commitImport({
        rows: previewData.rows.filter((r) => r.rowState !== 'error'),
        conflictMode,
        sourceLabel: previewData.sourceLabel
      });

      showToast(result.message || 'Impor katalog & stok awal berhasil dijalankan.', 'success');
      await onImported();
      resetAllAndClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengeksekusi impor ke database.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setCommitting(false);
    }
  };

  const actionableCount = previewData
    ? previewData.rows.filter((r) => r.rowState === 'new' || r.rowState === 'existing_add_stock').length
    : 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={resetAllAndClose}
      size="xl"
      className="!max-w-5xl"
      closeOnBackdrop={false}
      closeOnEsc={false}
      labelledBy="catalog-import-modal-title"
    >
      <ModalHeader onClose={resetAllAndClose}>
        <div className="flex items-center gap-3">
          <div className="p-2.5 ui-icon-tile border rounded-[0.75rem]">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <h3 id="catalog-import-modal-title" className="font-semibold text-fg text-base sm:text-lg">
              {isCsvMode
                ? 'Impor CSV Katalog & Stok Awal'
                : 'Impor Katalog, Box & Stok Awal (Excel / CSV / Google Spreadsheet)'}
            </h3>
            <p className="text-xs text-fg-muted mt-0.5">
              Buat kategori, produk, aturan ID, kondisi barang (Normal / Terpakai / Rusak), Storage Box, dan stok awal secara massal.
            </p>
          </div>
        </div>
      </ModalHeader>

      <ModalBody className="space-y-4 text-xs">
        {/* Step 1: Unduh Template */}
        <div className="p-3.5 rounded-[var(--radius-inner)] ui-surface-modal-sub border border-line-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-semibold text-fg flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-[0.25rem] bg-inset border border-line text-fg-label font-mono text-xs font-semibold">
                1
              </span>
              <span>Unduh Template Resmi Terlebih Dahulu</span>
            </div>
            <p className="text-fg-muted leading-relaxed">
              Template mencakup kolom standar produk, <code>Mode_Stok</code> (<code>per_id</code>/<code>jumlah</code>/<code>roll_meter</code>), <code>Kondisi</code> (<code>Normal</code>/<code>Terpakai</code>/<code>Rusak</code>), <code>Catatan_Kondisi</code>, dan <code>Daftar_Serial_Number</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant={isCsvMode ? 'accent-soft' : 'outline'}
              size="md"
              loading={downloadingCsvTemplate}
              onClick={handleDownloadCsvTemplate}
              leftIcon={<Download className="w-4 h-4" />}
              className="shrink-0"
            >
              {downloadingCsvTemplate ? 'Mengunduh...' : 'Template CSV (.csv)'}
            </Button>

            <Button
              variant={isCsvMode ? 'outline' : 'accent-soft'}
              size="md"
              loading={downloadingTemplate}
              onClick={handleDownloadTemplate}
              leftIcon={<Download className="w-4 h-4" />}
              className="shrink-0"
            >
              {downloadingTemplate ? 'Mengunduh...' : 'Template Excel (.xlsx)'}
            </Button>
          </div>
        </div>

        {/* Step 2: Pilih Sumber & Mode Konflik */}
        <div className="p-3.5 rounded-[var(--radius-inner)] ui-surface-modal-sub border border-line-subtle space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="font-semibold text-fg flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-[0.25rem] bg-inset border border-line text-fg-label font-mono text-xs font-semibold">
                2
              </span>
              <span>Pilih Sumber Data &amp; Aturan Data Ganda</span>
            </div>

            <Segmented<'file' | 'google_sheet'>
              surface="inset"
              size="sm"
              ariaLabel="Sumber data impor"
              className="self-start sm:self-auto"
              itemClassName="!px-3"
              value={sourceType}
              onChange={(nextSource) => {
                setSourceType(nextSource);
                setPreviewData(null);
                setErrorMsg(null);
              }}
              items={[
                {
                  value: 'file',
                  label: 'Unggah Berkas (.xlsx / .csv)',
                  icon: <Upload className="w-3.5 h-3.5" />
                },
                {
                  value: 'google_sheet',
                  label: 'Tautan Google Spreadsheet Publik',
                  icon: <Link2 className="w-3.5 h-3.5" />
                }
              ]}
            />
          </div>

          {sourceType === 'file' ? (
            <div className="p-3 rounded-[0.25rem] border border-dashed border-line bg-inset flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-semibold text-fg-label">
                    {selectedFile
                      ? selectedFile.name
                      : isCsvMode
                      ? 'Pilih berkas CSV (.csv) atau Excel (.xlsx)'
                      : 'Pilih berkas Excel (.xlsx) atau CSV (.csv)'}
                  </div>
                  <div className="text-xs text-fg-muted">
                    {selectedFile
                      ? `Ukuran berkas: ${(selectedFile.size / 1024).toFixed(1)} KB · Siap divalidasi`
                      : 'Maksimal 5 MB. Pastikan baris header sesuai dengan template resmi.'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={isCsvMode ? '.csv,.xlsx' : '.xlsx,.csv'}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <Button
                    variant="outline"
                    size="md"
                    onClick={() => fileInputRef.current?.click()}
                    leftIcon={<Upload className="w-3.5 h-3.5" />}
                  >
                    {selectedFile ? 'Ganti Berkas' : 'Pilih Berkas'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block font-semibold text-fg-label">
                  URL Google Spreadsheet (Pastikan akses disetel: &quot;Siapa saja yang memiliki tautan dapat melihat&quot;)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    mono
                    type="url"
                    placeholder="https://docs.google.com/spreadsheets/d/1ABC.../edit?usp=sharing"
                    value={googleSheetUrl}
                    onChange={(e) => {
                      setGoogleSheetUrl(e.target.value);
                      setPreviewData(null);
                    }}
                    className="flex-1 min-w-0"
                  />
                </div>
                <p className="text-xs text-fg-muted flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-info shrink-0" />
                  <span>Jika URL memiliki parameter <code>#gid=...</code>, tab sheet tersebut otomatis diambil saat validasi.</span>
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-line-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="font-semibold text-fg-label block">
                  Jika Produk sudah ada di katalog:
                </span>
                <div className="flex flex-wrap items-center gap-4">
                  <Radio
                    size="sm"
                    name="importConflictMode"
                    checked={conflictMode === 'add_stock_only'}
                    onChange={() => {
                      setConflictMode('add_stock_only');
                      setPreviewData(null);
                    }}
                    label="Tambahkan stok awal ke produk yang sudah ada"
                    labelClassName="text-fg-label"
                  />
                  <Radio
                    size="sm"
                    name="importConflictMode"
                    checked={conflictMode === 'skip_existing'}
                    onChange={() => {
                      setConflictMode('skip_existing');
                      setPreviewData(null);
                    }}
                    label="Lewati baris yang sudah ada"
                    labelClassName="text-fg-label"
                  />
                </div>
              </div>

              <Button
                variant="primary"
                size="md"
                loading={validating}
                disabled={sourceType === 'file' ? !selectedFile : !googleSheetUrl.trim()}
                onClick={handlePreview}
                leftIcon={<Layers className="w-4 h-4" />}
                className="shrink-0 !font-semibold"
              >
                {validating ? 'Memvalidasi...' : 'Pratinjau & Validasi Data'}
              </Button>
            </div>
          </div>

          {errorMsg && (
            <AlertBanner variant="danger" className="font-medium">
              {errorMsg}
            </AlertBanner>
          )}

          {/* Step 3: Pratinjau Hasil Validasi */}
          {previewData && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div className="p-3 rounded-[var(--radius-inner)] ui-surface-modal-sub border border-line-subtle">
                  <span className="text-xs font-semibold text-fg-muted block">Total Baris</span>
                  <span className="text-base font-semibold text-fg font-mono tabular-nums">{previewData.totalRows}</span>
                </div>
                <div className="p-3 rounded-[var(--radius-inner)] bg-success-soft border border-success-line">
                  <span className="text-xs font-semibold text-success block">Item Baru</span>
                  <span className="text-base font-semibold text-success font-mono tabular-nums">{previewData.newCatalogItems}</span>
                </div>
                <div className="p-3 rounded-[var(--radius-inner)] bg-info-soft border border-info-line">
                  <span className="text-xs font-semibold text-info block">Tambah Stok</span>
                  <span className="text-base font-semibold text-info font-mono tabular-nums">{previewData.existingCatalogItems}</span>
                </div>
                <div className="p-3 rounded-[var(--radius-inner)] ui-surface-modal-sub border border-line-subtle">
                  <span className="text-xs font-semibold text-fg-muted block">Valid Siap</span>
                  <span className="text-base font-semibold text-fg font-mono tabular-nums">{previewData.validRows}</span>
                </div>
                <div className="p-3 rounded-[var(--radius-inner)] bg-danger-soft border border-danger-line">
                  <span className="text-xs font-semibold text-danger block">Error Baris</span>
                  <span className="text-base font-semibold text-danger font-mono tabular-nums">{previewData.errorRows}</span>
                </div>
                <div className="p-3 rounded-[var(--radius-inner)] bg-warning-soft border border-warning-line">
                  <span className="text-xs font-semibold text-warning block">Total Unit Stok</span>
                  <span className="text-base font-semibold text-warning font-mono tabular-nums">+{previewData.totalStockToAdd}</span>
                </div>
              </div>

              <div className="border border-line bg-surface-nested rounded-[var(--radius-inner)] overflow-hidden">
                <Table size="sm" scrollClassName="max-h-72 overflow-y-auto">
                  <THead sticky className="text-xs font-semibold">
                    <Tr hoverable={false}>
                      <Th>Baris</Th>
                      <Th>Status</Th>
                      <Th>Kategori</Th>
                      <Th>Produk &amp; Mode</Th>
                      <Th>Aturan ID</Th>
                      <Th>Box</Th>
                      <Th>Kondisi</Th>
                      <Th align="right">Stok Awal</Th>
                      <Th>Catatan Validasi</Th>
                    </Tr>
                  </THead>
                  <TBody className="text-xs">
                    {previewData.rows.map((row) => {
                      const statusTextClass =
                        row.rowState === 'new'
                          ? 'text-success'
                          : row.rowState === 'existing_add_stock'
                          ? 'text-info'
                          : row.rowState === 'skip'
                          ? 'text-warning'
                          : 'text-danger';
                      const badgeText =
                        row.rowState === 'new'
                          ? 'Baru'
                          : row.rowState === 'existing_add_stock'
                          ? 'Tambah Stok'
                          : row.rowState === 'skip'
                          ? 'Lewati'
                          : 'Error';

                      return (
                        <Tr
                          key={row.rowNumber}
                          hoverable={row.rowState !== 'error'}
                          className={row.rowState === 'error' ? 'bg-danger-soft' : ''}
                        >
                          <Td mono className="text-fg-muted">#{row.rowNumber}</Td>
                          <Td nowrap className={`font-semibold ${statusTextClass}`}>
                            {badgeText}
                          </Td>
                          <Td className="text-fg-label">{row.kategori || '-'}</Td>
                          <Td>
                            <div className="font-semibold text-fg">{row.produk || '-'}</div>
                            <div className="text-xs text-fg-muted font-mono">
                              {row.modeStok === 'roll_meter'
                                ? `Roll Kabel (${row.rollLengthDefault || 1000}m/roll)`
                                : row.modeStok === 'jumlah'
                                ? 'Stok Jumlah'
                                : 'Ber-ID'}{' '}
                              · {row.satuan}
                            </div>
                          </Td>
                          <Td className="font-mono text-fg-sub">
                            <div>
                              {row.sumberId}
                              {row.prefixId ? ` (${row.prefixId})` : ''}
                            </div>
                            {row.polaId && (
                              <div className="text-xs text-fg-muted truncate max-w-[160px]" title={row.polaId}>
                                Pola ID: {row.polaId}
                              </div>
                            )}
                          </Td>
                          <Td mono className="font-semibold text-fg-label">
                            {row.kodeBox || '-'}
                          </Td>
                          <Td nowrap>
                            <span
                              className={`font-semibold ${
                                row.kondisi === 'Rusak'
                                  ? 'text-danger'
                                  : row.kondisi === 'Terpakai' || row.kondisi === 'Perlu Perbaikan'
                                  ? 'text-warning'
                                  : 'text-success'
                              }`}
                            >
                              {row.kondisi === 'Baik' || !row.kondisi ? 'Normal' : row.kondisi}
                            </span>
                            {row.catatanKondisi && (
                              <span className="block text-xs text-fg-muted truncate max-w-[140px]" title={row.catatanKondisi}>
                                {row.catatanKondisi}
                              </span>
                            )}
                          </Td>
                          <Td align="right" mono className="font-semibold text-fg">
                            {row.stokAwal}
                            {row.serialNumbers.length > 0 && (
                              <span className="block text-xs text-fg-muted font-sans font-normal">
                                {row.serialNumbers.length} SN
                              </span>
                            )}
                          </Td>
                          <Td className="text-fg-sub max-w-xs">
                            {row.messages.length > 0 ? row.messages.join(' ') : 'Siap diimpor'}
                          </Td>
                        </Tr>
                      );
                    })}
                  </TBody>
                </Table>
              </div>
            </div>
          )}
      </ModalBody>

      <ModalFooter className="flex-col sm:flex-row !items-stretch sm:!items-center !justify-between gap-3 text-xs">
        <div className="text-fg-muted">
          {previewData
            ? `Sumber: ${previewData.sourceLabel} · ${actionableCount} baris siap diproses${previewData.errorRows > 0 ? ` (${previewData.errorRows} baris error akan diabaikan)` : ''}.`
            : 'Lakukan pratinjau validasi untuk melihat data sebelum disimpan ke database.'}
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
          <Button
            variant="secondary"
            size="md"
            onClick={resetAllAndClose}
            className="!font-medium"
          >
            Tutup
          </Button>
          <Button
            variant="accent"
            size="md"
            loading={committing}
            disabled={actionableCount === 0}
            onClick={handleCommit}
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            className="!font-semibold"
          >
            {committing ? 'Mengimpor...' : `Konfirmasi & Impor (${actionableCount})`}
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  );
};
