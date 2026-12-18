/**
 * Shared External Ticket Inventory Query Service (v1.4.2)
 * Menyatukan pembacaan katalog & stok untuk seluruh mode (serial/per_id, quantity/jumlah, & roll_meter)
 * lintas /api/tickets/stock dan /api/integrasi/ticket/* serta lintas provider MariaDB, PostgreSQL, & MemoryStore.
 */

import { executeQuery } from '../db/database';
import { CatalogService, normalizeModeStok } from './catalogService';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../utils/demoMode';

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
    } else if (tok === 'quantity' || tok === 'qty' || tok === 'jumlah' || tok === 'tanpa_id') {
      modes.add('jumlah');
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

export async function queryExternalIntegrationStock(
  options: ExternalStockQueryOptions
): Promise<ExternalStockQueryResult> {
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

  const allowedModes = parseExternalModeFilter(options.trackingRaw);
  const showDemo = await isDemoModeEnabled();

  const snByProduk = new Map<number, ExternalStockSerialNumber[]>();
  if (includeSn || Boolean(search) || Boolean(skuFilter)) {
    const snRows = await executeQuery<ActiveSerialItemRow>(
      `SELECT i.kode_id, i.produk_id, i.kondisi, b.kode AS box_kode
       FROM item i
       JOIN box b ON i.box_id = b.id
       WHERE LOWER(TRIM(i.status)) = 'aktif'
         AND (i.kondisi IS NULL OR LOWER(TRIM(i.kondisi)) != 'rusak')
         AND (
           i.roll_status IS NULL
           OR TRIM(i.roll_status) = ''
           OR (UPPER(TRIM(i.roll_status)) IN ('UTUH', 'TERBUKA') AND COALESCE(i.length_remaining, 0) > 0)
         )${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('b', showDemo)}
       ORDER BY i.kode_id ASC`
    );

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

  const prods = await CatalogService.listProdukWithFullDetails({
    jenis_id: options.jenisId && Number.isFinite(options.jenisId) ? options.jenisId : undefined,
    kategori: options.kategori || undefined,
    kategori_barang: options.kategoriBarang || undefined,
    mode_stok: allowedModes ? Array.from(allowedModes) : undefined,
    status: options.stockStatus && options.stockStatus.toUpperCase() !== 'ALL' ? options.stockStatus : undefined
  });

  const allProducts: ExternalStockProductItem[] = [];

  for (const p of prods) {
    const prodId = Number(p.id);
    const canonicalMode = normalizeModeStok(p.mode_stok, p.sumber_id);
    if (allowedModes && !allowedModes.has(canonicalMode)) {
      continue;
    }

    const sku = p.prefix_id && p.prefix_id.trim() ? p.prefix_id.trim() : `PROD-${prodId}`;
    const allSnForProduk = snByProduk.get(prodId) || [];
    const isCable = canonicalMode === 'roll_meter';
    const available =
      isCable && p.cable_summary
        ? Number(p.cable_summary.total_meter || 0)
        : Number(p.stok_tersedia || 0);

    if (options.inStockOnly && available <= 0) {
      continue;
    }

    const tracking: ExternalTrackingMode = isCable
      ? 'roll_meter'
      : canonicalMode === 'jumlah'
        ? 'quantity'
        : 'serial';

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
        row.sku.toUpperCase() === skuFilter ||
        `PROD-${prodId}` === skuFilter ||
        String(prodId) === skuFilter ||
        (p.prefix_id && p.prefix_id.trim().toUpperCase() === skuFilter) ||
        p.nama.trim().toUpperCase() === skuFilter ||
        allSnForProduk.some(s => s.kodeId.toUpperCase() === skuFilter);
      if (!matchesSku) continue;
    }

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

  return {
    total,
    limit,
    offset,
    hasMore: offset + items.length < total,
    includeSn,
    items
  };
}
