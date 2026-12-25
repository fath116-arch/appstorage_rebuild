/**
 * Shared External Ticket Inventory Query Service (v1.4.2)
 * Menyatukan pembacaan katalog & stok untuk seluruh mode (serial/per_id, quantity/jumlah, & roll_meter)
 * lintas /api/tickets/stock dan /api/integrasi/ticket/* serta lintas provider MariaDB, PostgreSQL, & MemoryStore.
 */

import { executeQuery } from '../db/database';
import { CatalogService, normalizeModeStok } from './catalogService';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../utils/demoMode';
import { getActiveDataSourceName, isLogDebugEnabled } from './integrationLogService';

export type CanonicalModeStok = 'per_id' | 'jumlah' | 'roll_meter';
export type ExternalTrackingMode = 'serial' | 'quantity' | 'roll_meter';

export interface ActiveSerialItemRow {
  kode_id: string;
  produk_id: number | string;
  kondisi?: string | null;
  box_kode: string;
}

export interface ExternalStockBoxItem {
  boxKode: string;
  available: number;
  jumlah: number;
}

export interface ExternalStockSerialNumber {
  kodeId: string;
  boxKode: string;
  kondisi: string;
}

export interface ExternalStockCableSummary {
  rollUtuh: number;
  rollTerbuka: number;
  rollHabis: number;
  totalMeter: number;
  rollLengthDefault: number | null;
  openRolls: Array<{
    id: string;
    kode_id: string;
    box_kode?: string;
    length_initial: number;
    length_remaining: number;
    opened_at?: string | null;
  }>;
}

export interface ExternalStockProductItem {
  sku: string;
  kode: string;
  produkId: number;
  produk_id: number;
  name: string;
  nama: string;
  produkNama: string;
  produk_nama: string;
  jenisId: number;
  jenis_id: number;
  kategoriNama: string;
  jenis_nama: string;
  kategoriBarang: string;
  unit: string;
  tracking: ExternalTrackingMode;
  modeStok: CanonicalModeStok;
  mode_stok: CanonicalModeStok;
  sumberId: 'scan_sn' | 'otomatis';
  sumber_id: 'scan_sn' | 'otomatis';
  prefixId: string | null;
  available: number;
  stok_tersedia: number;
  reserved: number;
  damaged: number;
  stockStatus: string;
  boxes: ExternalStockBoxItem[];
  cableSummary?: ExternalStockCableSummary;
  availableSerialNumbers?: ExternalStockSerialNumber[];
  availableSerialNumbersTotal?: number;
}

export interface ExternalStockQueryOptions {
  search?: string;
  sku?: string;
  trackingRaw?: string | string[] | null;
  jenisId?: number;
  kategori?: string;
  kategoriBarang?: string;
  stockStatus?: string;
  inStockOnly?: boolean;
  includeSn?: boolean;
  snLimit?: number;
  limit?: number;
  offset?: number;
}

export interface ExternalStockQueryResult {
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  includeSn: boolean;
  items: ExternalStockProductItem[];
}

export interface ExternalStockQueryTrace {
  dataSource: string;
  effectiveFilters: Record<string, unknown>;
  warnings: string[];
  responseFields: string[];
  emptyReason: string | null;
  stageCounts?: {
    totalCatalog: number;
    afterModeFilter: number;
    afterInStockFilter: number;
    afterSkuFilter: number;
    afterSearchFilter: number;
    returnedItems: number;
  };
  sqlDebug?: {
    snQueryExecuted: boolean;
    snQuery?: string;
    catalogFilters: Record<string, unknown>;
    showDemo: boolean;
  };
}

export const EXTERNAL_STOCK_KNOWN_QUERY_KEYS = new Set<string>([
  'search',
  'q',
  'sku',
  'tracking',
  'modeStok',
  'mode_stok',
  'mode',
  'jenisId',
  'jenis_id',
  'kategoriId',
  'kategori',
  'kategoriBarang',
  'stockStatus',
  'status',
  'inStockOnly',
  'onlyAvailable',
  'includeSn',
  'include_sn',
  'snLimit',
  'limit',
  'offset'
]);

export function detectUnknownQueryParams(
  query: Record<string, unknown> | null | undefined,
  knownKeys: Set<string>
): string[] {
  if (!query || typeof query !== 'object') return [];
  return Object.keys(query).filter((k) => !knownKeys.has(k));
}

