/**
 * Shared types and low-level helpers for CatalogService
 */

import { executeQuery } from '../../db/database';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../../utils/demoMode';
import type { ThresholdResolution } from '../whatsappAlertService';

export interface AtributOpsi {
  id: number;
  atribut_id: number;
  nilai: string;
  urutan: number;
}

export interface Atribut {
  id: number;
  jenis_id: number;
  kode: string;
  nama: string;
  tipe_isian: 'angka' | 'pilihan' | 'teks';
  satuan?: string | null;
  wajib: boolean | number;
  urutan: number;
  masuk_nama: boolean | number;
  opsi?: AtributOpsi[];
}

export interface Jenis {
  id: number;
  nama: string;
  sumber_id_bawaan: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
  prefix_id_bawaan?: string | null;
  aktif: boolean | number;
  dibuat_pada: string;
  atributs?: Atribut[];
  total_produk?: number;
}

export interface Produk {
  id: number;
  jenis_id: number;
  jenis_nama?: string;
  kategori_id?: number;
  kategori_nama?: string;
  nama: string;
  kategori: 'fast_moving' | 'recycle';
  kategori_barang?: 'Alat' | 'Barang Habis Pakai';
  tipe_stok?: string;
  catatan?: string | null;
  aktif: boolean | number;
  dibuat_oleh?: string | null;
  dibuat_pada: string;
  total_stok?: number;
  stok_rusak?: number;
  tipes?: Tipe[];
  total_tipe?: number;
  status_stok?: 'aman' | 'menipis' | 'habis';
}

export interface NilaiAtributInput {
  atribut_id: number;
  nilai_angka?: number | null;
  opsi_id?: number | null;
  opsi_baru?: string | null;
  nilai_teks?: string | null;
}

export interface TipeStockBreakdown {
  baru: number;
  baik: number;
  perlu_perbaikan: number;
  rusak: number;
}

export interface TipeStockSummary {
  stok_tersedia: number;
  stok_dipesan: number;
  stok_rusak: number;
  stok_total: number;
  stok_per_kondisi: TipeStockBreakdown;
}

export interface TipeBoxDistribution {
  box_id: string;
  box_kode: string;
  box_keterangan?: string;
  jumlah: number;
}

export interface TipeHistoryEntry {
  id_aktivitas: string;
  aksi: string;
  waktu: string;
  catatan?: string;
  nama_pelaku?: string;
  jumlah?: number;
  kode_id?: string;
  status_sebelum?: string;
  status_sesudah?: string;
}

export interface TipeNilaiView {
  atribut_id: number;
  atribut_nama: string;
  tipe_isian: string;
  satuan?: string;
  nilai_tampil: string;
  nilai_angka?: number;
  opsi_id?: number;
  nilai_teks?: string;
}

export interface Tipe {
  id: number;
  produk_id: number;
  produk_nama?: string;
  jenis_nama?: string;
  nama_tipe: string;
  catatan?: string | null;
  sumber_id: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
  mode_stok: 'per_id' | 'jumlah';
  prefix_id?: string | null;
  pola_id?: string | null;
  id_dikunci: boolean | number;
  aktif: boolean | number;
  dibuat_pada: string;
  stok_total?: number;
  stok_tersedia?: number;
  stok_dipesan?: number;
  stok_rusak?: number;
  stok_per_kondisi?: TipeStockBreakdown;
  sebaran_box?: TipeBoxDistribution[];
  riwayat_terakhir?: TipeHistoryEntry[];
  nilai_atribut?: TipeNilaiView[];
  status_stok?: 'aman' | 'menipis' | 'habis';
  threshold?: ThresholdResolution;
}

export interface ListTipeOptions {
  includeHistory?: boolean;
  includeBoxDistribution?: boolean;
  includeAttributes?: boolean;
  includeStock?: boolean;
}

export interface PhysicalCountRow {
  total?: number | string;
  rusak?: number | string;
  baru?: number | string;
  baik?: number | string;
  perlu_perbaikan?: number | string;
}

export interface TotalCountRow {
  total?: number | string;
}

export interface InsertResultRow {
  insertId?: number;
  id?: number;
}

export interface TipeNilaiRow {
  atribut_id: number;
  atribut_nama: string;
  tipe_isian: string;
  satuan?: string;
  nilai_angka?: number;
  opsi_id?: number;
  opsi_nilai?: string;
  nilai_teks?: string;
}

export interface TransactionConn {
  query: <T = unknown>(sql: string, params?: unknown[]) => Promise<T>;
}

export function formatAttributeValue(
  tipeIsian: string,
  params: {
    nilai_angka?: number | null;
    satuan?: string | null;
    opsi_nilai?: string | null;
    nilai_teks?: string | null;
  }
): string {
  if (tipeIsian === 'angka' && typeof params.nilai_angka === 'number') {
    return `${params.nilai_angka}${params.satuan || ''}`;
  }
  if (tipeIsian === 'pilihan') {
    return (params.opsi_nilai || '').trim();
  }
  if (tipeIsian === 'teks') {
    return (params.nilai_teks || '').trim();
  }
  return '';
}

