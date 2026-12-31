/**
 * Stock & Box Service (v1.4.0 Produk-Only Canonical Inventory Model)
 * Mengelola Box Penyimpanan, Item Fisik Ber-ID, Stok Jumlah, Pencarian Item,
 * Barang Keluar (Tunggal & Keranjang), Arsip, Restore, & Detail 3-Tab Kondisi Produk.
 */

import { executeQuery, runTransaction } from '../db/database';
import { ActivityDetailInput, ActivityLogService } from './activityLogService';
import { CatalogService, Produk } from './catalogService';
import { ConfirmationService } from './confirmationService';
import { TrashService } from './trashService';
import { demoModeSqlPredicate, getActiveDemoFlag, isDemoModeEnabled } from '../utils/demoMode';
import { CableStockService } from './cableStockService';
import { generateUniqueSNBatch } from '../utils/snGenerator';
import crypto from 'crypto';

function getAffectedRows(result: unknown): number {
  if (!result || typeof result !== 'object') return 0;
  const raw = (result as { affectedRows?: unknown }).affectedRows;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

export interface Box {
  id: string;
  kode: string;
  keterangan?: string | null;
  aktif: boolean | number;
  is_demo?: boolean | number;
  dibuat_pada: string;
  total_item?: number;
}

export type ItemCondition = 'Baru' | 'Baik' | 'Terpakai' | 'Perlu Perbaikan' | 'Rusak';

export function normalizeItemCondition(raw?: unknown): ItemCondition | undefined {
  if (raw === undefined || raw === null) return undefined;
  const clean = String(raw).trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (!clean) return undefined;
  if (clean === 'baru') return 'Baru';
  if (clean === 'baik' || clean === 'normal') return 'Baik';
  if (clean === 'terpakai' || clean === 'bekas' || clean === 'dipakai' || clean === 'used') return 'Terpakai';
  if (clean === 'perlu perbaikan' || clean === 'perbaikan' || clean === 'servis') return 'Perlu Perbaikan';
  if (clean === 'rusak' || clean === 'broken' || clean === 'damaged') return 'Rusak';
  return undefined;
}

export interface ItemFisik {
  id: string;
  kode_id: string;
  produk_id: number;
  box_id: string;
  status: 'aktif' | 'dipesan' | 'keluar';
  kondisi?: ItemCondition;
  catatan_kondisi?: string | null;
  reserved_for_user_id?: string | null;
  dibuat_pada: string;
  nama_produk?: string;
  kode_box?: string;
  box_kode?: string;
  box_keterangan?: string | null;
  kategori_barang?: 'Alat' | 'Barang Habis Pakai';
  tipe_stok?: string;
  mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
  length_initial?: number | null;
  length_remaining?: number | null;
  roll_status?: 'UTUH' | 'TERBUKA' | 'HABIS' | null;
  opened_at?: string | null;
}

export interface StokJumlah {
  produk_id: number;
  box_id: string;
  jumlah: number;
  reserved_qty?: number;
  nama_produk?: string;
  kode_box?: string;
  box_kode?: string;
  box_keterangan?: string | null;
}

export interface StockAttributionInput {
  actorId?: string;
  actorName?: string;
  recordedById?: string;
  recordedByName?: string;
  recordedByRole?: string;
  onBehalfReason?: string;
  occurredAt?: string;
  referenceType?: string;
  referenceNumber?: string;
  recipientDestination?: string;
}

export interface SearchStockItemResult extends ItemFisik {
  jenis_nama?: string;
  selectable: boolean;
  unselectableReason: string | null;
}

interface TotalCountRow {
  total: number | string;
}

interface BoxItemDetailRow extends ItemFisik {
  nama_produk: string;
  jenis_nama: string;
}

interface BoxStokJumlahDetailRow extends StokJumlah {
  nama_produk: string;
  jenis_nama: string;
}

interface DuplicateItemRow extends ItemFisik {
  kode_box: string;
  nama_produk: string;
}

interface ArchiveItemRow extends DuplicateItemRow {
  jenis_nama: string;
}

interface ProdukItemRow extends ItemFisik {
  box_kode: string;
  box_keterangan?: string | null;
}

interface ProdukStokJumlahRow extends StokJumlah {
  box_kode: string;
  box_keterangan?: string | null;
}

interface KodeIdRow {
  kode_id: string;
}

export class StockService {
  /**
   * Mengambil stok tersedia tunggal untuk satu Produk.
   * Untuk mode roll_meter, mengembalikan total METER tersedia (konsumsi FIFO).
   * Untuk jumlah ROLL aktif (UTUH + TERBUKA), gunakan getRollStockCount(produkId).
   */
  static async getStock(produkId: number): Promise<number> {
    const showDemo = await isDemoModeEnabled();
    const prodRows = await executeQuery<{ mode_stok?: string }>(
      `SELECT p.mode_stok FROM produk p WHERE p.id = ?${demoModeSqlPredicate('p', showDemo)}`,
      [produkId]
    );
    if (prodRows?.[0]?.mode_stok === 'roll_meter') {
      const cableRows = await executeQuery<{ total_meter?: number | string }>(
        `SELECT COALESCE(SUM(length_remaining), 0) as total_meter
         FROM item
         WHERE produk_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')${demoModeSqlPredicate(undefined, showDemo)}`,
        [produkId]
      );
      return Number((Math.round(Number(cableRows[0]?.total_meter || 0) * 100) / 100).toFixed(2));
    }
    const sjRows = await executeQuery<TotalCountRow>(
      `SELECT COALESCE(SUM(GREATEST(0, jumlah - COALESCE(reserved_qty, 0))), 0) as total FROM stok_jumlah WHERE produk_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [produkId]
    );
    const itemRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(*) as total FROM item WHERE produk_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')${demoModeSqlPredicate(undefined, showDemo)}`,
      [produkId]
    );
    const totalSj = Number(sjRows[0]?.total || 0);
    const totalItem = Number(itemRows[0]?.total || 0);
    return totalSj + totalItem;
  }

  /**
   * Menghitung jumlah roll kabel aktif (UTUH + TERBUKA) untuk produk ber-mode roll_meter.
   */
  static async getRollStockCount(produkId: number): Promise<number> {
    const showDemo = await isDemoModeEnabled();
    const cableRows = await executeQuery<{
      total_meter?: number | string;
      roll_utuh?: number | string;
      roll_terbuka?: number | string;
    }>(
      `SELECT
         COALESCE(SUM(length_remaining), 0) as total_meter,
         SUM(CASE WHEN roll_status = 'UTUH' AND length_remaining > 0 THEN 1 ELSE 0 END) as roll_utuh,
         SUM(CASE WHEN roll_status = 'TERBUKA' AND length_remaining > 0 THEN 1 ELSE 0 END) as roll_terbuka
       FROM item
       WHERE produk_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')${demoModeSqlPredicate(undefined, showDemo)}`,
      [produkId]
    );
    return Number(cableRows[0]?.roll_utuh || 0) + Number(cableRows[0]?.roll_terbuka || 0);
  }

  // ============================================================================
  // 1. PENGELOLAAN BOX
  // ============================================================================

  static async listBoxes(): Promise<Box[]> {
    const showDemo = await isDemoModeEnabled();
    const list = await executeQuery<Box>(
      `SELECT b.*,
        (SELECT COUNT(i.id) FROM item i WHERE i.box_id = b.id AND i.status IN ('aktif', 'dipesan') AND (i.roll_status IS NULL OR (i.roll_status IN ('UTUH', 'TERBUKA') AND COALESCE(i.length_remaining, 0) > 0))${demoModeSqlPredicate('i', showDemo)}) +
        (SELECT COALESCE(SUM(sj.jumlah), 0) FROM stok_jumlah sj WHERE sj.box_id = b.id${demoModeSqlPredicate('sj', showDemo)}) as total_item
       FROM box b
       WHERE b.aktif = 1${demoModeSqlPredicate('b', showDemo)}
       ORDER BY b.kode ASC`
    );
    return list;
  }

  static async getBoxById(id: string): Promise<Box | null> {
    const showDemo = await isDemoModeEnabled();
    const rows = await executeQuery<Box>(
      `SELECT * FROM box WHERE id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [id]
    );
    if (!rows || rows.length === 0) return null;
    return rows[0];
  }

  static async getBoxByKode(kode: string): Promise<Box | null> {
    const showDemo = await isDemoModeEnabled();
    const cleanKode = kode.trim().toUpperCase();
    const rows = await executeQuery<Box>(
      `SELECT * FROM box WHERE UPPER(kode) = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [cleanKode]
    );
    if (!rows || rows.length === 0) return null;
    return rows[0];
  }

  static async createBox(kode: string, keterangan?: string, userId?: string): Promise<Box> {
    const cleanKode = kode.trim().toUpperCase();
    const demoFlag = await getActiveDemoFlag();

    const existing = await this.getBoxByKode(cleanKode);
    if (existing) {
      throw new Error(`Box dengan kode "${cleanKode}" sudah terdaftar.`);
    }

    const globalCollision = await executeQuery<{ id: string; is_demo?: number }>(
      'SELECT id, COALESCE(is_demo, 0) as is_demo FROM box WHERE UPPER(kode) = ? LIMIT 1',
      [cleanKode]
    );
    if (globalCollision && globalCollision.length > 0 && Number(globalCollision[0].is_demo || 0) !== demoFlag) {
      throw new Error(
        `Kode Box "${cleanKode}" sudah terpakai oleh data ${demoFlag === 1 ? 'asli (sedang tersembunyi)' : 'demo (sedang tersembunyi)'}. Gunakan kode lain (misalnya awalan "DEMO-").`
      );
    }

    const boxId = `box-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

    await executeQuery(
      `INSERT INTO box (id, kode, keterangan, aktif, is_demo) VALUES (?, ?, ?, 1, ?)`,
      [boxId, cleanKode, keterangan ? keterangan.trim() : null, demoFlag]
    );

    if (userId) {
      await ActivityLogService.recordActivity({
        aksi: 'tambah_box',
        pelaku_id: userId,
        box_tujuan: cleanKode,
        is_demo: demoFlag,
        catatan: `Membuat Box penyimpanan baru "${cleanKode}"`
      });
    }

    const created = await this.getBoxById(boxId);
    return created!;
  }

  static async canDeleteBox(id: string): Promise<{ canDelete: boolean; message?: string; existing?: Box }> {
    const showDemo = await isDemoModeEnabled();
    const existing = await this.getBoxById(id);
    if (!existing || !existing.aktif) {
      return { canDelete: false, message: 'Storage Box tidak ditemukan.' };
    }

    const itemRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(*) as total FROM item WHERE box_id = ? AND status IN ('aktif', 'dipesan')${demoModeSqlPredicate(undefined, showDemo)}`,
      [id]
    );
    const activeItems = Number(itemRows[0]?.total || 0);

    const sjRows = await executeQuery<{ total: number | string; reserved: number | string }>(
      `SELECT COALESCE(SUM(jumlah), 0) as total, COALESCE(SUM(COALESCE(reserved_qty, 0)), 0) as reserved FROM stok_jumlah WHERE box_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [id]
    );
    const activeSj = Number(sjRows[0]?.total || 0);
    const reservedSj = Number(sjRows[0]?.reserved || 0);

    if (activeItems > 0 || activeSj > 0 || reservedSj > 0) {
      return {
        canDelete: false,
        existing,
        message: `Tidak dapat menghapus Storage Box "${existing.kode}" karena masih menyimpan ${activeItems} item ber-ID dan ${activeSj} stok jumlah.`
      };
    }

    return { canDelete: true, existing };
  }

  static async deleteBox(id: string, userId: string): Promise<{ success: boolean; message: string }> {
    const check = await this.canDeleteBox(id);
    if (!check.canDelete || !check.existing) {
      return { success: false, message: check.message || 'Storage Box tidak dapat dihapus.' };
    }
    const existing = check.existing;

    await TrashService.moveToTrash({
      jenis_objek: 'box',
      objek_id: existing.id,
      snapshot: existing,
      dihapus_oleh: userId,
      catatan: `Hapus Storage Box "${existing.kode}"`
    });

    await executeQuery('UPDATE box SET aktif = 0 WHERE id = ?', [existing.id]);
    return {
      success: true,
      message: `Storage Box "${existing.kode}" berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  static async canDeleteBoxBulk(ids: string[]): Promise<{ canDelete: boolean; message?: string; items: Box[] }> {
    const uniqueIds = Array.from(new Set(ids.map(s => String(s).trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { canDelete: false, message: 'Pilih minimal 1 Storage Box untuk dihapus.', items: [] };
    }
    const items: Box[] = [];
    for (const id of uniqueIds) {
      const check = await this.canDeleteBox(id);
      if (!check.canDelete || !check.existing) {
        return { canDelete: false, message: check.message || `Storage Box "${id}" tidak dapat dihapus.`, items: [] };
      }
      items.push(check.existing);
    }
    return { canDelete: true, items };
  }

  static async deleteBoxBulk(ids: string[], userId: string): Promise<{ success: boolean; deletedCount: number; message: string }> {
    const check = await this.canDeleteBoxBulk(ids);
    if (!check.canDelete) {
      return { success: false, deletedCount: 0, message: check.message || 'Storage Box terpilih tidak dapat dihapus.' };
    }
    for (const existing of check.items) {
      await TrashService.moveToTrash({
        jenis_objek: 'box',
        objek_id: existing.id,
        snapshot: existing,
        dihapus_oleh: userId,
        catatan: `Hapus Massal Storage Box "${existing.kode}"`
      });
      await executeQuery('UPDATE box SET aktif = 0 WHERE id = ?', [existing.id]);
    }
    return {
      success: true,
      deletedCount: check.items.length,
      message: `${check.items.length} Storage Box berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  /**
   * Mengambil seluruh isi box (dikelompokkan per produk)
   */
  static async getBoxContents(boxId: string) {
    const showDemo = await isDemoModeEnabled();
    const box = await this.getBoxById(boxId);
    if (!box) {
      throw new Error(`Box ID "${boxId}" tidak ditemukan.`);
    }

    const items = await executeQuery<BoxItemDetailRow>(
      `SELECT i.*, p.mode_stok, p.roll_length_default, p.nama as nama_produk, p.tipe_stok, j.nama as jenis_nama
       FROM item i
       JOIN produk p ON i.produk_id = p.id
       JOIN jenis j ON p.jenis_id = j.id
       WHERE i.box_id = ? AND i.status = 'aktif'${demoModeSqlPredicate('i', showDemo)}
       ORDER BY p.nama ASC, i.kode_id ASC`,
      [boxId]
    );

    const stokJumlahList = await executeQuery<BoxStokJumlahDetailRow>(
      `SELECT sj.*, p.nama as nama_produk, p.tipe_stok, j.nama as jenis_nama
       FROM stok_jumlah sj
       JOIN produk p ON sj.produk_id = p.id
       JOIN jenis j ON p.jenis_id = j.id
       WHERE sj.box_id = ? AND sj.jumlah > 0${demoModeSqlPredicate('sj', showDemo)}
       ORDER BY p.nama ASC`,
      [boxId]
    );

    const grouped: { [produkNama: string]: { items: BoxItemDetailRow[]; stokJumlah: number } } = {};

    for (const it of items) {
      if (!grouped[it.nama_produk]) grouped[it.nama_produk] = { items: [], stokJumlah: 0 };
      grouped[it.nama_produk].items.push(it);
    }

    for (const sj of stokJumlahList) {
      if (!grouped[sj.nama_produk]) grouped[sj.nama_produk] = { items: [], stokJumlah: 0 };
      grouped[sj.nama_produk].stokJumlah += sj.jumlah;
    }

    const activeItemsCount = items.filter((it: any) => {
      if (it.mode_stok === 'roll_meter' || it.roll_status != null) {
        return (it.roll_status === 'UTUH' || it.roll_status === 'TERBUKA') && Number(it.length_remaining ?? 0) > 0;
      }
      return true;
    }).length;

    return {
      box,
      total_items: activeItemsCount,
      total_stok_jumlah: stokJumlahList.reduce((acc, cur) => acc + cur.jumlah, 0),
      contents: grouped,
      raw_items: items,
      raw_stok_jumlah: stokJumlahList
    };
  }

  /**
   * Memindahkan item fisik atau stok jumlah antar box
   */
  static async pindahBox(input: StockAttributionInput & {
    itemId?: string;
    produkId?: number;
    boxAsalId: string;
    boxTujuanId: string;
    jumlah?: number;
    userId: string;
    catatan?: string;
  }) {
    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
    const boxAsal = await this.getBoxById(input.boxAsalId);
    const boxTujuan = await this.getBoxById(input.boxTujuanId);

    if (!boxAsal || !boxTujuan) {
      throw new Error('Box asal atau box tujuan tidak ditemukan.');
    }

    return await runTransaction(async (conn) => {
      let namaSnapshot = '';
      let movedCount = 0;
      let produkId = input.produkId;

      if (input.itemId) {
        const itemRows = await conn.query<DuplicateItemRow[]>(
          `SELECT * FROM item WHERE id = ? AND status = 'aktif'${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
          [input.itemId]
        );
        if (!itemRows || itemRows.length === 0) {
          throw new Error(`Item fisik #${input.itemId} tidak aktif atau tidak ditemukan.`);
        }
        const item = itemRows[0];
        produkId = Number(item.produk_id);

        const prod = await CatalogService.getProdukById(produkId);
        namaSnapshot = prod ? prod.nama : `Produk #${produkId}`;

        const moveItemRes = await conn.query(
          "UPDATE item SET box_id = ? WHERE id = ? AND status = 'aktif'",
          [input.boxTujuanId, input.itemId]
        );
        if (getAffectedRows(moveItemRes) !== 1) {
          throw new Error(`Item fisik #${input.itemId} sudah berubah status oleh transaksi lain.`);
        }
        movedCount = 1;
      } else if (input.produkId && input.jumlah && input.jumlah > 0) {
        const sjRows = await conn.query(
          `SELECT * FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
          [input.produkId, input.boxAsalId]
        );
        const available = sjRows && sjRows.length > 0 ? Math.max(0, Number(sjRows[0].jumlah) - Number(sjRows[0].reserved_qty || 0)) : 0;
        if (available < input.jumlah) {
          throw new Error(`Stok tersedia di ${boxAsal.kode} (${available}) tidak mencukupi untuk dipindahkan.`);
        }

        const prod = await CatalogService.getProdukById(input.produkId);
        namaSnapshot = prod ? prod.nama : `Produk #${input.produkId}`;

        const deductRes = await conn.query(
          'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE produk_id = ? AND box_id = ? AND (jumlah - COALESCE(reserved_qty, 0)) >= ?',
          [input.jumlah, input.produkId, input.boxAsalId, input.jumlah]
        );
        if (getAffectedRows(deductRes) !== 1) {
          throw new Error(`Stok tersedia di ${boxAsal.kode} tidak mencukupi karena baru saja berubah oleh transaksi lain.`);
        }

        const destRows = await conn.query(
          `SELECT * FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
          [input.produkId, input.boxTujuanId]
        );

        if (destRows && destRows.length > 0) {
          await conn.query(
            'UPDATE stok_jumlah SET jumlah = jumlah + ? WHERE produk_id = ? AND box_id = ?',
            [input.jumlah, input.produkId, input.boxTujuanId]
          );
        } else {
          await conn.query(
            'INSERT INTO stok_jumlah (produk_id, box_id, jumlah, is_demo) VALUES (?, ?, ?, ?)',
            [input.produkId, input.boxTujuanId, input.jumlah, demoFlag]
          );
        }

        movedCount = input.jumlah;
      } else {
        throw new Error('Harus menyertakan itemId atau produkId + jumlah.');
      }

      const txLog = await ActivityLogService.recordActivity({
        aksi: 'pindah_box',
        pelaku_id: input.actorId || input.userId,
        actor_id: input.actorId || input.userId,
        actor_nama: input.actorName,
        recorded_by_id: input.recordedById || input.userId,
        recorded_by_nama: input.recordedByName,
        recorded_by_role: input.recordedByRole,
        on_behalf_reason: input.onBehalfReason,
        occurred_at: input.occurredAt,
        tipe_mutasi: 'TRANSFER',
        reference_type: input.referenceType || 'PINDAH_BOX',
        reference_number: input.referenceNumber,
        recipient_destination: boxTujuan.kode,
        qty_total: movedCount,
        box_asal: boxAsal.kode,
        box_tujuan: boxTujuan.kode,
        is_demo: demoFlag,
        catatan: input.catatan || `Pindah ${movedCount} unit dari ${boxAsal.kode} ke ${boxTujuan.kode}`,
        details: [
          {
            produk_id: produkId!,
            item_id: input.itemId || null,
            kode_id: input.itemId
              ? (await conn.query<KodeIdRow[]>('SELECT kode_id FROM item WHERE id = ?', [input.itemId]))[0]?.kode_id
              : null,
            nama_snapshot: namaSnapshot,
            jumlah: movedCount,
            status_sebelum: boxAsal.kode,
            status_sesudah: boxTujuan.kode
          }
        ]
      }, conn);

      return {
        success: true,
        message: `Berhasil memindahkan ${movedCount} unit dari ${boxAsal.kode} ke ${boxTujuan.kode}.`,
        activityId: txLog.idAktivitas
      };
    });
  }

  // ============================================================================
  // 2. PENCARIAN ITEM & DUPLIKASI ID
  // ============================================================================

  static async searchStockItems(query: string): Promise<SearchStockItemResult[]> {
    const showDemo = await isDemoModeEnabled();
    const cleanQ = (query || '').trim();
    const pattern = `%${cleanQ}%`;

    const rows = await executeQuery<DuplicateItemRow & { jenis_nama?: string; mode_stok?: string }>(
      `SELECT i.*, b.kode as kode_box, p.mode_stok, p.nama as nama_produk, p.id as produk_id,
              p.kategori_barang, p.tipe_stok, j.nama as jenis_nama
       FROM item i
       JOIN box b ON i.box_id = b.id
       JOIN produk p ON i.produk_id = p.id
       JOIN jenis j ON p.jenis_id = j.id
       WHERE p.aktif = 1${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('b', showDemo)}${demoModeSqlPredicate('p', showDemo)}
         AND (
           UPPER(i.kode_id) LIKE UPPER(?)
           OR UPPER(p.nama) LIKE UPPER(?)
           OR UPPER(j.nama) LIKE UPPER(?)
           OR UPPER(b.kode) LIKE UPPER(?)
         )
       ORDER BY CASE WHEN i.status = 'aktif' THEN 0 WHEN i.status = 'dipesan' THEN 1 ELSE 2 END, p.nama ASC, i.kode_id ASC
       LIMIT 50`,
      [pattern, pattern, pattern, pattern]
    );

    return rows.map(row => {
      let unselectableReason: string | null = null;
      if (row.status === 'keluar') {
        unselectableReason = 'Sudah keluar / tidak tersedia di gudang';
      } else if (row.status === 'dipesan') {
        unselectableReason = 'Sedang dipesan';
      } else if (row.kondisi === 'Rusak') {
        unselectableReason = 'Kondisi Rusak — tidak dapat dikeluarkan sebagai barang layak';
      } else if (row.mode_stok === 'roll_meter' || row.roll_status) {
        if (row.roll_status === 'HABIS' || Number(row.length_remaining ?? 0) <= 0) {
          unselectableReason = 'Roll kabel sudah HABIS (0 m) — tidak dapat dikeluarkan';
        } else if (row.roll_status === 'TERBUKA') {
          unselectableReason = `Roll terbuka (${row.length_remaining ?? 0} m) — gunakan mode Meter FIFO`;
        }
      }

      return {
        ...row,
        selectable: unselectableReason === null && row.status === 'aktif',
        unselectableReason
      };
    });
  }

  static async checkDuplicateKodeId(kodeId: string): Promise<{ exists: boolean; item?: DuplicateItemRow }> {
    const showDemo = await isDemoModeEnabled();
    const cleanKode = kodeId.trim();
    const rows = await executeQuery<DuplicateItemRow>(
      `SELECT i.*, b.kode as kode_box, p.nama as nama_produk,
              p.id as produk_id, p.kategori_barang, p.tipe_stok, p.mode_stok
       FROM item i
       JOIN box b ON i.box_id = b.id
       JOIN produk p ON i.produk_id = p.id
       WHERE UPPER(i.kode_id) = UPPER(?)${demoModeSqlPredicate('i', showDemo)}`,
      [cleanKode]
    );

    if (rows && rows.length > 0) {
      return { exists: true, item: rows[0] };
    }
    return { exists: false };
  }

  /**
   * Mengecek bentrok kode_id unik secara global dengan partisi yang sedang tersembunyi
   * (mencegah ER_DUP_ENTRY mentah ketika membuat ID yang sudah ada di data asli/demo lain).
   */
  static async findGlobalKodeIdConflict(kodeId: string): Promise<string | null> {
    const demoFlag = await getActiveDemoFlag();
    const cleanKode = kodeId.trim();
    const rows = await executeQuery<{ is_demo?: number }>(
      'SELECT COALESCE(is_demo, 0) as is_demo FROM item WHERE UPPER(kode_id) = UPPER(?) LIMIT 1',
      [cleanKode]
    );
    if (rows && rows.length > 0 && Number(rows[0].is_demo || 0) !== demoFlag) {
      return `ID "${cleanKode}" sudah terpakai oleh data ${demoFlag === 1 ? 'asli (sedang tersembunyi)' : 'demo (sedang tersembunyi)'}. Gunakan kode lain (misalnya awalan "DEMO-").`;
    }
    return null;
  }

  // ============================================================================
  // 3. INPUT STOK FISIK (SINGLE, BULK CAMERA SCANNER, & JUMLAH)
  // ============================================================================

  static async inputStokItemSingle(input: StockAttributionInput & {
    produk_id: number;
    box_id: string;
    kode_id: string;
    user_id: string;
    kondisi?: ItemCondition | string;
    catatan_kondisi?: string;
    catatan?: string;
  }) {
    const demoFlag = await getActiveDemoFlag();
    const cleanKode = input.kode_id.trim();
    if (!cleanKode) {
      throw new Error('Kode ID / Serial Number tidak boleh kosong.');
    }

    const prod = await CatalogService.getProdukById(input.produk_id);
    if (!prod || !prod.aktif) throw new Error(`Produk #${input.produk_id} tidak ditemukan.`);

    const box = await this.getBoxById(input.box_id);
    if (!box) throw new Error(`Box ID "${input.box_id}" tidak ditemukan.`);

    const dupCheck = await this.checkDuplicateKodeId(cleanKode);
    if (dupCheck.exists && dupCheck.item) {
      const it = dupCheck.item;
      throw new Error(
        `ID "${cleanKode}" sudah terdaftar pada produk "${it.nama_produk}" (Status: ${it.status}, Posisi: Box ${it.kode_box}).`
      );
    }
    const globalConflict = await this.findGlobalKodeIdConflict(cleanKode);
    if (globalConflict) {
      throw new Error(globalConflict);
    }

    if (prod.sumber_id !== 'scan_sn' && prod.pola_id && prod.pola_id.trim().length > 0) {
      const regex = new RegExp(prod.pola_id.trim(), 'i');
      if (!regex.test(cleanKode)) {
        throw new Error(
          `Kode ID "${cleanKode}" tidak sesuai pola validasi regex produk ini: ${prod.pola_id}`
        );
      }
    }

    const kondisiItem: ItemCondition = normalizeItemCondition(input.kondisi) || 'Baik';
    const catatanKondisi = input.catatan_kondisi ? input.catatan_kondisi.trim() : null;

    return await runTransaction(async (conn) => {
      const itemId = `item-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

      await conn.query(
        `INSERT INTO item (id, kode_id, produk_id, box_id, status, kondisi, catatan_kondisi, is_demo) VALUES (?, ?, ?, ?, 'aktif', ?, ?, ?)`,
        [itemId, cleanKode, input.produk_id, input.box_id, kondisiItem, catatanKondisi, demoFlag]
      );

      await conn.query(`UPDATE produk SET id_dikunci = 1 WHERE id = ?`, [input.produk_id]);

      const namaSnapshot = prod.nama;

      const txLog = await ActivityLogService.recordActivity({
        aksi: 'tambah_item',
        pelaku_id: input.actorId || input.user_id,
        actor_id: input.actorId || input.user_id,
        actor_nama: input.actorName,
        recorded_by_id: input.recordedById || input.user_id,
        recorded_by_nama: input.recordedByName,
        recorded_by_role: input.recordedByRole,
        on_behalf_reason: input.onBehalfReason,
        occurred_at: input.occurredAt,
        tipe_mutasi: 'MASUK',
        reference_type: input.referenceType || 'SINGLE_SCAN',
        reference_number: input.referenceNumber || cleanKode,
        recipient_destination: input.recipientDestination || box.kode,
        qty_total: 1,
        box_tujuan: box.kode,
        is_demo: demoFlag,
        catatan: input.catatan || `Input stok item fisik ber-ID (${cleanKode}) di ${box.kode} [Kondisi: ${kondisiItem}]`,
        details: [
          {
            produk_id: input.produk_id,
            item_id: itemId,
            kode_id: cleanKode,
            nama_snapshot: namaSnapshot,
            jumlah: 1,
            status_sebelum: null,
            status_sesudah: 'aktif'
          }
        ]
      }, conn);

      return {
        success: true,
        message: `Berhasil menambahkan item [${cleanKode}] ke ${box.kode}.`,
        itemId,
        kodeId: cleanKode,
        activityId: txLog.idAktivitas,
        transaksiId: txLog.transaksiId
      };
    });
  }

  static async inputStokItemBulk(input: StockAttributionInput & {
    produk_id: number;
    box_id: string;
    kode_ids?: string[];
    auto_count?: number;
    user_id: string;
    kondisi?: ItemCondition | string;
    catatan_kondisi?: string;
    catatan?: string;
    confirmation_token?: string;
  }) {
    const prod = await CatalogService.getProdukById(input.produk_id);
    if (!prod || !prod.aktif) throw new Error(`Produk #${input.produk_id} tidak ditemukan.`);

    const box = await this.getBoxById(input.box_id);
    if (!box) throw new Error(`Box ID "${input.box_id}" tidak ditemukan.`);

    let finalKodeIds: string[] = [];

    if (typeof input.auto_count === 'number' && input.auto_count > 0) {
      if (prod.sumber_id !== 'otomatis') {
        throw new Error('Fitur generate N unit otomatis hanya berlaku untuk produk dengan sumber_id = "otomatis".');
      }

      if (prod.mode_stok !== 'roll_meter' && prod.pola_id && prod.pola_id.trim().length > 0) {
        const existingKodeRows = await executeQuery<KodeIdRow>('SELECT kode_id FROM item');
        const existingCodesSet = new Set<string>();
        for (const r of existingKodeRows || []) {
          if (r.kode_id) existingCodesSet.add(String(r.kode_id).trim().toUpperCase());
        }
        finalKodeIds = generateUniqueSNBatch(prod.pola_id.trim(), input.auto_count, existingCodesSet, 1);
      } else {
        const prefix = (prod.prefix_id || 'ITEM-').trim();
        const timestamp = Date.now().toString().slice(-6);
        for (let i = 1; i <= input.auto_count; i++) {
          const autoSeq = String(i).padStart(4, '0');
          finalKodeIds.push(`${prefix}${timestamp}-${autoSeq}`);
        }
      }
    } else if (input.kode_ids && Array.isArray(input.kode_ids) && input.kode_ids.length > 0) {
      const rawList = input.kode_ids.map(s => s.trim()).filter(s => s.length > 0);
      const uniqueInputSet = new Set(rawList);
      finalKodeIds = Array.from(uniqueInputSet);
    } else {
      throw new Error('Harus memberikan daftar kode_ids atau angka auto_count.');
    }

    if (finalKodeIds.length === 0) {
      throw new Error('Daftar ID item fisik tidak boleh kosong.');
    }

    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
    for (const kode of finalKodeIds) {
      const dupCheck = await this.checkDuplicateKodeId(kode);
      if (dupCheck.exists && dupCheck.item) {
        const it = dupCheck.item;
        throw new Error(
          `Gagal input massal: ID "${kode}" sudah ada di sistem (${it.nama_produk}, Box ${it.kode_box}).`
        );
      }
      const globalConflict = await this.findGlobalKodeIdConflict(kode);
      if (globalConflict) {
        throw new Error(`Gagal input massal: ${globalConflict}`);
      }

      if (prod.sumber_id !== 'scan_sn' && prod.pola_id && prod.pola_id.trim().length > 0) {
        const regex = new RegExp(prod.pola_id.trim(), 'i');
        if (!regex.test(kode)) {
          throw new Error(`Gagal input massal: ID "${kode}" tidak cocok dengan pola regex: ${prod.pola_id}`);
        }
      }
    }

    if (input.confirmation_token) {
      await ConfirmationService.consumeConfirmationToken(
        input.confirmation_token,
        input.user_id,
        'bulk_stock_in',
        String(input.produk_id)
      );
    }

    const kondisiItem: ItemCondition = normalizeItemCondition(input.kondisi) || 'Baik';
    const catatanKondisi = input.catatan_kondisi ? input.catatan_kondisi.trim() : null;

    return await runTransaction(async (conn) => {
      const namaSnapshot = prod.nama;
      const detailsPayload: ActivityDetailInput[] = [];

      for (const kode of finalKodeIds) {
        const itemId = `item-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        await conn.query(
          `INSERT INTO item (id, kode_id, produk_id, box_id, status, kondisi, catatan_kondisi, is_demo) VALUES (?, ?, ?, ?, 'aktif', ?, ?, ?)`,
          [itemId, kode, input.produk_id, input.box_id, kondisiItem, catatanKondisi, demoFlag]
        );

        detailsPayload.push({
          produk_id: input.produk_id,
          item_id: itemId,
          kode_id: kode,
          nama_snapshot: namaSnapshot,
          jumlah: 1,
          status_sebelum: null,
          status_sesudah: 'aktif'
        });
      }

      await conn.query(`UPDATE produk SET id_dikunci = 1 WHERE id = ?`, [input.produk_id]);

      const txLog = await ActivityLogService.recordActivity({
        aksi: 'tambah_item_massal',
        pelaku_id: input.actorId || input.user_id,
        actor_id: input.actorId || input.user_id,
        actor_nama: input.actorName,
        recorded_by_id: input.recordedById || input.user_id,
        recorded_by_nama: input.recordedByName,
        recorded_by_role: input.recordedByRole,
        on_behalf_reason: input.onBehalfReason,
        occurred_at: input.occurredAt,
        tipe_mutasi: 'MASUK',
        reference_type: input.referenceType || 'BULK_SCAN',
        reference_number: input.referenceNumber || `BULK-${finalKodeIds.length}`,
        recipient_destination: input.recipientDestination || box.kode,
        qty_total: finalKodeIds.length,
        box_tujuan: box.kode,
        is_demo: demoFlag,
        catatan: input.catatan || `Input stok massal ${finalKodeIds.length} unit di ${box.kode} [Kondisi: ${kondisiItem}]`,
        details: detailsPayload
      }, conn);

      return {
        success: true,
        message: `Berhasil menambahkan batch ${finalKodeIds.length} unit item ke ${box.kode}.`,
        totalCount: finalKodeIds.length,
        activityId: txLog.idAktivitas,
        transaksiId: txLog.transaksiId,
        kodeIds: finalKodeIds
      };
    });
  }

  static async inputStokJumlah(input: StockAttributionInput & {
    produk_id: number;
    box_id: string;
    jumlah: number;
    user_id: string;
    kondisi?: ItemCondition | string;
    catatan_kondisi?: string;
    catatan?: string;
  }) {
    if (!input.jumlah || input.jumlah <= 0) {
      throw new Error('Jumlah unit masuk harus lebih besar dari 0.');
    }

    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
    const prod = await CatalogService.getProdukById(input.produk_id);
    if (!prod || !prod.aktif) throw new Error(`Produk #${input.produk_id} tidak ditemukan.`);

    const box = await this.getBoxById(input.box_id);
    if (!box) throw new Error(`Box ID "${input.box_id}" tidak ditemukan.`);

    return await runTransaction(async (conn) => {
      const existing = await conn.query(
        `SELECT * FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
        [input.produk_id, input.box_id]
      );

      if (existing && existing.length > 0) {
        await conn.query(
          'UPDATE stok_jumlah SET jumlah = jumlah + ? WHERE produk_id = ? AND box_id = ?',
          [input.jumlah, input.produk_id, input.box_id]
        );
      } else {
        await conn.query(
          'INSERT INTO stok_jumlah (produk_id, box_id, jumlah, is_demo) VALUES (?, ?, ?, ?)',
          [input.produk_id, input.box_id, input.jumlah, demoFlag]
        );
      }

      await conn.query('UPDATE produk SET id_dikunci = 1 WHERE id = ?', [input.produk_id]);

      const namaSnapshot = prod.nama;

      const txLog = await ActivityLogService.recordActivity({
        aksi: 'tambah_stok_jumlah',
        pelaku_id: input.actorId || input.user_id,
        actor_id: input.actorId || input.user_id,
        actor_nama: input.actorName,
        recorded_by_id: input.recordedById || input.user_id,
        recorded_by_nama: input.recordedByName,
        recorded_by_role: input.recordedByRole,
        on_behalf_reason: input.onBehalfReason,
        occurred_at: input.occurredAt,
        tipe_mutasi: 'MASUK',
        reference_type: input.referenceType || 'QUANTITY_INPUT',
        reference_number: input.referenceNumber || `QTY-${input.jumlah}`,
        recipient_destination: input.recipientDestination || box.kode,
        qty_total: input.jumlah,
        box_tujuan: box.kode,
        is_demo: demoFlag,
        catatan: (() => {
          const cond = normalizeItemCondition(input.kondisi);
          const condSuffix = cond ? ` [Kondisi: ${cond}${input.catatan_kondisi?.trim() ? ` - ${input.catatan_kondisi.trim()}` : ''}]` : '';
          return `${input.catatan || `Input stok jumlah +${input.jumlah} unit di ${box.kode}`}${condSuffix}`;
        })(),
        details: [
          {
            produk_id: input.produk_id,
            item_id: null,
            kode_id: null,
            nama_snapshot: namaSnapshot,
            jumlah: input.jumlah,
            status_sebelum: null,
            status_sesudah: 'aktif'
          }
        ]
      }, conn);

      return {
        success: true,
        message: `Berhasil menambahkan +${input.jumlah} unit ke ${box.kode}.`,
        activityId: txLog.idAktivitas,
        transaksiId: txLog.transaksiId
      };
    });
  }

  /**
   * Mengambil daftar stok produk terstruktur untuk layar detail ber-3 tab:
   * - Tab 1 ('all'): Jumlah Total (seluruh item aktif+dipesan + stok_jumlah)
   * - Tab 2 ('normal'): Baru / Normal (STRICT kondisi 'Baru' dan 'Baik' saja + stok_jumlah)
   * - Tab 3 ('rusak'): Rusak (kondisi 'Rusak' saja)
   */
  static async getItemsByProduk(
    produkId: number,
    options?: {
      excludeRusak?: boolean;
      conditionGroup?: 'all' | 'normal' | 'terpakai' | 'rusak';
      status?: string;
      search?: string;
      includeExhausted?: boolean;
      page?: number;
      limit?: number;
    }
  ): Promise<{
    produk: Produk | null;
    counts: {
      total: number;
      baru_normal: number;
      terpakai: number;
      perlu_perbaikan: number;
      rusak: number;
      baru: number;
      baik: number;
    };
    items: ProdukItemRow[];
    stokJumlah: ProdukStokJumlahRow[];
    pagination: {
      page: number;
      limit: number;
      totalItems: number;
      totalPages: number;
    };
  }> {
    const showDemo = await isDemoModeEnabled();
    const produk = await CatalogService.getProdukById(produkId);

    const rawItems = await executeQuery<ProdukItemRow>(
      `SELECT i.*, b.kode as box_kode, b.keterangan as box_keterangan
       FROM item i
       JOIN box b ON i.box_id = b.id
       WHERE i.produk_id = ? AND i.status IN ('aktif', 'dipesan')${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('b', showDemo)}
       ORDER BY i.kode_id ASC`,
      [produkId]
    );

    const stokJumlahAll = await executeQuery<ProdukStokJumlahRow>(
      `SELECT sj.*, b.kode as box_kode, b.keterangan as box_keterangan
       FROM stok_jumlah sj
       JOIN box b ON sj.box_id = b.id
       WHERE sj.produk_id = ? AND sj.jumlah > 0${demoModeSqlPredicate('sj', showDemo)}${demoModeSqlPredicate('b', showDemo)}
       ORDER BY b.kode ASC`,
      [produkId]
    );

    const isRollMode = produk?.mode_stok === 'roll_meter';
    const activeWarehouseItems = rawItems.filter(it => {
      if (!isRollMode && it.roll_status == null) return true;
      const kondisi = it.kondisi || 'Baik';
      if (kondisi === 'Rusak') return true;
      if (options?.includeExhausted) return true;
      return it.roll_status !== 'HABIS' && Number(it.length_remaining ?? 0) > 0;
    });

    const sjAvailableTotal = stokJumlahAll.reduce((acc, s) => acc + Math.max(0, Number(s.jumlah || 0) - Number(s.reserved_qty || 0)), 0);
    const sjReservedTotal = stokJumlahAll.reduce((acc, s) => acc + Number(s.reserved_qty || 0), 0);

    let countBaru = 0;
    let countBaik = 0;
    let countTerpakai = 0;
    let countPerluPerbaikan = 0;
    let countRusak = 0;

    for (const it of activeWarehouseItems) {
      const k = it.kondisi || 'Baik';
      if (k === 'Rusak') countRusak++;
      else if (k === 'Terpakai') countTerpakai++;
      else if (k === 'Baru') countBaru++;
      else if (k === 'Perlu Perbaikan') countPerluPerbaikan++;
      else countBaik++;
    }

    const counts = {
      total: activeWarehouseItems.length + sjAvailableTotal + sjReservedTotal,
      baru_normal: countBaru + countBaik + sjAvailableTotal,
      terpakai: countTerpakai,
      perlu_perbaikan: countPerluPerbaikan,
      rusak: countRusak,
      baru: countBaru,
      baik: countBaik + sjAvailableTotal
    };

    const group = options?.conditionGroup || 'all';
    let filtered = activeWarehouseItems.filter(it => {
      const k = it.kondisi || 'Baik';
      if (options?.excludeRusak && k === 'Rusak') return false;
      if (group === 'normal') return k === 'Baru' || k === 'Baik';
      if (group === 'terpakai') return k === 'Terpakai';
      if (group === 'rusak') return k === 'Rusak';
      return true;
    });

    if (options?.status && options.status !== 'ALL') {
      const targetStatus = options.status.toLowerCase();
      filtered = filtered.filter(it => String(it.status || '').toLowerCase() === targetStatus);
    }

    if (options?.search && options.search.trim().length > 0) {
      const q = options.search.trim().toLowerCase();
      filtered = filtered.filter(it =>
        String(it.kode_id || '').toLowerCase().includes(q) ||
        String(it.box_kode || '').toLowerCase().includes(q) ||
        String(it.kondisi || 'Baik').toLowerCase().includes(q) ||
        String(it.catatan_kondisi || '').toLowerCase().includes(q)
      );
    }

    const page = Math.max(1, Number(options?.page || 1));
    const limit = Math.min(500, Math.max(1, Number(options?.limit || 200)));
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const offset = (page - 1) * limit;
    const pagedItems = filtered.slice(offset, offset + limit);

    const visibleStokJumlah = group === 'rusak' || group === 'terpakai'
      ? []
      : options?.search && options.search.trim().length > 0
      ? stokJumlahAll.filter(sj => String(sj.box_kode || '').toLowerCase().includes(options.search!.trim().toLowerCase()))
      : stokJumlahAll;

    return {
      produk,
      counts,
      items: pagedItems,
      stokJumlah: visibleStokJumlah,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages
      }
    };
  }

  // ============================================================================
  // 4. BARANG KELUAR (TUNGGAL & KERANJANG KELUAR MULTI-ITEM), ARSIP, & RESTORE
  // ============================================================================

  static async barangKeluarSingle(input: StockAttributionInput & {
    kodeId?: string;
    itemId?: string;
    produkId?: number;
    boxId?: string;
    jumlah?: number;
    userId: string;
    kondisi?: ItemCondition | string;
    catatan_kondisi?: string;
    catatan?: string;
    confirmationToken?: string;
  }) {
    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
    if (input.kodeId || input.itemId) {
      const cleanKode = (input.kodeId || input.itemId || '').trim();
      const dupCheck = await this.checkDuplicateKodeId(cleanKode);
      let item = dupCheck.item;
      if (!item && input.itemId) {
        const byIdRows = await executeQuery<DuplicateItemRow>(
          `SELECT i.*, b.kode as kode_box, p.nama as nama_produk, p.mode_stok
           FROM item i
           JOIN box b ON i.box_id = b.id
           JOIN produk p ON i.produk_id = p.id
           WHERE i.id = ?${demoModeSqlPredicate('i', showDemo)}`,
          [input.itemId]
        );
        item = byIdRows[0];
      }

      if (!item) {
        throw new Error(`Item dengan ID "${cleanKode}" tidak ditemukan di sistem.`);
      }
      if (item.status === 'keluar') {
        throw new Error(`Item "${item.kode_id}" sudah berstatus KELUAR dan tidak tersedia.`);
      }
      if (item.status === 'dipesan') {
        throw new Error(`Item "${item.kode_id}" sedang dipesan dan tidak tersedia.`);
      }
      if (item.kondisi === 'Rusak') {
        throw new Error(`Item "${item.kode_id}" dalam kondisi RUSAK dan tidak dapat dikeluarkan.`);
      }
      if (item.roll_status) {
        throw new Error(`Item "${item.kode_id}" adalah roll kabel. Gunakan form Barang Keluar Kabel (Roll atau Meter FIFO).`);
      }

      const targetItem = item;
      const outCondition = normalizeItemCondition(input.kondisi);
      const outCondNote = input.catatan_kondisi ? input.catatan_kondisi.trim() : null;
      return await runTransaction(async (conn) => {
        const lockedRows = await conn.query<DuplicateItemRow[]>(
          `SELECT i.*, b.kode as kode_box, p.nama as nama_produk, p.mode_stok
           FROM item i
           JOIN box b ON i.box_id = b.id
           JOIN produk p ON i.produk_id = p.id
           WHERE i.id = ?${demoModeSqlPredicate('i', showDemo)}
           FOR UPDATE OF i`,
          [targetItem.id]
        );
        const lockedItem = lockedRows && lockedRows[0];
        if (!lockedItem) {
          throw new Error(`Item dengan ID "${cleanKode}" tidak ditemukan di sistem.`);
        }
        if (lockedItem.status === 'keluar') {
          throw new Error(`Item "${lockedItem.kode_id}" sudah berstatus KELUAR dan tidak tersedia.`);
        }
        if (lockedItem.status === 'dipesan') {
          throw new Error(`Item "${lockedItem.kode_id}" sedang dipesan dan tidak tersedia.`);
        }
        if (lockedItem.kondisi === 'Rusak') {
          throw new Error(`Item "${lockedItem.kode_id}" dalam kondisi RUSAK dan tidak dapat dikeluarkan.`);
        }
        if (lockedItem.roll_status) {
          throw new Error(`Item "${lockedItem.kode_id}" adalah roll kabel. Gunakan form Barang Keluar Kabel (Roll atau Meter FIFO).`);
        }

        let updateRes: unknown;
        if (outCondition && outCondNote !== null) {
          updateRes = await conn.query(
            "UPDATE item SET status = 'keluar', kondisi = ?, catatan_kondisi = ? WHERE id = ? AND status = 'aktif'",
            [outCondition, outCondNote, lockedItem.id]
          );
        } else if (outCondition) {
          updateRes = await conn.query(
            "UPDATE item SET status = 'keluar', kondisi = ? WHERE id = ? AND status = 'aktif'",
            [outCondition, lockedItem.id]
          );
        } else {
          updateRes = await conn.query(
            "UPDATE item SET status = 'keluar' WHERE id = ? AND status = 'aktif'",
            [lockedItem.id]
          );
        }
        if (getAffectedRows(updateRes) !== 1) {
          throw new Error(`Item "${lockedItem.kode_id}" sudah dikeluarkan atau statusnya berubah oleh transaksi lain.`);
        }

        const namaSnapshot = lockedItem.nama_produk;
        const condSuffix = outCondition ? ` [Kondisi Keluar: ${outCondition}${outCondNote ? ` - ${outCondNote}` : ''}]` : '';

        const txLog = await ActivityLogService.recordActivity({
          aksi: 'barang_keluar',
          pelaku_id: input.actorId || input.userId,
          actor_id: input.actorId || input.userId,
          actor_nama: input.actorName,
          recorded_by_id: input.recordedById || input.userId,
          recorded_by_nama: input.recordedByName,
          recorded_by_role: input.recordedByRole,
          on_behalf_reason: input.onBehalfReason,
          occurred_at: input.occurredAt,
          tipe_mutasi: 'KELUAR',
          reference_type: input.referenceType || 'STOCK_OUT',
          reference_number: input.referenceNumber || targetItem.kode_id,
          recipient_destination: input.recipientDestination || input.actorName || targetItem.kode_box || 'Lapangan',
          qty_total: 1,
          box_asal: targetItem.kode_box,
          is_demo: demoFlag,
          catatan: `${input.catatan || `Barang keluar item ber-ID (${targetItem.kode_id})`}${condSuffix}`,
          details: [
            {
              produk_id: targetItem.produk_id,
              item_id: targetItem.id,
              kode_id: targetItem.kode_id,
              nama_snapshot: namaSnapshot,
              jumlah: 1,
              status_sebelum: targetItem.status,
              status_sesudah: 'keluar'
            }
          ]
        }, conn);

        return {
          success: true,
          message: `Item "${targetItem.kode_id}" (${namaSnapshot}) berhasil dikeluarkan.`,
          activityId: txLog.idAktivitas,
          transaksiId: txLog.transaksiId
        };
      });
    } else if (input.produkId && input.jumlah && input.jumlah > 0) {
      const prod = await CatalogService.getProdukById(input.produkId);
      if (!prod || !prod.aktif) throw new Error(`Produk #${input.produkId} tidak ditemukan.`);

      if (prod.mode_stok === 'roll_meter') {
        const res = await CableStockService.consumeCable({
          produkId: input.produkId,
          meters: Number(input.jumlah),
          userId: input.userId,
          source: 'MANUAL',
          actorId: input.actorId || input.userId,
          actorName: input.actorName,
          recordedById: input.recordedById || input.userId,
          recordedByName: input.recordedByName,
          recordedByRole: input.recordedByRole,
          onBehalfReason: input.onBehalfReason,
          occurredAt: input.occurredAt,
          recipientDestination: input.recipientDestination,
          catatan: input.catatan
        });
        return {
          success: true,
          message: `Berhasil mengeluarkan ${res.requested_meters} m (${prod.nama}).`,
          activityId: res.id_aktivitas,
          transaksiId: res.transaction_id,
          cableResult: res
        };
      }

      if (!input.boxId) {
        throw new Error('Box ID asal wajib dipilih untuk barang keluar non-kabel.');
      }

      const box = await this.getBoxById(input.boxId);
      if (!box) throw new Error(`Box ID "${input.boxId}" tidak ditemukan.`);

      return await runTransaction(async (conn) => {
        const sjRows = await conn.query(
          `SELECT jumlah, COALESCE(reserved_qty, 0) as reserved_qty FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
          [input.produkId, input.boxId]
        );

        const row = sjRows && sjRows[0];
        const totalQty = row ? Number(row.jumlah || 0) : 0;
        const reservedQty = row ? Number(row.reserved_qty || 0) : 0;
        const availableQty = Math.max(0, totalQty - reservedQty);

        if (availableQty < input.jumlah!) {
          throw new Error(`Stok tersedia di ${box.kode} tidak mencukupi (Tersedia: ${availableQty}, Diminta: ${input.jumlah}).`);
        }

        const deductRes = await conn.query(
          'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE produk_id = ? AND box_id = ? AND (jumlah - COALESCE(reserved_qty, 0)) >= ?',
          [input.jumlah, input.produkId, input.boxId, input.jumlah]
        );
        if (getAffectedRows(deductRes) !== 1) {
          throw new Error(`Stok tersedia di ${box.kode} tidak mencukupi karena baru saja berubah oleh transaksi lain.`);
        }

        const namaSnapshot = prod.nama;
        const outQty = input.jumlah!;

        const txLog = await ActivityLogService.recordActivity({
          aksi: 'barang_keluar_jumlah',
          pelaku_id: input.actorId || input.userId,
          actor_id: input.actorId || input.userId,
          actor_nama: input.actorName,
          recorded_by_id: input.recordedById || input.userId,
          recorded_by_nama: input.recordedByName,
          recorded_by_role: input.recordedByRole,
          on_behalf_reason: input.onBehalfReason,
          occurred_at: input.occurredAt,
          tipe_mutasi: 'KELUAR',
          reference_type: input.referenceType || 'STOCK_OUT',
          reference_number: input.referenceNumber || `QTY-OUT-${outQty}`,
          recipient_destination: input.recipientDestination || box.kode,
          qty_total: outQty,
          box_asal: box.kode,
          is_demo: demoFlag,
          catatan: (() => {
            const cond = normalizeItemCondition(input.kondisi);
            const condSuffix = cond ? ` [Kondisi Keluar: ${cond}${input.catatan_kondisi?.trim() ? ` - ${input.catatan_kondisi.trim()}` : ''}]` : '';
            return `${input.catatan || `Pengurangan stok jumlah -${outQty} unit di ${box.kode}`}${condSuffix}`;
          })(),
          details: [
            {
              produk_id: input.produkId,
              item_id: null,
              kode_id: null,
              nama_snapshot: namaSnapshot,
              jumlah: outQty,
              status_sebelum: 'aktif',
              status_sesudah: 'keluar'
            }
          ]
        } as any, conn);

        return {
          success: true,
          message: `Stok jumlah -${outQty} unit (${namaSnapshot}) di ${box.kode} berhasil dikeluarkan.`,
          activityId: txLog.idAktivitas,
          transaksiId: txLog.transaksiId
        };
      });
    }

    throw new Error('Parameter barang keluar tidak lengkap.');
  }

  /**
   * Barang Keluar Massal / Keranjang Keluar (mendukung item ber-ID, stok jumlah, dan kabel meter FIFO)
   */
  static async barangKeluarBulk(input: StockAttributionInput & {
    items: Array<{ kodeId?: string; itemId?: string; produkId?: number; boxId?: string; jumlah?: number; kondisi?: ItemCondition | string; catatanKondisi?: string }>;
    userId: string;
    kondisi?: ItemCondition | string;
    catatan_kondisi?: string;
    catatan?: string;
    confirmationToken?: string;
  }) {
    if (!input.items || input.items.length === 0) {
      throw new Error('Daftar barang keluar tidak boleh kosong.');
    }

    if (input.confirmationToken) {
      const validation = await ConfirmationService.consumeConfirmationToken(
        input.confirmationToken,
        input.userId,
        'bulk_stock_out',
        'bulk'
      );
      if (!validation.valid) {
        throw new Error(`Konfirmasi Tingkat 2 gagal: ${validation.message}`);
      }
    }

    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
    const seenItemIds = new Set<string>();
    const validatedIdItems: DuplicateItemRow[] = [];
    const validatedQtyItems: Array<{ produkId: number; boxId: string; boxKode: string; namaSnapshot: string; jumlah: number }> = [];
    const validatedCableItems: Array<{ produkId: number; meters: number }> = [];

    for (const entry of input.items) {
      if (entry.kodeId || entry.itemId) {
        const lookupKey = (entry.kodeId || entry.itemId || '').trim();
        let found: DuplicateItemRow | undefined;
        if (entry.kodeId) {
          const dup = await this.checkDuplicateKodeId(lookupKey);
          found = dup.item;
        }
        if (!found && entry.itemId) {
          const rows = await executeQuery<DuplicateItemRow>(
            `SELECT i.*, b.kode as kode_box, p.nama as nama_produk, p.mode_stok
             FROM item i
             JOIN box b ON i.box_id = b.id
             JOIN produk p ON i.produk_id = p.id
             WHERE (i.id = ? OR UPPER(i.kode_id) = UPPER(?))${demoModeSqlPredicate('i', showDemo)}`,
            [entry.itemId, lookupKey]
          );
          found = rows[0];
        }

        if (!found) {
          throw new Error(`Item "${lookupKey}" tidak ditemukan di katalog inventori.`);
        }
        if (found.status === 'keluar') {
          throw new Error(`Item "${found.kode_id}" sudah keluar dan tidak tersedia.`);
        }
        if (found.status === 'dipesan') {
          throw new Error(`Item "${found.kode_id}" sedang dipesan.`);
        }
        if (found.kondisi === 'Rusak') {
          throw new Error(`Item "${found.kode_id}" berstatus RUSAK dan tidak boleh dikeluarkan.`);
        }
        if (found.roll_status) {
          throw new Error(`Item "${found.kode_id}" adalah roll kabel. Gunakan form Barang Keluar Kabel (Roll / Meter FIFO).`);
        }
        if (seenItemIds.has(found.id)) {
          throw new Error(`Item "${found.kode_id}" duplikat di daftar barang keluar.`);
        }
        seenItemIds.add(found.id);
        validatedIdItems.push(found);
      } else if (entry.produkId && entry.jumlah && entry.jumlah > 0) {
        const prod = await CatalogService.getProdukById(entry.produkId);
        if (!prod || !prod.aktif) throw new Error(`Produk #${entry.produkId} tidak ditemukan.`);

        if (prod.mode_stok === 'roll_meter') {
          validatedCableItems.push({ produkId: entry.produkId, meters: Number(entry.jumlah) });
          continue;
        }

        if (!entry.boxId) {
          throw new Error(`Box wajib dipilih untuk barang keluar "${prod.nama}".`);
        }
        const box = await this.getBoxById(entry.boxId);
        if (!box) throw new Error(`Box "${entry.boxId}" tidak ditemukan.`);

        const sjRows = await executeQuery<{ jumlah: number; reserved_qty?: number }>(
          `SELECT jumlah, COALESCE(reserved_qty, 0) as reserved_qty FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
          [entry.produkId, entry.boxId]
        );
        const total = sjRows[0] ? Number(sjRows[0].jumlah || 0) : 0;
        const reserved = sjRows[0] ? Number(sjRows[0].reserved_qty || 0) : 0;
        const avail = Math.max(0, total - reserved);
        if (avail < entry.jumlah) {
          throw new Error(`Stok "${prod.nama}" di ${box.kode} tidak mencukupi (Tersedia: ${avail}, Diminta: ${entry.jumlah}).`);
        }
        validatedQtyItems.push({
          produkId: entry.produkId,
          boxId: entry.boxId,
          boxKode: box.kode,
          namaSnapshot: prod.nama,
          jumlah: entry.jumlah
        });
      } else {
        throw new Error('Entri barang keluar tidak valid.');
      }
    }

    if (validatedIdItems.length === 0 && validatedQtyItems.length === 0 && validatedCableItems.length > 0) {
      const results = [];
      for (const cEntry of validatedCableItems) {
        const res = await CableStockService.consumeCable({
          produkId: cEntry.produkId,
          meters: cEntry.meters,
          userId: input.userId,
          source: 'MANUAL',
          actorId: input.actorId || input.userId,
          actorName: input.actorName,
          recordedById: input.recordedById || input.userId,
          recordedByName: input.recordedByName,
          recordedByRole: input.recordedByRole,
          onBehalfReason: input.onBehalfReason,
          occurredAt: input.occurredAt,
          recipientDestination: input.recipientDestination,
          catatan: input.catatan
        });
        results.push(res);
      }
      const last = results[results.length - 1];
      return {
        success: true,
        message: `Berhasil mengeluarkan ${results.reduce((s, r) => s + r.requested_meters, 0)} meter kabel.`,
        totalCount: results.reduce((s, r) => s + r.requested_meters, 0),
        activityId: last.id_aktivitas,
        transaksiId: last.transaction_id,
        cableResults: results
      };
    }

    return await runTransaction(async (conn) => {
      const detailsPayload: ActivityDetailInput[] = [];
      let totalOutCount = 0;
      const boxCodes = new Set<string>();

      if (validatedCableItems.length > 0) {
        for (const cEntry of validatedCableItems) {
          await CableStockService.consumeCable(
            {
              produkId: cEntry.produkId,
              meters: cEntry.meters,
              userId: input.userId,
              source: 'MANUAL',
              actorId: input.actorId || input.userId,
              actorName: input.actorName,
              recordedById: input.recordedById || input.userId,
              recordedByName: input.recordedByName,
              recordedByRole: input.recordedByRole,
              onBehalfReason: input.onBehalfReason,
              occurredAt: input.occurredAt,
              recipientDestination: input.recipientDestination,
              catatan: input.catatan
            },
            { conn, _skipLock: true }
          );
        }
      }

      const batchOutCondition = normalizeItemCondition(input.kondisi);
      const batchOutCondNote = input.catatan_kondisi ? input.catatan_kondisi.trim() : null;
      for (const item of validatedIdItems) {
        const lockedRows = await conn.query<DuplicateItemRow[]>(
          `SELECT i.*, b.kode as kode_box, p.nama as nama_produk, p.mode_stok
           FROM item i
           JOIN box b ON i.box_id = b.id
           JOIN produk p ON i.produk_id = p.id
           WHERE i.id = ?${demoModeSqlPredicate('i', showDemo)}
           FOR UPDATE OF i`,
          [item.id]
        );
        const lockedItem = lockedRows && lockedRows[0];
        if (!lockedItem || lockedItem.status !== 'aktif') {
          throw new Error(`Item "${item.kode_id}" sudah keluar, dipesan, atau statusnya berubah oleh transaksi lain.`);
        }
        if (lockedItem.kondisi === 'Rusak') {
          throw new Error(`Item "${lockedItem.kode_id}" berstatus RUSAK dan tidak boleh dikeluarkan.`);
        }
        if (lockedItem.roll_status) {
          throw new Error(`Item "${lockedItem.kode_id}" adalah roll kabel. Gunakan form Barang Keluar Kabel (Roll / Meter FIFO).`);
        }

        let updateRes: unknown;
        if (batchOutCondition && batchOutCondNote !== null) {
          updateRes = await conn.query(
            "UPDATE item SET status = 'keluar', kondisi = ?, catatan_kondisi = ? WHERE id = ? AND status = 'aktif'",
            [batchOutCondition, batchOutCondNote, lockedItem.id]
          );
        } else if (batchOutCondition) {
          updateRes = await conn.query(
            "UPDATE item SET status = 'keluar', kondisi = ? WHERE id = ? AND status = 'aktif'",
            [batchOutCondition, lockedItem.id]
          );
        } else {
          updateRes = await conn.query(
            "UPDATE item SET status = 'keluar' WHERE id = ? AND status = 'aktif'",
            [lockedItem.id]
          );
        }
        if (getAffectedRows(updateRes) !== 1) {
          throw new Error(`Item "${lockedItem.kode_id}" sudah dikeluarkan atau statusnya berubah oleh transaksi lain.`);
        }
        if (lockedItem.kode_box) boxCodes.add(lockedItem.kode_box);

        detailsPayload.push({
          produk_id: lockedItem.produk_id,
          item_id: lockedItem.id,
          kode_id: lockedItem.kode_id,
          nama_snapshot: lockedItem.nama_produk,
          jumlah: 1,
          status_sebelum: lockedItem.status,
          status_sesudah: 'keluar'
        });
        totalOutCount++;
      }

      for (const qItem of validatedQtyItems) {
        const sjRows = await conn.query<Array<{ jumlah: number; reserved_qty?: number }>>(
          `SELECT jumlah, COALESCE(reserved_qty, 0) as reserved_qty FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
          [qItem.produkId, qItem.boxId]
        );
        const total = sjRows && sjRows[0] ? Number(sjRows[0].jumlah || 0) : 0;
        const reserved = sjRows && sjRows[0] ? Number(sjRows[0].reserved_qty || 0) : 0;
        const avail = Math.max(0, total - reserved);
        if (avail < qItem.jumlah) {
          throw new Error(`Stok "${qItem.namaSnapshot}" di ${qItem.boxKode} tidak mencukupi (Tersedia: ${avail}, Diminta: ${qItem.jumlah}).`);
        }

        const deductRes = await conn.query(
          'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE produk_id = ? AND box_id = ? AND (jumlah - COALESCE(reserved_qty, 0)) >= ?',
          [qItem.jumlah, qItem.produkId, qItem.boxId, qItem.jumlah]
        );
        if (getAffectedRows(deductRes) !== 1) {
          throw new Error(`Stok "${qItem.namaSnapshot}" di ${qItem.boxKode} tidak mencukupi karena baru saja berubah oleh transaksi lain.`);
        }
        boxCodes.add(qItem.boxKode);

        detailsPayload.push({
          produk_id: qItem.produkId,
          item_id: null,
          kode_id: null,
          nama_snapshot: qItem.namaSnapshot,
          jumlah: qItem.jumlah,
          status_sebelum: 'aktif',
          status_sesudah: 'keluar'
        });
        totalOutCount += qItem.jumlah;
      }

      const boxAsalJoined = Array.from(boxCodes).join(', ') || null;

      const txLog = await ActivityLogService.recordActivity({
        aksi: 'barang_keluar_massal',
        pelaku_id: input.actorId || input.userId,
        actor_id: input.actorId || input.userId,
        actor_nama: input.actorName,
        recorded_by_id: input.recordedById || input.userId,
        recorded_by_nama: input.recordedByName,
        recorded_by_role: input.recordedByRole,
        on_behalf_reason: input.onBehalfReason,
        occurred_at: input.occurredAt,
        tipe_mutasi: 'KELUAR',
        reference_type: input.referenceType || 'BULK_DISPATCH',
        reference_number: input.referenceNumber || `OUT-${totalOutCount}`,
        recipient_destination: input.recipientDestination || input.actorName || 'Lapangan',
        qty_total: totalOutCount,
        box_asal: boxAsalJoined,
        is_demo: demoFlag,
        catatan: input.catatan || `Barang keluar (${totalOutCount} unit)`,
        details: detailsPayload
      }, conn);

      return {
        success: true,
        message: `Berhasil mengeluarkan ${totalOutCount} unit barang.`,
        totalCount: totalOutCount,
        activityId: txLog.idAktivitas,
        transaksiId: txLog.transaksiId
      };
    });
  }

  /**
   * Menampilkan Daftar Arsip Barang Keluar
   */
  static async listArsip(filters?: { search?: string }): Promise<ArchiveItemRow[]> {
    const showDemo = await isDemoModeEnabled();
    let sql = `
      SELECT i.*, b.kode as kode_box, p.nama as nama_produk, j.nama as jenis_nama
      FROM item i
      JOIN box b ON i.box_id = b.id
      JOIN produk p ON i.produk_id = p.id
      JOIN jenis j ON p.jenis_id = j.id
      WHERE i.status = 'keluar'${demoModeSqlPredicate('i', showDemo)}
    `;
    const params: unknown[] = [];

    if (filters?.search) {
      sql += ' AND (UPPER(i.kode_id) LIKE UPPER(?) OR UPPER(p.nama) LIKE UPPER(?))';
      params.push(`%${filters.search.trim()}%`, `%${filters.search.trim()}%`);
    }

    sql += ' ORDER BY i.dibuat_pada DESC';

    return await executeQuery<ArchiveItemRow>(sql, params);
  }

  /**
   * Restore Item dari Arsip ke Stok Aktif di Box Pilihan
   */
  static async restoreItemFromArchive(input: StockAttributionInput & {
    kodeId: string;
    targetBoxId: string;
    userId: string;
    confirmProductMatched: boolean;
    catatan?: string;
    kondisi?: ItemCondition;
    catatanKondisi?: string;
  }) {
    const cleanKode = input.kodeId.trim();
    if (!cleanKode) {
      throw new Error('Kode ID / Serial Number tidak boleh kosong.');
    }

    const checkRes = await this.checkDuplicateKodeId(cleanKode);

    if (checkRes.exists && checkRes.item?.status === 'aktif') {
      return {
        success: false,
        isAlreadyActive: true,
        message: `ID "${cleanKode}" saat ini sudah AKTIF di Box ${checkRes.item.kode_box} (${checkRes.item.nama_produk}). Tidak dapat diduplikasi.`
      };
    }

    if (!checkRes.exists || !checkRes.item) {
      return {
        success: false,
        isNotInArchive: true,
        message: `ID "${cleanKode}" tidak ditemukan di Arsip maupun stok aktif. Apakah Anda ingin menginputnya sebagai stok baru?`
      };
    }

    const item = checkRes.item;
    const targetBox = await this.getBoxById(input.targetBoxId);
    if (!targetBox) {
      throw new Error(`Box tujuan ID "${input.targetBoxId}" tidak ditemukan.`);
    }

    if (!input.confirmProductMatched) {
      return {
        success: false,
        requiresMatchConfirmation: true,
        itemData: item,
        message: `Mohon konfirmasi bahwa produk yang dikembalikan adalah "${item.nama_produk}".`
      };
    }

    const targetKondisi = input.kondisi || item.kondisi || 'Baik';
    const targetCatatanKondisi = input.catatanKondisi !== undefined
      ? (input.catatanKondisi ? input.catatanKondisi.trim() : null)
      : (item.catatan_kondisi || null);

    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;

    return await runTransaction(async (conn) => {
      await conn.query(
        "UPDATE item SET status = 'aktif', box_id = ?, kondisi = ?, catatan_kondisi = ? WHERE id = ?",
        [input.targetBoxId, targetKondisi, targetCatatanKondisi, item.id]
      );

      const namaSnapshot = item.nama_produk;

      const txLog = await ActivityLogService.recordActivity({
        aksi: 'restore_item',
        pelaku_id: input.actorId || input.userId,
        actor_id: input.actorId || input.userId,
        actor_nama: input.actorName,
        recorded_by_id: input.recordedById || input.userId,
        recorded_by_nama: input.recordedByName,
        recorded_by_role: input.recordedByRole,
        on_behalf_reason: input.onBehalfReason,
        occurred_at: input.occurredAt,
        tipe_mutasi: 'MASUK',
        reference_type: input.referenceType || 'RESTORE_ARSIP',
        reference_number: input.referenceNumber || cleanKode,
        recipient_destination: targetBox.kode,
        qty_total: 1,
        box_tujuan: targetBox.kode,
        is_demo: demoFlag,
        catatan: input.catatan || `Restore barang dari Arsip (${cleanKode}) ke ${targetBox.kode} [Kondisi: ${targetKondisi}]`,
        details: [
          {
            produk_id: item.produk_id,
            item_id: item.id,
            kode_id: cleanKode,
            nama_snapshot: namaSnapshot,
            jumlah: 1,
            status_sebelum: 'keluar',
            status_sesudah: 'aktif'
          }
        ]
      }, conn);

      return {
        success: true,
        message: `Berhasil mengembalikan barang "${cleanKode}" (${namaSnapshot}) ke stok aktif di ${targetBox.kode} [Kondisi: ${targetKondisi}].`,
        activityId: txLog.idAktivitas,
        transaksiId: txLog.transaksiId
      };
    });
  }

  /**
   * Mengubah Kondisi Item Fisik Ber-ID (Baru, Baik, Terpakai, Perlu Perbaikan, Rusak) & Catatan Kondisi
   */
  static async updateKondisiItem(input: {
    itemId: string;
    kondisi: ItemCondition;
    catatanKondisi?: string;
    userId: string;
  }) {
    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
    const rows = await executeQuery<ItemFisik>(
      `SELECT * FROM item WHERE (id = ? OR kode_id = ?)${demoModeSqlPredicate(undefined, showDemo)}`,
      [input.itemId, input.itemId]
    );
    if (!rows || rows.length === 0) {
      throw new Error(`Item "${input.itemId}" tidak ditemukan.`);
    }

    const item = rows[0];
    const kondisiLama = item.kondisi || 'Baik';
    const kondisiBaru = input.kondisi;
    const catatan = input.catatanKondisi ? input.catatanKondisi.trim() : null;

    await executeQuery(
      'UPDATE item SET kondisi = ?, catatan_kondisi = ? WHERE id = ?',
      [kondisiBaru, catatan, item.id]
    );

    await ActivityLogService.recordActivity({
      aksi: 'ubah_kondisi_item',
      pelaku_id: input.userId,
      is_demo: demoFlag,
      catatan: `Mengubah kondisi item "${item.kode_id}": dari ${kondisiLama} ke ${kondisiBaru}${catatan ? ` (${catatan})` : ''}`
    });

    return {
      success: true,
      message: `Kondisi item "${item.kode_id}" berhasil diperbarui dari ${kondisiLama} ke ${kondisiBaru}.`,
      item: { ...item, kondisi: kondisiBaru, catatan_kondisi: catatan }
    };
  }

  // ============================================================================
  // 5. HAPUS ITEM FISIK BER-ID (TUNGGAL & MASSAL, RETENSI SAMPAH 14 HARI)
  // ============================================================================

  static async canDeleteItem(idOrKode: string): Promise<{ canDelete: boolean; message?: string; existing?: DuplicateItemRow }> {
    const showDemo = await isDemoModeEnabled();
    const clean = String(idOrKode || '').trim();
    if (!clean) {
      return { canDelete: false, message: 'ID item tidak valid.' };
    }

    const byIdRows = await executeQuery<DuplicateItemRow>(
      `SELECT i.*, b.kode as kode_box, p.nama as nama_produk
       FROM item i
       JOIN box b ON i.box_id = b.id
       JOIN produk p ON i.produk_id = p.id
       WHERE i.id = ?${demoModeSqlPredicate('i', showDemo)}`,
      [clean]
    );
    let existing: DuplicateItemRow | undefined = byIdRows[0];
    if (!existing) {
      const byKode = await this.checkDuplicateKodeId(clean);
      existing = byKode.item;
    }

    if (!existing) {
      return { canDelete: false, message: `Item "${clean}" tidak ditemukan.` };
    }

    if (existing.status === 'dipesan') {
      return {
        canDelete: false,
        existing,
        message: `Item "${existing.kode_id}" sedang dipesan dan tidak dapat dihapus.`
      };
    }

    if (existing.status === 'keluar') {
      return {
        canDelete: false,
        existing,
        message: `Item "${existing.kode_id}" sudah berstatus KELUAR / di arsip. Hanya item aktif di gudang yang dapat dihapus.`
      };
    }

    if (existing.roll_status === 'TERBUKA' && Number(existing.length_remaining || 0) > 0) {
      return {
        canDelete: false,
        existing,
        message: `Roll kabel "${existing.kode_id}" berstatus TERBUKA (${existing.length_remaining} m). Sesuaikan sisa meter ke 0 terlebih dahulu jika ingin menonaktifkannya.`
      };
    }

    return { canDelete: true, existing };
  }

  static async deleteItem(idOrKode: string, userId: string): Promise<{ success: boolean; message: string }> {
    const check = await this.canDeleteItem(idOrKode);
    if (!check.canDelete || !check.existing) {
      return { success: false, message: check.message || 'Item tidak dapat dihapus.' };
    }
    const existing = check.existing;

    await TrashService.moveToTrash({
      jenis_objek: 'item',
      objek_id: existing.id,
      snapshot: {
        ...existing,
        name: `${existing.nama_produk || ''} (${existing.kode_id})`
      },
      dihapus_oleh: userId,
      catatan: `Hapus Item Fisik "${existing.kode_id}" (${existing.nama_produk || ''})`
    });

    await executeQuery('DELETE FROM item WHERE id = ?', [existing.id]);

    return {
      success: true,
      message: `Item "${existing.kode_id}" berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  static async canDeleteItemsBulk(ids: string[]): Promise<{ canDelete: boolean; message?: string; items: DuplicateItemRow[] }> {
    const uniqueIds = Array.from(new Set(ids.map(s => String(s).trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { canDelete: false, message: 'Pilih minimal 1 item fisik untuk dihapus.', items: [] };
    }
    const items: DuplicateItemRow[] = [];
    for (const id of uniqueIds) {
      const check = await this.canDeleteItem(id);
      if (!check.canDelete || !check.existing) {
        return { canDelete: false, message: check.message || `Item "${id}" tidak dapat dihapus.`, items: [] };
      }
      items.push(check.existing);
    }
    return { canDelete: true, items };
  }

  static async deleteItemsBulk(ids: string[], userId: string): Promise<{ success: boolean; deletedCount: number; message: string }> {
    const check = await this.canDeleteItemsBulk(ids);
    if (!check.canDelete) {
      return { success: false, deletedCount: 0, message: check.message || 'Item terpilih tidak dapat dihapus.' };
    }
    for (const existing of check.items) {
      await TrashService.moveToTrash({
        jenis_objek: 'item',
        objek_id: existing.id,
        snapshot: {
          ...existing,
          name: `${existing.nama_produk || ''} (${existing.kode_id})`
        },
        dihapus_oleh: userId,
        catatan: `Hapus Massal Item Fisik "${existing.kode_id}"`
      });
      await executeQuery('DELETE FROM item WHERE id = ?', [existing.id]);
    }
    return {
      success: true,
      deletedCount: check.items.length,
      message: `${check.items.length} item fisik berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  // ============================================================================
  // 6. HAPUS LANGSUNG STOK JUMLAH NON-SN (TANPA_ID) & PINDAH UNIT ANTAR BOX/PRODUK
  // ============================================================================

  static async canDeleteStokJumlah(
    produkId: number,
    boxId: string,
    jumlah?: number
  ): Promise<{
    canDelete: boolean;
    message?: string;
    deleteQty?: number;
    row?: {
      produk_id: number;
      box_id: string;
      jumlah: number;
      reserved_qty: number;
      kode_box: string;
      nama_produk: string;
    };
  }> {
    if (!Number.isFinite(produkId) || produkId <= 0 || !boxId) {
      return { canDelete: false, message: 'Parameter produk_id dan box_id tidak valid.' };
    }

    const showDemo = await isDemoModeEnabled();
    const rows = await executeQuery<{
      produk_id: number;
      box_id: string;
      jumlah: number;
      reserved_qty: number;
      kode_box: string;
      nama_produk: string;
    }>(
      `SELECT sj.produk_id, sj.box_id, sj.jumlah, COALESCE(sj.reserved_qty, 0) as reserved_qty,
              b.kode as kode_box, p.nama as nama_produk
       FROM stok_jumlah sj
       JOIN box b ON sj.box_id = b.id
       JOIN produk p ON sj.produk_id = p.id
       WHERE sj.produk_id = ? AND sj.box_id = ?${demoModeSqlPredicate('sj', showDemo)}${demoModeSqlPredicate('b', showDemo)}${demoModeSqlPredicate('p', showDemo)}`,
      [produkId, boxId]
    );

    if (!rows || rows.length === 0) {
      return { canDelete: false, message: 'Data stok jumlah tidak ditemukan di box tersebut.' };
    }

    const row = rows[0];
    const totalQty = Number(row.jumlah || 0);
    const reservedQty = Number(row.reserved_qty || 0);
    const freeQty = Math.max(0, totalQty - reservedQty);

    if (totalQty <= 0) {
      return { canDelete: false, row, message: `Stok jumlah pada box ${row.kode_box} sudah kosong.` };
    }

    if (freeQty <= 0) {
      return {
        canDelete: false,
        row,
        message: `Seluruh ${totalQty} unit (${row.nama_produk}) di ${row.kode_box} sedang dipesan sehingga tidak dapat dihapus.`
      };
    }

    const targetQty = jumlah !== undefined ? Math.floor(Number(jumlah)) : freeQty;
    if (!Number.isFinite(targetQty) || targetQty <= 0) {
      return { canDelete: false, row, message: 'Jumlah unit yang akan dihapus harus minimal 1.' };
    }
    if (targetQty > freeQty) {
      return {
        canDelete: false,
        row,
        message: `Hanya ${freeQty} unit tersedia di ${row.kode_box} yang dapat dihapus (${reservedQty} unit sedang dipesan).`
      };
    }

    return { canDelete: true, deleteQty: targetQty, row };
  }

  static async deleteStokJumlah(
    produkId: number,
    boxId: string,
    userId: string,
    jumlah?: number
  ): Promise<{ success: boolean; deletedQty: number; message: string }> {
    const check = await this.canDeleteStokJumlah(produkId, boxId, jumlah);
    if (!check.canDelete || !check.row || !check.deleteQty) {
      return { success: false, deletedQty: 0, message: check.message || 'Stok jumlah tidak dapat dihapus.' };
    }

    const { row, deleteQty } = check;
    const showDemo = await isDemoModeEnabled();

    await runTransaction(async (conn) => {
      const sjRows = await conn.query<Array<{ jumlah: number; reserved_qty?: number }>>(
        `SELECT jumlah, COALESCE(reserved_qty, 0) as reserved_qty FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
        [row.produk_id, row.box_id]
      );
      const liveRow = sjRows && sjRows[0];
      if (!liveRow) {
        throw new Error(`Stok jumlah "${row.nama_produk}" di ${row.kode_box} sudah berubah atau dihapus oleh transaksi lain.`);
      }
      const liveTotal = Number(liveRow.jumlah || 0);
      const liveReserved = Number(liveRow.reserved_qty || 0);
      const liveFree = Math.max(0, liveTotal - liveReserved);
      if (liveFree < deleteQty) {
        throw new Error(`Hanya ${liveFree} unit tersedia di ${row.kode_box} yang dapat dihapus (${liveReserved} unit sedang dipesan).`);
      }

      let mutateRes: unknown;
      if (liveTotal - deleteQty <= 0 && liveReserved <= 0) {
        mutateRes = await conn.query(
          'DELETE FROM stok_jumlah WHERE produk_id = ? AND box_id = ? AND jumlah = ? AND COALESCE(reserved_qty, 0) = 0',
          [row.produk_id, row.box_id, liveTotal]
        );
      } else {
        mutateRes = await conn.query(
          'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE produk_id = ? AND box_id = ? AND (jumlah - COALESCE(reserved_qty, 0)) >= ?',
          [deleteQty, row.produk_id, row.box_id, deleteQty]
        );
      }
      if (getAffectedRows(mutateRes) !== 1) {
        throw new Error(`Stok jumlah "${row.nama_produk}" di ${row.kode_box} gagal dihapus karena baru saja berubah oleh transaksi lain.`);
      }

      await TrashService.moveToTrash({
        jenis_objek: 'stok_jumlah',
        objek_id: `${row.produk_id}:${row.box_id}`,
        snapshot: {
          produk_id: row.produk_id,
          box_id: row.box_id,
          kode_box: row.kode_box,
          nama_produk: row.nama_produk,
          jumlah: deleteQty,
          name: `${row.nama_produk} (${deleteQty} unit @ ${row.kode_box})`
        },
        dihapus_oleh: userId,
        catatan: `Hapus Langsung Stok Non-SN: ${deleteQty} unit "${row.nama_produk}" dari Box ${row.kode_box}`
      });
    });

    return {
      success: true,
      deletedQty: deleteQty,
      message: `${deleteQty} unit stok jumlah "${row.nama_produk}" di ${row.kode_box} berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  static async canDeleteStokJumlahBulk(
    entries: Array<{ produk_id: number; box_id: string; jumlah?: number }>
  ): Promise<{
    canDelete: boolean;
    message?: string;
    validated: Array<{
      produk_id: number;
      box_id: string;
      deleteQty: number;
      row: NonNullable<Awaited<ReturnType<typeof StockService.canDeleteStokJumlah>>['row']>;
    }>;
  }> {
    if (!Array.isArray(entries) || entries.length === 0) {
      return { canDelete: false, message: 'Pilih minimal 1 stok jumlah untuk dihapus.', validated: [] };
    }

    const dedupMap = new Map<string, { produk_id: number; box_id: string; jumlah?: number }>();
    for (const e of entries) {
      const pId = Number(e.produk_id);
      const bId = String(e.box_id || '').trim();
      if (!Number.isFinite(pId) || pId <= 0 || !bId) continue;
      dedupMap.set(`${pId}:${bId}`, { produk_id: pId, box_id: bId, jumlah: e.jumlah });
    }

    if (dedupMap.size === 0) {
      return { canDelete: false, message: 'Daftar stok jumlah yang dipilih tidak valid.', validated: [] };
    }

    const validated: Array<{
      produk_id: number;
      box_id: string;
      deleteQty: number;
      row: NonNullable<Awaited<ReturnType<typeof StockService.canDeleteStokJumlah>>['row']>;
    }> = [];

    for (const entry of dedupMap.values()) {
      const check = await this.canDeleteStokJumlah(entry.produk_id, entry.box_id, entry.jumlah);
      if (!check.canDelete || !check.row || !check.deleteQty) {
        return { canDelete: false, message: check.message || 'Terdapat entri stok jumlah yang tidak dapat dihapus.', validated: [] };
      }
      validated.push({
        produk_id: entry.produk_id,
        box_id: entry.box_id,
        deleteQty: check.deleteQty,
        row: check.row
      });
    }

    return { canDelete: true, validated };
  }

  static async deleteStokJumlahBulk(
    entries: Array<{ produk_id: number; box_id: string; jumlah?: number }>,
    userId: string
  ): Promise<{ success: boolean; deletedEntries: number; deletedTotalQty: number; message: string }> {
    const check = await this.canDeleteStokJumlahBulk(entries);
    if (!check.canDelete) {
      return {
        success: false,
        deletedEntries: 0,
        deletedTotalQty: 0,
        message: check.message || 'Stok jumlah terpilih tidak dapat dihapus.'
      };
    }

    const showDemo = await isDemoModeEnabled();
    let totalUnits = 0;

    await runTransaction(async (conn) => {
      for (const entry of check.validated) {
        const { row, deleteQty } = entry;
        const sjRows = await conn.query<Array<{ jumlah: number; reserved_qty?: number }>>(
          `SELECT jumlah, COALESCE(reserved_qty, 0) as reserved_qty FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
          [row.produk_id, row.box_id]
        );
        const liveRow = sjRows && sjRows[0];
        if (!liveRow) {
          throw new Error(`Stok jumlah "${row.nama_produk}" di ${row.kode_box} sudah berubah atau dihapus oleh transaksi lain.`);
        }
        const liveTotal = Number(liveRow.jumlah || 0);
        const liveReserved = Number(liveRow.reserved_qty || 0);
        const liveFree = Math.max(0, liveTotal - liveReserved);
        if (liveFree < deleteQty) {
          throw new Error(`Hanya ${liveFree} unit tersedia di ${row.kode_box} yang dapat dihapus (${liveReserved} unit sedang dipesan).`);
        }

        let mutateRes: unknown;
        if (liveTotal - deleteQty <= 0 && liveReserved <= 0) {
          mutateRes = await conn.query(
            'DELETE FROM stok_jumlah WHERE produk_id = ? AND box_id = ? AND jumlah = ? AND COALESCE(reserved_qty, 0) = 0',
            [row.produk_id, row.box_id, liveTotal]
          );
        } else {
          mutateRes = await conn.query(
            'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE produk_id = ? AND box_id = ? AND (jumlah - COALESCE(reserved_qty, 0)) >= ?',
            [deleteQty, row.produk_id, row.box_id, deleteQty]
          );
        }
        if (getAffectedRows(mutateRes) !== 1) {
          throw new Error(`Stok jumlah "${row.nama_produk}" di ${row.kode_box} gagal dihapus karena baru saja berubah oleh transaksi lain.`);
        }

        await TrashService.moveToTrash({
          jenis_objek: 'stok_jumlah',
          objek_id: `${row.produk_id}:${row.box_id}`,
          snapshot: {
            produk_id: row.produk_id,
            box_id: row.box_id,
            kode_box: row.kode_box,
            nama_produk: row.nama_produk,
            jumlah: deleteQty,
            name: `${row.nama_produk} (${deleteQty} unit @ ${row.kode_box})`
          },
          dihapus_oleh: userId,
          catatan: `Hapus Massal Stok Non-SN: ${deleteQty} unit "${row.nama_produk}" dari Box ${row.kode_box}`
        });

        totalUnits += deleteQty;
      }
    });

    return {
      success: true,
      deletedEntries: check.validated.length,
      deletedTotalQty: totalUnits,
      message: `${totalUnits} unit stok jumlah (${check.validated.length} entri) berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  /**
   * Memindahkan unit fisik ber-ID (single/bulk) atau stok jumlah antar Box dan/atau antar Produk
   */
  static async pindahUnit(input: StockAttributionInput & {
    itemIds?: string[];
    produkAsalId?: number;
    boxAsalId?: string;
    jumlah?: number;
    boxTujuanId?: string;
    produkTujuanId?: number;
    userId: string;
    catatan?: string;
  }) {
    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
    if (!input.boxTujuanId && !input.produkTujuanId) {
      throw new Error('Pilih minimal Box Tujuan atau Produk Tujuan.');
    }

    const boxTujuan = input.boxTujuanId ? await this.getBoxById(input.boxTujuanId) : null;
    if (input.boxTujuanId && (!boxTujuan || !boxTujuan.aktif)) {
      throw new Error('Storage Box tujuan tidak ditemukan atau tidak aktif.');
    }

    const produkTujuan = input.produkTujuanId ? await CatalogService.getProdukById(input.produkTujuanId) : null;
    if (input.produkTujuanId && (!produkTujuan || !produkTujuan.aktif)) {
      throw new Error('Produk tujuan tidak ditemukan atau tidak aktif.');
    }

    // Cabang 1: Item Fisik Ber-ID (Single / Bulk Multi-Select)
    if (Array.isArray(input.itemIds) && input.itemIds.length > 0) {
      const uniqueIds = Array.from(new Set(input.itemIds.map(s => String(s).trim()).filter(Boolean)));
      if (produkTujuan && (produkTujuan.mode_stok === 'jumlah' || produkTujuan.mode_stok === 'roll_meter')) {
        throw new Error(
          `Item fisik ber-ID tidak dapat dipindahkan ke produk "${produkTujuan.nama}" (${produkTujuan.mode_stok}).`
        );
      }

      const targetItems: DuplicateItemRow[] = [];
      for (const idOrKode of uniqueIds) {
        const rows = await executeQuery<DuplicateItemRow>(
          `SELECT i.*, b.kode as kode_box, p.nama as nama_produk
           FROM item i
           JOIN box b ON i.box_id = b.id
           JOIN produk p ON i.produk_id = p.id
           WHERE (i.id = ? OR UPPER(i.kode_id) = UPPER(?))${demoModeSqlPredicate('i', showDemo)}`,
          [idOrKode, idOrKode]
        );
        const it = rows[0];
        if (!it || it.status !== 'aktif') {
          throw new Error(`Item "${idOrKode}" tidak berstatus aktif di gudang dan tidak dapat dipindahkan.`);
        }
        if (it.roll_status && produkTujuan && produkTujuan.id !== it.produk_id) {
          throw new Error(`Roll kabel "${it.kode_id}" tidak dapat dipindahkan ke produk lain.`);
        }
        targetItems.push(it);
      }

      return await runTransaction(async (conn) => {
        const detailsPayload: ActivityDetailInput[] = [];
        const boxAsalSet = new Set<string>();
        const boxTujuanSet = new Set<string>();

        for (const it of targetItems) {
          const destBoxId = boxTujuan ? boxTujuan.id : it.box_id;
          const destProdukId = produkTujuan ? produkTujuan.id : it.produk_id;
          const destBoxKode = boxTujuan ? boxTujuan.kode : it.kode_box;

          boxAsalSet.add(it.kode_box);
          boxTujuanSet.add(destBoxKode);

          const lockedRows = await conn.query<Array<{ status: string }>>(
            `SELECT status FROM item WHERE id = ?${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
            [it.id]
          );
          if (!lockedRows || lockedRows.length === 0 || lockedRows[0].status !== 'aktif') {
            throw new Error(`Item "${it.kode_id}" tidak lagi berstatus aktif karena berubah oleh transaksi lain.`);
          }

          let moveRes: unknown;
          if (destBoxId !== it.box_id && destProdukId !== it.produk_id) {
            moveRes = await conn.query(
              "UPDATE item SET box_id = ?, produk_id = ? WHERE id = ? AND status = 'aktif'",
              [destBoxId, destProdukId, it.id]
            );
          } else if (destBoxId !== it.box_id) {
            moveRes = await conn.query(
              "UPDATE item SET box_id = ? WHERE id = ? AND status = 'aktif'",
              [destBoxId, it.id]
            );
          } else if (destProdukId !== it.produk_id) {
            moveRes = await conn.query(
              "UPDATE item SET produk_id = ? WHERE id = ? AND status = 'aktif'",
              [destProdukId, it.id]
            );
          }
          if (moveRes !== undefined && getAffectedRows(moveRes) !== 1) {
            throw new Error(`Item "${it.kode_id}" gagal dipindahkan karena statusnya berubah oleh transaksi lain.`);
          }

          detailsPayload.push({
            produk_id: destProdukId,
            item_id: it.id,
            kode_id: it.kode_id,
            nama_snapshot: produkTujuan ? produkTujuan.nama : it.nama_produk,
            jumlah: 1,
            status_sebelum: `${it.kode_box} / ${it.nama_produk}`,
            status_sesudah: `${destBoxKode} / ${produkTujuan ? produkTujuan.nama : it.nama_produk}`
          });
        }

        if (produkTujuan) {
          await conn.query('UPDATE produk SET id_dikunci = 1 WHERE id = ?', [produkTujuan.id]);
        }

        const boxAsalLabel = Array.from(boxAsalSet).join(', ');
        const boxTujuanLabel = Array.from(boxTujuanSet).join(', ');
        const aksi = produkTujuan && !boxTujuan ? 'pindah_produk' : 'pindah_box';

        const txLog = await ActivityLogService.recordActivity(
          {
            aksi,
            pelaku_id: input.actorId || input.userId,
            actor_id: input.actorId || input.userId,
            actor_nama: input.actorName,
            recorded_by_id: input.recordedById || input.userId,
            recorded_by_nama: input.recordedByName,
            recorded_by_role: input.recordedByRole,
            on_behalf_reason: input.onBehalfReason,
            occurred_at: input.occurredAt,
            tipe_mutasi: 'TRANSFER',
            reference_type: produkTujuan ? 'PINDAH_PRODUK_UNIT' : 'PINDAH_BOX_MASSAL',
            recipient_destination: boxTujuanLabel,
            qty_total: targetItems.length,
            box_asal: boxAsalLabel,
            box_tujuan: boxTujuanLabel,
            is_demo: demoFlag,
            catatan:
              input.catatan ||
              `Pindah ${targetItems.length} item fisik${boxTujuan ? ` ke Box ${boxTujuan.kode}` : ''}${produkTujuan ? ` ke Produk "${produkTujuan.nama}"` : ''}`,
            details: detailsPayload
          },
          conn
        );

        return {
          success: true,
          movedCount: targetItems.length,
          activityId: txLog.idAktivitas,
          message: `${targetItems.length} unit item berhasil dipindahkan${boxTujuan ? ` ke ${boxTujuan.kode}` : ''}${produkTujuan ? ` (${produkTujuan.nama})` : ''}.`
        };
      });
    }

    // Cabang 2: Stok Jumlah (tanpa_id) antar Box dan/atau antar Produk Tanpa ID
    if (input.produkAsalId && input.boxAsalId && input.jumlah && input.jumlah > 0) {
      const boxAsal = await this.getBoxById(input.boxAsalId);
      const produkAsal = await CatalogService.getProdukById(input.produkAsalId);
      if (!boxAsal || !produkAsal) {
        throw new Error('Box asal atau produk asal tidak ditemukan.');
      }

      if (produkTujuan && produkTujuan.mode_stok !== 'jumlah') {
        throw new Error(
          `Stok jumlah (Tanpa ID) hanya dapat dipindahkan ke produk lain yang juga bertipe Tanpa ID (stok jumlah).`
        );
      }

      const destBox = boxTujuan || boxAsal;
      const destProduk = produkTujuan || produkAsal;
      if (destBox.id === boxAsal.id && destProduk.id === produkAsal.id) {
        throw new Error('Lokasi box dan produk tujuan sama dengan lokasi asal.');
      }

      const moveQty = Math.floor(Number(input.jumlah));

      return await runTransaction(async (conn) => {
        const sjRows = await conn.query(
          `SELECT jumlah, COALESCE(reserved_qty, 0) as reserved_qty FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
          [produkAsal.id, boxAsal.id]
        );
        const total = sjRows && sjRows[0] ? Number(sjRows[0].jumlah || 0) : 0;
        const reserved = sjRows && sjRows[0] ? Number(sjRows[0].reserved_qty || 0) : 0;
        const available = Math.max(0, total - reserved);
        if (available < moveQty) {
          throw new Error(`Stok tersedia di ${boxAsal.kode} (${available}) tidak mencukupi untuk dipindahkan.`);
        }

        let sourceRes: unknown;
        if (total - moveQty <= 0 && reserved <= 0) {
          sourceRes = await conn.query(
            'DELETE FROM stok_jumlah WHERE produk_id = ? AND box_id = ? AND jumlah = ? AND COALESCE(reserved_qty, 0) = 0',
            [produkAsal.id, boxAsal.id, total]
          );
        } else {
          sourceRes = await conn.query(
            'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE produk_id = ? AND box_id = ? AND (jumlah - COALESCE(reserved_qty, 0)) >= ?',
            [moveQty, produkAsal.id, boxAsal.id, moveQty]
          );
        }
        if (getAffectedRows(sourceRes) !== 1) {
          throw new Error(`Stok tersedia di ${boxAsal.kode} tidak mencukupi karena baru saja berubah oleh transaksi lain.`);
        }

        const destRows = await conn.query(
          `SELECT jumlah FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)} FOR UPDATE`,
          [destProduk.id, destBox.id]
        );
        if (destRows && destRows.length > 0) {
          await conn.query('UPDATE stok_jumlah SET jumlah = jumlah + ? WHERE produk_id = ? AND box_id = ?', [
            moveQty,
            destProduk.id,
            destBox.id
          ]);
        } else {
          await conn.query('INSERT INTO stok_jumlah (produk_id, box_id, jumlah, is_demo) VALUES (?, ?, ?, ?)', [
            destProduk.id,
            destBox.id,
            moveQty,
            demoFlag
          ]);
        }

        await conn.query('UPDATE produk SET id_dikunci = 1 WHERE id = ?', [destProduk.id]);

        const namaSnapshot = destProduk.nama;
        const aksi = destProduk.id !== produkAsal.id ? 'pindah_produk' : 'pindah_box';

        const txLog = await ActivityLogService.recordActivity(
          {
            aksi,
            pelaku_id: input.actorId || input.userId,
            actor_id: input.actorId || input.userId,
            actor_nama: input.actorName,
            recorded_by_id: input.recordedById || input.userId,
            recorded_by_nama: input.recordedByName,
            recorded_by_role: input.recordedByRole,
            on_behalf_reason: input.onBehalfReason,
            occurred_at: input.occurredAt,
            tipe_mutasi: 'TRANSFER',
            reference_type: destProduk.id !== produkAsal.id ? 'PINDAH_PRODUK_QTY' : 'PINDAH_BOX',
            recipient_destination: destBox.kode,
            qty_total: moveQty,
            box_asal: boxAsal.kode,
            box_tujuan: destBox.kode,
            is_demo: demoFlag,
            catatan:
              input.catatan ||
              `Pindah ${moveQty} unit dari ${boxAsal.kode} (${produkAsal.nama}) ke ${destBox.kode} (${destProduk.nama})`,
            details: [
              {
                produk_id: destProduk.id,
                item_id: null,
                kode_id: null,
                nama_snapshot: namaSnapshot,
                jumlah: moveQty,
                status_sebelum: `${boxAsal.kode} / ${produkAsal.nama}`,
                status_sesudah: `${destBox.kode} / ${destProduk.nama}`
              }
            ]
          },
          conn
        );

        return {
          success: true,
          movedCount: moveQty,
          activityId: txLog.idAktivitas,
          message: `Berhasil memindahkan ${moveQty} unit ke ${destBox.kode} (${namaSnapshot}).`
        };
      });
    }

    throw new Error('Parameter pemindahan unit tidak lengkap.');
  }

  static async getSnLabelItems(options?: {
    jenisId?: number;
    produkId?: number;
    conditionGroup?: 'all' | 'normal' | 'rusak';
    search?: string;
    limit?: number;
  }): Promise<Array<{
    id: string;
    kode_id: string;
    produk_id: number;
    nama_produk: string;
    jenis_id: number;
    jenis_nama: string;
    kondisi: string;
    status: string;
    mode_stok: string;
  }>> {
    const showDemo = await isDemoModeEnabled();
    const limit = Math.min(Math.max(Number(options?.limit) || 500, 1), 1000);
    const params: unknown[] = [];
    const conditions: string[] = [
      'p.aktif = 1',
      "i.status IN ('aktif', 'dipesan')",
      "TRIM(COALESCE(i.kode_id, '')) <> ''"
    ];

    if (options?.jenisId && Number.isFinite(options.jenisId) && options.jenisId > 0) {
      conditions.push('p.jenis_id = ?');
      params.push(Math.floor(options.jenisId));
    }

    if (options?.produkId && Number.isFinite(options.produkId) && options.produkId > 0) {
      conditions.push('i.produk_id = ?');
      params.push(Math.floor(options.produkId));
    }

    if (options?.conditionGroup === 'normal') {
      conditions.push("(i.kondisi IS NULL OR i.kondisi <> 'Rusak')");
    } else if (options?.conditionGroup === 'rusak') {
      conditions.push("i.kondisi = 'Rusak'");
    }

    const cleanSearch = String(options?.search || '').trim();
    if (cleanSearch) {
      const pattern = `%${cleanSearch}%`;
      conditions.push('(UPPER(i.kode_id) LIKE UPPER(?) OR UPPER(p.nama) LIKE UPPER(?) OR UPPER(j.nama) LIKE UPPER(?))');
      params.push(pattern, pattern, pattern);
    }

    params.push(limit);

    const rows = await executeQuery<{
      id: string;
      kode_id: string;
      produk_id: number;
      nama_produk: string;
      jenis_id: number;
      jenis_nama: string;
      kondisi: string;
      status: string;
      mode_stok: string;
    }>(
      `SELECT i.id, i.kode_id, i.produk_id, p.nama AS nama_produk, p.jenis_id,
              j.nama AS jenis_nama, COALESCE(i.kondisi, 'Baik') AS kondisi,
              i.status, COALESCE(p.mode_stok, 'per_id') AS mode_stok
       FROM item i
       JOIN produk p ON i.produk_id = p.id
       JOIN jenis j ON p.jenis_id = j.id
       WHERE ${conditions.join(' AND ')}${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('p', showDemo)}
       ORDER BY p.nama ASC, i.kode_id ASC
       LIMIT ?`,
      params
    );

    return rows.map((row) => ({
      id: String(row.id),
      kode_id: String(row.kode_id),
      produk_id: Number(row.produk_id),
      nama_produk: String(row.nama_produk || ''),
      jenis_id: Number(row.jenis_id),
      jenis_nama: String(row.jenis_nama || ''),
      kondisi: String(row.kondisi || 'Baik'),
      status: String(row.status || 'aktif'),
      mode_stok: String(row.mode_stok || 'per_id')
    }));
  }
}