export function parseExternalTrackingFilter(raw?: string | string[] | null): Set<ExternalTrackingMode> | null {
  const parts = (Array.isArray(raw) ? raw : raw ? [raw] : [])
    .flatMap(entry => String(entry).split(','))
    .map(tok => tok.trim().toLowerCase())
    .filter(Boolean);

  if (parts.length === 0 || parts.includes('all') || parts.includes('semua')) {
    return null;
  }

  const modes = new Set<ExternalTrackingMode>();
  for (const tok of parts) {
    if (tok === 'standard' || tok === 'standar') {
      modes.add('serial');
      modes.add('quantity');
    } else if (tok === 'serial' || tok === 'per_id' || tok === 'sn') {
      modes.add('serial');
    } else if (tok === 'quantity' || tok === 'qty' || tok === 'jumlah' || tok === 'tanpa_id' || tok === 'otomatis' || tok === 'auto' || tok === 'auto_sn') {
      modes.add('quantity');
    } else if (tok === 'roll_meter' || tok === 'roll' || tok === 'kabel' || tok === 'cable') {
      modes.add('roll_meter');
    }
  }

  return modes.size > 0 ? modes : null;
}

export function parseExternalModeFilter(raw?: string | string[] | null): Set<CanonicalModeStok> | null {
  const parts = (Array.isArray(raw) ? raw : raw ? [raw] : [])
    .flatMap(entry => String(entry).split(','))
    .map(tok => tok.trim().toLowerCase())
    .filter(Boolean);

  if (parts.length === 0 || parts.includes('all') || parts.includes('semua')) {
    return null;
  }

  const modes = new Set<CanonicalModeStok>();
  for (const tok of parts) {
    if (tok === 'standard' || tok === 'standar') {
      modes.add('per_id');
      modes.add('jumlah');
    } else if (tok === 'serial' || tok === 'per_id' || tok === 'sn') {
      modes.add('per_id');
    } else if (tok === 'quantity' || tok === 'qty' || tok === 'jumlah' || tok === 'tanpa_id' || tok === 'otomatis' || tok === 'auto' || tok === 'auto_sn') {
      modes.add('jumlah');
      modes.add('per_id');
    } else if (tok === 'roll_meter' || tok === 'roll' || tok === 'kabel' || tok === 'cable') {
      modes.add('roll_meter');
    }
  }

  return modes.size > 0 ? modes : null;
}

export function parseExternalStockLimit(rawLimit: unknown, defaultLimit = 200): number {
  if (rawLimit === undefined || rawLimit === null || String(rawLimit).trim() === '') {
    return defaultLimit;
  }
  const str = String(rawLimit).trim().toLowerCase();
  if (str === 'all' || str === '0') {
    return 1000;
  }
  const parsed = parseInt(str, 10);
  if (!Number.isFinite(parsed)) return defaultLimit;
  return Math.min(1000, Math.max(1, parsed));
}

