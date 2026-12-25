/**
 * Catalog & Initial Stock Import Service (Excel .xlsx / .csv & Public Google Spreadsheet)
 * FieldOps IT v1.4.0 Produk-Only Model
 */

import crypto from 'crypto';
import ExcelJS from 'exceljs';
import { executeQuery, runTransaction } from '../db/database';
import { ActivityDetailInput, ActivityLogService } from './activityLogService';
import { ItemCondition, normalizeItemCondition, StockService } from './stockService';
import { demoModeSqlPredicate, getActiveDemoFlag, isDemoModeEnabled } from '../utils/demoMode';
import { sanitizeFormulaInput } from '../utils/security';

export type ImportConflictMode = 'add_stock_only' | 'skip_existing';

export interface ParsedImportRow {
  rowNumber: number;
  kategori: string;
  produk: string;
  kategoriBarang: 'Alat' | 'Barang Habis Pakai';
  perputaran: 'fast_moving' | 'recycle';
  satuan: string;
  modeStok: 'per_id' | 'jumlah' | 'roll_meter';
  rollLengthDefault: number | null;
  sumberId: 'tanpa_id' | 'manual' | 'otomatis' | 'scan_sn';
  prefixId: string | null;
  polaId: string | null;
  kodeBox: string | null;
  stokAwal: number;
  kondisi?: ItemCondition;
  catatanKondisi?: string | null;
  serialNumbers: string[];
  rowState: 'new' | 'existing_add_stock' | 'skip' | 'error';
  messages: string[];
}

export interface ImportPreviewResult {
  sourceLabel: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  newCatalogItems: number;
  existingCatalogItems: number;
  totalStockToAdd: number;
  rows: ParsedImportRow[];
}

export interface ImportCommitResult {
  success: boolean;
  message: string;
  createdJenis: number;
  createdProduk: number;
  createdBoxes: number;
  addedStockUnits: number;
  skippedRows: number;
}

const HEADER_ALIASES: Record<string, string> = {
  kategori: 'kategori',
  jenis: 'kategori',
  nama_kategori: 'kategori',
  produk: 'produk',
  nama_produk: 'produk',
  nama_barang: 'produk',
  barang: 'produk',
  kategori_barang: 'kategoriBarang',
  golongan: 'kategoriBarang',
  perputaran: 'perputaran',
  siklus: 'perputaran',
  satuan: 'satuan',
  tipe_stok: 'satuan',
  unit: 'satuan',
  mode_stok: 'modeStok',
  mode: 'modeStok',
  panjang_roll_meter: 'rollLengthDefault',
  panjang_roll: 'rollLengthDefault',
  roll_length: 'rollLengthDefault',
  roll_length_default: 'rollLengthDefault',
  sumber_id: 'sumberId',
  mode_id: 'sumberId',
  prefix_id: 'prefixId',
  prefix: 'prefixId',
  pola_id: 'polaId',
  pola_regex: 'polaId',
  regex_id: 'polaId',
  regex: 'polaId',
  kode_box: 'kodeBox',
  box: 'kodeBox',
  lokasi_box: 'kodeBox',
  stok_awal: 'stokAwal',
  stok: 'stokAwal',
  jumlah: 'stokAwal',
  qty: 'stokAwal',
  daftar_serial_number: 'serialNumbers',
  serial_number: 'serialNumbers',
  serial_numbers: 'serialNumbers',
  daftar_sn: 'serialNumbers',
  sn: 'serialNumbers',
  kondisi: 'kondisi',
  condition: 'kondisi',
  status_kondisi: 'kondisi',
  catatan_kondisi: 'catatanKondisi',
  keterangan_kondisi: 'catatanKondisi'
};

function normalizeHeaderKey(raw: string): string {
  const clean = String(raw || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return HEADER_ALIASES[clean] || clean;
}

function parseCsvText(csvText: string): string[][] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length === 0) return [];

  const firstLine = lines[0];
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some(c => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      if (currentRow.some(c => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some(c => c.length > 0)) rows.push(currentRow);
  }

  return rows;
}

