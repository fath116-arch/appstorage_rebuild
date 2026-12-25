/**
 * Multi-Format Export Engine (PDF, CSV, Excel .xlsx, Spreadsheet .ods)
 * FieldOps IT — Unified Sidebar Export Menu
 * Enforces WIB (Asia/Jakarta) timestamps, CWE-1236 formula sanitization across all 4 formats,
 * and strict XML escaping for OpenDocument Spreadsheet (.ods) output.
 */

import ExcelJS from 'exceljs';
import { zipSync, strToU8, type Zippable } from 'fflate';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Produk } from '../services/catalogApi';
import type { CanonicalTransactionView } from '../services/activityApi';
import { sanitizeFormulaInput } from './security';
import {
  formatWibDateTime,
  getWibDateKey,
  getWibParts,
  WIB_OFFSET_MS,
} from './timezone';

export type ExportDatasetId = 'catalog' | 'stock_report' | 'mutation_audit';
export type ExportFormatId = 'pdf' | 'csv' | 'xlsx' | 'ods';
export type ExportPeriodPreset = 'week' | 'month' | 'custom';

export interface ExportPeriodRange {
  preset: ExportPeriodPreset;
  startDateKey: string; // YYYY-MM-DD (WIB)
  endDateKey: string;   // YYYY-MM-DD (WIB)
  startUtcIso: string;
  endUtcIso: string;
  label: string;
  slug: string;
}

export interface ExportColumnDef {
  header: string;
  align?: 'left' | 'center' | 'right';
  width?: number; // Excel character width hint
  pdfWeight?: number; // Relative width hint for PDF table
  kind?: 'text' | 'number' | 'status' | 'mutation';
}

export type ExportCellValue = string | number | null | undefined;

export interface TabularExportDocument {
  title: string;
  subtitle: string;
  sheetName: string;
  baseFilename: string;
  periodLabel?: string;
  columns: ExportColumnDef[];
  rows: ExportCellValue[][];
  summaryRow?: ExportCellValue[];
}

const MONTH_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

