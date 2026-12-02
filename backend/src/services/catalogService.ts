/**
 * Catalog Service (Jenis, Atribut, Produk, Tipe)
 * FieldOps Inventory v2 - Tahap 2: Katalog Bertingkat
 * Mengelola struktur katalog modular, nama tipe otomatis, dan aturan ID per tipe.
 */

import { executeQuery, runTransaction } from '../db/database';
import { ActivityLogService } from './activityLogService';
import { TrashService } from './trashService';
import { ThresholdResolution, WhatsappAlertService } from './whatsappAlertService';
import type { CableSummary } from './cableStockService';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../utils/demoMode';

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
  total_meter?: number;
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
  mode_stok: 'per_id' | 'jumlah' | 'roll_meter';
  prefix_id?: string | null;
  pola_id?: string | null;
  roll_length_default?: number | null;
  id_dikunci: boolean | number;
  aktif: boolean | number;
  is_demo?: boolean | number;
  dibuat_pada: string;
  stok_total?: number;
  stok_tersedia?: number;
  stok_dipesan?: number;
  stok_rusak?: number;
  stok_per_kondisi?: TipeStockBreakdown;
  cable_summary?: CableSummary | null;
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

interface PhysicalCountRow {
  total?: number | string;
  rusak?: number | string;
  baru?: number | string;
  baik?: number | string;
  perlu_perbaikan?: number | string;
}

interface TotalCountRow {
  total?: number | string;
}

interface InsertResultRow {
  insertId?: number;
  id?: number;
}

interface TipeNilaiRow {
  atribut_id: number;
  atribut_nama: string;
  tipe_isian: string;
  satuan?: string;
  nilai_angka?: number;
  opsi_id?: number;
  opsi_nilai?: string;
  nilai_teks?: string;
}