export function parseGoogleSheetUrl(rawUrl: string): { sheetId: string; gid: string; exportUrl: string } {
  const trimmed = String(rawUrl || '').trim();
  const idMatch = trimmed.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/i);
  if (!idMatch) {
    throw new Error('URL Google Spreadsheet tidak valid. Gunakan link Google Sheets seperti: https://docs.google.com/spreadsheets/d/ID_SHEET/edit');
  }
  const sheetId = idMatch[1];
  const gidMatch = trimmed.match(/[#&?]gid=(\d+)/i);
  const gid = gidMatch ? gidMatch[1] : '0';
  return {
    sheetId,
    gid,
    exportUrl: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`
  };
}

function normalizeKategoriBarang(raw: string): 'Alat' | 'Barang Habis Pakai' {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower === 'alat' || lower === 'peralatan' || lower === 'tool') return 'Alat';
  return 'Barang Habis Pakai';
}

function normalizePerputaran(raw: string): 'fast_moving' | 'recycle' {
  const lower = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (lower === 'recycle' || lower === 'daur_ulang' || lower === 'kembali' || lower === 'aset') {
    return 'recycle';
  }
  return 'fast_moving';
}

function normalizeSumberId(raw: string): 'tanpa_id' | 'manual' | 'otomatis' | 'scan_sn' {
  const lower = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (lower === 'manual') return 'manual';
  if (lower === 'otomatis' || lower === 'auto') return 'otomatis';
  if (lower === 'scan_sn' || lower === 'sn' || lower === 'scan' || lower === 'serial') return 'scan_sn';
  return 'tanpa_id';
}

function normalizeModeStok(
  rawMode: string,
  satuan: string,
  sumberId: 'tanpa_id' | 'manual' | 'otomatis' | 'scan_sn',
  rollLengthDefault: number | null
): 'per_id' | 'jumlah' | 'roll_meter' {
  const lower = String(rawMode || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (lower === 'roll_meter' || lower === 'roll' || lower === 'kabel') return 'roll_meter';
  if (lower === 'jumlah' || lower === 'qty' || lower === 'massal') return 'jumlah';
  if (lower === 'per_id' || lower === 'sn' || lower === 'unit_id') return 'per_id';
  if (satuan === 'roll' || (rollLengthDefault !== null && rollLengthDefault > 0)) return 'roll_meter';
  return sumberId === 'tanpa_id' ? 'jumlah' : 'per_id';
}

function slugPrefix(text: string): string {
  const cleaned = text.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 8) || 'ITEM';
}

function escapeCsvCell(value: unknown): string {
  const sanitized = sanitizeFormulaInput(value);
  if (sanitized.includes(',') || sanitized.includes('"') || sanitized.includes('\n') || sanitized.includes('\r')) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

function normalizeImportKondisi(raw: string): { value: ItemCondition; error?: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { value: 'Baik' };
  const lower = trimmed.toLowerCase().replace(/[\s-]+/g, '_');
  if (lower === 'normal' || lower === 'baik' || lower === 'good') return { value: 'Baik' };
  if (lower === 'baru' || lower === 'new') return { value: 'Baru' };
  if (lower === 'terpakai' || lower === 'used' || lower === 'bekas') return { value: 'Terpakai' };
  if (lower === 'perlu_perbaikan' || lower === 'repair') return { value: 'Perlu Perbaikan' };
  if (lower === 'rusak' || lower === 'broken' || lower === 'damaged') return { value: 'Rusak' };
  return {
    value: 'Baik',
    error: `Kondisi "${trimmed}" tidak valid. Gunakan: Normal, Terpakai, atau Rusak.`
  };
}

export class ImportService {
  /**
   * Generate official .xlsx template with Data_Barang + Panduan_Isi sheets (v1.4.0 Produk-Only)
   */
  static async generateTemplateBuffer(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'FieldOps IT Inventory';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Data_Barang', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    sheet.columns = [
      { header: 'Kategori', key: 'kategori', width: 22 },
      { header: 'Produk', key: 'produk', width: 28 },
      { header: 'Kategori_Barang', key: 'kategori_barang', width: 20 },
      { header: 'Perputaran', key: 'perputaran', width: 15 },
      { header: 'Satuan', key: 'satuan', width: 12 },
      { header: 'Mode_Stok', key: 'mode_stok', width: 14 },
      { header: 'Panjang_Roll_Meter', key: 'roll_length', width: 18 },
      { header: 'Sumber_ID', key: 'sumber_id', width: 14 },
      { header: 'Prefix_ID', key: 'prefix_id', width: 16 },
      { header: 'Pola_ID', key: 'pola_id', width: 22 },
      { header: 'Kode_Box', key: 'kode_box', width: 14 },
      { header: 'Stok_Awal', key: 'stok_awal', width: 12 },
      { header: 'Kondisi', key: 'kondisi', width: 14 },
      { header: 'Catatan_Kondisi', key: 'catatan_kondisi', width: 28 },
      { header: 'Daftar_Serial_Number', key: 'daftar_sn', width: 42 }
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' }
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
    headerRow.height = 24;

    sheet.addRow({
      kategori: 'Router & Switch',
      produk: 'MikroTik RB750Gr3',
      kategori_barang: 'Alat',
      perputaran: 'recycle',
      satuan: 'unit',
      mode_stok: 'per_id',
      roll_length: '',
      sumber_id: 'scan_sn',
      prefix_id: 'MTK-750',
      pola_id: '^SN-MTK-\\d{3,}$',
      kode_box: 'BOX-A-01',
      stok_awal: 2,
      kondisi: 'Normal',
      catatan_kondisi: '',
      daftar_sn: 'SN-MTK-001, SN-MTK-002'
    });

    sheet.addRow({
      kategori: 'Kabel Fiber',
      produk: 'Dropcore 1 Core Precon 1000m',
      kategori_barang: 'Barang Habis Pakai',
      perputaran: 'fast_moving',
      satuan: 'meter',
      mode_stok: 'roll_meter',
      roll_length: 1000,
      sumber_id: 'otomatis',
      prefix_id: 'DC-1C',
      pola_id: '',
      kode_box: 'BOX-KBL-01',
      stok_awal: 2,
      kondisi: 'Terpakai',
      catatan_kondisi: 'Sisa proyek area timur',
      daftar_sn: ''
    });

    sheet.addRow({
      kategori: 'Kabel & Konektor',
      produk: 'Konektor RJ45 Cat6',
      kategori_barang: 'Barang Habis Pakai',
      perputaran: 'fast_moving',
      satuan: 'pcs',
      mode_stok: 'jumlah',
      roll_length: '',
      sumber_id: 'tanpa_id',
      prefix_id: '',
      pola_id: '',
      kode_box: 'BOX-A-02',
      stok_awal: 50,
      kondisi: 'Normal',
      catatan_kondisi: '',
      daftar_sn: ''
    });

    const guideSheet = workbook.addWorksheet('Panduan_Isi');
    guideSheet.columns = [
      { header: 'Kolom', key: 'kolom', width: 24 },
      { header: 'Wajib', key: 'wajib', width: 12 },
      { header: 'Aturan / Nilai yang Didukung', key: 'aturan', width: 78 }
    ];
    const gHeader = guideSheet.getRow(1);
    gHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    gHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };

    const guideRows = [
      ['Kategori', 'Ya', 'Nama kategori utama barang (otomatis dibuat jika belum ada di katalog).'],
      ['Produk', 'Ya', 'Nama produk barang. Setiap baris mewakili 1 produk beserta aturan ID dan stok awalnya.'],
      ['Kategori_Barang', 'Opsional', 'Isi: "Alat" atau "Barang Habis Pakai" (bawaan: Barang Habis Pakai).'],
      ['Perputaran', 'Opsional', 'Isi: "fast_moving" atau "recycle" (bawaan: fast_moving).'],
      ['Satuan', 'Opsional', 'Contoh: unit, pcs, roll, meter, box, pack, set (bawaan: unit).'],
      ['Mode_Stok', 'Opsional', 'Isi: "per_id", "jumlah", atau "roll_meter" (untuk kabel gulungan/roll).'],
      ['Panjang_Roll_Meter', 'Khusus Kabel', 'Panjang standar 1 roll dalam meter (contoh: 1000 atau 300) untuk Mode_Stok roll_meter.'],
      ['Sumber_ID', 'Opsional', 'Isi: "tanpa_id", "manual", "otomatis", atau "scan_sn" (bawaan: tanpa_id).'],
      ['Prefix_ID', 'Opsional', 'Awalan kode otomatis produk (contoh: MTK-750, DC-1C).'],
      ['Pola_ID', 'Opsional', 'Pola validasi Regex Serial Number khusus produk ini (contoh: ^SN-MTK-\\d{3,}$).'],
      ['Kode_Box', 'Jika stok > 0', 'Kode Box penyimpanan produk ini (misal BOX-A-01). Box baru otomatis dibuat jika belum ada.'],
      ['Stok_Awal', 'Opsional', 'Angka bulat >= 0 (unit/pcs atau jumlah roll untuk kabel roll_meter).'],
      ['Kondisi', 'Opsional', 'Isi: "Normal", "Terpakai", atau "Rusak" (bawaan: Normal).'],
      ['Catatan_Kondisi', 'Opsional', 'Catatan singkat terkait kondisi barang (mis. sisa proyek / port LAN rusak).'],
      ['Daftar_Serial_Number', 'Khusus Per-ID', 'Daftar SN dipisahkan koma (,) atau titik koma (;) untuk Sumber_ID scan_sn / manual.']
    ];
    for (const r of guideRows) {
      guideSheet.addRow({ kolom: r[0], wajib: r[1], aturan: r[2] });
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer as ArrayBuffer);
  }

  /**
   * Generate official .csv template protected against formula injection (CWE-1236)
   */
  static generateCsvTemplate(): string {
    const headers = [
      'Kategori',
      'Produk',
      'Kategori_Barang',
      'Perputaran',
      'Satuan',
      'Mode_Stok',
      'Panjang_Roll_Meter',
      'Sumber_ID',
      'Prefix_ID',
      'Pola_ID',
      'Kode_Box',
      'Stok_Awal',
      'Kondisi',
      'Catatan_Kondisi',
      'Daftar_Serial_Number'
    ];

    const sampleRows = [
      [
        'Router & Switch',
        'MikroTik RB750Gr3',
        'Alat',
        'recycle',
        'unit',
        'per_id',
        '',
        'scan_sn',
        'MTK-750',
        '^SN-MTK-\\d{3,}$',
        'BOX-A-01',
        2,
        'Normal',
        '',
        'SN-MTK-001, SN-MTK-002'
      ],
      [
        'Kabel Fiber',
        'Dropcore 1 Core Precon 1000m',
        'Barang Habis Pakai',
        'fast_moving',
        'meter',
        'roll_meter',
        1000,
        'otomatis',
        'DC-1C',
        '',
        'BOX-KBL-01',
        1,
        'Terpakai',
        'Sisa instalasi lapangan',
        ''
      ],
      [
        'ONT & Modem',
        'ONT ZTE F609',
        'Alat',
        'recycle',
        'unit',
        'per_id',
        '',
        'manual',
        'ZTE-F609',
        '',
        'BOX-R-01',
        1,
        'Rusak',
        'Adaptor mati total',
        'ZTE-RUSAK-001'
      ]
    ];

    const lines = [headers, ...sampleRows].map(row => row.map(escapeCsvCell).join(','));
    return `\uFEFF${lines.join('\r\n')}\r\n`;
  }

  private static async extractRawTable(input: {
    sourceType: 'file' | 'google_sheet';
    fileBase64?: string;
    fileName?: string;
    googleSheetUrl?: string;
  }): Promise<{ sourceLabel: string; table: string[][] }> {
    if (input.sourceType === 'google_sheet') {
      if (!input.googleSheetUrl) {
        throw new Error('URL Google Spreadsheet wajib diisi.');
      }
      const { sheetId, exportUrl } = parseGoogleSheetUrl(input.googleSheetUrl);
      const resp = await fetch(exportUrl, {
        signal: AbortSignal.timeout(10000),
        headers: { Accept: 'text/csv,text/plain,*/*' }
      });
      const contentType = resp.headers.get('content-type') || '';
      const text = await resp.text();
      if (!resp.ok || contentType.includes('text/html') || text.trim().startsWith('<')) {
        throw new Error(
          'Spreadsheet Google belum dibagikan secara publik ("Siapa saja yang memiliki link - Pengakses Lihat Saja") atau tautan tidak ditemukan.'
        );
      }
      const table = parseCsvText(text);
      return { sourceLabel: `Google Sheet (${sheetId})`, table };
    }

    if (!input.fileBase64) {
      throw new Error('Berkas Excel atau CSV wajib dipilih.');
    }
    const base64Clean = input.fileBase64.includes(',') ? input.fileBase64.split(',').pop()! : input.fileBase64;
    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length === 0) {
      throw new Error('Berkas impor kosong.');
    }

    const lowerName = String(input.fileName || '').toLowerCase();
    if (lowerName.endsWith('.csv')) {
      const table = parseCsvText(buffer.toString('utf8'));
      return { sourceLabel: input.fileName || 'impor.csv', table };
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.getWorksheet('Data_Barang') || workbook.worksheets[0];
    if (!worksheet) {
      throw new Error('Worksheet Excel tidak ditemukan.');
    }

    const table: string[][] = [];
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const values = row.values as unknown[];
      const cells = values.slice(1).map((cell) => {
        if (cell === null || cell === undefined) return '';
        if (typeof cell === 'object' && cell !== null && 'text' in cell) {
          return String((cell as { text?: unknown }).text || '').trim();
        }
        return String(cell).trim();
      });
      if (cells.some(c => c.length > 0)) {
        table.push(cells);
      }
    });

    return { sourceLabel: input.fileName || 'impor.xlsx', table };
  }

  /**
   * Preview & Validate import table without mutating database
   */
  static async previewImport(input: {
    sourceType: 'file' | 'google_sheet';
    fileBase64?: string;
    fileName?: string;
    googleSheetUrl?: string;
    conflictMode?: ImportConflictMode;
  }): Promise<ImportPreviewResult> {
    const conflictMode: ImportConflictMode = input.conflictMode === 'skip_existing' ? 'skip_existing' : 'add_stock_only';
    const { sourceLabel, table } = await this.extractRawTable(input);

    if (table.length < 2) {
      throw new Error('Berkas impor tidak memiliki baris data (minimal 1 baris header + 1 baris data).');
    }

    const headerMap = table[0].map(normalizeHeaderKey);
    const colIdx = (key: string) => headerMap.indexOf(key);

    if (colIdx('kategori') === -1 || colIdx('produk') === -1) {
      throw new Error('Header wajib "Kategori" dan "Produk" tidak ditemukan. Unduh template resmi terlebih dahulu.');
    }

    const showDemo = await isDemoModeEnabled();
    const existingJenis = await executeQuery<{ id: number; nama: string }>(
      `SELECT id, nama FROM jenis WHERE aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`
    );
    const jenisMap = new Map<string, number>();
    for (const j of existingJenis) {
      jenisMap.set(j.nama.trim().toLowerCase(), Number(j.id));
    }

    const existingProduk = await executeQuery<{ id: number; jenis_id: number; nama: string }>(
      `SELECT id, jenis_id, nama FROM produk WHERE aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`
    );
    const produkMap = new Map<string, number>();
    for (const p of existingProduk) {
      produkMap.set(`${p.jenis_id}::${p.nama.trim().toLowerCase()}`, Number(p.id));
    }

    const existingBoxes = await StockService.listBoxes();
    const boxKodeSet = new Set(existingBoxes.map(b => b.kode.trim().toUpperCase()));

    const seenSerialsInBatch = new Set<string>();
    const parsedRows: ParsedImportRow[] = [];

    for (let i = 1; i < table.length; i++) {
      const cells = table[i];
      const getVal = (key: string) => {
        const idx = colIdx(key);
        return idx >= 0 && idx < cells.length ? String(cells[idx] || '').trim() : '';
      };

      const kategori = getVal('kategori');
      const produk = getVal('produk');
      if (!kategori && !produk) continue;
      if (kategori.startsWith('#')) continue;

      const messages: string[] = [];
      if (!kategori) messages.push('Kolom Kategori wajib diisi.');
      if (!produk) messages.push('Kolom Produk wajib diisi.');

      const kategoriBarang = normalizeKategoriBarang(getVal('kategoriBarang'));
      const perputaran = normalizePerputaran(getVal('perputaran'));
      const satuan = (getVal('satuan') || 'unit').toLowerCase();
      const rawRollLength = getVal('rollLengthDefault');
      const rollLengthParsed = rawRollLength ? Number(rawRollLength) : null;
      const rollLengthDefault =
        rollLengthParsed !== null && Number.isFinite(rollLengthParsed) && rollLengthParsed > 0
          ? Number(rollLengthParsed.toFixed(2))
          : null;

      let sumberId = normalizeSumberId(getVal('sumberId'));
      const modeStok = normalizeModeStok(getVal('modeStok'), satuan, sumberId, rollLengthDefault);
      if (modeStok === 'roll_meter' && sumberId === 'tanpa_id') {
        sumberId = 'otomatis';
      }

      const prefixId = getVal('prefixId') ? getVal('prefixId').toUpperCase() : null;
      const rawPolaId = getVal('polaId');
      const polaId = rawPolaId ? rawPolaId.trim() : null;
      let compiledPolaRegex: RegExp | null = null;
      if (polaId) {
        try {
          compiledPolaRegex = new RegExp(polaId);
        } catch {
          messages.push(`Pola_ID "${polaId}" bukan pola Regex yang valid.`);
        }
      }

      const rawBox = getVal('kodeBox');
      let kodeBox = rawBox ? rawBox.toUpperCase() : null;

      const rawStok = getVal('stokAwal');
      let stokAwal = rawStok === '' ? 0 : Number(rawStok);
      if (!Number.isFinite(stokAwal) || stokAwal < 0 || !Number.isInteger(stokAwal)) {
        messages.push(`Stok_Awal "${rawStok}" harus berupa bilangan bulat >= 0.`);
        stokAwal = 0;
      }

      const rawKondisi = getVal('kondisi');
      const parsedKondisi = normalizeImportKondisi(rawKondisi);
      if (parsedKondisi.error) {
        messages.push(parsedKondisi.error);
      }
      const catatanKondisi = getVal('catatanKondisi') ? getVal('catatanKondisi').slice(0, 240) : null;

      const rawSerials = getVal('serialNumbers');
      const serialNumbers = rawSerials
        ? rawSerials
            .split(/[\n,;]+/)
            .map(s => s.trim())
            .filter(Boolean)
        : [];

      if (stokAwal === 0 && serialNumbers.length > 0) {
        stokAwal = serialNumbers.length;
      }

      if (stokAwal > 0 && !kodeBox) {
        kodeBox = 'BOX-A-01';
        messages.push('Kode_Box kosong, akan menggunakan BOX-A-01.');
      }

      if (modeStok !== 'jumlah' && stokAwal > 0) {
        if (sumberId === 'otomatis') {
          // Auto-generated during commit
        } else {
          if (serialNumbers.length === 0) {
            messages.push(`Sumber_ID "${sumberId}" membutuhkan Daftar_Serial_Number sejumlah Stok_Awal (${stokAwal}).`);
          } else if (serialNumbers.length !== stokAwal) {
            messages.push(
              `Jumlah Serial Number (${serialNumbers.length}) tidak sama dengan Stok_Awal (${stokAwal}).`
            );
          }

          for (const sn of serialNumbers) {
            if (compiledPolaRegex && !compiledPolaRegex.test(sn)) {
              messages.push(`Serial Number "${sn}" tidak cocok dengan Pola_ID (${polaId}).`);
            }
            const upperSn = sn.toUpperCase();
            if (seenSerialsInBatch.has(upperSn)) {
              messages.push(`Serial Number "${sn}" duplikat di dalam berkas impor.`);
            } else {
              seenSerialsInBatch.add(upperSn);
              const dupCheck = await StockService.checkDuplicateKodeId(sn);
              if (dupCheck.exists) {
                messages.push(`Serial Number "${sn}" sudah terdaftar di sistem.`);
              } else {
                const hiddenConflict = await StockService.findGlobalKodeIdConflict(sn);
                if (hiddenConflict) {
                  messages.push(hiddenConflict);
                }
              }
            }
          }
        }
      }

      const jId = jenisMap.get(kategori.toLowerCase());
      if (!jId && kategori) {
        const oppJenis = await executeQuery<{ id: number }>(
          `SELECT id FROM jenis WHERE LOWER(nama) = LOWER(?)${demoModeSqlPredicate(undefined, !showDemo)} LIMIT 1`,
          [kategori]
        );
        if (oppJenis.length > 0) {
          messages.push(`Kategori "${kategori}" sudah digunakan di ${showDemo ? 'data asli' : 'data demo'} sehingga tidak valid pada mode aktif.`);
        }
      }

      if (kodeBox && !boxKodeSet.has(kodeBox)) {
        const oppBox = await executeQuery<{ id: string }>(
          `SELECT id FROM box WHERE UPPER(kode) = ?${demoModeSqlPredicate(undefined, !showDemo)} LIMIT 1`,
          [kodeBox]
        );
        if (oppBox.length > 0) {
          messages.push(`Kode Box "${kodeBox}" sudah digunakan di ${showDemo ? 'data asli' : 'data demo'} sehingga tidak valid pada mode aktif.`);
        } else {
          messages.push(`Box baru "${kodeBox}" akan otomatis dibuat.`);
        }
      }

      const pId = jId ? produkMap.get(`${jId}::${produk.toLowerCase()}`) : undefined;
      const catalogExists = Boolean(pId);

      const hasFatalError = messages.some(
        m =>
          m.includes('wajib') ||
          m.includes('harus berupa') ||
          m.includes('membutuhkan') ||
          m.includes('tidak sama') ||
          m.includes('duplikat') ||
          m.includes('sudah terdaftar') ||
          m.includes('sudah terpakai') ||
          m.includes('tidak valid') ||
          m.includes('bukan pola Regex') ||
          m.includes('tidak cocok dengan Pola_ID')
      );

      let rowState: ParsedImportRow['rowState'] = 'new';
      if (hasFatalError) {
        rowState = 'error';
      } else if (catalogExists) {
        if (conflictMode === 'skip_existing') {
          rowState = 'skip';
          messages.push('Produk sudah ada — baris akan dilewati.');
        } else {
          rowState = 'existing_add_stock';
          if (stokAwal > 0) {
            const unitLabel = modeStok === 'roll_meter' ? 'roll' : satuan;
            messages.push(`Produk sudah ada — menambah ${stokAwal} ${unitLabel} ke stok.`);
          } else {
            messages.push('Produk sudah ada (tidak ada stok tambahan).');
          }
        }
      }

      parsedRows.push({
        rowNumber: i + 1,
        kategori,
        produk,
        kategoriBarang,
        perputaran,
        satuan: modeStok === 'roll_meter' ? 'meter' : satuan,
        modeStok,
        rollLengthDefault: modeStok === 'roll_meter' ? (rollLengthDefault || 1000) : null,
        sumberId,
        prefixId,
        polaId,
        kodeBox,
        stokAwal,
        kondisi: parsedKondisi.value,
        catatanKondisi,
        serialNumbers,
        rowState,
        messages
      });
    }

    const validRowsList = parsedRows.filter(r => r.rowState !== 'error' && r.rowState !== 'skip');
    return {
      sourceLabel,
      totalRows: parsedRows.length,
      validRows: validRowsList.length,
      errorRows: parsedRows.filter(r => r.rowState === 'error').length,
      newCatalogItems: parsedRows.filter(r => r.rowState === 'new').length,
      existingCatalogItems: parsedRows.filter(r => r.rowState === 'existing_add_stock' || r.rowState === 'skip').length,
      totalStockToAdd: validRowsList.reduce((sum, r) => sum + r.stokAwal, 0),
      rows: parsedRows
    };
  }

  /**
   * Execute validated import inside a single atomic DB transaction (v1.4.0 Produk-Only)
   */
  static async commitImport(input: {
    rows: ParsedImportRow[];
    conflictMode?: ImportConflictMode;
    sourceLabel?: string;
    userId: string;
    userName?: string;
  }): Promise<ImportCommitResult> {
    const conflictMode: ImportConflictMode = input.conflictMode === 'skip_existing' ? 'skip_existing' : 'add_stock_only';
    const rawRows = Array.isArray(input.rows) ? input.rows : [];
    if (rawRows.length === 0) {
      throw new Error('Tidak ada baris data untuk diimpor.');
    }

    const errorRows = rawRows.filter(r => r.rowState === 'error');
    if (errorRows.length > 0) {
      throw new Error(`Masih ada ${errorRows.length} baris error. Perbaiki atau hapus baris error sebelum impor.`);
    }

    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;

    return await runTransaction(async (conn) => {
      const jenisCache = new Map<string, number>();
      const produkCache = new Map<string, { id: number; mode_stok: string; sumber_id: string; roll_length_default: number | null; prefix_id: string | null }>();
      const boxCache = new Map<string, { id: string; kode: string }>();

      const allJenis = (await conn.query(`SELECT id, nama FROM jenis WHERE aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`)) as Array<{ id: number; nama: string }>;
      for (const j of allJenis) jenisCache.set(String(j.nama).trim().toLowerCase(), Number(j.id));

      const allProduk = (await conn.query(
        `SELECT id, jenis_id, nama, prefix_id, mode_stok, sumber_id, roll_length_default FROM produk WHERE aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`
      )) as Array<{
        id: number;
        jenis_id: number;
        nama: string;
        prefix_id?: string | null;
        mode_stok?: string;
        sumber_id?: string;
        roll_length_default?: number | null;
      }>;
      for (const p of allProduk) {
        produkCache.set(`${p.jenis_id}::${String(p.nama).trim().toLowerCase()}`, {
          id: Number(p.id),
          mode_stok: p.mode_stok || 'per_id',
          sumber_id: p.sumber_id || 'scan_sn',
          roll_length_default: p.roll_length_default ?? null,
          prefix_id: p.prefix_id || null
        });
      }

      const allBoxes = (await conn.query(`SELECT id, kode FROM box WHERE aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`)) as Array<{ id: string; kode: string }>;
      for (const b of allBoxes) boxCache.set(String(b.kode).trim().toUpperCase(), { id: String(b.id), kode: String(b.kode).trim().toUpperCase() });

      let createdJenis = 0;
      let createdProduk = 0;
      let createdBoxes = 0;
      let addedStockUnits = 0;
      let skippedRows = 0;
      const activityDetails: ActivityDetailInput[] = [];

      for (const row of rawRows) {
        const kategoriClean = String(row.kategori || '').trim();
        const produkClean = String(row.produk || '').trim();
        if (!kategoriClean || !produkClean) {
          skippedRows++;
          continue;
        }

        const existingJenisId = jenisCache.get(kategoriClean.toLowerCase());
        const existingProd = existingJenisId ? produkCache.get(`${existingJenisId}::${produkClean.toLowerCase()}`) : undefined;

        if (row.rowState === 'skip' || (existingProd && conflictMode === 'skip_existing')) {
          skippedRows++;
          continue;
        }

        // 1. Ensure Jenis
        let jenisId = existingJenisId;
        if (!jenisId) {
          const oppJenis = (await conn.query(
            `SELECT id FROM jenis WHERE LOWER(nama) = LOWER(?)${demoModeSqlPredicate(undefined, !showDemo)} LIMIT 1`,
            [kategoriClean]
          )) as Array<{ id: number }>;
          if (Array.isArray(oppJenis) && oppJenis.length > 0) {
            throw new Error(`Kategori "${kategoriClean}" sudah terdaftar di ${showDemo ? 'data asli' : 'data demo'}. Gunakan nama lain.`);
          }
          const jRes = (await conn.query(
            `INSERT INTO jenis (nama, sumber_id_bawaan, prefix_id_bawaan, aktif, is_demo) VALUES (?, ?, ?, 1, ?)`,
            [kategoriClean, row.sumberId || 'tanpa_id', row.prefixId || null, demoFlag]
          )) as { insertId?: number; id?: number };
          jenisId = Number(jRes.insertId || jRes.id);
          jenisCache.set(kategoriClean.toLowerCase(), jenisId);
          createdJenis++;
        }

        // 2. Ensure Produk (includes sumber_id, mode_stok, prefix_id, pola_id, roll_length_default)
        const sumberId = row.sumberId || 'tanpa_id';
        const modeStok = row.modeStok || (sumberId === 'tanpa_id' ? 'jumlah' : 'per_id');
        const rollLen = modeStok === 'roll_meter' ? (row.rollLengthDefault || 1000) : null;
        const cleanPola = row.polaId ? String(row.polaId).trim() : null;

        let prodMeta = produkCache.get(`${jenisId}::${produkClean.toLowerCase()}`);
        if (!prodMeta) {
          const effectiveSumberId = modeStok === 'roll_meter' && sumberId === 'tanpa_id' ? 'otomatis' : sumberId;
          const effectiveSatuan = modeStok === 'roll_meter' ? 'meter' : (row.satuan || 'unit').toLowerCase();
          const pRes = (await conn.query(
            `INSERT INTO produk (jenis_id, nama, kategori, kategori_barang, tipe_stok, catatan, sumber_id, mode_stok, prefix_id, pola_id, roll_length_default, id_dikunci, aktif, dibuat_oleh, is_demo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              jenisId,
              produkClean,
              row.perputaran === 'recycle' ? 'recycle' : 'fast_moving',
              row.kategoriBarang === 'Alat' ? 'Alat' : 'Barang Habis Pakai',
              effectiveSatuan,
              'Diimpor via Template Spreadsheet',
              effectiveSumberId,
              modeStok,
              row.prefixId || null,
              cleanPola,
              rollLen,
              0,
              1,
              input.userId,
              demoFlag
            ]
          )) as { insertId?: number; id?: number };
          const newId = Number(pRes.insertId || pRes.id);
          prodMeta = {
            id: newId,
            mode_stok: modeStok,
            sumber_id: effectiveSumberId,
            roll_length_default: rollLen,
            prefix_id: row.prefixId || null
          };
          produkCache.set(`${jenisId}::${produkClean.toLowerCase()}`, prodMeta);
          createdProduk++;
        }

        const produkId = prodMeta.id;
        const effectiveMode = prodMeta.mode_stok;
        const effectiveSumber = prodMeta.sumber_id;

        // 3. Add initial stock if > 0
        const stokAwal = Math.max(0, Number(row.stokAwal || 0));
        if (stokAwal > 0) {
          const boxKode = (row.kodeBox || 'BOX-A-01').trim().toUpperCase();
          let box = boxCache.get(boxKode);
          if (!box) {
            const oppBox = (await conn.query(
              `SELECT id FROM box WHERE UPPER(kode) = ?${demoModeSqlPredicate(undefined, !showDemo)} LIMIT 1`,
              [boxKode]
            )) as Array<{ id: string }>;
            if (Array.isArray(oppBox) && oppBox.length > 0) {
              throw new Error(`Kode Box "${boxKode}" sudah terdaftar di ${showDemo ? 'data asli' : 'data demo'}. Gunakan kode box lain.`);
            }
            const newBoxId = `box-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
            await conn.query(
              `INSERT INTO box (id, kode, keterangan, aktif, is_demo) VALUES (?, ?, ?, 1, ?)`,
              [newBoxId, boxKode, 'Dibuat otomatis dari impor katalog', demoFlag]
            );
            box = { id: newBoxId, kode: boxKode };
            boxCache.set(boxKode, box);
            createdBoxes++;
          }

          if (effectiveMode === 'jumlah') {
            const sjExisting = (await conn.query(
              `SELECT jumlah FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
              [produkId, box.id]
            )) as Array<{ jumlah: number }>;

            if (sjExisting && sjExisting.length > 0) {
              await conn.query(
                `UPDATE stok_jumlah SET jumlah = jumlah + ? WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
                [stokAwal, produkId, box.id]
              );
            } else {
              await conn.query(
                `INSERT INTO stok_jumlah (produk_id, box_id, jumlah, is_demo) VALUES (?, ?, ?, ?)`,
                [produkId, box.id, stokAwal, demoFlag]
              );
            }

            addedStockUnits += stokAwal;
            activityDetails.push({
              produk_id: produkId,
              item_id: null,
              kode_id: null,
              nama_snapshot: produkClean,
              jumlah: stokAwal,
              status_sebelum: null,
              status_sesudah: 'aktif'
            });
          } else {
            let serialsToInsert = [...(row.serialNumbers || [])];
            if ((effectiveSumber === 'otomatis' || effectiveMode === 'roll_meter') && serialsToInsert.length < stokAwal) {
              const basePrefix = row.prefixId || prodMeta.prefix_id || slugPrefix(produkClean);
              const ts = String(Date.now()).slice(-4);
              for (let k = serialsToInsert.length + 1; k <= stokAwal; k++) {
                serialsToInsert.push(`${basePrefix}-${ts}-${String(k).padStart(3, '0')}`);
              }
            }

            const rowKondisi = normalizeItemCondition(row.kondisi) ?? 'Baik';
            const rowCatatanKondisi = row.catatanKondisi ? String(row.catatanKondisi).trim().slice(0, 240) : null;
            const cableLen = effectiveMode === 'roll_meter' ? (row.rollLengthDefault || prodMeta.roll_length_default || 1000) : null;
            for (const kodeSn of serialsToInsert) {
              const dup = await conn.query('SELECT id FROM item WHERE UPPER(kode_id) = UPPER(?)', [kodeSn]);
              if (Array.isArray(dup) && dup.length > 0) {
                throw new Error(`Kode ID "${kodeSn}" sudah terdaftar di sistem.`);
              }
              const itemId = `item-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
              if (effectiveMode === 'roll_meter' && cableLen) {
                await conn.query(
                  `INSERT INTO item (id, kode_id, produk_id, box_id, status, kondisi, catatan_kondisi, length_initial, length_remaining, roll_status, is_demo)
                   VALUES (?, ?, ?, ?, 'aktif', ?, ?, ?, ?, 'UTUH', ?)`,
                  [itemId, kodeSn, produkId, box.id, rowKondisi, rowCatatanKondisi, cableLen, cableLen, demoFlag]
                );
              } else {
                await conn.query(
                  `INSERT INTO item (id, kode_id, produk_id, box_id, status, kondisi, catatan_kondisi, is_demo)
                   VALUES (?, ?, ?, ?, 'aktif', ?, ?, ?)`,
                  [itemId, kodeSn, produkId, box.id, rowKondisi, rowCatatanKondisi, demoFlag]
                );
              }
              addedStockUnits++;
              activityDetails.push({
                produk_id: produkId,
                item_id: itemId,
                kode_id: kodeSn,
                nama_snapshot: produkClean,
                jumlah: effectiveMode === 'roll_meter' && cableLen ? cableLen : 1,
                status_sebelum: null,
                status_sesudah: 'aktif'
              });
            }
          }
        }
      }

      await ActivityLogService.recordActivity(
        {
          aksi: 'impor_katalog',
          pelaku_id: input.userId,
          actor_id: input.userId,
          actor_nama: input.userName,
          tipe_mutasi: addedStockUnits > 0 ? 'MASUK' : undefined,
          reference_type: 'IMPORT_SPREADSHEET',
          reference_number: `IMP-${Date.now()}`,
          qty_total: addedStockUnits,
          is_demo: demoFlag,
          catatan: `Impor Katalog (${input.sourceLabel || 'Spreadsheet'}): +${createdJenis} Kategori, +${createdProduk} Produk, +${createdBoxes} Box, +${addedStockUnits} stok awal`,
          details: activityDetails
        },
        conn
      );

      return {
        success: true,
        message: `Impor berhasil: ${createdJenis} Kategori, ${createdProduk} Produk, ${createdBoxes} Box, dan ${addedStockUnits} unit stok awal ditambahkan.`,
        createdJenis,
        createdProduk,
        createdBoxes,
        addedStockUnits,
        skippedRows
      };
    });
  }
}