export async function queryExternalIntegrationStockWithTrace(
  options: ExternalStockQueryOptions & {
    rawJenisId?: unknown;
    unknownParams?: string[];
  }
): Promise<{ result: ExternalStockQueryResult; trace: ExternalStockQueryTrace }> {
  const debugEnabled = isLogDebugEnabled();
  const dataSource = getActiveDataSourceName();
  const warnings: string[] = [];

  if (options.unknownParams && options.unknownParams.length > 0) {
    warnings.push(`Parameter query tidak dikenali: ${options.unknownParams.join(', ')}`);
  }

  const search = String(options.search || '').trim().toLowerCase();
  const searchTokens = search
    .split(/[\s/,|-]+/)
    .map(tok => tok.trim())
    .filter(Boolean);
  const skuFilter = options.sku ? String(options.sku).trim().toUpperCase() : '';
  const includeSn = Boolean(options.includeSn);
  const snLimit = Number.isFinite(Number(options.snLimit))
    ? Math.min(500, Math.max(1, Number(options.snLimit)))
    : 100;
  const limit = Number.isFinite(Number(options.limit))
    ? Math.min(1000, Math.max(1, Number(options.limit)))
    : 200;
  const offset = Number.isFinite(Number(options.offset)) ? Math.max(0, Number(options.offset)) : 0;

  if (options.rawJenisId !== undefined && options.rawJenisId !== null && String(options.rawJenisId).trim() !== '') {
    const parsedJenis = parseInt(String(options.rawJenisId), 10);
    if (!Number.isFinite(parsedJenis)) {
      warnings.push(`Parameter jenisId "${String(options.rawJenisId)}" bukan angka valid (diabaikan oleh logika lama).`);
    }
  }

  const allowedTracking = parseExternalTrackingFilter(options.trackingRaw);
  const rawTrackingArr = Array.isArray(options.trackingRaw)
    ? options.trackingRaw
    : options.trackingRaw
      ? [options.trackingRaw]
      : [];
  const rawTrackingTokens = rawTrackingArr
    .flatMap(entry => String(entry).split(','))
    .map(tok => tok.trim().toLowerCase())
    .filter(Boolean);
  const hasExplicitAllMode = rawTrackingTokens.includes('all') || rawTrackingTokens.includes('semua');
  if (rawTrackingTokens.length > 0 && !hasExplicitAllMode && !allowedTracking) {
    warnings.push(
      `Nilai parameter tracking/mode_stok tidak dikenali (${rawTrackingTokens.join(', ')}), saat ini diabaikan dan menampilkan semua mode.`
    );
  }

  const showDemo = await isDemoModeEnabled();

  const snByProduk = new Map<number, ExternalStockSerialNumber[]>();
  const shouldQuerySn = includeSn || Boolean(search) || Boolean(skuFilter);
  const snSql = `SELECT i.kode_id, i.produk_id, i.kondisi, b.kode AS box_kode
       FROM item i
       JOIN box b ON i.box_id = b.id
       WHERE LOWER(TRIM(i.status)) = 'aktif'
         AND (i.kondisi IS NULL OR LOWER(TRIM(i.kondisi)) != 'rusak')
         AND (
           i.roll_status IS NULL
           OR TRIM(i.roll_status) = ''
           OR (UPPER(TRIM(i.roll_status)) IN ('UTUH', 'TERBUKA') AND COALESCE(i.length_remaining, 0) > 0)
         )${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('b', showDemo)}
       ORDER BY i.kode_id ASC`;

  if (shouldQuerySn) {
    const snRows = await executeQuery<ActiveSerialItemRow>(snSql);

    for (const sn of snRows) {
      const pId = Number(sn.produk_id);
      const arr = snByProduk.get(pId) || [];
      arr.push({
        kodeId: String(sn.kode_id || ''),
        boxKode: String(sn.box_kode || ''),
        kondisi: String(sn.kondisi || 'Baik')
      });
      snByProduk.set(pId, arr);
    }
  }

  const catalogFilters = {
    jenis_id: options.jenisId && Number.isFinite(options.jenisId) ? options.jenisId : undefined,
    kategori: options.kategori || undefined,
    kategori_barang: options.kategoriBarang || undefined,
    mode_stok: undefined,
    status: options.stockStatus && options.stockStatus.toUpperCase() !== 'ALL' ? options.stockStatus : undefined
  };

  const prods = await CatalogService.listProdukWithFullDetails(catalogFilters);

  const allProducts: ExternalStockProductItem[] = [];
  let afterModeCount = 0;
  let afterInStockCount = 0;
  let afterSkuCount = 0;

  for (const p of prods) {
    const prodId = Number(p.id);
    const canonicalMode = normalizeModeStok(p.mode_stok, p.sumber_id);
    const isCable = canonicalMode === 'roll_meter';
    const isAutoSn = !isCable && String(p.sumber_id || '').trim().toLowerCase() === 'otomatis';
    const tracking: ExternalTrackingMode = isCable
      ? 'roll_meter'
      : (canonicalMode === 'jumlah' || isAutoSn)
        ? 'quantity'
        : 'serial';

    if (allowedTracking && !allowedTracking.has(tracking)) {
      continue;
    }
    afterModeCount++;

    const sku = p.prefix_id && p.prefix_id.trim() ? p.prefix_id.trim() : `PROD-${prodId}`;
    const allSnForProduk = snByProduk.get(prodId) || [];
    const available =
      isCable && p.cable_summary
        ? Number(p.cable_summary.total_meter || 0)
        : Number(p.stok_tersedia || 0);

    if (options.inStockOnly && available <= 0) {
      continue;
    }
    afterInStockCount++;

    const boxes: ExternalStockBoxItem[] = (p.sebaran_box || []).map(sb => ({
      boxKode: sb.box_kode,
      available: Number(sb.jumlah || 0),
      jumlah: Number(sb.jumlah || 0)
    }));

    const row: ExternalStockProductItem = {
      sku,
      kode: sku,
      produkId: prodId,
      produk_id: prodId,
      name: p.nama,
      nama: p.nama,
      produkNama: p.nama,
      produk_nama: p.nama,
      jenisId: Number(p.jenis_id),
      jenis_id: Number(p.jenis_id),
      kategoriNama: p.jenis_nama || p.kategori_nama || '-',
      jenis_nama: p.jenis_nama || p.kategori_nama || '-',
      kategoriBarang: p.kategori_barang || 'Barang Habis Pakai',
      unit: isCable ? 'meter' : p.tipe_stok || 'unit',
      tracking,
      modeStok: canonicalMode,
      mode_stok: canonicalMode,
      sumberId: p.sumber_id === 'scan_sn' ? 'scan_sn' : 'otomatis',
      sumber_id: p.sumber_id === 'scan_sn' ? 'scan_sn' : 'otomatis',
      prefixId: p.prefix_id || null,
      available,
      stok_tersedia: Number(p.stok_tersedia || 0),
      reserved: Number(p.stok_dipesan || 0),
      damaged: Number(p.stok_rusak || 0),
      stockStatus: p.status_stok || (available <= 0 ? 'habis' : 'aman'),
      boxes,
      ...(isCable && p.cable_summary
        ? {
            cableSummary: {
              rollUtuh: Number(p.cable_summary.roll_utuh || 0),
              rollTerbuka: Number(p.cable_summary.roll_terbuka || 0),
              rollHabis: Number(p.cable_summary.roll_habis || 0),
              totalMeter: Number(p.cable_summary.total_meter || 0),
              rollLengthDefault: p.cable_summary.roll_length_default ?? null,
              openRolls: p.cable_summary.open_rolls
            }
          }
        : {}),
      ...(includeSn
        ? {
            availableSerialNumbers: allSnForProduk.slice(0, snLimit),
            availableSerialNumbersTotal: allSnForProduk.length
          }
        : {})
    };

    if (skuFilter) {
      const matchesSku =
        row.sku.trim().toUpperCase() === skuFilter ||
        `PROD-${prodId}` === skuFilter ||
        String(prodId) === skuFilter ||
        (p.prefix_id && p.prefix_id.trim().toUpperCase() === skuFilter) ||
        p.nama.trim().toUpperCase() === skuFilter ||
        allSnForProduk.some(s => s.kodeId.trim().toUpperCase() === skuFilter);
      if (!matchesSku) continue;
    }
    afterSkuCount++;

    if (search) {
      const hay = [
        row.sku,
        `PROD-${prodId}`,
        row.name,
        row.produkNama,
        row.kategoriNama,
        row.kategoriBarang,
        row.tracking,
        row.modeStok,
        row.prefixId || '',
        p.catatan || '',
        ...boxes.map(b => b.boxKode),
        ...(p.cable_summary?.open_rolls || []).map(r => `${r.kode_id} ${r.box_kode || ''}`),
        ...allSnForProduk.map(s => `${s.kodeId} ${s.boxKode}`)
      ]
        .join(' ')
        .toLowerCase();

      const matchesSearch =
        hay.includes(search) ||
        (searchTokens.length > 0 && searchTokens.every(tok => hay.includes(tok)));
      if (!matchesSearch) continue;
    }

    allProducts.push(row);
  }

  const total = allProducts.length;
  const items = allProducts.slice(offset, offset + limit);

  let emptyReason: string | null = null;
  if (items.length === 0) {
    if (prods.length === 0) {
      emptyReason = 'Tidak ada produk aktif yang cocok dengan filter katalog (jenisId/kategori/mode_stok/status/partisi demo).';
    } else if (afterModeCount === 0) {
      emptyReason = `Seluruh ${prods.length} produk tersaring oleh filter tracking (${Array.from(allowedTracking || []).join(', ')}).`;
    } else if (afterInStockCount === 0) {
      emptyReason = `Seluruh ${afterModeCount} produk memiliki stok tersedia <= 0 (inStockOnly=true).`;
    } else if (afterSkuCount === 0) {
      let diagNote = '';
      try {
        const diagRows = await executeQuery<{
          kode_id: string;
          status: string | null;
          kondisi: string | null;
          is_demo: number | null;
          roll_status: string | null;
          produk_nama: string | null;
          produk_aktif: number | null;
          produk_is_demo: number | null;
          box_kode: string | null;
          box_is_demo: number | null;
        }>(
          `SELECT i.kode_id, i.status, i.kondisi, COALESCE(i.is_demo, 0) AS is_demo, i.roll_status,
                  p.nama AS produk_nama, COALESCE(p.aktif, 0) AS produk_aktif, COALESCE(p.is_demo, 0) AS produk_is_demo,
                  b.kode AS box_kode, COALESCE(b.is_demo, 0) AS box_is_demo
           FROM item i
           LEFT JOIN produk p ON i.produk_id = p.id
           LEFT JOIN box b ON i.box_id = b.id
           WHERE TRIM(UPPER(i.kode_id)) = TRIM(UPPER(?))
           LIMIT 3`,
          [skuFilter]
        );
        if (diagRows && diagRows.length > 0) {
          const d = diagRows[0];
          const reasons: string[] = [];
          const activeDemo = showDemo ? 1 : 0;
          if (String(d.status || '').trim().toLowerCase() !== 'aktif') reasons.push(`status="${d.status || '-'}"`);
          if (String(d.kondisi || '').trim().toLowerCase() === 'rusak') reasons.push(`kondisi="${d.kondisi}"`);
          if (Number(d.produk_aktif || 0) !== 1) reasons.push('produk nonaktif');
          if (Number(d.is_demo || 0) !== activeDemo) reasons.push(`partisi item is_demo=${Number(d.is_demo || 0)} (aktif=${activeDemo})`);
          if (d.box_kode && Number(d.box_is_demo || 0) !== activeDemo) reasons.push(`partisi box is_demo=${Number(d.box_is_demo || 0)} (aktif=${activeDemo})`);
          if (!d.box_kode) reasons.push('box tidak ditemukan');
          if (d.roll_status && !['UTUH', 'TERBUKA'].includes(String(d.roll_status).trim().toUpperCase())) {
            reasons.push(`roll_status="${d.roll_status}"`);
          }
          diagNote = ` (Ditemukan di tabel item pada produk "${d.produk_nama || '-'}", alasan tersaring: ${reasons.length > 0 ? reasons.join(', ') : 'cek filter katalog/inStockOnly/tracking'})`;
        }
      } catch {
        diagNote = '';
      }
      emptyReason = `Filter SKU "${skuFilter}" tidak cocok dengan produk atau SN aktif mana pun.${diagNote}`;
    } else if (total === 0 && search) {
      emptyReason = `Kata kunci "${search}" tidak cocok dengan nama, SKU, box, atau SN (${afterSkuCount} produk sebelum filter kata kunci).`;
    } else if (total > 0 && offset >= total) {
      emptyReason = `Offset (${offset}) melewati total hasil yang tersedia (${total}).`;
    } else {
      emptyReason = 'Hasil pencarian kosong.';
    }
  }

  const result: ExternalStockQueryResult = {
    total,
    limit,
    offset,
    hasMore: offset + items.length < total,
    includeSn,
    items
  };

  const trace: ExternalStockQueryTrace = {
    dataSource,
    effectiveFilters: {
      search: search || null,
      sku: skuFilter || null,
      allowedModes: allowedTracking ? Array.from(allowedTracking) : 'all',
      jenisId: catalogFilters.jenis_id ?? null,
      kategori: catalogFilters.kategori ?? null,
      kategoriBarang: catalogFilters.kategori_barang ?? null,
      stockStatus: catalogFilters.status ?? null,
      inStockOnly: Boolean(options.inStockOnly),
      includeSn,
      snLimit,
      limit,
      offset,
      showDemo
    },
    warnings,
    responseFields: items.length > 0 ? Object.keys(items[0]) : ['total', 'limit', 'offset', 'hasMore', 'includeSn', 'items'],
    emptyReason,
    ...(debugEnabled
      ? {
          stageCounts: {
            totalCatalog: prods.length,
            afterModeFilter: afterModeCount,
            afterInStockFilter: afterInStockCount,
            afterSkuFilter: afterSkuCount,
            afterSearchFilter: total,
            returnedItems: items.length
          },
          sqlDebug: {
            snQueryExecuted: shouldQuerySn,
            snQuery: shouldQuerySn ? snSql.replace(/\s+/g, ' ').trim() : undefined,
            catalogFilters,
            showDemo
          }
        }
      : {})
  };

  return { result, trace };
}

export async function queryExternalIntegrationStock(
  options: ExternalStockQueryOptions
): Promise<ExternalStockQueryResult> {
  const { result } = await queryExternalIntegrationStockWithTrace(options);
  return result;
}
