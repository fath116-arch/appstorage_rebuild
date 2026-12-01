/**
 * Shared types, attribution helpers, and stock lookup queries for StockService
 */

import { executeQuery } from '../../db/database';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../../utils/demoMode';

export interface Box {
  id: string;
  kode: string;
  keterangan?: string | null;
  aktif: boolean | number;
  dibuat_pada: string;
  total_item?: number;
}

export interface ItemFisik {
  id: string;
  kode_id: string;
  tipe_id: number;
  box_id: string;
  status: 'aktif' | 'dipesan' | 'keluar';
  kondisi?: 'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak';
  catatan_kondisi?: string | null;
  reserved_for_request_id?: string | null;
  reserved_for_user_id?: string | null;
  dibuat_pada: string;
  nama_tipe?: string;
  nama_produk?: string;
  produk_id?: number;
  kode_box?: string;
  kategori_barang?: 'Alat' | 'Barang Habis Pakai';
  tipe_stok?: string;
}

export interface StokJumlah {
  tipe_id: number;
  box_id: string;
  jumlah: number;
  reserved_qty?: number;
  nama_tipe?: string;
  nama_produk?: string;
  kode_box?: string;
}

export interface StockAttributionInput {
  actorId?: string;
  actorName?: string;
  recordedById?: string;
  recordedByName?: string;
  recordedByRole?: string;
  onBehalfReason?: string;
  occurredAt?: string;
  requestId?: string;
  referenceType?: string;
  referenceNumber?: string;
  recipientDestination?: string;
}

export interface SearchStockItemResult extends ItemFisik {
  jenis_nama?: string;
  selectable: boolean;
  unselectableReason: string | null;
}

export interface TotalCountRow {
  total: number | string;
}

export interface BoxItemDetailRow extends ItemFisik {
  nama_tipe: string;
  nama_produk: string;
  jenis_nama: string;
}

export interface BoxStokJumlahDetailRow extends StokJumlah {
  nama_tipe: string;
  nama_produk: string;
  jenis_nama: string;
}

export interface DuplicateItemRow extends ItemFisik {
  kode_box: string;
  nama_tipe: string;
  nama_produk: string;
}

export interface ArchiveItemRow extends DuplicateItemRow {
  jenis_nama: string;
}

export interface TipeItemRow extends ItemFisik {
  box_kode: string;
  box_keterangan?: string | null;
}

export interface TipeStokJumlahRow extends StokJumlah {
  box_kode: string;
  box_keterangan?: string | null;
}

export interface KodeIdRow {
  kode_id: string;
}

export interface StokJumlahDeleteRow {
  tipe_id: number;
  box_id: string;
  jumlah: number;
  reserved_qty: number;
  kode_box: string;
  nama_tipe: string;
  nama_produk: string;
}

export function buildAttributionFields(input: StockAttributionInput, fallbackUserId: string) {
  return {
    pelaku_id: input.actorId || fallbackUserId,
    actor_id: input.actorId || fallbackUserId,
    actor_nama: input.actorName,
    recorded_by_id: input.recordedById || fallbackUserId,
    recorded_by_nama: input.recordedByName,
    recorded_by_role: input.recordedByRole,
    on_behalf_reason: input.onBehalfReason,
    occurred_at: input.occurredAt
  };
}

export async function getStock(tipeId: number): Promise<number> {
  const showDemo = await isDemoModeEnabled();
  const demoClause = demoModeSqlPredicate(undefined, showDemo);
  const sjRows = await executeQuery<TotalCountRow>(
    `SELECT COALESCE(SUM(GREATEST(0, jumlah - COALESCE(reserved_qty, 0))), 0) as total FROM stok_jumlah WHERE tipe_id = ?${demoClause}`,
    [tipeId]
  );
  const itemRows = await executeQuery<TotalCountRow>(
    `SELECT COUNT(*) as total FROM item WHERE tipe_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')${demoClause}`,
    [tipeId]
  );
  return Number(sjRows[0]?.total || 0) + Number(itemRows[0]?.total || 0);
}