export class CatalogService {
  /**
   * Helper tunggal untuk memformat nilai atribut sesuai tipe isiannya
   */
  private static formatAttributeValue(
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

  /**
   * Helper tunggal untuk menghitung stok fisik, rusak, dan breakdown kondisi per tipe
   */
  private static async computeTipeStockSummary(tipeId: number, modeStok?: string): Promise<TipeStockSummary> {
    const showDemo = await isDemoModeEnabled();
    let resolvedMode = modeStok;
    if (!resolvedMode) {
      const modeRows = await executeQuery<{ mode_stok?: string }>(
        'SELECT t.mode_stok FROM tipe t WHERE t.id = ?',
        [tipeId]
      );
      resolvedMode = modeRows?.[0]?.mode_stok;
    }

    if (resolvedMode === 'roll_meter') {
      const cableRows = await executeQuery<{
        total_meter?: number | string;
        roll_utuh?: number | string;
        roll_terbuka?: number | string;
        roll_habis?: number | string;
      }>(
        `SELECT
           COALESCE(SUM(length_remaining), 0) as total_meter,
           SUM(CASE WHEN roll_status = 'UTUH' AND length_remaining > 0 THEN 1 ELSE 0 END) as roll_utuh,
           SUM(CASE WHEN roll_status = 'TERBUKA' AND length_remaining > 0 THEN 1 ELSE 0 END) as roll_terbuka,
           SUM(CASE WHEN roll_status = 'HABIS' OR length_remaining <= 0 THEN 1 ELSE 0 END) as roll_habis
         FROM item
         WHERE tipe_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')${demoModeSqlPredicate(undefined, showDemo)}`,
        [tipeId]
      );
      const rollUtuh = Number(cableRows[0]?.roll_utuh || 0);
      const rollTerbuka = Number(cableRows[0]?.roll_terbuka || 0);
      const activeRolls = rollUtuh + rollTerbuka;
      const physicalRows = await executeQuery<PhysicalCountRow>(
        `SELECT
           COUNT(id) as total,
           SUM(CASE WHEN kondisi = 'Rusak' THEN 1 ELSE 0 END) as rusak,
           SUM(CASE WHEN kondisi = 'Baru' THEN 1 ELSE 0 END) as baru,
           SUM(CASE WHEN kondisi = 'Baik' OR kondisi IS NULL THEN 1 ELSE 0 END) as baik,
           SUM(CASE WHEN kondisi = 'Perlu Perbaikan' THEN 1 ELSE 0 END) as perlu_perbaikan
         FROM item
         WHERE tipe_id = ? AND status = 'aktif'${demoModeSqlPredicate(undefined, showDemo)}`,
        [tipeId]
      );
      const row = physicalRows[0] || {};
      const countRusak = Number(row.rusak || 0);
      return {
        stok_tersedia: activeRolls,
        stok_dipesan: 0,
        stok_rusak: countRusak,
        stok_total: activeRolls + countRusak,
        stok_per_kondisi: {
          baru: Number(row.baru || 0),
          baik: Number(row.baik || 0),
          perlu_perbaikan: Number(row.perlu_perbaikan || 0),
          rusak: countRusak
        }
      };
    }

    const physicalRows = await executeQuery<PhysicalCountRow & { dipesan?: number | string }>(
      `SELECT
         COUNT(id) as total,
         SUM(CASE WHEN kondisi = 'Rusak' THEN 1 ELSE 0 END) as rusak,
         SUM(CASE WHEN kondisi = 'Baru' THEN 1 ELSE 0 END) as baru,
         SUM(CASE WHEN kondisi = 'Baik' OR kondisi IS NULL THEN 1 ELSE 0 END) as baik,
         SUM(CASE WHEN kondisi = 'Perlu Perbaikan' THEN 1 ELSE 0 END) as perlu_perbaikan,
         SUM(CASE WHEN status = 'dipesan' THEN 1 ELSE 0 END) as dipesan
       FROM item
       WHERE tipe_id = ? AND status = 'aktif'${demoModeSqlPredicate(undefined, showDemo)}`,
      [tipeId]
    );

    const reservedRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(id) as total FROM item WHERE tipe_id = ? AND status = 'dipesan'${demoModeSqlPredicate(undefined, showDemo)}`,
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
       FROM stok_jumlah WHERE tipe_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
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

  // ============================================================================
  // 1. JENIS
  // ============================================================================

  static async listJenis(): Promise<Jenis[]> {
    const showDemo = await isDemoModeEnabled();
    const list = await executeQuery<Jenis>(
      `SELECT j.*, COUNT(p.id) as total_produk
       FROM jenis j
       LEFT JOIN produk p ON j.id = p.jenis_id AND p.aktif = 1${demoModeSqlPredicate('p', showDemo)}
       WHERE j.aktif = 1${demoModeSqlPredicate('j', showDemo)}
       GROUP BY j.id
       ORDER BY j.nama ASC`
    );

    for (const j of list) {
      j.atributs = await this.listAtributByJenis(j.id);
    }

    return list;
  }

  static async getJenisById(id: number): Promise<Jenis | null> {
    const rows = await executeQuery<Jenis>('SELECT * FROM jenis WHERE id = ?', [id]);
    if (!rows || rows.length === 0) return null;
    const j = rows[0];
    j.atributs = await this.listAtributByJenis(id);
    return j;
  }

  static async createJenis(input: {
    nama: string;
    sumber_id_bawaan?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    prefix_id_bawaan?: string;
    atributs?: Array<{
      kode: string;
      nama: string;
      tipe_isian: 'angka' | 'pilihan' | 'teks';
      satuan?: string;
      wajib?: boolean;
      urutan?: number;
      masuk_nama?: boolean;
      opsi?: string[];
    }>;
  }, userId: string): Promise<Jenis> {
    const cleanNama = input.nama.trim();
    const sumberId = input.sumber_id_bawaan || 'manual';
    const prefixId = input.prefix_id_bawaan ? input.prefix_id_bawaan.trim() : null;

    return await runTransaction(async (conn) => {
      const res = (await conn.query(
        `INSERT INTO jenis (nama, sumber_id_bawaan, prefix_id_bawaan, aktif)
         VALUES (?, ?, ?, 1)`,
        [cleanNama, sumberId, prefixId]
      )) as InsertResultRow;

      const jenisId = Number(res.insertId || res.id);

      if (input.atributs && input.atributs.length > 0) {
        for (let i = 0; i < input.atributs.length; i++) {
          const a = input.atributs[i];
          const aRes = (await conn.query(
            `INSERT INTO atribut (jenis_id, kode, nama, tipe_isian, satuan, wajib, urutan, masuk_nama)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              jenisId,
              a.kode.trim().toLowerCase(),
              a.nama.trim(),
              a.tipe_isian,
              a.satuan ? a.satuan.trim() : null,
              a.wajib !== false ? 1 : 0,
              typeof a.urutan === 'number' ? a.urutan : i,
              a.masuk_nama !== false ? 1 : 0
            ]
          )) as InsertResultRow;

          const atributId = Number(aRes.insertId || aRes.id);
          if (a.tipe_isian === 'pilihan' && a.opsi && a.opsi.length > 0) {
            for (let j = 0; j < a.opsi.length; j++) {
              await conn.query(
                `INSERT INTO atribut_opsi (atribut_id, nilai, urutan) VALUES (?, ?, ?)`,
                [atributId, a.opsi[j].trim(), j]
              );
            }
          }
        }
      }

      await ActivityLogService.recordActivity({
        aksi: 'tambah_jenis',
        pelaku_id: userId,
        catatan: `Menambahkan Jenis baru: ${cleanNama}`
      });

      const created = await this.getJenisById(jenisId);
      return created!;
    });
  }

  static async updateJenis(id: number, input: {
    nama: string;
    sumber_id_bawaan?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    prefix_id_bawaan?: string;
  }, userId: string): Promise<Jenis> {
    const existing = await this.getJenisById(id);
    if (!existing) {
      throw new Error(`Kategori #${id} tidak ditemukan.`);
    }

    const cleanNama = input.nama.trim();
    if (!cleanNama) {
      throw new Error('Nama kategori wajib diisi.');
    }

    const dup = await executeQuery<{ id: number }>(
      'SELECT id FROM jenis WHERE LOWER(nama) = LOWER(?) AND id != ? AND aktif = 1',
      [cleanNama, id]
    );
    if (dup && dup.length > 0) {
      throw new Error(`Kategori dengan nama "${cleanNama}" sudah terdaftar.`);
    }

    const prefix = input.prefix_id_bawaan ? input.prefix_id_bawaan.trim() : null;
    await executeQuery(
      `UPDATE jenis SET nama = ?, sumber_id_bawaan = ?, prefix_id_bawaan = ? WHERE id = ?`,
      [cleanNama, input.sumber_id_bawaan || 'manual', prefix || null, id]
    );

    await ActivityLogService.recordActivity({
      aksi: 'ubah_jenis',
      pelaku_id: userId,
      catatan: `Mengubah data Kategori #${id} (${cleanNama})`
    });

    const updated = await this.getJenisById(id);
    return updated!;
  }

  static async canDeleteJenis(id: number): Promise<{ canDelete: boolean; message?: string; existing?: Jenis }> {
    const existing = await this.getJenisById(id);
    if (!existing || !existing.aktif) {
      return { canDelete: false, message: 'Kategori tidak ditemukan.' };
    }

    const prods = await executeQuery<{ id: number }>('SELECT id FROM produk WHERE jenis_id = ? AND aktif = 1', [id]);
    if (prods && prods.length > 0) {
      return {
        canDelete: false,
        existing,
        message: `Tidak dapat menghapus Kategori "${existing.nama}" karena masih memiliki ${prods.length} produk aktif di dalamnya.`
      };
    }

    return { canDelete: true, existing };
  }

  static async deleteJenis(id: number, userId: string): Promise<{ success: boolean; message: string }> {
    const check = await this.canDeleteJenis(id);
    if (!check.canDelete || !check.existing) {
      return { success: false, message: check.message || 'Kategori tidak dapat dihapus.' };
    }
    const existing = check.existing;

    await TrashService.moveToTrash({
      jenis_objek: 'jenis',
      objek_id: String(id),
      snapshot: existing,
      dihapus_oleh: userId,
      catatan: `Hapus Kategori "${existing.nama}"`
    });

    await executeQuery('UPDATE jenis SET aktif = 0 WHERE id = ?', [id]);
    return { success: true, message: `Kategori "${existing.nama}" berhasil dihapus (disimpan di Kotak Sampah 14 hari).` };
  }

  static async canDeleteJenisBulk(ids: number[]): Promise<{ canDelete: boolean; message?: string; items: Jenis[] }> {
    const uniqueIds = Array.from(new Set(ids.filter(id => Number.isFinite(id) && id > 0)));
    if (uniqueIds.length === 0) {
      return { canDelete: false, message: 'Pilih minimal 1 kategori untuk dihapus.', items: [] };
    }
    const items: Jenis[] = [];
    for (const id of uniqueIds) {
      const check = await this.canDeleteJenis(id);
      if (!check.canDelete || !check.existing) {
        return { canDelete: false, message: check.message || `Kategori #${id} tidak dapat dihapus.`, items: [] };
      }
      items.push(check.existing);
    }
    return { canDelete: true, items };
  }

  static async deleteJenisBulk(ids: number[], userId: string): Promise<{ success: boolean; deletedCount: number; message: string }> {
    const check = await this.canDeleteJenisBulk(ids);
    if (!check.canDelete) {
      return { success: false, deletedCount: 0, message: check.message || 'Kategori terpilih tidak dapat dihapus.' };
    }
    for (const existing of check.items) {
      await TrashService.moveToTrash({
        jenis_objek: 'jenis',
        objek_id: String(existing.id),
        snapshot: existing,
        dihapus_oleh: userId,
        catatan: `Hapus Massal Kategori "${existing.nama}"`
      });
      await executeQuery('UPDATE jenis SET aktif = 0 WHERE id = ?', [existing.id]);
    }
    return {
      success: true,
      deletedCount: check.items.length,
      message: `${check.items.length} kategori berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  static async canDeleteJenisWithOptions(
    id: number,
    options?: { mode?: 'block' | 'move_products' | 'cascade'; target_jenis_id?: number }
  ): Promise<{
    canDelete: boolean;
    message?: string;
    existing?: Jenis;
    activeProductCount?: number;
    blockingProducts?: string[];
  }> {
    const mode = options?.mode || 'block';
    if (mode === 'block') {
      const base = await this.canDeleteJenis(id);
      return { ...base, activeProductCount: base.canDelete ? 0 : undefined };
    }

    const existing = await this.getJenisById(id);
    if (!existing || !existing.aktif) {
      return { canDelete: false, message: 'Kategori tidak ditemukan.' };
    }

    const prods = await executeQuery<{ id: number; nama: string }>(
      'SELECT id, nama FROM produk WHERE jenis_id = ? AND aktif = 1',
      [id]
    );

    if (mode === 'move_products') {
      const targetId = Number(options?.target_jenis_id || 0);
      if (!Number.isFinite(targetId) || targetId <= 0 || targetId === id) {
        return {
          canDelete: false,
          existing,
          activeProductCount: prods.length,
          message: 'Pilih kategori tujuan yang valid untuk menampung produk sebelum menghapus kategori ini.'
        };
      }
      const targetJenis = await this.getJenisById(targetId);
      if (!targetJenis || !targetJenis.aktif) {
        return { canDelete: false, existing, message: 'Kategori tujuan tidak ditemukan atau tidak aktif.' };
      }

      const collisions: string[] = [];
      for (const p of prods) {
        const dup = await executeQuery<{ id: number }>(
          'SELECT id FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND aktif = 1',
          [targetId, p.nama]
        );
        if (dup && dup.length > 0) {
          collisions.push(p.nama);
        }
      }
      if (collisions.length > 0) {
        return {
          canDelete: false,
          existing,
          activeProductCount: prods.length,
          blockingProducts: collisions,
          message: `Kategori tujuan "${targetJenis.nama}" sudah memiliki produk dengan nama sama: ${collisions.join(', ')}.`
        };
      }

      return { canDelete: true, existing, activeProductCount: prods.length };
    }

    // mode === 'cascade'
    const blockers: string[] = [];
    for (const p of prods) {
      const prodCheck = await this.canDeleteProduk(p.id);
      if (!prodCheck.canDelete) {
        blockers.push(prodCheck.message || `Produk "${p.nama}" masih memiliki stok atau request aktif.`);
      }
    }
    if (blockers.length > 0) {
      return {
        canDelete: false,
        existing,
        activeProductCount: prods.length,
        blockingProducts: blockers,
        message: `Tidak dapat ikut menghapus semua isi kategori "${existing.nama}": ${blockers.slice(0, 3).join(' ')}${blockers.length > 3 ? ` (+${blockers.length - 3} produk lainnya)` : ''}`
      };
    }

    return { canDelete: true, existing, activeProductCount: prods.length };
  }

  static async deleteJenisWithOptions(
    id: number,
    userId: string,
    options?: { mode?: 'block' | 'move_products' | 'cascade'; target_jenis_id?: number }
  ): Promise<{ success: boolean; message: string; movedCount?: number; deletedProductsCount?: number }> {
    const mode = options?.mode || 'block';
    if (mode === 'block') {
      return await this.deleteJenis(id, userId);
    }

    const check = await this.canDeleteJenisWithOptions(id, options);
    if (!check.canDelete || !check.existing) {
      return { success: false, message: check.message || 'Kategori tidak dapat dihapus.' };
    }
    const existing = check.existing;

    if (mode === 'move_products') {
      const targetId = Number(options!.target_jenis_id);
      const prods = await executeQuery<{ id: number; nama: string }>(
        'SELECT id, nama FROM produk WHERE jenis_id = ? AND aktif = 1',
        [id]
      );
      const movedIds = prods.map(p => p.id);
      if (movedIds.length > 0) {
        await this.moveProdukToCategory(movedIds, targetId, userId);
      }

      await TrashService.moveToTrash({
        jenis_objek: 'jenis',
        objek_id: String(id),
        snapshot: existing,
        dihapus_oleh: userId,
        catatan: `Hapus Kategori "${existing.nama}" (${movedIds.length} produk dipindahkan ke Kategori #${targetId})`
      });
      await executeQuery('UPDATE jenis SET aktif = 0 WHERE id = ?', [id]);

      return {
        success: true,
        movedCount: movedIds.length,
        message: `Kategori "${existing.nama}" berhasil dihapus dan ${movedIds.length} produk dipindahkan ke kategori tujuan.`
      };
    }

    // mode === 'cascade'
    const prods = await executeQuery<{ id: number; nama: string }>(
      'SELECT id, nama FROM produk WHERE jenis_id = ? AND aktif = 1',
      [id]
    );

    for (const p of prods) {
      await this.deleteProduk(p.id, userId);
    }

    await TrashService.moveToTrash({
      jenis_objek: 'jenis',
      objek_id: String(id),
      snapshot: existing,
      dihapus_oleh: userId,
      catatan: `Hapus Cascade Kategori "${existing.nama}" beserta ${prods.length} produk tanpa stok`
    });
    await executeQuery('UPDATE jenis SET aktif = 0 WHERE id = ?', [id]);

    return {
      success: true,
      deletedProductsCount: prods.length,
      message: `Kategori "${existing.nama}" beserta ${prods.length} produk kosong di dalamnya berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  // ============================================================================
  // 2. ATRIBUT & OPSI
  // ============================================================================

  static async getAtributById(id: number): Promise<Atribut | null> {
    const rows = await executeQuery<Atribut>('SELECT * FROM atribut WHERE id = ?', [id]);
    if (!rows || rows.length === 0) return null;
    const a = rows[0];
    if (a.tipe_isian === 'pilihan') {
      a.opsi = await executeQuery<AtributOpsi>(
        'SELECT * FROM atribut_opsi WHERE atribut_id = ? ORDER BY urutan ASC, id ASC',
        [a.id]
      );
    } else {
      a.opsi = [];
    }
    return a;
  }

  static async listAtributByJenis(jenisId: number): Promise<Atribut[]> {
    const atributs = await executeQuery<Atribut>(
      `SELECT * FROM atribut WHERE jenis_id = ? ORDER BY urutan ASC, id ASC`,
      [jenisId]
    );

    for (const a of atributs) {
      if (a.tipe_isian === 'pilihan') {
        a.opsi = await executeQuery<AtributOpsi>(
          `SELECT * FROM atribut_opsi WHERE atribut_id = ? ORDER BY urutan ASC, id ASC`,
          [a.id]
        );
      } else {
        a.opsi = [];
      }
    }

    return atributs;
  }

  static async createAtribut(input: {
    jenis_id: number;
    kode: string;
    nama: string;
    tipe_isian: 'angka' | 'pilihan' | 'teks';
    satuan?: string;
    wajib?: boolean;
    urutan?: number;
    masuk_nama?: boolean;
    opsi?: string[];
  }): Promise<Atribut> {
    const kode = input.kode.trim().toLowerCase();
    const nama = input.nama.trim();

    return await runTransaction(async (conn) => {
      const res = (await conn.query(
        `INSERT INTO atribut (jenis_id, kode, nama, tipe_isian, satuan, wajib, urutan, masuk_nama)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.jenis_id,
          kode,
          nama,
          input.tipe_isian,
          input.satuan ? input.satuan.trim() : null,
          input.wajib !== false ? 1 : 0,
          typeof input.urutan === 'number' ? input.urutan : 0,
          input.masuk_nama !== false ? 1 : 0
        ]
      )) as InsertResultRow;

      const atributId = Number(res.insertId || res.id);
      const opsiList: AtributOpsi[] = [];

      if (input.tipe_isian === 'pilihan' && input.opsi && input.opsi.length > 0) {
        for (let i = 0; i < input.opsi.length; i++) {
          const val = input.opsi[i].trim();
          if (val) {
            const oRes = (await conn.query(
              `INSERT INTO atribut_opsi (atribut_id, nilai, urutan) VALUES (?, ?, ?)`,
              [atributId, val, i]
            )) as InsertResultRow;
            opsiList.push({ id: Number(oRes.insertId || oRes.id), atribut_id: atributId, nilai: val, urutan: i });
          }
        }
      }

      return {
        id: atributId,
        jenis_id: input.jenis_id,
        kode,
        nama,
        tipe_isian: input.tipe_isian,
        satuan: input.satuan || null,
        wajib: input.wajib !== false,
        urutan: input.urutan || 0,
        masuk_nama: input.masuk_nama !== false,
        opsi: opsiList
      };
    });
  }

  static async updateAtribut(
    id: number,
    input: {
      kode: string;
      nama: string;
      tipe_isian?: 'angka' | 'pilihan' | 'teks';
      satuan?: string;
      wajib?: boolean;
      urutan?: number;
      masuk_nama?: boolean;
      opsi?: Array<{ id?: number; nilai: string }> | string[];
    },
    userId: string
  ): Promise<Atribut> {
    const existing = await this.getAtributById(id);
    if (!existing) {
      throw new Error(`Atribut #${id} tidak ditemukan.`);
    }

    const cleanKode = input.kode.trim().toLowerCase().replace(/\s+/g, '_');
    const cleanNama = input.nama.trim();
    if (!cleanKode || !cleanNama) {
      throw new Error('Kode dan nama atribut wajib diisi.');
    }

    const dupRows = await executeQuery<{ id: number }>(
      'SELECT id FROM atribut WHERE jenis_id = ? AND LOWER(kode) = LOWER(?) AND id != ?',
      [existing.jenis_id, cleanKode, id]
    );
    if (dupRows && dupRows.length > 0) {
      throw new Error(`Kode atribut "${cleanKode}" sudah digunakan pada kategori yang sama.`);
    }

    const usedRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(*) as total
       FROM tipe_nilai tn
       JOIN tipe t ON tn.tipe_id = t.id
       WHERE tn.atribut_id = ? AND t.aktif = 1`,
      [id]
    );
    const activeUsageCount = Number(usedRows[0]?.total || 0);
    const targetTipeIsian = input.tipe_isian || existing.tipe_isian;

    if (targetTipeIsian !== existing.tipe_isian && activeUsageCount > 0) {
      throw new Error(
        `Tipe isian atribut "${existing.nama}" tidak dapat diubah karena sudah dipakai oleh ${activeUsageCount} varian tipe aktif.`
      );
    }

    const normalizedOpsi: Array<{ id?: number; nilai: string }> = Array.isArray(input.opsi)
      ? input.opsi
          .map((item) => (typeof item === 'string' ? { nilai: item.trim() } : { id: item.id, nilai: String(item.nilai || '').trim() }))
          .filter((item) => item.nilai.length > 0)
      : [];

    if (targetTipeIsian === 'pilihan' && input.opsi !== undefined) {
      const existingOpsi = existing.opsi || [];
      const keptIds = new Set(normalizedOpsi.map((o) => o.id).filter((v): v is number => typeof v === 'number'));
      for (const oldOpt of existingOpsi) {
        if (!keptIds.has(oldOpt.id)) {
          const optUsage = await executeQuery<TotalCountRow>(
            `SELECT COUNT(*) as total
             FROM tipe_nilai tn
             JOIN tipe t ON tn.tipe_id = t.id
             WHERE tn.opsi_id = ? AND t.aktif = 1`,
            [oldOpt.id]
          );
          if (Number(optUsage[0]?.total || 0) > 0) {
            throw new Error(
              `Opsi "${oldOpt.nilai}" tidak dapat dihapus karena masih dipakai oleh varian tipe aktif.`
            );
          }
        }
      }
    }

    await runTransaction(async (conn) => {
      await conn.query(
        `UPDATE atribut
         SET kode = ?, nama = ?, tipe_isian = ?, satuan = ?, wajib = ?, urutan = ?, masuk_nama = ?
         WHERE id = ?`,
        [
          cleanKode,
          cleanNama,
          targetTipeIsian,
          targetTipeIsian === 'angka' ? (input.satuan ? input.satuan.trim() : null) : null,
          input.wajib !== false ? 1 : 0,
          typeof input.urutan === 'number' ? input.urutan : existing.urutan || 0,
          input.masuk_nama !== false ? 1 : 0,
          id
        ]
      );

      if (targetTipeIsian === 'pilihan' && input.opsi !== undefined) {
        const existingOpsi = existing.opsi || [];
        const keptIds = new Set(normalizedOpsi.map((o) => o.id).filter((v): v is number => typeof v === 'number'));

        for (const oldOpt of existingOpsi) {
          if (!keptIds.has(oldOpt.id)) {
            await conn.query('DELETE FROM atribut_opsi WHERE id = ?', [oldOpt.id]);
          }
        }

        for (let i = 0; i < normalizedOpsi.length; i++) {
          const entry = normalizedOpsi[i];
          if (entry.id) {
            await conn.query(
              'UPDATE atribut_opsi SET nilai = ?, urutan = ? WHERE id = ? AND atribut_id = ?',
              [entry.nilai, i, entry.id, id]
            );
          } else {
            const existingByVal = await conn.query<AtributOpsi[]>(
              'SELECT * FROM atribut_opsi WHERE atribut_id = ? AND LOWER(nilai) = LOWER(?)',
              [id, entry.nilai]
            );
            if (!existingByVal || existingByVal.length === 0) {
              await conn.query(
                'INSERT INTO atribut_opsi (atribut_id, nilai, urutan) VALUES (?, ?, ?)',
                [id, entry.nilai, i]
              );
            }
          }
        }
      } else if (targetTipeIsian !== 'pilihan') {
        await conn.query('DELETE FROM atribut_opsi WHERE atribut_id = ?', [id]);
      }

      await ActivityLogService.recordActivity({
        aksi: 'ubah_atribut',
        pelaku_id: userId,
        catatan: `Memperbarui atribut "${cleanNama}" (${cleanKode}) pada Kategori #${existing.jenis_id}`
      }, conn);
    });

    const updated = await this.getAtributById(id);
    return updated!;
  }

  static async canDeleteAtribut(id: number): Promise<{ canDelete: boolean; message?: string; existing?: Atribut }> {
    const existing = await this.getAtributById(id);
    if (!existing) {
      return { canDelete: false, message: 'Atribut tidak ditemukan.' };
    }

    const usedRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(*) as total
       FROM tipe_nilai tn
       JOIN tipe t ON tn.tipe_id = t.id
       WHERE tn.atribut_id = ? AND t.aktif = 1`,
      [id]
    );
    const activeUsageCount = Number(usedRows[0]?.total || 0);
    if (activeUsageCount > 0) {
      return {
        canDelete: false,
        existing,
        message: `Tidak dapat menghapus Atribut "${existing.nama}" karena sudah dipakai oleh ${activeUsageCount} varian tipe aktif.`
      };
    }

    return { canDelete: true, existing };
  }

  static async deleteAtribut(id: number, userId: string): Promise<{ success: boolean; message: string }> {
    const check = await this.canDeleteAtribut(id);
    if (!check.canDelete || !check.existing) {
      return { success: false, message: check.message || 'Atribut tidak dapat dihapus.' };
    }
    const existing = check.existing;

    await runTransaction(async (conn) => {
      await conn.query('DELETE FROM tipe_nilai WHERE atribut_id = ?', [id]);
      await conn.query('DELETE FROM atribut_opsi WHERE atribut_id = ?', [id]);
      await conn.query('DELETE FROM atribut WHERE id = ?', [id]);

      await ActivityLogService.recordActivity({
        aksi: 'hapus_atribut',
        pelaku_id: userId,
        catatan: `Menghapus atribut "${existing.nama}" (${existing.kode}) dari Kategori #${existing.jenis_id}`
      }, conn);
    });

    return { success: true, message: `Atribut "${existing.nama}" berhasil dihapus.` };
  }

  static async canDeleteAtributBulk(ids: number[]): Promise<{ canDelete: boolean; message?: string; items: Atribut[] }> {
    const uniqueIds = Array.from(new Set(ids.filter(id => Number.isFinite(id) && id > 0)));
    if (uniqueIds.length === 0) {
      return { canDelete: false, message: 'Pilih minimal 1 atribut untuk dihapus.', items: [] };
    }
    const items: Atribut[] = [];
    for (const id of uniqueIds) {
      const check = await this.canDeleteAtribut(id);
      if (!check.canDelete || !check.existing) {
        return { canDelete: false, message: check.message || `Atribut #${id} tidak dapat dihapus.`, items: [] };
      }
      items.push(check.existing);
    }
    return { canDelete: true, items };
  }

  static async deleteAtributBulk(ids: number[], userId: string): Promise<{ success: boolean; deletedCount: number; message: string }> {
    const check = await this.canDeleteAtributBulk(ids);
    if (!check.canDelete) {
      return { success: false, deletedCount: 0, message: check.message || 'Atribut terpilih tidak dapat dihapus.' };
    }
    await runTransaction(async (conn) => {
      for (const existing of check.items) {
        await conn.query('DELETE FROM tipe_nilai WHERE atribut_id = ?', [existing.id]);
        await conn.query('DELETE FROM atribut_opsi WHERE atribut_id = ?', [existing.id]);
        await conn.query('DELETE FROM atribut WHERE id = ?', [existing.id]);
      }
      await ActivityLogService.recordActivity({
        aksi: 'hapus_atribut',
        pelaku_id: userId,
        catatan: `Menghapus massal ${check.items.length} atribut (${check.items.map(i => i.nama).join(', ')})`
      }, conn);
    });
    return {
      success: true,
      deletedCount: check.items.length,
      message: `${check.items.length} atribut berhasil dihapus.`
    };
  }

  static async addAtributOpsi(atributId: number, nilai: string): Promise<AtributOpsi> {
    const cleanNilai = nilai.trim();
    const existing = await executeQuery<AtributOpsi>(
      'SELECT * FROM atribut_opsi WHERE atribut_id = ? AND LOWER(nilai) = LOWER(?)',
      [atributId, cleanNilai]
    );

    if (existing && existing.length > 0) {
      return existing[0];
    }

    const res = (await executeQuery<InsertResultRow>(
      `INSERT INTO atribut_opsi (atribut_id, nilai, urutan) VALUES (?, ?, 0)`,
      [atributId, cleanNilai]
    )) as unknown as InsertResultRow;

    return {
      id: Number(res.insertId || res.id),
      atribut_id: atributId,
      nilai: cleanNilai,
      urutan: 0
    };
  }

  // ============================================================================
  // 3. PRODUK
  // ============================================================================

  static async listProduk(filters?: { jenis_id?: number; kategori?: string; kategori_barang?: string; search?: string }): Promise<Produk[]> {
    const showDemo = await isDemoModeEnabled();
    let sql = `
      SELECT p.*, j.nama as jenis_nama, COUNT(DISTINCT t.id) as total_tipe
      FROM produk p
      JOIN jenis j ON p.jenis_id = j.id
      LEFT JOIN tipe t ON p.id = t.produk_id AND t.aktif = 1${demoModeSqlPredicate('t', showDemo)}
      WHERE p.aktif = 1${demoModeSqlPredicate('p', showDemo)}
    `;
    const params: unknown[] = [];

    if (filters?.jenis_id) {
      sql += ' AND p.jenis_id = ?';
      params.push(filters.jenis_id);
    }

    if (filters?.kategori) {
      sql += ' AND p.kategori = ?';
      params.push(filters.kategori);
    }

    if (filters?.kategori_barang) {
      sql += ' AND (p.kategori_barang = ? OR (? = "Barang Habis Pakai" AND p.kategori_barang IS NULL))';
      params.push(filters.kategori_barang, filters.kategori_barang);
    }

    if (filters?.search) {
      sql += ' AND (LOWER(p.nama) LIKE ? OR LOWER(j.nama) LIKE ?)';
      params.push(`%${filters.search.toLowerCase()}%`, `%${filters.search.toLowerCase()}%`);
    }

    sql += ' GROUP BY p.id ORDER BY p.nama ASC';

    const prods = await executeQuery<Produk>(sql, params);

    for (const p of prods) {
      const pId = Number(p.id);
      p.kategori_barang = p.kategori_barang || 'Barang Habis Pakai';
      p.tipe_stok = p.tipe_stok || 'unit';

      const tipes = await executeQuery<{ id: number; mode_stok?: string }>(
        `SELECT id, mode_stok FROM tipe WHERE produk_id = ? AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
        [pId]
      );
      let totalAvailable = 0;
      let totalRusak = 0;

      for (const t of tipes) {
        const summary = await this.computeTipeStockSummary(Number(t.id), t.mode_stok);
        totalAvailable += summary.stok_tersedia;
        totalRusak += summary.stok_rusak;
      }

      p.total_stok = Number(totalAvailable.toFixed(2));
      p.stok_rusak = totalRusak;
      p.total_tipe = Number(p.total_tipe || tipes.length);
    }

    return prods;
  }

  /**
   * Unified Single Read API: Daftar Produk beserta varian lengkap, stok aktual,
   * ambang batas bertingkat WhatsApp Alert, dan status stok teragregasi (Aman / Menipis / Habis).
   */
  static async listProdukWithFullDetails(filters?: {
    jenis_id?: number;
    kategori_id?: number;
    kategori?: string;
    kategori_barang?: string;
    search?: string;
    status?: string;
  }): Promise<Produk[]> {
    const jId = filters?.jenis_id || filters?.kategori_id;
    const prods = await this.listProduk({
      jenis_id: jId,
      kategori: filters?.kategori,
      kategori_barang: filters?.kategori_barang,
      search: filters?.search
    });

    const enrichedProducts: Produk[] = [];

    for (const p of prods) {
      const tipes = await this.listTipeByProduk(p.id);

      let allOutOfStock = true;
      let hasLowStockOrOutOfStock = false;

      for (const t of tipes) {
        const threshold = await WhatsappAlertService.resolveThreshold(p.id, t.id);
        t.threshold = threshold;

        const available = t.stok_tersedia ?? 0;
        if (available > 0) {
          allOutOfStock = false;
        }

        if (available <= 0) {
          t.status_stok = 'habis';
          hasLowStockOrOutOfStock = true;
        } else if (available <= threshold.lowStockThreshold) {
          t.status_stok = 'menipis';
          hasLowStockOrOutOfStock = true;
        } else {
          t.status_stok = 'aman';
        }
      }

      let productStatus: 'aman' | 'menipis' | 'habis' = 'aman';
      if (tipes.length === 0 || allOutOfStock) {
        productStatus = 'habis';
      } else if (hasLowStockOrOutOfStock) {
        productStatus = 'menipis';
      }

      p.tipes = tipes;
      p.status_stok = productStatus;
      p.kategori_id = p.jenis_id;
      p.kategori_nama = p.jenis_nama;

      if (filters?.status && filters.status !== 'ALL') {
        const targetStatus = filters.status.toLowerCase();
        if (productStatus !== targetStatus) {
          continue;
        }
      }

      enrichedProducts.push(p);
    }

    return enrichedProducts;
  }

  static async getProdukById(id: number): Promise<Produk | null> {
    const rows = await executeQuery<Produk>(
      `SELECT p.*, j.nama as jenis_nama
       FROM produk p
       JOIN jenis j ON p.jenis_id = j.id
       WHERE p.id = ?`,
      [id]
    );

    if (!rows || rows.length === 0) return null;
    const prod = rows[0];
    prod.kategori_barang = prod.kategori_barang || 'Barang Habis Pakai';
    prod.tipe_stok = prod.tipe_stok || 'unit';
    prod.tipes = await this.listTipeByProduk(id);
    return prod;
  }

  static async createProduk(input: {
    jenis_id: number;
    nama: string;
    kategori: 'fast_moving' | 'recycle';
    kategori_barang?: 'Alat' | 'Barang Habis Pakai';
    tipe_stok?: string;
    catatan?: string;
    stok_awal?: number;
  }, userId: string): Promise<Produk> {
    const cleanNama = input.nama.trim();
    const kategoriBarang = input.kategori_barang || 'Barang Habis Pakai';
    const tipeStok = (input.tipe_stok || 'unit').trim().toLowerCase();
    const stokAwal = Math.max(0, parseInt(String(input.stok_awal || 0), 10));

    const res = (await executeQuery<InsertResultRow>(
      `INSERT INTO produk (jenis_id, nama, kategori, kategori_barang, tipe_stok, catatan, aktif, dibuat_oleh)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      [input.jenis_id, cleanNama, input.kategori, kategoriBarang, tipeStok, input.catatan || null, userId]
    )) as unknown as InsertResultRow;

    const prodId = Number(res.insertId || res.id);

    await ActivityLogService.recordActivity({
      aksi: 'tambah_produk',
      pelaku_id: userId,
      catatan: `Menambahkan Produk baru: "${cleanNama}" (${kategoriBarang}, Tipe Stok: ${tipeStok}${stokAwal > 0 ? `, Stok Awal: ${stokAwal} ${tipeStok}` : ''})`
    });

    if (stokAwal > 0) {
      const tRes = (await executeQuery<InsertResultRow>(
        `INSERT INTO tipe (produk_id, nama_tipe, mode_stok, sumber_id, id_dikunci, aktif)
         VALUES (?, 'Standar', 'jumlah', 'tanpa_id', 0, 1)`,
        [prodId]
      )) as unknown as InsertResultRow;
      const tipeId = Number(tRes.insertId || tRes.id);

      const boxes = await executeQuery<{ id: string; kode?: string }>('SELECT id, kode FROM box WHERE kode = "BOX-A-01"');
      const boxId = boxes && boxes.length > 0 ? boxes[0].id : 'box-1';
      const boxKode = boxes && boxes.length > 0 && boxes[0].kode ? boxes[0].kode : 'BOX-A-01';

      await executeQuery(
        `INSERT INTO stok_jumlah (tipe_id, box_id, jumlah) VALUES (?, ?, ?)`,
        [tipeId, boxId, stokAwal]
      );

      await ActivityLogService.recordActivity({
        aksi: 'saldo_awal',
        pelaku_id: userId,
        tipe_mutasi: 'MASUK',
        reference_type: 'SALDO_AWAL',
        reference_number: `SALDO-AWAL-PRD-${prodId}`,
        recipient_destination: boxKode,
        box_tujuan: boxKode,
        qty_total: stokAwal,
        catatan: `Saldo awal saat pendaftaran produk baru "${cleanNama}" (${stokAwal} ${tipeStok})`,
        details: [
          {
            tipe_id: tipeId,
            item_id: null,
            kode_id: null,
            nama_snapshot: `${cleanNama} - Standar`,
            jumlah: stokAwal,
            status_sebelum: null,
            status_sesudah: 'aktif'
          }
        ]
      });
    }

    const created = await this.getProdukById(prodId);
    return created!;
  }

  static async updateProduk(id: number, input: {
    nama: string;
    kategori: 'fast_moving' | 'recycle';
    kategori_barang?: 'Alat' | 'Barang Habis Pakai';
    tipe_stok?: string;
    catatan?: string;
  }, userId: string): Promise<Produk> {
    const cleanNama = input.nama.trim();
    const kategoriBarang = input.kategori_barang || 'Barang Habis Pakai';
    const tipeStok = (input.tipe_stok || 'unit').trim().toLowerCase();

    await executeQuery(
      `UPDATE produk SET nama = ?, kategori = ?, kategori_barang = ?, tipe_stok = ?, catatan = ? WHERE id = ?`,
      [cleanNama, input.kategori, kategoriBarang, tipeStok, input.catatan || null, id]
    );

    await ActivityLogService.recordActivity({
      aksi: 'ubah_produk',
      pelaku_id: userId,
      catatan: `Memperbarui Produk #${id} ("${cleanNama}", ${kategoriBarang}, Tipe Stok: ${tipeStok})`
    });

    const updated = await this.getProdukById(id);
    return updated!;
  }

  static async getTipeStokSuggestions(): Promise<string[]> {
    const rows = await executeQuery<{ tipe_stok: string }>(
      'SELECT DISTINCT tipe_stok FROM produk WHERE tipe_stok IS NOT NULL AND tipe_stok != ""'
    );
    const existing = rows.map(r => String(r.tipe_stok).toLowerCase().trim());
    const defaults = ['unit', 'roll', 'pcs', 'meter', 'box', 'pack', 'set'];
    return Array.from(new Set([...defaults, ...existing]));
  }

  static async canDeleteProduk(id: number): Promise<{ canDelete: boolean; message?: string; existing?: Produk }> {
    const existing = await this.getProdukById(id);
    if (!existing || !existing.aktif) {
      return { canDelete: false, message: 'Produk tidak ditemukan.' };
    }

    const itemRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(*) as total
       FROM item i
       JOIN tipe t ON i.tipe_id = t.id
       WHERE t.produk_id = ? AND i.status IN ('aktif', 'dipesan') AND (i.roll_status IS NULL OR i.roll_status != 'HABIS')`,
      [id]
    );
    const activeItems = Number(itemRows[0]?.total || 0);

    const sjRows = await executeQuery<{ total: number | string; reserved: number | string }>(
      `SELECT COALESCE(SUM(sj.jumlah), 0) as total,
              COALESCE(SUM(COALESCE(sj.reserved_qty, 0)), 0) as reserved
       FROM stok_jumlah sj
       JOIN tipe t ON sj.tipe_id = t.id
       WHERE t.produk_id = ?`,
      [id]
    );
    const activeSj = Number(sjRows[0]?.total || 0);
    const reservedSj = Number(sjRows[0]?.reserved || 0);

    if (activeItems > 0 || activeSj > 0 || reservedSj > 0) {
      return {
        canDelete: false,
        existing,
        message: `Tidak dapat menghapus Produk "${existing.nama}" karena masih memiliki stok aktif atau dipesan (${activeItems} item ber-ID, ${activeSj} stok jumlah).`
      };
    }

    const reqRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(*) as total
       FROM request r
       JOIN tipe t ON r.tipe_id = t.id
       WHERE t.produk_id = ? AND r.status IN ('diajukan', 'menunggu', 'disetujui', 'diambil')`,
      [id]
    );
    const openReqs = Number(reqRows[0]?.total || 0);
    if (openReqs > 0) {
      return {
        canDelete: false,
        existing,
        message: `Tidak dapat menghapus Produk "${existing.nama}" karena masih ada ${openReqs} request aktif/diambil.`
      };
    }

    return { canDelete: true, existing };
  }

  static async deleteProduk(id: number, userId: string): Promise<{ success: boolean; message: string }> {
    const check = await this.canDeleteProduk(id);
    if (!check.canDelete || !check.existing) {
      return { success: false, message: check.message || 'Produk tidak dapat dihapus.' };
    }
    const existing = check.existing;

    await TrashService.moveToTrash({
      jenis_objek: 'produk',
      objek_id: String(id),
      snapshot: existing,
      dihapus_oleh: userId,
      catatan: `Hapus Produk "${existing.nama}"`
    });

    await executeQuery('UPDATE tipe SET aktif = 0 WHERE produk_id = ?', [id]);
    await executeQuery('UPDATE produk SET aktif = 0 WHERE id = ?', [id]);
    return { success: true, message: `Produk "${existing.nama}" berhasil dihapus (disimpan di Kotak Sampah 14 hari).` };
  }

  static async canDeleteProdukBulk(ids: number[]): Promise<{ canDelete: boolean; message?: string; items: Produk[] }> {
    const uniqueIds = Array.from(new Set(ids.filter(id => Number.isFinite(id) && id > 0)));
    if (uniqueIds.length === 0) {
      return { canDelete: false, message: 'Pilih minimal 1 produk untuk dihapus.', items: [] };
    }
    const items: Produk[] = [];
    for (const id of uniqueIds) {
      const check = await this.canDeleteProduk(id);
      if (!check.canDelete || !check.existing) {
        return { canDelete: false, message: check.message || `Produk #${id} tidak dapat dihapus.`, items: [] };
      }
      items.push(check.existing);
    }
    return { canDelete: true, items };
  }

  static async deleteProdukBulk(ids: number[], userId: string): Promise<{ success: boolean; deletedCount: number; message: string }> {
    const check = await this.canDeleteProdukBulk(ids);
    if (!check.canDelete) {
      return { success: false, deletedCount: 0, message: check.message || 'Produk terpilih tidak dapat dihapus.' };
    }
    for (const existing of check.items) {
      await TrashService.moveToTrash({
        jenis_objek: 'produk',
        objek_id: String(existing.id),
        snapshot: existing,
        dihapus_oleh: userId,
        catatan: `Hapus Massal Produk "${existing.nama}"`
      });
      await executeQuery('UPDATE tipe SET aktif = 0 WHERE produk_id = ?', [existing.id]);
      await executeQuery('UPDATE produk SET aktif = 0 WHERE id = ?', [existing.id]);
    }
    return {
      success: true,
      deletedCount: check.items.length,
      message: `${check.items.length} produk berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  /**
   * Memindahkan satu atau banyak Produk ke Kategori (Jenis) lain
   */
  static async moveProdukToCategory(
    produkIds: number[],
    targetJenisId: number,
    userId: string
  ): Promise<{ success: boolean; movedCount: number; message: string }> {
    const uniqueIds = Array.from(new Set(produkIds.map(id => Number(id)).filter(id => Number.isFinite(id) && id > 0)));
    if (uniqueIds.length === 0) {
      throw new Error('Pilih minimal 1 produk untuk dipindahkan.');
    }

    const targetJenis = await this.getJenisById(targetJenisId);
    if (!targetJenis || !targetJenis.aktif) {
      throw new Error(`Kategori tujuan #${targetJenisId} tidak ditemukan atau tidak aktif.`);
    }

    const productsToMove: Produk[] = [];
    for (const pid of uniqueIds) {
      const prod = await this.getProdukById(pid);
      if (!prod || !prod.aktif) {
        throw new Error(`Produk #${pid} tidak ditemukan atau sudah tidak aktif.`);
      }
      if (prod.jenis_id === targetJenisId) {
        continue;
      }

      const activeDup = await executeQuery<{ id: number }>(
        'SELECT id FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND id != ? AND aktif = 1',
        [targetJenisId, prod.nama, prod.id]
      );
      if (activeDup && activeDup.length > 0) {
        throw new Error(
          `Produk dengan nama "${prod.nama}" sudah ada di kategori "${targetJenis.nama}".`
        );
      }
      productsToMove.push(prod);
    }

    if (productsToMove.length === 0) {
      return {
        success: true,
        movedCount: 0,
        message: `Seluruh produk terpilih sudah berada di kategori "${targetJenis.nama}".`
      };
    }

    await runTransaction(async (conn) => {
      for (const prod of productsToMove) {
        const inactiveDup = (await conn.query(
          'SELECT id, nama FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND aktif = 0',
          [targetJenisId, prod.nama]
        )) as Array<{ id: number; nama: string }>;
        if (Array.isArray(inactiveDup) && inactiveDup.length > 0) {
          for (const arch of inactiveDup) {
            await conn.query('UPDATE produk SET nama = ? WHERE id = ?', [
              `${arch.nama} [arsip-${arch.id}-${Date.now().toString().slice(-4)}]`,
              arch.id
            ]);
          }
        }

        await conn.query('UPDATE produk SET jenis_id = ? WHERE id = ?', [targetJenisId, prod.id]);
      }

      await ActivityLogService.recordActivity(
        {
          aksi: 'pindah_produk_kategori',
          pelaku_id: userId,
          catatan: `Memindahkan ${productsToMove.length} produk (${productsToMove.map(p => p.nama).join(', ')}) ke kategori "${targetJenis.nama}"`
        },
        conn
      );
    });

    return {
      success: true,
      movedCount: productsToMove.length,
      message: `${productsToMove.length} produk berhasil dipindahkan ke kategori "${targetJenis.nama}".`
    };
  }

  // ============================================================================
  // 4. TIPE (Varian Produk & Otomatisasi Nama Tipe)
  // ============================================================================

  /**
   * Membentuk nama tipe otomatis dari nilai-nilai atribut yang masuk_nama = 1
   */
  static generateTipeName(atributs: Atribut[], values: NilaiAtributInput[]): string {
    const nameParts: string[] = [];
    const sortedAtributs = [...atributs].sort((a, b) => a.urutan - b.urutan);

    for (const a of sortedAtributs) {
      if (!a.masuk_nama) continue;

      const val = values.find(v => v.atribut_id === a.id);
      if (!val) continue;

      const opsiNilai = val.opsi_baru
        || (val.opsi_id && a.opsi ? a.opsi.find(o => o.id === val.opsi_id)?.nilai : undefined)
        || null;

      const formatted = this.formatAttributeValue(a.tipe_isian, {
        nilai_angka: val.nilai_angka,
        satuan: a.satuan,
        opsi_nilai: opsiNilai,
        nilai_teks: val.nilai_teks
      });
      if (formatted) {
        nameParts.push(formatted);
      }
    }

    return nameParts.length > 0 ? nameParts.join(' / ') : 'Standar';
  }

  private static async getBoxDistributionForTipe(tipeId: number): Promise<TipeBoxDistribution[]> {
    const showDemo = await isDemoModeEnabled();
    const itemBoxes = await executeQuery<TipeBoxDistribution>(
      `SELECT b.id as box_id, b.kode as box_kode, b.keterangan as box_keterangan,
              COUNT(i.id) as jumlah,
              COALESCE(SUM(CASE WHEN i.length_remaining IS NOT NULL THEN i.length_remaining ELSE 0 END), 0) as total_meter
       FROM item i
       JOIN box b ON i.box_id = b.id
       WHERE i.tipe_id = ? AND i.status = 'aktif'
         AND (i.roll_status IS NULL OR (i.roll_status IN ('UTUH', 'TERBUKA') AND COALESCE(i.length_remaining, 0) > 0 AND (i.kondisi IS NULL OR i.kondisi != 'Rusak')))${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('b', showDemo)}
       GROUP BY b.id, b.kode, b.keterangan`,
      [tipeId]
    );

    const sjBoxes = await executeQuery<TipeBoxDistribution>(
      `SELECT b.id as box_id, b.kode as box_kode, b.keterangan as box_keterangan, sj.jumlah
       FROM stok_jumlah sj
       JOIN box b ON sj.box_id = b.id
       WHERE sj.tipe_id = ? AND sj.jumlah > 0${demoModeSqlPredicate('sj', showDemo)}${demoModeSqlPredicate('b', showDemo)}`,
      [tipeId]
    );

    const boxMap: Record<string, TipeBoxDistribution> = {};
    for (const ib of itemBoxes) {
      const meterVal = Number((Math.round(Number(ib.total_meter || 0) * 100) / 100).toFixed(2));
      boxMap[ib.box_id] = {
        box_id: ib.box_id,
        box_kode: ib.box_kode,
        box_keterangan: ib.box_keterangan,
        jumlah: Number(ib.jumlah),
        ...(meterVal > 0 ? { total_meter: meterVal } : {})
      };
    }
    for (const sb of sjBoxes) {
      if (boxMap[sb.box_id]) {
        boxMap[sb.box_id].jumlah += Number(sb.jumlah);
      } else {
        boxMap[sb.box_id] = {
          box_id: sb.box_id,
          box_kode: sb.box_kode,
          box_keterangan: sb.box_keterangan,
          jumlah: Number(sb.jumlah)
        };
      }
    }
    return Object.values(boxMap);
  }

  static async listTipeByProduk(produkId: number, options: ListTipeOptions = {}): Promise<Tipe[]> {
    const showDemo = await isDemoModeEnabled();
    const {
      includeHistory = true,
      includeBoxDistribution = true,
      includeAttributes = true,
      includeStock = true
    } = options;

    const tipes = await executeQuery<Tipe>(
      `SELECT t.*, p.nama as produk_nama, j.nama as jenis_nama
       FROM tipe t
       JOIN produk p ON t.produk_id = p.id
       JOIN jenis j ON p.jenis_id = j.id
       WHERE t.produk_id = ? AND t.aktif = 1${demoModeSqlPredicate('t', showDemo)}
       ORDER BY t.nama_tipe ASC`,
      [produkId]
    );

    for (const t of tipes) {
      if (includeAttributes) {
        t.nilai_atribut = await this.getNilaiAtributTipe(t.id);
      }

      if (includeStock) {
        const stockSummary = await this.computeTipeStockSummary(t.id, t.mode_stok);
        t.stok_tersedia = stockSummary.stok_tersedia;
        t.stok_dipesan = stockSummary.stok_dipesan;
        t.stok_rusak = stockSummary.stok_rusak;
        t.stok_total = stockSummary.stok_total;
        t.stok_per_kondisi = stockSummary.stok_per_kondisi;
        if (t.mode_stok === 'roll_meter') {
          const { CableStockService } = await import('./cableStockService');
          t.cable_summary = await CableStockService.getCableSummaryByTipe(t.id);
        } else {
          t.cable_summary = null;
        }
      }

      if (includeBoxDistribution) {
        t.sebaran_box = await this.getBoxDistributionForTipe(t.id);
      }

      if (includeHistory) {
        t.riwayat_terakhir = await executeQuery<TipeHistoryEntry>(
          `SELECT tr.id_aktivitas, tr.aksi, COALESCE(tr.occurred_at, tr.waktu) as waktu, tr.catatan,
                  COALESCE(tr.actor_nama, u.name) as nama_pelaku, td.jumlah, td.kode_id, td.status_sebelum, td.status_sesudah
           FROM transaksi_detail td
           JOIN transaksi tr ON td.transaksi_id = tr.id
           LEFT JOIN users u ON COALESCE(tr.actor_id, tr.pelaku_id) = u.id
           WHERE td.tipe_id = ?${demoModeSqlPredicate('tr', showDemo)}
           ORDER BY COALESCE(tr.occurred_at, tr.waktu) DESC
           LIMIT 5`,
          [t.id]
        );
      }
    }

    return tipes;
  }

  static async getTipeById(id: number): Promise<Tipe | null> {
    const rows = await executeQuery<Tipe>(
      `SELECT t.*, p.nama as produk_nama, j.nama as jenis_nama
       FROM tipe t
       JOIN produk p ON t.produk_id = p.id
       JOIN jenis j ON p.jenis_id = j.id
       WHERE t.id = ?`,
      [id]
    );

    if (!rows || rows.length === 0) return null;
    const t = rows[0];
    t.nilai_atribut = await this.getNilaiAtributTipe(id);

    const stockSummary = await this.computeTipeStockSummary(t.id, t.mode_stok);
    t.stok_tersedia = stockSummary.stok_tersedia;
    t.stok_dipesan = stockSummary.stok_dipesan;
    t.stok_rusak = stockSummary.stok_rusak;
    t.stok_total = stockSummary.stok_total;
    t.stok_per_kondisi = stockSummary.stok_per_kondisi;
    if (t.mode_stok === 'roll_meter') {
      const { CableStockService } = await import('./cableStockService');
      t.cable_summary = await CableStockService.getCableSummaryByTipe(t.id);
    } else {
      t.cable_summary = null;
    }

    return t;
  }

  static async getNilaiAtributTipe(tipeId: number): Promise<TipeNilaiView[]> {
    const rows = await executeQuery<TipeNilaiRow>(
      `SELECT tn.*, a.nama as atribut_nama, a.tipe_isian, a.satuan, ao.nilai as opsi_nilai
       FROM tipe_nilai tn
       JOIN atribut a ON tn.atribut_id = a.id
       LEFT JOIN atribut_opsi ao ON tn.opsi_id = ao.id
       WHERE tn.tipe_id = ?
       ORDER BY a.urutan ASC`,
      [tipeId]
    );

    return rows.map(r => ({
      atribut_id: r.atribut_id,
      atribut_nama: r.atribut_nama,
      tipe_isian: r.tipe_isian,
      satuan: r.satuan,
      nilai_tampil: this.formatAttributeValue(r.tipe_isian, {
        nilai_angka: r.nilai_angka,
        satuan: r.satuan,
        opsi_nilai: r.opsi_nilai,
        nilai_teks: r.nilai_teks
      }),
      nilai_angka: r.nilai_angka,
      opsi_id: r.opsi_id,
      nilai_teks: r.nilai_teks
    }));
  }

  static async createTipe(input: {
    produk_id: number;
    nama_tipe?: string;
    catatan?: string;
    sumber_id?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
    roll_length_default?: number | null;
    prefix_id?: string;
    pola_id?: string;
    nilai_atribut?: NilaiAtributInput[];
  }, userId: string): Promise<Tipe> {
    const prod = await this.getProdukById(input.produk_id);
    if (!prod || !prod.aktif) {
      throw new Error(`Produk #${input.produk_id} tidak ditemukan.`);
    }

    const manualName = input.nama_tipe ? input.nama_tipe.trim() : '';
    const nilaiAtributList = Array.isArray(input.nilai_atribut) ? input.nilai_atribut : [];

    let finalTipeName = manualName;
    if (!finalTipeName) {
      const atributs = await this.listAtributByJenis(prod.jenis_id);
      if (atributs.length > 0 && Array.isArray(input.nilai_atribut)) {
        for (const a of atributs) {
          if (a.wajib) {
            const val = nilaiAtributList.find(v => v.atribut_id === a.id);
            const hasVal = val && (
              val.nilai_angka !== undefined ||
              val.opsi_id !== undefined ||
              (val.opsi_baru && val.opsi_baru.trim().length > 0) ||
              (val.nilai_teks && val.nilai_teks.trim().length > 0)
            );
            if (!hasVal) {
              throw new Error(`Atribut wajib "${a.nama}" belum diisi.`);
            }
          }
        }
        for (const v of nilaiAtributList) {
          if (v.opsi_baru && v.opsi_baru.trim().length > 0) {
            const added = await this.addAtributOpsi(v.atribut_id, v.opsi_baru.trim());
            v.opsi_id = added.id;
          }
        }
        finalTipeName = this.generateTipeName(atributs, nilaiAtributList);
      } else {
        throw new Error('Nama varian tipe wajib diisi.');
      }
    }

    if (input.pola_id && input.pola_id.trim().length > 0) {
      try {
        new RegExp(input.pola_id.trim());
      } catch {
        throw new Error(`Pola Regex "${input.pola_id.trim()}" tidak valid.`);
      }
    }

    // Cek duplikasi nama tipe di produk yang sama (case-insensitive)
    const duplicate = await executeQuery<{ id: number }>(
      'SELECT id FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND aktif = 1',
      [input.produk_id, finalTipeName]
    );
    if (duplicate && duplicate.length > 0) {
      throw new Error(`Tipe "${finalTipeName}" sudah terdaftar untuk produk "${prod.nama}".`);
    }

    let sumberId = input.sumber_id || (input.mode_stok === 'roll_meter' ? 'otomatis' : 'manual');
    let modeStok: 'per_id' | 'jumlah' | 'roll_meter' =
      input.mode_stok === 'roll_meter'
        ? 'roll_meter'
        : sumberId === 'tanpa_id'
        ? 'jumlah'
        : 'per_id';

    let rollLengthDefault: number | null = null;
    if (modeStok === 'roll_meter') {
      if (sumberId === 'tanpa_id') {
        throw new Error('Mode stok Roll (meter) membutuhkan ID roll (gunakan Otomatis, Manual, atau Scan SN).');
      }
      const parsedLen = Number(input.roll_length_default);
      if (!Number.isFinite(parsedLen) || parsedLen <= 0) {
        throw new Error('Panjang per roll standar (meter) wajib lebih besar dari 0 untuk mode Roll (meter).');
      }
      rollLengthDefault = Number((Math.round(parsedLen * 100) / 100).toFixed(2));
    }

    return await runTransaction(async (conn) => {
      const inactiveDup = (await conn.query(
        'SELECT id, nama_tipe FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND aktif = 0',
        [input.produk_id, finalTipeName]
      )) as Array<{ id: number; nama_tipe: string }>;
      if (Array.isArray(inactiveDup) && inactiveDup.length > 0) {
        for (const arch of inactiveDup) {
          await conn.query('UPDATE tipe SET nama_tipe = ? WHERE id = ?', [
            `${arch.nama_tipe} [arsip-${arch.id}-${Date.now().toString().slice(-4)}]`,
            arch.id
          ]);
        }
      }

      const res = (await conn.query(
        `INSERT INTO tipe (produk_id, nama_tipe, catatan, sumber_id, mode_stok, prefix_id, pola_id, roll_length_default, id_dikunci, aktif)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`,
        [
          input.produk_id,
          finalTipeName,
          input.catatan || null,
          sumberId,
          modeStok,
          input.prefix_id || null,
          input.pola_id ? input.pola_id.trim() : null,
          rollLengthDefault
        ]
      )) as InsertResultRow;

      const tipeId = Number(res.insertId || res.id);

      for (const v of nilaiAtributList) {
        await conn.query(
          `INSERT INTO tipe_nilai (tipe_id, atribut_id, nilai_angka, opsi_id, nilai_teks)
           VALUES (?, ?, ?, ?, ?)`,
          [
            tipeId,
            v.atribut_id,
            typeof v.nilai_angka === 'number' ? v.nilai_angka : null,
            v.opsi_id || null,
            v.nilai_teks || null
          ]
        );
      }

      await ActivityLogService.recordActivity({
        aksi: 'tambah_tipe',
        pelaku_id: userId,
        catatan: `Menambahkan Tipe varian baru "${finalTipeName}" pada produk "${prod.nama}"`
      }, conn);

      const created = await this.getTipeById(tipeId);
      return created!;
    });
  }

  /**
   * Koreksi Aturan ID & Rename Nama Varian Tipe (Sekaligus pada modal Atur ID)
   */
  static async updateAturanId(tipeId: number, input: {
    nama_tipe?: string;
    sumber_id: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
    roll_length_default?: number | null;
    prefix_id?: string;
    pola_id?: string;
    alasan: string;
  }, userId: string): Promise<Tipe> {
    const existing = await this.getTipeById(tipeId);
    if (!existing) {
      throw new Error(`Tipe #${tipeId} tidak ditemukan.`);
    }

    const nextNamaTipe = input.nama_tipe !== undefined ? input.nama_tipe.trim() : existing.nama_tipe;
    if (!nextNamaTipe) {
      throw new Error('Nama varian tipe tidak boleh kosong.');
    }

    if (input.pola_id && input.pola_id.trim().length > 0) {
      try {
        new RegExp(input.pola_id.trim());
      } catch {
        throw new Error(`Pola Regex "${input.pola_id.trim()}" tidak valid.`);
      }
    }

    const isRenamed = nextNamaTipe.toLowerCase() !== existing.nama_tipe.toLowerCase();
    if (isRenamed || nextNamaTipe !== existing.nama_tipe) {
      const dup = await executeQuery<{ id: number }>(
        'SELECT id FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND id != ? AND aktif = 1',
        [existing.produk_id, nextNamaTipe, tipeId]
      );
      if (dup && dup.length > 0) {
        throw new Error(`Nama tipe "${nextNamaTipe}" sudah digunakan varian lain pada produk ini.`);
      }
    }

    const targetModeStok: 'per_id' | 'jumlah' | 'roll_meter' =
      input.mode_stok === 'roll_meter'
        ? 'roll_meter'
        : input.mode_stok === 'per_id' || input.mode_stok === 'jumlah'
        ? (input.sumber_id === 'tanpa_id' ? 'jumlah' : 'per_id')
        : existing.mode_stok === 'roll_meter'
        ? 'roll_meter'
        : input.sumber_id === 'tanpa_id'
        ? 'jumlah'
        : 'per_id';

    const isRollBoundaryCross =
      Boolean(existing.id_dikunci) &&
      (targetModeStok === 'roll_meter' || existing.mode_stok === 'roll_meter') &&
      targetModeStok !== existing.mode_stok;
    if (isRollBoundaryCross) {
      throw new Error(
        'Mode stok Roll (meter) tidak dapat diubah langsung setelah memiliki stok/transaksi. Gunakan menu Migrasi Kabel Legacy untuk konversi ke mode Roll (meter).'
      );
    }

    let rollLengthDefault: number | null = existing.roll_length_default ?? null;
    if (targetModeStok === 'roll_meter') {
      if (input.sumber_id === 'tanpa_id') {
        throw new Error('Mode stok Roll (meter) membutuhkan ID roll (gunakan Otomatis, Manual, atau Scan SN).');
      }
      const candidateLen =
        input.roll_length_default !== undefined ? Number(input.roll_length_default) : Number(existing.roll_length_default);
      if (!Number.isFinite(candidateLen) || candidateLen <= 0) {
        throw new Error('Panjang per roll standar (meter) wajib lebih besar dari 0 untuk mode Roll (meter).');
      }
      rollLengthDefault = Number((Math.round(candidateLen * 100) / 100).toFixed(2));
    } else {
      rollLengthDefault = null;
    }

    await runTransaction(async (conn) => {
      if (nextNamaTipe !== existing.nama_tipe) {
        const inactiveDup = (await conn.query(
          'SELECT id, nama_tipe FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND id != ? AND aktif = 0',
          [existing.produk_id, nextNamaTipe, tipeId]
        )) as Array<{ id: number; nama_tipe: string }>;
        if (Array.isArray(inactiveDup) && inactiveDup.length > 0) {
          for (const arch of inactiveDup) {
            await conn.query('UPDATE tipe SET nama_tipe = ? WHERE id = ?', [
              `${arch.nama_tipe} [arsip-${arch.id}-${Date.now().toString().slice(-4)}]`,
              arch.id
            ]);
          }
        }
      }

      await conn.query(
        `UPDATE tipe SET nama_tipe = ?, sumber_id = ?, mode_stok = ?, prefix_id = ?, pola_id = ?, roll_length_default = ? WHERE id = ?`,
        [nextNamaTipe, input.sumber_id, targetModeStok, input.prefix_id || null, input.pola_id ? input.pola_id.trim() : null, rollLengthDefault, tipeId]
      );

      const renameNote = nextNamaTipe !== existing.nama_tipe ? `Nama: "${existing.nama_tipe}" -> "${nextNamaTipe}", ` : '';
      await ActivityLogService.recordActivity({
        aksi: 'koreksi_aturan_id',
        pelaku_id: userId,
        catatan: `Koreksi Tipe & Aturan ID (${renameNote}Sumber: ${existing.sumber_id} -> ${input.sumber_id}, Mode: ${targetModeStok}): ${input.alasan}`
      }, conn);
    });

    const updated = await this.getTipeById(tipeId);
    return updated!;
  }

  /**
   * Memindahkan Varian Tipe ke Produk lain (tetap mempertahankan item fisik, stok jumlah, & riwayat)
   */
  static async moveTipeToProduk(
    tipeId: number,
    targetProdukId: number,
    userId: string
  ): Promise<{ success: boolean; message: string; type: Tipe }> {
    const existing = await this.getTipeById(tipeId);
    if (!existing || !existing.aktif) {
      throw new Error(`Varian tipe #${tipeId} tidak ditemukan atau tidak aktif.`);
    }

    const targetProduk = await this.getProdukById(targetProdukId);
    if (!targetProduk || !targetProduk.aktif) {
      throw new Error(`Produk tujuan #${targetProdukId} tidak ditemukan atau tidak aktif.`);
    }

    if (existing.produk_id === targetProdukId) {
      return {
        success: true,
        message: `Tipe "${existing.nama_tipe}" sudah berada di produk "${targetProduk.nama}".`,
        type: existing
      };
    }

    const activeDup = await executeQuery<{ id: number }>(
      'SELECT id FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND id != ? AND aktif = 1',
      [targetProdukId, existing.nama_tipe, tipeId]
    );
    if (activeDup && activeDup.length > 0) {
      throw new Error(
        `Produk tujuan "${targetProduk.nama}" sudah memiliki tipe bernama "${existing.nama_tipe}". Ubah nama tipe terlebih dahulu sebelum memindahkan.`
      );
    }

    await runTransaction(async (conn) => {
      const inactiveDup = (await conn.query(
        'SELECT id, nama_tipe FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND id != ? AND aktif = 0',
        [targetProdukId, existing.nama_tipe, tipeId]
      )) as Array<{ id: number; nama_tipe: string }>;
      if (Array.isArray(inactiveDup) && inactiveDup.length > 0) {
        for (const arch of inactiveDup) {
          await conn.query('UPDATE tipe SET nama_tipe = ? WHERE id = ?', [
            `${arch.nama_tipe} [arsip-${arch.id}-${Date.now().toString().slice(-4)}]`,
            arch.id
          ]);
        }
      }

      await conn.query('UPDATE tipe SET produk_id = ? WHERE id = ?', [targetProdukId, tipeId]);

      await ActivityLogService.recordActivity({
        aksi: 'pindah_tipe_produk',
        pelaku_id: userId,
        catatan: `Memindahkan varian tipe "${existing.nama_tipe}" dari produk "${existing.produk_nama || existing.produk_id}" ke "${targetProduk.nama}"`
      }, conn);
    });

    const updated = await this.getTipeById(tipeId);
    return {
      success: true,
      message: `Varian tipe "${existing.nama_tipe}" berhasil dipindahkan ke produk "${targetProduk.nama}".`,
      type: updated!
    };
  }

  static async canDeleteTipe(id: number): Promise<{ canDelete: boolean; message?: string; existing?: Tipe }> {
    const existing = await this.getTipeById(id);
    if (!existing || !existing.aktif) {
      return { canDelete: false, message: 'Varian tipe tidak ditemukan.' };
    }

    const itemRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(*) as total FROM item WHERE tipe_id = ? AND status IN ('aktif', 'dipesan') AND (roll_status IS NULL OR roll_status != 'HABIS')`,
      [id]
    );
    const activeItems = Number(itemRows[0]?.total || 0);

    const sjRows = await executeQuery<{ total: number | string; reserved: number | string }>(
      `SELECT COALESCE(SUM(jumlah), 0) as total, COALESCE(SUM(COALESCE(reserved_qty, 0)), 0) as reserved FROM stok_jumlah WHERE tipe_id = ?`,
      [id]
    );
    const activeSj = Number(sjRows[0]?.total || 0);
    const reservedSj = Number(sjRows[0]?.reserved || 0);

    if (activeItems > 0 || activeSj > 0 || reservedSj > 0) {
      return {
        canDelete: false,
        existing,
        message: `Tidak dapat menghapus Tipe "${existing.nama_tipe}" karena masih memiliki stok aktif atau dipesan (${activeItems} item ber-ID, ${activeSj} stok jumlah).`
      };
    }

    const reqRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(*) as total FROM request WHERE tipe_id = ? AND status IN ('diajukan', 'menunggu', 'disetujui', 'diambil')`,
      [id]
    );
    const openReqs = Number(reqRows[0]?.total || 0);
    if (openReqs > 0) {
      return {
        canDelete: false,
        existing,
        message: `Tidak dapat menghapus Tipe "${existing.nama_tipe}" karena masih memiliki ${openReqs} request aktif.`
      };
    }

    return { canDelete: true, existing };
  }

  static async deleteTipe(id: number, userId: string): Promise<{ success: boolean; message: string }> {
    const check = await this.canDeleteTipe(id);
    if (!check.canDelete || !check.existing) {
      return { success: false, message: check.message || 'Varian tipe tidak dapat dihapus.' };
    }
    const existing = check.existing;

    await TrashService.moveToTrash({
      jenis_objek: 'tipe',
      objek_id: String(id),
      snapshot: { ...existing, name: `${existing.produk_nama || ''} - ${existing.nama_tipe}` },
      dihapus_oleh: userId,
      catatan: `Hapus Varian Tipe "${existing.nama_tipe}" (${existing.produk_nama || ''})`
    });

    await executeQuery('UPDATE tipe SET aktif = 0 WHERE id = ?', [id]);
    return {
      success: true,
      message: `Varian tipe "${existing.nama_tipe}" berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  static async canDeleteTipeBulk(ids: number[]): Promise<{ canDelete: boolean; message?: string; items: Tipe[] }> {
    const uniqueIds = Array.from(new Set(ids.filter(id => Number.isFinite(id) && id > 0)));
    if (uniqueIds.length === 0) {
      return { canDelete: false, message: 'Pilih minimal 1 varian tipe untuk dihapus.', items: [] };
    }
    const items: Tipe[] = [];
    for (const id of uniqueIds) {
      const check = await this.canDeleteTipe(id);
      if (!check.canDelete || !check.existing) {
        return { canDelete: false, message: check.message || `Tipe #${id} tidak dapat dihapus.`, items: [] };
      }
      items.push(check.existing);
    }
    return { canDelete: true, items };
  }

  static async deleteTipeBulk(ids: number[], userId: string): Promise<{ success: boolean; deletedCount: number; message: string }> {
    const check = await this.canDeleteTipeBulk(ids);
    if (!check.canDelete) {
      return { success: false, deletedCount: 0, message: check.message || 'Varian tipe terpilih tidak dapat dihapus.' };
    }
    for (const existing of check.items) {
      await TrashService.moveToTrash({
        jenis_objek: 'tipe',
        objek_id: String(existing.id),
        snapshot: { ...existing, name: `${existing.produk_nama || ''} - ${existing.nama_tipe}` },
        dihapus_oleh: userId,
        catatan: `Hapus Massal Varian Tipe "${existing.nama_tipe}" (${existing.produk_nama || ''})`
      });
      await executeQuery('UPDATE tipe SET aktif = 0 WHERE id = ?', [existing.id]);
    }
    return {
      success: true,
      deletedCount: check.items.length,
      message: `${check.items.length} varian tipe berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

  /**
   * Data Batch Labeling & Cetak Presisi A4 (Tahap 7)
   */
  static async getLabelData(filters?: { jenis_id?: number }) {
    const jenisList = await this.listJenis();
    const result: Array<{
      id: string;
      nama: string;
      p: Array<[string, string]>;
    }> = [];

    for (const j of jenisList) {
      if (filters?.jenis_id && j.id !== filters.jenis_id) continue;
      const prods = await this.listProduk({ jenis_id: j.id });
      const pItems: Array<[string, string]> = [];

      for (const p of prods) {
        const tipes = await this.listTipeByProduk(p.id, {
          includeAttributes: false,
          includeStock: false,
          includeBoxDistribution: false,
          includeHistory: false
        });
        for (const t of tipes) {
          pItems.push([p.nama, t.nama_tipe]);
        }
      }

      if (pItems.length > 0) {
        result.push({
          id: `jenis-${j.id}`,
          nama: j.nama,
          p: pItems
        });
      }
    }

    return result;
  }
}
