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
  X,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  Layers,
  Info
} from 'lucide-react';
import { catalogApi } from '../../services/catalogApi';
import { useInventory } from '../../context/InventoryContext';

interface CatalogImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => Promise<void> | void;
}

type ImportPreviewData = Awaited<ReturnType<typeof catalogApi.previewImport>>;

export const CatalogImportModal: React.FC<CatalogImportModalProps> = ({
  isOpen,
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
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
      <div className="ui-surface-modal rounded-3xl border border-slate-200 max-w-5xl w-full p-5 space-y-5 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-600/50 pb-3.5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-[0.75rem]">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base sm:text-lg">
                Impor Katalog, Box &amp; Stok Awal (Excel / Google Spreadsheet)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Buat kategori, produk, aturan ID, Storage Box, dan stok awal secara massal menggunakan format standar FieldOps IT.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetAllAndClose}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
          {/* Step 1: Unduh Template */}
          <div className="p-3.5 rounded-[0.75rem] bg-slate-50 ui-surface-modal-sub border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-[0.25rem] bg-emerald-600 text-white font-mono text-[11px] font-bold">
                  1
                </span>
                <span>Unduh Template Resmi Terlebih Dahulu</span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                Template berisi sheet <strong>Data_Barang</strong> (kolom standar produk, mode stok <code>per_id</code>/<code>jumlah</code>/<code>roll_meter</code>, <strong>Pola_ID</strong>) dan sheet <strong>Panduan_Isi</strong>. Isi <strong>satu baris per produk</strong> lengkap dengan <code>Daftar_Serial_Number</code> bila ber-ID, lalu unggah Excel/CSV atau tautkan Google Sheets.
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate}
              className="px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full transition-colors flex items-center gap-2 shrink-0 disabled:opacity-50 whitespace-nowrap ui-shadow-1"
            >
              {downloadingTemplate ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>{downloadingTemplate ? 'Mengunduh...' : 'Unduh Template Excel (.xlsx)'}</span>
            </button>
          </div>

          {/* Step 2: Pilih Sumber & Mode Konflik */}
          <div className="p-3.5 rounded-[0.75rem] bg-white ui-surface-modal-sub border border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-[0.25rem] bg-slate-900 dark:bg-emerald-600 text-white font-mono text-[11px] font-bold">
                  2
                </span>
                <span>Pilih Sumber Data &amp; Aturan Data Ganda</span>
              </div>

              <div className="inline-flex rounded-full bg-slate-100 dark:bg-[#252e3c] p-1 gap-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setSourceType('file');
                    setPreviewData(null);
                    setErrorMsg(null);
                  }}
                  className={`px-3 py-1.5 rounded-full font-semibold flex items-center gap-1.5 transition-colors ${
                    sourceType === 'file'
                      ? 'bg-white dark:bg-[#3a465c] text-slate-900 dark:text-white ui-shadow-1'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Unggah Berkas (.xlsx / .csv)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceType('google_sheet');
                    setPreviewData(null);
                    setErrorMsg(null);
                  }}
                  className={`px-3 py-1.5 rounded-full font-semibold flex items-center gap-1.5 transition-colors ${
                    sourceType === 'google_sheet'
                      ? 'bg-white dark:bg-[#3a465c] text-slate-900 dark:text-white ui-shadow-1'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Tautan Google Spreadsheet Publik</span>
                </button>
              </div>
            </div>

            {sourceType === 'file' ? (
              <div className="p-3 rounded-[0.25rem] border border-dashed border-slate-300 dark:border-slate-600/60 bg-slate-50/60 dark:bg-[#2a3445] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedFile ? selectedFile.name : 'Pilih berkas Excel (.xlsx) atau CSV (.csv)'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedFile
                      ? `Ukuran berkas: ${(selectedFile.size / 1024).toFixed(1)} KB — Siap divalidasi`
                      : 'Maksimal 5 MB. Pastikan baris header sesuai dengan template resmi.'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#3a465c] border border-slate-300 dark:border-slate-600/60 hover:bg-slate-100 dark:hover:bg-[#44526b] rounded-full transition-colors flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{selectedFile ? 'Ganti Berkas' : 'Pilih Berkas'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300">
                  URL Google Spreadsheet (Pastikan akses disetel: &quot;Siapa saja yang memiliki tautan dapat melihat&quot;)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    placeholder="https://docs.google.com/spreadsheets/d/1ABC.../edit?usp=sharing"
                    value={googleSheetUrl}
                    onChange={(e) => {
                      setGoogleSheetUrl(e.target.value);
                      setPreviewData(null);
                    }}
                    className="flex-1 px-4 py-2 bg-slate-50 dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-mono focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>Jika URL memiliki parameter <code>#gid=...</code>, tab sheet tersebut otomatis diambil saat validasi.</span>
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-600/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300 block">
                  Jika Produk sudah ada di katalog:
                </span>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="radio"
                      name="importConflictMode"
                      checked={conflictMode === 'add_stock_only'}
                      onChange={() => {
                        setConflictMode('add_stock_only');
                        setPreviewData(null);
                      }}
                    />
                    <span>Tambahkan stok awal ke produk yang sudah ada</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="radio"
                      name="importConflictMode"
                      checked={conflictMode === 'skip_existing'}
                      onChange={() => {
                        setConflictMode('skip_existing');
                        setPreviewData(null);
                      }}
                    />
                    <span>Lewati baris yang sudah ada</span>
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePreview}
                disabled={validating || (sourceType === 'file' ? !selectedFile : !googleSheetUrl.trim())}
                className="px-4 py-2 font-bold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full ui-shadow-1 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {validating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                <span>{validating ? 'Memvalidasi...' : 'Pratinjau & Validasi Data'}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-[0.75rem] bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-700/50 text-rose-700 dark:text-rose-300 flex items-start gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 3: Pratinjau Hasil Validasi */}
          {previewData && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div className="p-3 rounded-[0.75rem] ui-surface-modal-sub border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Total Baris</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums">{previewData.totalRows}</span>
                </div>
                <div className="p-3 rounded-[0.75rem] bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-700/50">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">Item Baru</span>
                  <span className="text-base font-bold text-emerald-800 dark:text-emerald-300 font-mono tabular-nums">{previewData.newCatalogItems}</span>
                </div>
                <div className="p-3 rounded-[0.75rem] bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-700/50">
                  <span className="text-[10px] uppercase font-bold text-sky-700 dark:text-sky-400 block">Tambah Stok</span>
                  <span className="text-base font-bold text-sky-800 dark:text-sky-300 font-mono tabular-nums">{previewData.existingCatalogItems}</span>
                </div>
                <div className="p-3 rounded-[0.75rem] ui-surface-modal-sub border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Valid Siap</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums">{previewData.validRows}</span>
                </div>
                <div className="p-3 rounded-[0.75rem] bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-700/50">
                  <span className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-400 block">Error Baris</span>
                  <span className="text-base font-bold text-rose-700 dark:text-rose-300 font-mono tabular-nums">{previewData.errorRows}</span>
                </div>
                <div className="p-3 rounded-[0.75rem] bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/50">
                  <span className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400 block">Total Unit Stok</span>
                  <span className="text-base font-bold text-amber-800 dark:text-amber-300 font-mono tabular-nums">+{previewData.totalStockToAdd}</span>
                </div>
              </div>

              <div className="border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] rounded-[0.75rem] overflow-hidden">
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-100 dark:bg-[#2c3648] text-slate-600 dark:text-slate-300 text-[11px] font-bold uppercase sticky top-0 z-10 border-b border-slate-200 dark:border-slate-600/50">
                      <tr>
                        <th className="p-2.5">Baris</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5">Kategori</th>
                        <th className="p-2.5">Produk &amp; Mode</th>
                        <th className="p-2.5">Aturan ID</th>
                        <th className="p-2.5">Box</th>
                        <th className="p-2.5 text-right">Stok Awal</th>
                        <th className="p-2.5">Catatan Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40 text-[11px]">
                      {previewData.rows.map((row) => {
                        const statusTextClass =
                          row.rowState === 'new'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : row.rowState === 'existing_add_stock'
                            ? 'text-sky-700 dark:text-sky-400'
                            : row.rowState === 'skip'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400';
                        const badgeText =
                          row.rowState === 'new'
                            ? 'Baru'
                            : row.rowState === 'existing_add_stock'
                            ? 'Tambah Stok'
                            : row.rowState === 'skip'
                            ? 'Lewati'
                            : 'Error';

                        return (
                          <tr
                            key={row.rowNumber}
                            className={row.rowState === 'error' ? 'bg-rose-50/40 dark:bg-rose-950/25' : 'hover:bg-slate-50 dark:hover:bg-[#3a465c]/60 transition-colors'}
                          >
                            <td className="p-2.5 font-mono text-slate-500 dark:text-slate-400">#{row.rowNumber}</td>
                            <td className={`p-2.5 font-semibold whitespace-nowrap ${statusTextClass}`}>
                              {badgeText}
                            </td>
                            <td className="p-2.5 text-slate-700 dark:text-slate-300">{row.kategori || '-'}</td>
                            <td className="p-2.5">
                              <div className="font-bold text-slate-900 dark:text-white">{row.produk || '-'}</div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                {row.modeStok === 'roll_meter'
                                  ? `Roll Kabel (${row.rollLengthDefault || 1000}m/roll)`
                                  : row.modeStok === 'jumlah'
                                  ? 'Stok Jumlah'
                                  : 'Ber-ID'}{' '}
                                · {row.satuan}
                              </div>
                            </td>
                            <td className="p-2.5 font-mono text-slate-600 dark:text-slate-300">
                              <div>
                                {row.sumberId}
                                {row.prefixId ? ` (${row.prefixId})` : ''}
                              </div>
                              {row.polaId && (
                                <div className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate max-w-[160px]" title={row.polaId}>
                                  Pola ID: {row.polaId}
                                </div>
                              )}
                            </td>
                            <td className="p-2.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                              {row.kodeBox || '-'}
                            </td>
                            <td className="p-2.5 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                              {row.stokAwal}
                              {row.serialNumbers.length > 0 && (
                                <span className="block text-[9px] text-emerald-600 dark:text-emerald-400 font-normal">
                                  {row.serialNumbers.length} SN
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-slate-600 dark:text-slate-300 max-w-xs">
                              {row.messages.length > 0 ? row.messages.join(' ') : 'Siap diimpor'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-600/50 shrink-0 text-xs">
          <div className="text-slate-500 dark:text-slate-400">
            {previewData
              ? `Sumber: ${previewData.sourceLabel} · ${actionableCount} baris siap diproses${previewData.errorRows > 0 ? ` (${previewData.errorRows} baris error akan diabaikan)` : ''}.`
              : 'Lakukan pratinjau validasi untuk melihat data sebelum disimpan ke database.'}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={resetAllAndClose}
              className="px-4 py-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#3a465c] hover:bg-slate-200 dark:hover:bg-[#44526b] rounded-full font-medium transition-colors"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleCommit}
              disabled={committing || actionableCount === 0}
              className="px-4 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full ui-shadow-1 flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap transition-colors"
            >
              {committing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{committing ? 'Mengimpor...' : `Konfirmasi & Impor (${actionableCount})`}</span>
              {!committing && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