export async function computeTipeStockSummary(tipeId: number): Promise<TipeStockSummary> {
  const showDemo = await isDemoModeEnabled();
  const itemDemoClause = demoModeSqlPredicate(undefined, showDemo);

  const physicalRows = await executeQuery<PhysicalCountRow & { dipesan?: number | string }>(
    `SELECT
       COUNT(id) as total,
       SUM(CASE WHEN kondisi = 'Rusak' THEN 1 ELSE 0 END) as rusak,
       SUM(CASE WHEN kondisi = 'Baru' THEN 1 ELSE 0 END) as baru,
       SUM(CASE WHEN kondisi = 'Baik' OR kondisi IS NULL THEN 1 ELSE 0 END) as baik,
       SUM(CASE WHEN kondisi = 'Perlu Perbaikan' THEN 1 ELSE 0 END) as perlu_perbaikan,
       SUM(CASE WHEN status = 'dipesan' THEN 1 ELSE 0 END) as dipesan
     FROM item
     WHERE tipe_id = ? AND status = 'aktif'${itemDemoClause}`,
    [tipeId]
  );

  const reservedRows = await executeQuery<TotalCountRow>(
    `SELECT COUNT(id) as total FROM item WHERE tipe_id = ? AND status = 'dipesan'${itemDemoClause}`,
    [tipeId]
  );

  const row = physicalRows[0] || {};
  const countPhysicalTotal = Number(row.total || 0);
  const countRusakItem = Number(row.rusak || 0);
  const countAvailableItem = Math.max(0, countPhysicalTotal - countRusakItem);
  const countDipesanItem = Number(reservedRows[0]?.total || row.dipesan || 0);

  const sjStok = await executeQuery<TotalCountRow & { reserved?: number | string }>(
    `SELECT COALESCE(SUM(GREATEST(0, jumlah - COALESCE(reserved_qty, 0))), 0) as total,
            COALESCE(SUM(COALESCE(reserved_qty, 0)), 0) as reserved
     FROM stok_jumlah WHERE tipe_id = ?${itemDemoClause}`,
    [tipeId]
  );
  const countSjAvailable = Number(sjStok[0]?.total || 0);
  const countSjReserved = Number(sjStok[0]?.reserved || 0);

  const stokTersedia = countAvailableItem + countSjAvailable;
  const stokDipesan = countDipesanItem + countSjReserved;
  return {
    stok_tersedia: stokTersedia,
    stok_dipesan: stokDipesan,
    stok_rusak: countRusakItem,
    stok_total: stokTersedia + stokDipesan + countRusakItem,
    stok_per_kondisi: {
      baru: Number(row.baru || 0),
      baik: Number(row.baik || 0),
      perlu_perbaikan: Number(row.perlu_perbaikan || 0),
      rusak: countRusakItem
    }
  };
}

export async function findActiveProdukHeader(id: number): Promise<Produk | null> {
  const rows = await executeQuery<Produk>(
    `SELECT p.*, j.nama as jenis_nama
     FROM produk p
     JOIN jenis j ON p.jenis_id = j.id
     WHERE p.id = ?`,
    [id]
  );
  return rows && rows.length > 0 ? rows[0] : null;
}

export async function renameArchivedCollisions(
  conn: TransactionConn,
  table: 'produk' | 'tipe',
  nameCol: 'nama' | 'nama_tipe',
  selectSql: string,
  params: unknown[]
): Promise<void> {
  const inactiveDup = (await conn.query(selectSql, params)) as Array<Record<string, unknown>>;
  if (Array.isArray(inactiveDup) && inactiveDup.length > 0) {
    for (const arch of inactiveDup) {
      const archId = Number(arch.id);
      const oldName = String(arch[nameCol] || '');
      await conn.query(`UPDATE ${table} SET ${nameCol} = ? WHERE id = ?`, [
        `${oldName} [arsip-${archId}-${Date.now().toString().slice(-4)}]`,
        archId
      ]);
    }
  }
}

export async function validateBulkDeleteIds<T>(
  ids: number[],
  emptyMessage: string,
  fallbackErrorPrefix: string,
  checkSingle: (id: number) => Promise<{ canDelete: boolean; message?: string; existing?: T }>
): Promise<{ canDelete: boolean; message?: string; items: T[] }> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isFinite(id) && id > 0)));
  if (uniqueIds.length === 0) {
    return { canDelete: false, message: emptyMessage, items: [] };
  }
  const items: T[] = [];
  for (const id of uniqueIds) {
    const check = await checkSingle(id);
    if (!check.canDelete || !check.existing) {
      return {
        canDelete: false,
        message: check.message || `${fallbackErrorPrefix} #${id} tidak dapat dihapus.`,
        items: []
      };
    }
    items.push(check.existing);
  }
  return { canDelete: true, items };
}