function parseDateKey(key: string): { year: number; month: number; day: number } | null {
  const m = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (!Number.isFinite(year) || month < 0 || month > 11 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatDateKeyUtc(year: number, monthZeroIdx: number, day: number): string {
  const dt = new Date(Date.UTC(year, monthZeroIdx, day));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortWibDateFromKey(key: string): string {
  const p = parseDateKey(key);
  if (!p) return key;
  return `${p.day} ${MONTH_SHORT_ID[p.month]} ${p.year}`;
}

export function getDefaultExportDateKeys(preset: ExportPeriodPreset = 'week'): {
  startDateKey: string;
  endDateKey: string;
} {
  const nowParts = getWibParts(new Date());
  if (preset === 'month') {
    const startKey = formatDateKeyUtc(nowParts.year, nowParts.month - 1, 1);
    const lastDay = new Date(Date.UTC(nowParts.year, nowParts.month, 0)).getUTCDate();
    const endKey = formatDateKeyUtc(nowParts.year, nowParts.month - 1, lastDay);
    return { startDateKey: startKey, endDateKey: endKey };
  }
  // week: Monday -> Sunday in WIB
  const daysFromMonday = (nowParts.weekday + 6) % 7;
  const startKey = formatDateKeyUtc(nowParts.year, nowParts.month - 1, nowParts.day - daysFromMonday);
  const endKey = formatDateKeyUtc(nowParts.year, nowParts.month - 1, nowParts.day - daysFromMonday + 6);
  return { startDateKey: startKey, endDateKey: endKey };
}

export function resolveExportPeriodRange(
  preset: ExportPeriodPreset,
  customStartKey: string,
  customEndKey: string
): ExportPeriodRange | null {
  const keys = preset === 'custom'
    ? { startDateKey: customStartKey, endDateKey: customEndKey }
    : getDefaultExportDateKeys(preset);

  const s = parseDateKey(keys.startDateKey);
  const e = parseDateKey(keys.endDateKey);
  if (!s || !e) return null;

  const startMs = Date.UTC(s.year, s.month, s.day, 0, 0, 0, 0) - WIB_OFFSET_MS;
  const endMs = Date.UTC(e.year, e.month, e.day, 23, 59, 59, 999) - WIB_OFFSET_MS;
  if (endMs < startMs) return null;

  let label: string;
  let slug: string;
  if (preset === 'week') {
    label = `${formatShortWibDateFromKey(keys.startDateKey)} – ${formatShortWibDateFromKey(keys.endDateKey)} (WIB)`;
    slug = `minggu-${keys.startDateKey}`;
  } else if (preset === 'month') {
    label = `${MONTH_SHORT_ID[s.month]} ${s.year} (WIB)`;
    slug = `bulan-${s.year}-${String(s.month + 1).padStart(2, '0')}`;
  } else {
    label = keys.startDateKey === keys.endDateKey
      ? `${formatShortWibDateFromKey(keys.startDateKey)} (WIB)`
      : `${formatShortWibDateFromKey(keys.startDateKey)} – ${formatShortWibDateFromKey(keys.endDateKey)} (WIB)`;
    slug = `${keys.startDateKey}_sd_${keys.endDateKey}`;
  }

  return {
    preset,
    startDateKey: keys.startDateKey,
    endDateKey: keys.endDateKey,
    startUtcIso: new Date(startMs).toISOString(),
    endUtcIso: new Date(endMs).toISOString(),
    label,
    slug,
  };
}

/**
 * Strip XML 1.0 illegal control characters and escape XML entities.
 */
function escapeXml(raw: string): string {
  // Remove disallowed control chars (keep \t, \n, \r)
  const cleaned = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeCellText(value: ExportCellValue): string {
  if (value === null || value === undefined) return '';
  return sanitizeFormulaInput(String(value));
}

function sanitizeFilename(name: string, ext: ExportFormatId): string {
  const safeBase = name
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || `fieldops-export-${getWibDateKey(new Date())}`;
  return safeBase.toLowerCase().endsWith(`.${ext}`) ? safeBase : `${safeBase}.${ext}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Defer revoke slightly so Safari/Firefox finishes reading Blob stream
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Build standardized Catalog dataset (aligned with ProductSummaryTable columns including Stok Terpakai).
 */
export function buildCatalogExportDoc(products: Produk[]): TabularExportDocument {
  const dateKey = getWibDateKey(new Date());
  const pulledAt = formatWibDateTime(new Date());

  let totalNormal = 0;
  let totalTerpakai = 0;
  let totalRusak = 0;
  let totalDipesan = 0;
  let totalKeseluruhan = 0;

  const rows: ExportCellValue[][] = products.map((p, idx) => {
    const isCable = p.mode_stok === 'roll_meter';
    const activeRolls = isCable && p.cable_summary
      ? Number(p.cable_summary.roll_utuh || 0) + Number(p.cable_summary.roll_terbuka || 0)
      : 0;
    const totalVal = isCable && p.cable_summary
      ? activeRolls
      : Number(p.stok_total ?? p.total_stok ?? 0);
    const normalVal = Number(
      p.stok_baru_normal ?? (isCable ? activeRolls : p.stok_tersedia ?? p.total_stok ?? 0)
    );
    const terpakaiVal = Number(p.stok_terpakai ?? p.stok_per_kondisi?.terpakai ?? 0);
    const rusakVal = Number(p.stok_rusak ?? 0);
    const dipesanVal = Number(p.stok_dipesan ?? 0);

    totalNormal += normalVal;
    totalTerpakai += terpakaiVal;
    totalRusak += rusakVal;
    totalDipesan += dipesanVal;
    totalKeseluruhan += totalVal;

    const unitLabel = isCable ? 'Roll' : (p.tipe_stok || 'unit');
    const modeLabel = isCable ? 'Roll/Meter' : p.mode_stok === 'jumlah' ? 'Jumlah' : 'Per ID';
    const statusUpper = String(p.status_stok || (totalVal === 0 ? 'habis' : 'aman')).toUpperCase();
    const minAlert = Number(p.threshold?.lowStockThreshold ?? 0);
    const boxesText = (p.sebaran_box || []).map((b) => `${b.box_kode}:${b.jumlah}`).join('; ') || '-';

    return [
      idx + 1,
      p.jenis_nama || '-',
      p.nama || '-',
      modeLabel,
      p.kategori_barang || 'Barang Habis Pakai',
      p.kategori === 'fast_moving' ? 'Fast Moving' : 'Recycle / Aset',
      normalVal,
      terpakaiVal,
      rusakVal,
      dipesanVal,
      totalVal,
      unitLabel,
      statusUpper,
      minAlert,
      boxesText,
    ];
  });

  return {
    title: 'LAPORAN KATALOG INVENTARIS IT',
    subtitle: `Tanggal Ditarik: ${pulledAt} | Total Produk Aktif: ${products.length}`,
    sheetName: 'Katalog Inventaris',
    baseFilename: `katalog-inventaris-${dateKey}`,
    columns: [
      { header: 'No', align: 'center', width: 6, pdfWeight: 0.5, kind: 'number' },
      { header: 'Jenis Barang', align: 'left', width: 18, pdfWeight: 1.4 },
      { header: 'Nama Produk', align: 'left', width: 28, pdfWeight: 2.2 },
      { header: 'Mode Stok', align: 'center', width: 12, pdfWeight: 0.9 },
      { header: 'Kategori', align: 'left', width: 18, pdfWeight: 1.2 },
      { header: 'Perputaran', align: 'center', width: 14, pdfWeight: 1.0 },
      { header: 'Normal', align: 'right', width: 10, pdfWeight: 0.75, kind: 'number' },
      { header: 'Terpakai', align: 'right', width: 10, pdfWeight: 0.75, kind: 'number' },
      { header: 'Rusak', align: 'right', width: 9, pdfWeight: 0.7, kind: 'number' },
      { header: 'Dipesan', align: 'right', width: 10, pdfWeight: 0.75, kind: 'number' },
      { header: 'Total', align: 'right', width: 10, pdfWeight: 0.75, kind: 'number' },
      { header: 'Satuan', align: 'center', width: 9, pdfWeight: 0.7 },
      { header: 'Status', align: 'center', width: 11, pdfWeight: 0.85, kind: 'status' },
      { header: 'Ambang Min.', align: 'right', width: 11, pdfWeight: 0.75, kind: 'number' },
      { header: 'Sebaran Box', align: 'left', width: 26, pdfWeight: 1.7 },
    ],
    rows,
    summaryRow: [
      'TOTAL',
      '', '', '', '', '',
      totalNormal,
      totalTerpakai,
      totalRusak,
      totalDipesan,
      totalKeseluruhan,
      'unit',
      '',
      '',
      '',
    ],
  };
}

/**
 * Build standardized Stock Report dataset (aligned with WeeklyReport.tsx matrix).
 */
export function buildStockReportExportDoc(
  products: Produk[],
  transactions: CanonicalTransactionView[],
  period: ExportPeriodRange
): TabularExportDocument {
  const dateKey = getWibDateKey(new Date());
  const pulledAt = formatWibDateTime(new Date());

  const inByProduk = new Map<number, number>();
  const outByProduk = new Map<number, number>();

  for (const tx of transactions) {
    if (tx.type !== 'IN' && tx.type !== 'OUT') continue;
    const details = tx.details || [];
    if (details.length > 0) {
      for (const d of details) {
        if (!d.produk_id) continue;
        const qty = Number(d.jumlah || 1);
        if (tx.type === 'IN') {
          inByProduk.set(d.produk_id, (inByProduk.get(d.produk_id) || 0) + qty);
        } else {
          outByProduk.set(d.produk_id, (outByProduk.get(d.produk_id) || 0) + qty);
        }
      }
    } else if (tx.produk_id) {
      const qty = Number(tx.quantity || 0);
      if (tx.type === 'IN') {
        inByProduk.set(tx.produk_id, (inByProduk.get(tx.produk_id) || 0) + qty);
      } else {
        outByProduk.set(tx.produk_id, (outByProduk.get(tx.produk_id) || 0) + qty);
      }
    }
  }

  let sumStart = 0;
  let sumIn = 0;
  let sumOut = 0;
  let sumEnd = 0;
  let sumReserved = 0;

  const rows: ExportCellValue[][] = products.map((p, idx) => {
    const totalIn = inByProduk.get(p.id) || 0;
    const totalOut = outByProduk.get(p.id) || 0;
    const endStock = Number(p.stok_total ?? p.total_stok ?? 0);
    const startStock = Math.max(0, endStock - totalIn + totalOut);
    const reservedStock = Number(p.stok_dipesan || 0);
    const statusUpper = String(p.status_stok || (endStock === 0 ? 'habis' : 'aman')).toUpperCase();
    const locationText = (p.sebaran_box || []).map((b) => `${b.box_kode}:${b.jumlah}`).join(', ') || '-';
    const unitLabel = p.mode_stok === 'roll_meter' ? 'Roll' : (p.tipe_stok || 'unit');

    sumStart += startStock;
    sumIn += totalIn;
    sumOut += totalOut;
    sumEnd += endStock;
    sumReserved += reservedStock;

    return [
      idx + 1,
      p.prefix_id || `PROD-${p.id}`,
      p.nama || '-',
      p.jenis_nama || '-',
      startStock,
      totalIn,
      totalOut,
      endStock,
      reservedStock,
      unitLabel,
      statusUpper,
      locationText,
    ];
  });

  return {
    title: 'LAPORAN STOK & PERGERAKAN BARANG IT',
    subtitle: `Periode: ${period.label} | Tanggal Ditarik: ${pulledAt} | Produk: ${products.length} | Mutasi: ${transactions.length}`,
    sheetName: 'Laporan Stok',
    baseFilename: `laporan-stok-${period.slug}-${dateKey}`,
    periodLabel: period.label,
    columns: [
      { header: 'No', align: 'center', width: 6, pdfWeight: 0.5, kind: 'number' },
      { header: 'SKU / Kode', align: 'left', width: 15, pdfWeight: 1.1 },
      { header: 'Nama Produk', align: 'left', width: 28, pdfWeight: 2.3 },
      { header: 'Jenis', align: 'left', width: 18, pdfWeight: 1.4 },
      { header: 'Stok Awal (Est.)', align: 'right', width: 14, pdfWeight: 0.9, kind: 'number' },
      { header: 'Masuk (+)', align: 'right', width: 11, pdfWeight: 0.8, kind: 'number' },
      { header: 'Keluar (-)', align: 'right', width: 11, pdfWeight: 0.8, kind: 'number' },
      { header: 'Stok Akhir', align: 'right', width: 11, pdfWeight: 0.85, kind: 'number' },
      { header: 'Dipesan', align: 'right', width: 10, pdfWeight: 0.75, kind: 'number' },
      { header: 'Satuan', align: 'center', width: 9, pdfWeight: 0.7 },
      { header: 'Status', align: 'center', width: 11, pdfWeight: 0.85, kind: 'status' },
      { header: 'Sebaran Box', align: 'left', width: 26, pdfWeight: 1.8 },
    ],
    rows,
    summaryRow: [
      'TOTAL',
      '', '', '',
      sumStart,
      sumIn,
      sumOut,
      sumEnd,
      sumReserved,
      'unit',
      '',
      '',
    ],
  };
}

/**
 * Build standardized Mutation Audit dataset (aligned with TransactionHistory.tsx).
 */
export function buildMutationAuditExportDoc(
  transactions: CanonicalTransactionView[],
  period: ExportPeriodRange
): TabularExportDocument {
  const dateKey = getWibDateKey(new Date());
  const pulledAt = formatWibDateTime(new Date());

  const rows: ExportCellValue[][] = transactions.map((tx, idx) => {
    const isOut = tx.type === 'OUT';
    const isIn = tx.type === 'IN';
    const typeLabel = isOut ? 'BARANG KELUAR' : isIn ? 'BARANG MASUK' : String(tx.aksi || tx.type).toUpperCase();
    const qtySigned = isOut ? -Math.abs(Number(tx.quantity || 0)) : Math.abs(Number(tx.quantity || 0));
    const firstDetail = tx.details && tx.details.length > 0 ? tx.details[0] : undefined;
    const conditionText = firstDetail?.kondisi_sesudah || firstDetail?.kondisi_sebelum || '-';
    const notesText = tx.sub_info
      ? tx.notes
        ? `${tx.notes} [${tx.sub_info}]`
        : tx.sub_info
      : tx.notes || '-';

    return [
      idx + 1,
      formatWibDateTime(tx.occurred_at || tx.waktu),
      formatWibDateTime(tx.recorded_at || tx.waktu),
      typeLabel,
      tx.item_name || '-',
      tx.item_sku || '-',
      qtySigned,
      tx.item_unit || 'unit',
      conditionText,
      tx.reference_number || '-',
      tx.actor_nama || tx.performed_by || '-',
      tx.recorded_by_nama || tx.performed_by || '-',
      tx.recipient_destination || tx.box_tujuan || tx.box_asal || '-',
      notesText,
    ];
  });

  return {
    title: 'LAPORAN AUDIT MUTASI STOK IT',
    subtitle: `Periode: ${period.label} | Tanggal Ditarik: ${pulledAt} | Total Record Mutasi: ${transactions.length} Entri`,
    sheetName: 'Audit Mutasi',
    baseFilename: `audit-mutasi-${period.slug}-${dateKey}`,
    periodLabel: period.label,
    columns: [
      { header: 'No', align: 'center', width: 6, pdfWeight: 0.45, kind: 'number' },
      { header: 'Waktu Kejadian (WIB)', align: 'center', width: 20, pdfWeight: 1.35 },
      { header: 'Waktu Dicatat (WIB)', align: 'center', width: 20, pdfWeight: 1.35 },
      { header: 'Jenis Mutasi', align: 'center', width: 15, pdfWeight: 1.05, kind: 'mutation' },
      { header: 'Nama Barang', align: 'left', width: 26, pdfWeight: 1.85 },
      { header: 'Kode / SKU', align: 'left', width: 15, pdfWeight: 1.0 },
      { header: 'Jumlah', align: 'right', width: 10, pdfWeight: 0.65, kind: 'number' },
      { header: 'Satuan', align: 'center', width: 9, pdfWeight: 0.6 },
      { header: 'Kondisi', align: 'center', width: 11, pdfWeight: 0.8 },
      { header: 'No. Referensi', align: 'left', width: 18, pdfWeight: 1.15 },
      { header: 'Pelaku', align: 'left', width: 16, pdfWeight: 1.1 },
      { header: 'Dicatat Oleh', align: 'left', width: 16, pdfWeight: 1.1 },
      { header: 'Tujuan / Box', align: 'left', width: 18, pdfWeight: 1.2 },
      { header: 'Catatan', align: 'left', width: 28, pdfWeight: 1.75 },
    ],
    rows,
  };
}

/**
 * Generate CSV string (UTF-8 BOM + CWE-1236 formula sanitization).
 */
export function generateCsvContent(doc: TabularExportDocument): string {
  const quoteCsv = (val: ExportCellValue, forceText = false): string => {
    if (val === null || val === undefined) return '""';
    if (typeof val === 'number' && Number.isFinite(val) && !forceText) {
      return String(val);
    }
    const sanitized = sanitizeCellText(val);
    return `"${sanitized.replace(/"/g, '""')}"`;
  };

  const lines: string[] = [
    doc.columns.map((c) => quoteCsv(c.header, true)).join(','),
    ...doc.rows.map((row) =>
      row.map((val, idx) => quoteCsv(val, doc.columns[idx]?.kind !== 'number')).join(',')
    ),
  ];

  if (doc.summaryRow) {
    lines.push(
      doc.summaryRow
        .map((val, idx) => quoteCsv(val, doc.columns[idx]?.kind !== 'number'))
        .join(',')
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Generate Excel (.xlsx) Uint8Array using ExcelJS.
 */
export async function generateXlsxBuffer(doc: TabularExportDocument): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FieldOps IT';
  workbook.created = new Date();

  const sheetTitle = doc.sheetName.slice(0, 31);
  const worksheet = workbook.addWorksheet(sheetTitle);

  const titleRow = worksheet.addRow([sanitizeCellText(doc.title)]);
  titleRow.font = { name: 'Segoe UI', size: 14, bold: true, color: { argb: '0F172A' } };

  const subRow = worksheet.addRow([sanitizeCellText(doc.subtitle)]);
  subRow.font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: '64748B' } };

  worksheet.addRow([]);

  const headerRow = worksheet.addRow(doc.columns.map((c) => sanitizeCellText(c.header)));
  headerRow.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFF' } };
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '0F172A' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
  });

  doc.rows.forEach((rawRow, rIdx) => {
    const safeRow = rawRow.map((val) =>
      typeof val === 'number' && Number.isFinite(val) ? val : sanitizeCellText(val)
    );
    const excelRow = worksheet.addRow(safeRow);
    excelRow.height = 20;

    doc.columns.forEach((col, cIdx) => {
      const cell = excelRow.getCell(cIdx + 1);
      cell.alignment = {
        horizontal: col.align || 'left',
        vertical: 'middle',
      };

      if (rIdx % 2 === 1) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'F8FAFC' },
        };
      }

      if (col.kind === 'status') {
        const statusUpper = String(rawRow[cIdx] ?? '').toUpperCase();
        if (statusUpper === 'HABIS') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEE2E2' } };
          cell.font = { color: { argb: '991B1B' }, bold: true };
        } else if (statusUpper === 'MENIPIS') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEF3C7' } };
          cell.font = { color: { argb: '92400E' }, bold: true };
        } else if (statusUpper === 'AMAN') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'D1FAE5' } };
          cell.font = { color: { argb: '065F46' }, bold: true };
        }
      } else if (col.kind === 'mutation') {
        const valUpper = String(rawRow[cIdx] ?? '').toUpperCase();
        if (valUpper.includes('KELUAR')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEE2E2' } };
          cell.font = { color: { argb: '991B1B' }, bold: true };
        } else if (valUpper.includes('MASUK')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'D1FAE5' } };
          cell.font = { color: { argb: '065F46' }, bold: true };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E2E8F0' } };
          cell.font = { color: { argb: '1E293B' }, bold: true };
        }
      }
    });
  });

  if (doc.summaryRow) {
    const safeSummary = doc.summaryRow.map((val) =>
      typeof val === 'number' && Number.isFinite(val) ? val : sanitizeCellText(val)
    );
    const sumRow = worksheet.addRow(safeSummary);
    sumRow.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: '0F172A' } };
    sumRow.height = 24;
    doc.columns.forEach((col, cIdx) => {
      const cell = sumRow.getCell(cIdx + 1);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E2E8F0' } };
      cell.alignment = { horizontal: col.align || 'left', vertical: 'middle' };
    });
  }

  worksheet.columns.forEach((col, idx) => {
    col.width = doc.columns[idx]?.width ?? 16;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer;
}

/**
 * Generate standards-compliant OpenDocument Spreadsheet (.ods, ODF 1.2) ZIP bytes using fflate.
 * Every text cell is formula-sanitized (CWE-1236) and XML-escaped.
 */
export function generateOdsBytes(doc: TabularExportDocument): Uint8Array {
  const safeSheetName = escapeXml(sanitizeCellText(doc.sheetName).slice(0, 31) || 'Sheet1');
  const colCount = doc.columns.length;

  const renderOdsCell = (
    value: ExportCellValue,
    styleName: string,
    forceString = false
  ): string => {
    if (typeof value === 'number' && Number.isFinite(value) && !forceString) {
      return `<table:table-cell table:style-name="${styleName}" office:value-type="float" office:value="${value}"><text:p>${value}</text:p></table:table-cell>`;
    }
    const text = escapeXml(sanitizeCellText(value));
    return `<table:table-cell table:style-name="${styleName}" office:value-type="string"><text:p>${text}</text:p></table:table-cell>`;
  };

  const columnDefsXml = doc.columns
    .map((_, idx) => `<table:table-column table:style-name="co${idx}"/>`)
    .join('');

  const colStylesXml = doc.columns
    .map((col, idx) => {
      // Rough char width -> cm conversion (~0.23 cm per char, min 1.4cm, max 8.5cm)
      const cm = Math.max(1.4, Math.min(8.5, (col.width ?? 16) * 0.23)).toFixed(2);
      return `<style:style style:name="co${idx}" style:family="table-column"><style:table-column-properties style:column-width="${cm}cm"/></style:style>`;
    })
    .join('');

  const titleRowXml =
    `<table:table-row><table:table-cell table:style-name="ceTitle" table:number-columns-spanned="${colCount}" office:value-type="string"><text:p>${escapeXml(sanitizeCellText(doc.title))}</text:p></table:table-cell>` +
    `${'<table:covered-table-cell/>'.repeat(Math.max(0, colCount - 1))}</table:table-row>`;

  const subtitleRowXml =
    `<table:table-row><table:table-cell table:style-name="ceSubtitle" table:number-columns-spanned="${colCount}" office:value-type="string"><text:p>${escapeXml(sanitizeCellText(doc.subtitle))}</text:p></table:table-cell>` +
    `${'<table:covered-table-cell/>'.repeat(Math.max(0, colCount - 1))}</table:table-row>`;

  const blankRowXml = `<table:table-row>${'<table:table-cell/>'.repeat(colCount)}</table:table-row>`;

  const headerRowXml = `<table:table-row>${doc.columns
    .map((col) => renderOdsCell(col.header, 'ceHeader', true))
    .join('')}</table:table-row>`;

  const bodyRowsXml = doc.rows
    .map((row) => {
      const cellsXml = row
        .map((val, cIdx) => {
          const align = doc.columns[cIdx]?.align || 'left';
          const styleName = align === 'right' ? 'ceRight' : align === 'center' ? 'ceCenter' : 'ceLeft';
          return renderOdsCell(val, styleName);
        })
        .join('');
      return `<table:table-row>${cellsXml}</table:table-row>`;
    })
    .join('');

  const summaryRowXml = doc.summaryRow
    ? `<table:table-row>${doc.summaryRow
        .map((val, cIdx) => {
          const align = doc.columns[cIdx]?.align || 'left';
          const styleName = align === 'right' ? 'ceSumRight' : align === 'center' ? 'ceSumCenter' : 'ceSumLeft';
          return renderOdsCell(val, styleName);
        })
        .join('')}</table:table-row>`
    : '';

  const odsHex = (argb: string): string => `${String.fromCharCode(35)}${argb}`;
  const C_DARK = odsHex('0F172A');
  const C_SUB = odsHex('475569');
  const C_WHITE = odsHex('FFFFFF');
  const C_BORDER = odsHex('CBD5E1');
  const C_SUM_BG = odsHex('E2E8F0');
  const C_SUM_BORDER = odsHex('94A3B8');

  const contentXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<office:document-content ` +
    `xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ` +
    `xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ` +
    `xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ` +
    `xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" ` +
    `xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" ` +
    `office:version="1.2">` +
    `<office:automatic-styles>` +
    colStylesXml +
    `<style:style style:name="ceTitle" style:family="table-cell"><style:text-properties fo:font-size="13pt" fo:font-weight="bold" fo:color="${C_DARK}"/></style:style>` +
    `<style:style style:name="ceSubtitle" style:family="table-cell"><style:text-properties fo:font-size="9.5pt" fo:font-style="italic" fo:color="${C_SUB}"/></style:style>` +
    `<style:style style:name="ceHeader" style:family="table-cell"><style:table-cell-properties fo:background-color="${C_DARK}" fo:border="0.5pt solid ${C_DARK}" style:vertical-align="middle"/><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-weight="bold" fo:color="${C_WHITE}" fo:font-size="9.5pt"/></style:style>` +
    `<style:style style:name="ceLeft" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid ${C_BORDER}" style:vertical-align="middle"/><style:paragraph-properties fo:text-align="start"/><style:text-properties fo:font-size="9.5pt" fo:color="${C_DARK}"/></style:style>` +
    `<style:style style:name="ceCenter" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid ${C_BORDER}" style:vertical-align="middle"/><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="9.5pt" fo:color="${C_DARK}"/></style:style>` +
    `<style:style style:name="ceRight" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid ${C_BORDER}" style:vertical-align="middle"/><style:paragraph-properties fo:text-align="end"/><style:text-properties fo:font-size="9.5pt" fo:color="${C_DARK}"/></style:style>` +
    `<style:style style:name="ceSumLeft" style:family="table-cell"><style:table-cell-properties fo:background-color="${C_SUM_BG}" fo:border="0.5pt solid ${C_SUM_BORDER}" style:vertical-align="middle"/><style:paragraph-properties fo:text-align="start"/><style:text-properties fo:font-weight="bold" fo:font-size="9.5pt" fo:color="${C_DARK}"/></style:style>` +
    `<style:style style:name="ceSumCenter" style:family="table-cell"><style:table-cell-properties fo:background-color="${C_SUM_BG}" fo:border="0.5pt solid ${C_SUM_BORDER}" style:vertical-align="middle"/><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-weight="bold" fo:font-size="9.5pt" fo:color="${C_DARK}"/></style:style>` +
    `<style:style style:name="ceSumRight" style:family="table-cell"><style:table-cell-properties fo:background-color="${C_SUM_BG}" fo:border="0.5pt solid ${C_SUM_BORDER}" style:vertical-align="middle"/><style:paragraph-properties fo:text-align="end"/><style:text-properties fo:font-weight="bold" fo:font-size="9.5pt" fo:color="${C_DARK}"/></style:style>` +
    `</office:automatic-styles>` +
    `<office:body><office:spreadsheet>` +
    `<table:table table:name="${safeSheetName}">` +
    columnDefsXml +
    titleRowXml +
    subtitleRowXml +
    blankRowXml +
    headerRowXml +
    bodyRowsXml +
    summaryRowXml +
    `</table:table>` +
    `</office:spreadsheet></office:body>` +
    `</office:document-content>`;

  const manifestXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">` +
    `<manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet" manifest:version="1.2"/>` +
    `<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>` +
    `<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>` +
    `<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>` +
    `</manifest:manifest>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" office:version="1.2">` +
    `<office:styles>` +
    `<style:default-style style:family="table-cell"><style:text-properties style:font-name="Liberation Sans"/></style:default-style>` +
    `</office:styles>` +
    `</office:document-styles>`;

  const metaXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">` +
    `<office:meta><meta:generator>FieldOps IT Exporter</meta:generator><meta:creation-date>${new Date().toISOString()}</meta:creation-date></office:meta>` +
    `</office:document-meta>`;

  // ODF spec mandates `mimetype` be stored uncompressed as first entry
  const archiveEntries: Zippable = {
    mimetype: [strToU8('application/vnd.oasis.opendocument.spreadsheet'), { level: 0 }],
    'content.xml': strToU8(contentXml),
    'styles.xml': strToU8(stylesXml),
    'meta.xml': strToU8(metaXml),
    'META-INF/manifest.xml': strToU8(manifestXml),
  };

  return zipSync(archiveEntries, { level: 6 });
}

/**
 * Generate landscape A4 PDF and trigger direct automatic download using jsPDF + jspdf-autotable.
 */
export function downloadPdfDocument(doc: TabularExportDocument): string {
  const filename = sanitizeFilename(doc.baseFilename, 'pdf');
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 10;
  const usableWidth = pageWidth - marginX * 2;

  // Brand top bar
  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, pageWidth, 16, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text(sanitizeCellText(doc.title), marginX, 7.8);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(203, 213, 225);
  pdf.text(`FieldOps IT  |  ${sanitizeCellText(doc.subtitle)}`, marginX, 12.8);

  // Relative column widths mapped to usable page width
  const totalWeight = doc.columns.reduce((sum, col) => sum + (col.pdfWeight ?? 1), 0);
  const columnStyles: Record<number, { cellWidth: number; halign: 'left' | 'center' | 'right' }> = {};
  doc.columns.forEach((col, idx) => {
    columnStyles[idx] = {
      cellWidth: ((col.pdfWeight ?? 1) / totalWeight) * usableWidth,
      halign: col.align || 'left',
    };
  });

  const head = [doc.columns.map((c) => sanitizeCellText(c.header))];
  const body = doc.rows.map((row) =>
    row.map((val) =>
      typeof val === 'number' && Number.isFinite(val)
        ? String(val)
        : sanitizeCellText(val)
    )
  );
  const foot = doc.summaryRow
    ? [
        doc.summaryRow.map((val) =>
          typeof val === 'number' && Number.isFinite(val)
            ? String(val)
            : sanitizeCellText(val)
        ),
      ]
    : undefined;

  autoTable(pdf, {
    startY: 20,
    margin: { left: marginX, right: marginX, top: 20, bottom: 12 },
    head,
    body,
    foot,
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: doc.columns.length >= 14 ? 6.2 : 7,
      cellPadding: 1.5,
      overflow: 'linebreak',
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
      textColor: [15, 23, 42],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 1.8,
    },
    footStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const col = doc.columns[data.column.index];
      if (!col) return;
      const rawText = String(data.cell.raw ?? '').toUpperCase();
      if (col.kind === 'status') {
        if (rawText === 'HABIS') {
          data.cell.styles.fillColor = [254, 226, 226];
          data.cell.styles.textColor = [153, 27, 27];
          data.cell.styles.fontStyle = 'bold';
        } else if (rawText === 'MENIPIS') {
          data.cell.styles.fillColor = [254, 243, 199];
          data.cell.styles.textColor = [146, 64, 14];
          data.cell.styles.fontStyle = 'bold';
        } else if (rawText === 'AMAN') {
          data.cell.styles.fillColor = [209, 250, 229];
          data.cell.styles.textColor = [6, 95, 70];
          data.cell.styles.fontStyle = 'bold';
        }
      } else if (col.kind === 'mutation') {
        if (rawText.includes('KELUAR')) {
          data.cell.styles.textColor = [153, 27, 27];
          data.cell.styles.fontStyle = 'bold';
        } else if (rawText.includes('MASUK')) {
          data.cell.styles.textColor = [6, 95, 70];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
    didDrawPage: (data) => {
      const totalPages = pdf.getNumberOfPages();
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        `Dicetak dari FieldOps IT pada ${formatWibDateTime(new Date())}`,
        marginX,
        pageHeight - 5
      );
      pdf.text(
        `Halaman ${data.pageNumber} dari ${totalPages}`,
        pageWidth - marginX,
        pageHeight - 5,
        { align: 'right' }
      );
    },
  });

  // Update total page count labels accurately on all pages
  const finalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= finalPages; p++) {
    pdf.setPage(p);
    pdf.setFillColor(255, 255, 255);
    pdf.rect(pageWidth - 45, pageHeight - 8.5, 36, 5, 'F');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Halaman ${p} dari ${finalPages}`, pageWidth - marginX, pageHeight - 5, {
      align: 'right',
    });
  }

  pdf.save(filename);
  return filename;
}

/**
 * Execute export download for any supported format and return the downloaded filename.
 */
export async function exportTabularDocument(
  doc: TabularExportDocument,
  format: ExportFormatId
): Promise<string> {
  if (format === 'pdf') {
    return downloadPdfDocument(doc);
  }

  const filename = sanitizeFilename(doc.baseFilename, format);

  if (format === 'csv') {
    const csv = generateCsvContent(doc);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, filename);
    return filename;
  }

  if (format === 'xlsx') {
    const buffer = await generateXlsxBuffer(doc);
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerBlobDownload(blob, filename);
    return filename;
  }

  // format === 'ods'
  const odsBytes = generateOdsBytes(doc);
  const blob = new Blob([odsBytes.buffer.slice(odsBytes.byteOffset, odsBytes.byteOffset + odsBytes.byteLength) as ArrayBuffer], {
    type: 'application/vnd.oasis.opendocument.spreadsheet',
  });
  triggerBlobDownload(blob, filename);
  return filename;
}