export async function searchStockItems(query: string): Promise<SearchStockItemResult[]> {
  const showDemo = await isDemoModeEnabled();
  const cleanQ = (query || '').trim();
  const pattern = `%${cleanQ}%`;

  const rows = await executeQuery<DuplicateItemRow & { jenis_nama?: string }>(
    `SELECT i.*, b.kode as kode_box, t.nama_tipe, p.nama as nama_produk, p.id as produk_id,
            p.kategori_barang, p.tipe_stok, j.nama as jenis_nama
     FROM item i
     JOIN box b ON i.box_id = b.id
     JOIN tipe t ON i.tipe_id = t.id
     JOIN produk p ON t.produk_id = p.id
     JOIN jenis j ON p.jenis_id = j.id
     WHERE p.aktif = 1 AND t.aktif = 1${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('p', showDemo)}${demoModeSqlPredicate('t', showDemo)}
       AND (
         UPPER(i.kode_id) LIKE UPPER(?)
         OR UPPER(p.nama) LIKE UPPER(?)
         OR UPPER(t.nama_tipe) LIKE UPPER(?)
         OR UPPER(b.kode) LIKE UPPER(?)
       )
     ORDER BY CASE WHEN i.status = 'aktif' THEN 0 WHEN i.status = 'dipesan' THEN 1 ELSE 2 END, p.nama ASC, i.kode_id ASC
     LIMIT 50`,
    [pattern, pattern, pattern, pattern]
  );

  return rows.map((row) => {
    let unselectableReason: string | null = null;
    if (row.status === 'keluar') {
      unselectableReason = 'Sudah keluar / tidak tersedia di gudang';
    } else if (row.status === 'dipesan' || row.reserved_for_request_id) {
      unselectableReason = `Sedang dipesan untuk Request #${row.reserved_for_request_id || '-'}`;
    } else if (row.kondisi === 'Rusak') {
      unselectableReason = 'Kondisi Rusak — tidak dapat dikeluarkan sebagai barang layak';
    }

    return {
      ...row,
      selectable: unselectableReason === null && row.status === 'aktif',
      unselectableReason
    };
  });
}

export async function checkDuplicateKodeId(
  kodeId: string
): Promise<{ exists: boolean; item?: DuplicateItemRow }> {
  const cleanKode = kodeId.trim();
  const rows = await executeQuery<DuplicateItemRow>(
    `SELECT i.*, b.kode as kode_box, t.nama_tipe, p.nama as nama_produk,
            p.id as produk_id, p.kategori_barang, p.tipe_stok
     FROM item i
     JOIN box b ON i.box_id = b.id
     JOIN tipe t ON i.tipe_id = t.id
     JOIN produk p ON t.produk_id = p.id
     WHERE UPPER(i.kode_id) = UPPER(?)`,
    [cleanKode]
  );

  if (rows && rows.length > 0) {
    return { exists: true, item: rows[0] };
  }
  return { exists: false };
}

export async function getItemsByTipe(tipeId: number, options?: { excludeRusak?: boolean }) {
  const showDemo = await isDemoModeEnabled();
  let itemQuery = `SELECT i.*, b.kode as box_kode, b.keterangan as box_keterangan
     FROM item i
     JOIN box b ON i.box_id = b.id
     WHERE i.tipe_id = ? AND i.status = 'aktif'${demoModeSqlPredicate('i', showDemo)}`;

  if (options?.excludeRusak) {
    itemQuery += ` AND (i.kondisi IS NULL OR i.kondisi != 'Rusak')`;
  }

  itemQuery += ` ORDER BY i.kode_id ASC`;

  const items = await executeQuery<TipeItemRow>(itemQuery, [tipeId]);

  const stokJumlah = await executeQuery<TipeStokJumlahRow>(
    `SELECT sj.*, b.kode as box_kode, b.keterangan as box_keterangan
     FROM stok_jumlah sj
     JOIN box b ON sj.box_id = b.id
     WHERE sj.tipe_id = ? AND sj.jumlah > 0${demoModeSqlPredicate('sj', showDemo)}
     ORDER BY b.kode ASC`,
    [tipeId]
  );

  return { items, stokJumlah };
}
