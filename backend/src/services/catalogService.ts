/**
 * Catalog Service (Jenis, Atribut, Produk) — v1.4.0 Produk-Only Model
 * Mengelola struktur katalog modular (Jenis -> Produk), aturan ID & mode stok langsung pada Produk,
 * serta ringkasan stok per kondisi (Jumlah Total, Baru/Normal, Rusak).
 */

import crypto from 'crypto';
import { executeQuery, runTransaction } from '../db/database';
import { ActivityLogService } from './activityLogService';
import { TrashService } from './trashService';
import { ThresholdResolution, WhatsappAlertService } from './whatsappAlertService';
import { CableStockService, type CableSummary } from './cableStockService';
import { demoModeSqlPredicate, getActiveDemoFlag, isDemoModeEnabled } from '../utils/demoMode';
import { generateUniqueSNBatch } from '../utils/snGenerator';
import type { DbTxConnection } from '../db/database';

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
  is_demo?: boolean | number;
  dibuat_pada: string;
  atributs?: Atribut[];
  total_produk?: number;
}

export interface ProductStockBreakdown {
  baru: number;
  baik: number;
  terpakai: number;
  perlu_perbaikan: number;
  rusak: number;
}

export interface ProductStockSummary {
  stok_tersedia: number;
  stok_dipesan: number;
  stok_baru_normal: number;
  stok_terpakai: number;
  stok_rusak: number;
  stok_total: number;
  stok_per_kondisi: ProductStockBreakdown;
}

export interface ProductBoxDistribution {
  box_id: string;
  box_kode: string;
  box_keterangan?: string;
  jumlah: number;
  total_meter?: number;
}

export interface ProductHistoryEntry {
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
  sumber_id: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
  mode_stok: 'per_id' | 'jumlah' | 'roll_meter';
  prefix_id?: string | null;
  pola_id?: string | null;
  roll_length_default?: number | null;
  id_dikunci: boolean | number;
  aktif: boolean | number;
  is_demo?: boolean | number;
  dibuat_oleh?: string | null;
  dibuat_pada: string;
  total_stok?: number;
  stok_total?: number;
  stok_tersedia?: number;
  stok_dipesan?: number;
  stok_baru_normal?: number;
  stok_terpakai?: number;
  stok_rusak?: number;
  stok_per_kondisi?: ProductStockBreakdown;
  cable_summary?: CableSummary | null;
  sebaran_box?: ProductBoxDistribution[];
  riwayat_terakhir?: ProductHistoryEntry[];
  status_stok?: 'aman' | 'menipis' | 'habis';
  threshold?: ThresholdResolution;
  regeneratedCount?: number;
}

interface PhysicalCountRow {
  total?: number | string;
  rusak?: number | string;
  terpakai?: number | string;
  baru?: number | string;
  baik?: number | string;
  perlu_perbaikan?: number | string;
  baru_normal?: number | string;
}

interface TotalCountRow {
  total?: number | string;
}

interface InsertResultRow {
  insertId?: number;
  id?: number;
}

export function normalizeModeStok(
  modeStok?: unknown,
  sumberId?: unknown
): 'per_id' | 'jumlah' | 'roll_meter' {
  const rawMode = String(modeStok ?? '').trim().toLowerCase();
  const rawSumber = String(sumberId ?? '').trim().toLowerCase();
  if (rawMode === 'roll_meter' || rawMode === 'roll' || rawMode === 'kabel' || rawMode === 'cable') {
    return 'roll_meter';
  }
  if (rawMode === 'jumlah' || rawMode === 'quantity' || rawMode === 'qty' || rawMode === 'tanpa_id') {
    return 'jumlah';
  }
  if (rawSumber === 'tanpa_id' && (!rawMode || rawMode === 'standard')) {
    return 'jumlah';
  }
  return 'per_id';
}

function normalizeSumberIdCanonical(
  rawSumber?: unknown,
  modeStok?: unknown
): 'scan_sn' | 'otomatis' {
  const mode = String(modeStok ?? '').trim().toLowerCase();
  if (mode === 'roll_meter' || mode === 'roll' || mode === 'kabel' || mode === 'cable') {
    return 'otomatis';
  }
  return String(rawSumber ?? '').trim().toLowerCase() === 'scan_sn' ? 'scan_sn' : 'otomatis';
}

export class CatalogService {
  /**
   * Menghitung ringkasan stok produk berdasarkan kondisi & mode_stok:
   * - stok_total: seluruh item aktif+dipesan (atau roll UTUH/TERBUKA + rusak untuk roll_meter) + stok_jumlah
   * - stok_baru_normal: STRICT kondisi 'Baru' dan 'Baik' saja (+ stok_jumlah untuk mode jumlah)
   * - stok_rusak: kondisi 'Rusak' saja
   * - stok_tersedia: item layak / roll aktif UTUH+TERBUKA / stok_jumlah bebas
   */
  static async computeProdukStockSummary(produkId: number, modeStok?: string): Promise<ProductStockSummary> {
    const showDemo = await isDemoModeEnabled();
    let resolvedRawMode = modeStok;
    let resolvedRawSumber: string | undefined;
    if (!resolvedRawMode) {
      const modeRows = await executeQuery<{ mode_stok?: string; sumber_id?: string }>(
        `SELECT p.mode_stok, p.sumber_id FROM produk p WHERE p.id = ?${demoModeSqlPredicate('p', showDemo)}`,
        [produkId]
      );
      resolvedRawMode = modeRows?.[0]?.mode_stok;
      resolvedRawSumber = modeRows?.[0]?.sumber_id;
    }
    const resolvedMode = normalizeModeStok(resolvedRawMode, resolvedRawSumber);

    if (resolvedMode === 'roll_meter') {
      const cableRows = await executeQuery<{
        total_meter?: number | string;
        roll_utuh?: number | string;
        roll_terbuka?: number | string;
        roll_habis?: number | string;
        roll_rusak?: number | string;
        roll_terpakai?: number | string;
        roll_baru_normal?: number | string;
        baru?: number | string;
        baik?: number | string;
        perlu_perbaikan?: number | string;
      }>(
        `SELECT
           COALESCE(SUM(CASE WHEN (kondisi IS NULL OR kondisi != 'Rusak') AND roll_status IN ('UTUH', 'TERBUKA') AND COALESCE(length_remaining, 0) > 0 THEN length_remaining ELSE 0 END), 0) as total_meter,
           SUM(CASE WHEN (kondisi IS NULL OR kondisi != 'Rusak') AND roll_status = 'UTUH' AND COALESCE(length_remaining, 0) > 0 THEN 1 ELSE 0 END) as roll_utuh,
           SUM(CASE WHEN (kondisi IS NULL OR kondisi != 'Rusak') AND roll_status = 'TERBUKA' AND COALESCE(length_remaining, 0) > 0 THEN 1 ELSE 0 END) as roll_terbuka,
           SUM(CASE WHEN (kondisi IS NULL OR kondisi != 'Rusak') AND (roll_status = 'HABIS' OR COALESCE(length_remaining, 0) <= 0) THEN 1 ELSE 0 END) as roll_habis,
           SUM(CASE WHEN kondisi = 'Rusak' THEN 1 ELSE 0 END) as roll_rusak,
           SUM(CASE WHEN kondisi = 'Terpakai' AND roll_status IN ('UTUH', 'TERBUKA') AND COALESCE(length_remaining, 0) > 0 THEN 1 ELSE 0 END) as roll_terpakai,
           SUM(CASE WHEN (kondisi IS NULL OR kondisi IN ('Baru', 'Baik')) AND roll_status IN ('UTUH', 'TERBUKA') AND COALESCE(length_remaining, 0) > 0 THEN 1 ELSE 0 END) as roll_baru_normal,
           SUM(CASE WHEN kondisi = 'Baru' AND roll_status IN ('UTUH', 'TERBUKA') AND COALESCE(length_remaining, 0) > 0 THEN 1 ELSE 0 END) as baru,
           SUM(CASE WHEN (kondisi = 'Baik' OR kondisi IS NULL) AND roll_status IN ('UTUH', 'TERBUKA') AND COALESCE(length_remaining, 0) > 0 THEN 1 ELSE 0 END) as baik,
           SUM(CASE WHEN kondisi = 'Perlu Perbaikan' AND roll_status IN ('UTUH', 'TERBUKA') AND COALESCE(length_remaining, 0) > 0 THEN 1 ELSE 0 END) as perlu_perbaikan
         FROM item
         WHERE produk_id = ? AND status = 'aktif'${demoModeSqlPredicate(undefined, showDemo)}`,
        [produkId]
      );

      const row = cableRows[0] || {};
      const rollUtuh = Number(row.roll_utuh || 0);
      const rollTerbuka = Number(row.roll_terbuka || 0);
      const activeRolls = rollUtuh + rollTerbuka;
      const countRusak = Number(row.roll_rusak || 0);
      const countTerpakai = Number(row.roll_terpakai || 0);
      const countBaruNormal = Number(row.roll_baru_normal ?? (Number(row.baru || 0) + Number(row.baik || 0)));
      const countPerluPerbaikan = Number(row.perlu_perbaikan ?? Math.max(0, activeRolls - countBaruNormal - countTerpakai));

      return {
        stok_tersedia: activeRolls,
        stok_dipesan: 0,
        stok_baru_normal: countBaruNormal,
        stok_terpakai: countTerpakai,
        stok_rusak: countRusak,
        stok_total: activeRolls + countRusak,
        stok_per_kondisi: {
          baru: Number(row.baru || 0),
          baik: Number(row.baik ?? countBaruNormal),
          terpakai: countTerpakai,
          perlu_perbaikan: countPerluPerbaikan,
          rusak: countRusak
        }
      };
    }

    const physicalRows = await executeQuery<PhysicalCountRow & { dipesan?: number | string }>(
      `SELECT
         COUNT(id) as total,
         SUM(CASE WHEN kondisi = 'Rusak' THEN 1 ELSE 0 END) as rusak,
         SUM(CASE WHEN kondisi = 'Terpakai' THEN 1 ELSE 0 END) as terpakai,
         SUM(CASE WHEN kondisi = 'Baru' THEN 1 ELSE 0 END) as baru,
         SUM(CASE WHEN kondisi = 'Baik' OR kondisi IS NULL THEN 1 ELSE 0 END) as baik,
         SUM(CASE WHEN kondisi = 'Perlu Perbaikan' THEN 1 ELSE 0 END) as perlu_perbaikan,
         SUM(CASE WHEN status = 'dipesan' THEN 1 ELSE 0 END) as dipesan
       FROM item
       WHERE produk_id = ? AND status = 'aktif'${demoModeSqlPredicate(undefined, showDemo)}`,
      [produkId]
    );

    const reservedRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(id) as total FROM item WHERE produk_id = ? AND status = 'dipesan'${demoModeSqlPredicate(undefined, showDemo)}`,
      [produkId]
    );

    const row = physicalRows[0] || {};
    const countPhysicalTotal = Number(row.total || 0);
    const countRusakItem = Number(row.rusak || 0);
    const countTerpakaiItem = Number(row.terpakai || 0);
    const countBaruItem = Number(row.baru || 0);
    const countBaikItem = Number(row.baik || 0);
    const countPerluPerbaikanItem = Number(row.perlu_perbaikan || 0);
    const countAvailableItem = Math.max(0, countPhysicalTotal - countRusakItem);
    const countDipesanItem = Number(reservedRows[0]?.total || row.dipesan || 0);

    const sjStok = await executeQuery<TotalCountRow & { reserved?: number | string }>(
      `SELECT COALESCE(SUM(GREATEST(0, jumlah - COALESCE(reserved_qty, 0))), 0) as total,
              COALESCE(SUM(COALESCE(reserved_qty, 0)), 0) as reserved
       FROM stok_jumlah WHERE produk_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [produkId]
    );
    const countSjAvailable = Number(sjStok[0]?.total || 0);
    const countSjReserved = Number(sjStok[0]?.reserved || 0);

    const stokTersedia = countAvailableItem + countSjAvailable;
    const stokDipesan = countDipesanItem + countSjReserved;
    const stokBaruNormal = countBaruItem + countBaikItem + countSjAvailable;

    return {
      stok_tersedia: stokTersedia,
      stok_dipesan: stokDipesan,
      stok_baru_normal: stokBaruNormal,
      stok_terpakai: countTerpakaiItem,
      stok_rusak: countRusakItem,
      stok_total: stokTersedia + stokDipesan + countRusakItem,
      stok_per_kondisi: {
        baru: countBaruItem,
        baik: countBaikItem + countSjAvailable,
        terpakai: countTerpakaiItem,
        perlu_perbaikan: countPerluPerbaikanItem,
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
    const showDemo = await isDemoModeEnabled();
    const rows = await executeQuery<Jenis>(
      `SELECT * FROM jenis WHERE id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [id]
    );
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
    const sumberId = normalizeSumberIdCanonical(input.sumber_id_bawaan);
    const prefixId = input.prefix_id_bawaan ? input.prefix_id_bawaan.trim() : null;
    const demoFlag = await getActiveDemoFlag();

    const existingAll = await executeQuery<{ id: number; aktif: number; is_demo?: number }>(
      'SELECT id, aktif, COALESCE(is_demo, 0) as is_demo FROM jenis WHERE LOWER(nama) = LOWER(?) LIMIT 1',
      [cleanNama]
    );
    if (existingAll && existingAll.length > 0) {
      const match = existingAll[0];
      if (Number(match.is_demo || 0) !== demoFlag) {
        throw new Error(
          `Nama kategori "${cleanNama}" sudah terpakai oleh data ${demoFlag === 1 ? 'asli (sedang tersembunyi)' : 'demo (sedang tersembunyi)'}. Gunakan nama lain (misalnya awalan "DEMO - ").`
        );
      }
      if (Number(match.aktif || 0) === 1) {
        throw new Error(`Kategori dengan nama "${cleanNama}" sudah terdaftar.`);
      }
    }

    return await runTransaction(async (conn) => {
      const res = (await conn.query(
        `INSERT INTO jenis (nama, sumber_id_bawaan, prefix_id_bawaan, aktif, is_demo)
         VALUES (?, ?, ?, 1, ?)`,
        [cleanNama, sumberId, prefixId, demoFlag]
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
        is_demo: demoFlag,
        catatan: `Menambahkan Kategori baru: ${cleanNama}`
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
    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
    const existing = await this.getJenisById(id);
    if (!existing) {
      throw new Error(`Kategori #${id} tidak ditemukan.`);
    }

    const cleanNama = input.nama.trim();
    if (!cleanNama) {
      throw new Error('Nama kategori wajib diisi.');
    }

    const dup = await executeQuery<{ id: number; aktif: number; is_demo?: number }>(
      'SELECT id, aktif, COALESCE(is_demo, 0) as is_demo FROM jenis WHERE LOWER(nama) = LOWER(?) AND id != ?',
      [cleanNama, id]
    );
    if (dup && dup.length > 0) {
      const match = dup[0];
      if (Number(match.is_demo || 0) !== demoFlag) {
        throw new Error(
          `Nama kategori "${cleanNama}" sudah terpakai oleh data ${demoFlag === 1 ? 'asli (sedang tersembunyi)' : 'demo (sedang tersembunyi)'}. Gunakan nama lain.`
        );
      }
      if (Number(match.aktif || 0) === 1) {
        throw new Error(`Kategori dengan nama "${cleanNama}" sudah terdaftar.`);
      }
    }

    const prefix = input.prefix_id_bawaan ? input.prefix_id_bawaan.trim() : null;
    await executeQuery(
      `UPDATE jenis SET nama = ?, sumber_id_bawaan = ?, prefix_id_bawaan = ? WHERE id = ?`,
      [cleanNama, normalizeSumberIdCanonical(input.sumber_id_bawaan), prefix || null, id]
    );

    await ActivityLogService.recordActivity({
      aksi: 'ubah_jenis',
      pelaku_id: userId,
      is_demo: demoFlag,
      catatan: `Mengubah data Kategori #${id} (${cleanNama})`
    });

    const updated = await this.getJenisById(id);
    return updated!;
  }

  static async canDeleteJenis(id: number): Promise<{ canDelete: boolean; message?: string; existing?: Jenis }> {
    const showDemo = await isDemoModeEnabled();
    const existing = await this.getJenisById(id);
    if (!existing || !existing.aktif) {
      return { canDelete: false, message: 'Kategori tidak ditemukan.' };
    }

    const prods = await executeQuery<{ id: number }>(
      `SELECT id FROM produk WHERE jenis_id = ? AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
      [id]
    );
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

    const showDemo = await isDemoModeEnabled();
    const existing = await this.getJenisById(id);
    if (!existing || !existing.aktif) {
      return { canDelete: false, message: 'Kategori tidak ditemukan.' };
    }

    const prods = await executeQuery<{ id: number; nama: string }>(
      `SELECT id, nama FROM produk WHERE jenis_id = ? AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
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
          `SELECT id FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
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

    const blockers: string[] = [];
    for (const p of prods) {
      const prodCheck = await this.canDeleteProduk(p.id);
      if (!prodCheck.canDelete) {
        blockers.push(prodCheck.message || `Produk "${p.nama}" masih memiliki stok aktif.`);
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
    const showDemo = await isDemoModeEnabled();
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
        `SELECT id, nama FROM produk WHERE jenis_id = ? AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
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

    const prods = await executeQuery<{ id: number; nama: string }>(
      `SELECT id, nama FROM produk WHERE jenis_id = ? AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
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
    const parentJenis = await this.getJenisById(existing.jenis_id);
    if (!parentJenis) {
      throw new Error(`Kategori induk atribut #${id} tidak ditemukan pada mode aktif.`);
    }
    const demoFlag = await getActiveDemoFlag();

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

    const targetTipeIsian = input.tipe_isian || existing.tipe_isian;

    const normalizedOpsi: Array<{ id?: number; nilai: string }> = Array.isArray(input.opsi)
      ? input.opsi
          .map((item) => (typeof item === 'string' ? { nilai: item.trim() } : { id: item.id, nilai: String(item.nilai || '').trim() }))
          .filter((item) => item.nilai.length > 0)
      : [];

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
        is_demo: demoFlag,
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
    const parentJenis = await this.getJenisById(existing.jenis_id);
    if (!parentJenis) {
      return { canDelete: false, message: 'Atribut tidak ditemukan pada mode aktif.' };
    }
    return { canDelete: true, existing };
  }

  static async deleteAtribut(id: number, userId: string): Promise<{ success: boolean; message: string }> {
    const check = await this.canDeleteAtribut(id);
    if (!check.canDelete || !check.existing) {
      return { success: false, message: check.message || 'Atribut tidak dapat dihapus.' };
    }
    const existing = check.existing;
    const demoFlag = await getActiveDemoFlag();

    await runTransaction(async (conn) => {
      await conn.query('DELETE FROM atribut_opsi WHERE atribut_id = ?', [id]);
      await conn.query('DELETE FROM atribut WHERE id = ?', [id]);

      await ActivityLogService.recordActivity({
        aksi: 'hapus_atribut',
        pelaku_id: userId,
        is_demo: demoFlag,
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
    const demoFlag = await getActiveDemoFlag();
    await runTransaction(async (conn) => {
      for (const existing of check.items) {
        await conn.query('DELETE FROM atribut_opsi WHERE atribut_id = ?', [existing.id]);
        await conn.query('DELETE FROM atribut WHERE id = ?', [existing.id]);
      }
      await ActivityLogService.recordActivity({
        aksi: 'hapus_atribut',
        pelaku_id: userId,
        is_demo: demoFlag,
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
  // 3. PRODUK (Single-Level SKU + Aturan ID + Mode Stok + 3-Condition Summary)
  // ============================================================================

  private static async getBoxDistributionForProduk(produkId: number): Promise<ProductBoxDistribution[]> {
    const showDemo = await isDemoModeEnabled();
    const itemBoxes = await executeQuery<ProductBoxDistribution>(
      `SELECT b.id as box_id, b.kode as box_kode, b.keterangan as box_keterangan,
              COUNT(i.id) as jumlah,
              COALESCE(SUM(CASE WHEN i.length_remaining IS NOT NULL THEN i.length_remaining ELSE 0 END), 0) as total_meter
       FROM item i
       JOIN box b ON i.box_id = b.id
       WHERE i.produk_id = ? AND LOWER(TRIM(i.status)) = 'aktif'
         AND (
           i.roll_status IS NULL
           OR TRIM(i.roll_status) = ''
           OR (UPPER(TRIM(i.roll_status)) IN ('UTUH', 'TERBUKA') AND COALESCE(i.length_remaining, 0) > 0)
         )
         AND (i.kondisi IS NULL OR LOWER(TRIM(i.kondisi)) != 'rusak')${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('b', showDemo)}
       GROUP BY b.id, b.kode, b.keterangan`,
      [produkId]
    );

    const sjBoxes = await executeQuery<ProductBoxDistribution>(
      `SELECT b.id as box_id, b.kode as box_kode, b.keterangan as box_keterangan, sj.jumlah
       FROM stok_jumlah sj
       JOIN box b ON sj.box_id = b.id
       WHERE sj.produk_id = ? AND sj.jumlah > 0${demoModeSqlPredicate('sj', showDemo)}${demoModeSqlPredicate('b', showDemo)}`,
      [produkId]
    );

    const boxMap: Record<string, ProductBoxDistribution> = {};
    for (const ib of itemBoxes) {
      const boxKey = String(ib.box_id);
      const meterVal = Number((Math.round(Number(ib.total_meter || 0) * 100) / 100).toFixed(2));
      boxMap[boxKey] = {
        box_id: boxKey,
        box_kode: ib.box_kode,
        box_keterangan: ib.box_keterangan,
        jumlah: Number(ib.jumlah || 0),
        ...(meterVal > 0 ? { total_meter: meterVal } : {})
      };
    }
    for (const sb of sjBoxes) {
      const boxKey = String(sb.box_id);
      if (boxMap[boxKey]) {
        boxMap[boxKey].jumlah += Number(sb.jumlah || 0);
      } else {
        boxMap[boxKey] = {
          box_id: boxKey,
          box_kode: sb.box_kode,
          box_keterangan: sb.box_keterangan,
          jumlah: Number(sb.jumlah || 0)
        };
      }
    }
    return Object.values(boxMap);
  }

  private static normalizeProdukFields(p: Produk): Produk {
    p.id = Number(p.id);
    p.jenis_id = Number(p.jenis_id);
    const normalizedMode = normalizeModeStok(p.mode_stok, p.sumber_id);
    p.mode_stok = normalizedMode;
    p.kategori_barang = p.kategori_barang || 'Barang Habis Pakai';
    p.tipe_stok = p.tipe_stok || (normalizedMode === 'roll_meter' ? 'roll' : 'unit');
    p.sumber_id = p.sumber_id || (normalizedMode === 'jumlah' ? 'tanpa_id' : normalizedMode === 'roll_meter' ? 'otomatis' : 'scan_sn');
    p.roll_length_default =
      p.roll_length_default !== null && p.roll_length_default !== undefined
        ? Number(p.roll_length_default)
        : null;
    p.id_dikunci = Number(p.id_dikunci || 0);
    p.kategori_id = p.jenis_id;
    p.kategori_nama = p.jenis_nama;
    return p;
  }

  static async listProduk(filters?: {
    jenis_id?: number;
    kategori?: string;
    kategori_barang?: string;
    mode_stok?: string | string[];
    search?: string;
  }): Promise<Produk[]> {
    const showDemo = await isDemoModeEnabled();
    let sql = `
      SELECT p.*, j.nama as jenis_nama
      FROM produk p
      JOIN jenis j ON p.jenis_id = j.id
      WHERE p.aktif = 1${demoModeSqlPredicate('p', showDemo)}${demoModeSqlPredicate('j', showDemo)}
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
      sql += " AND (p.kategori_barang = ? OR (? = 'Barang Habis Pakai' AND p.kategori_barang IS NULL))";
      params.push(filters.kategori_barang, filters.kategori_barang);
    }

    if (filters?.search) {
      const q = `%${filters.search.toLowerCase()}%`;
      sql += " AND (LOWER(p.nama) LIKE ? OR LOWER(j.nama) LIKE ? OR LOWER(COALESCE(p.prefix_id, '')) LIKE ?)";
      params.push(q, q, q);
    }

    sql += ' ORDER BY p.nama ASC';

    const rawProds = await executeQuery<Produk>(sql, params);
    const requestedModes = filters?.mode_stok
      ? new Set(
          (Array.isArray(filters.mode_stok) ? filters.mode_stok : [filters.mode_stok])
            .map(m => normalizeModeStok(m))
        )
      : null;

    const prods: Produk[] = [];
    for (const p of rawProds) {
      this.normalizeProdukFields(p);
      if (requestedModes && !requestedModes.has(p.mode_stok)) {
        continue;
      }
      const summary = await this.computeProdukStockSummary(Number(p.id), p.mode_stok);
      p.stok_tersedia = summary.stok_tersedia;
      p.stok_dipesan = summary.stok_dipesan;
      p.stok_baru_normal = summary.stok_baru_normal;
      p.stok_terpakai = summary.stok_terpakai;
      p.stok_rusak = summary.stok_rusak;
      p.stok_total = summary.stok_total;
      p.total_stok = Number(summary.stok_tersedia.toFixed(2));
      p.stok_per_kondisi = summary.stok_per_kondisi;
      prods.push(p);
    }

    return prods;
  }

  /**
   * Unified Single Read API: Daftar Produk lengkap dengan stok aktual,
   * ringkasan kabel (jika roll_meter), sebaran box, riwayat, dan ambang batas WA Alert.
   */
  static async listProdukWithFullDetails(filters?: {
    jenis_id?: number;
    kategori_id?: number;
    kategori?: string;
    kategori_barang?: string;
    mode_stok?: string | string[];
    search?: string;
    status?: string;
  }): Promise<Produk[]> {
    const showDemo = await isDemoModeEnabled();
    const jId = filters?.jenis_id || filters?.kategori_id;
    const prods = await this.listProduk({
      jenis_id: jId,
      kategori: filters?.kategori,
      kategori_barang: filters?.kategori_barang,
      mode_stok: filters?.mode_stok,
      search: filters?.search
    });

    const enrichedProducts: Produk[] = [];

    for (const p of prods) {
      const threshold = await WhatsappAlertService.resolveThreshold(p.id);
      p.threshold = threshold;

      if (p.mode_stok === 'roll_meter') {
        p.cable_summary = await CableStockService.getCableSummaryByProduk(p.id);
      } else {
        p.cable_summary = null;
      }

      p.sebaran_box = await this.getBoxDistributionForProduk(p.id);
      p.riwayat_terakhir = await executeQuery<ProductHistoryEntry>(
        `SELECT tr.id_aktivitas, tr.aksi, COALESCE(tr.occurred_at, tr.waktu) as waktu, tr.catatan,
                COALESCE(tr.actor_nama, u.name) as nama_pelaku, td.jumlah, td.kode_id, td.status_sebelum, td.status_sesudah
         FROM transaksi_detail td
         JOIN transaksi tr ON td.transaksi_id = tr.id
         LEFT JOIN users u ON COALESCE(tr.actor_id, tr.pelaku_id) = u.id
         WHERE td.produk_id = ?${demoModeSqlPredicate('tr', showDemo)}
         ORDER BY COALESCE(tr.occurred_at, tr.waktu) DESC
         LIMIT 5`,
        [p.id]
      );

      const available = p.stok_tersedia ?? 0;
      let productStatus: 'aman' | 'menipis' | 'habis' = 'aman';
      if (available <= 0) {
        productStatus = 'habis';
      } else if (available <= threshold.lowStockThreshold) {
        productStatus = 'menipis';
      }
      p.status_stok = productStatus;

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
    const showDemo = await isDemoModeEnabled();
    const rows = await executeQuery<Produk>(
      `SELECT p.*, j.nama as jenis_nama
       FROM produk p
       JOIN jenis j ON p.jenis_id = j.id
       WHERE p.id = ?${demoModeSqlPredicate('p', showDemo)}${demoModeSqlPredicate('j', showDemo)}`,
      [id]
    );

    if (!rows || rows.length === 0) return null;
    const prod = this.normalizeProdukFields(rows[0]);
    const summary = await this.computeProdukStockSummary(prod.id, prod.mode_stok);
    prod.stok_tersedia = summary.stok_tersedia;
    prod.stok_dipesan = summary.stok_dipesan;
    prod.stok_baru_normal = summary.stok_baru_normal;
    prod.stok_terpakai = summary.stok_terpakai;
    prod.stok_rusak = summary.stok_rusak;
    prod.stok_total = summary.stok_total;
    prod.total_stok = Number(summary.stok_tersedia.toFixed(2));
    prod.stok_per_kondisi = summary.stok_per_kondisi;

    if (prod.mode_stok === 'roll_meter') {
      prod.cable_summary = await CableStockService.getCableSummaryByProduk(prod.id);
    } else {
      prod.cable_summary = null;
    }

    prod.sebaran_box = await this.getBoxDistributionForProduk(prod.id);
    prod.riwayat_terakhir = await executeQuery<ProductHistoryEntry>(
      `SELECT tr.id_aktivitas, tr.aksi, COALESCE(tr.occurred_at, tr.waktu) as waktu, tr.catatan,
              COALESCE(tr.actor_nama, u.name) as nama_pelaku, td.jumlah, td.kode_id, td.status_sebelum, td.status_sesudah
       FROM transaksi_detail td
       JOIN transaksi tr ON td.transaksi_id = tr.id
       LEFT JOIN users u ON COALESCE(tr.actor_id, tr.pelaku_id) = u.id
       WHERE td.produk_id = ?${demoModeSqlPredicate('tr', showDemo)}
       ORDER BY COALESCE(tr.occurred_at, tr.waktu) DESC
       LIMIT 5`,
      [prod.id]
    );

    return prod;
  }

  static async createProduk(input: {
    jenis_id: number;
    nama: string;
    kategori: 'fast_moving' | 'recycle';
    kategori_barang?: 'Alat' | 'Barang Habis Pakai';
    tipe_stok?: string;
    catatan?: string;
    sumber_id?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
    prefix_id?: string | null;
    pola_id?: string | null;
    roll_length_default?: number | null;
    stok_awal?: number;
    box_id?: string;
  }, userId: string): Promise<Produk> {
    const cleanNama = input.nama.trim();
    if (!cleanNama) {
      throw new Error('Nama produk wajib diisi.');
    }

    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
    const parentJenis = await this.getJenisById(input.jenis_id);
    if (!parentJenis || !parentJenis.aktif) {
      throw new Error(`Kategori #${input.jenis_id} tidak ditemukan.`);
    }

    const kategoriBarang = input.kategori_barang || 'Barang Habis Pakai';
    const rawPolaId = input.pola_id ? String(input.pola_id).trim() : null;
    if (rawPolaId) {
      try {
        new RegExp(rawPolaId);
      } catch {
        throw new Error(`Pola Regex "${rawPolaId}" tidak valid.`);
      }
    }

    const dup = await executeQuery<{ id: number }>(
      `SELECT id FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
      [input.jenis_id, cleanNama]
    );
    if (dup && dup.length > 0) {
      throw new Error(`Produk dengan nama "${cleanNama}" sudah ada di kategori ini.`);
    }

    const modeStok: 'per_id' | 'roll_meter' =
      input.mode_stok === 'roll_meter' ? 'roll_meter' : 'per_id';
    const sumberId: 'scan_sn' | 'otomatis' = normalizeSumberIdCanonical(input.sumber_id, modeStok);

    let rollLengthDefault: number | null = null;
    if (modeStok === 'roll_meter') {
      const parsedLen = Number(input.roll_length_default);
      if (!Number.isFinite(parsedLen) || parsedLen <= 0) {
        throw new Error('Panjang per roll standar (meter) wajib lebih besar dari 0 untuk mode Roll (meter).');
      }
      rollLengthDefault = Number((Math.round(parsedLen * 100) / 100).toFixed(2));
    }

    const tipeStok = (input.tipe_stok || (modeStok === 'roll_meter' ? 'roll' : 'unit')).trim().toLowerCase();
    const prefixId = input.prefix_id ? String(input.prefix_id).trim() : null;
    const stokAwal = Math.max(0, parseInt(String(input.stok_awal || 0), 10));

    let targetBox: { id: string; kode: string } | null = null;
    if (stokAwal > 0 && modeStok === 'per_id' && sumberId === 'otomatis' && rawPolaId) {
      if (input.box_id) {
        const rows = await executeQuery<{ id: string; kode: string }>(
          `SELECT id, kode FROM box WHERE id = ? AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
          [input.box_id]
        );
        if (!rows || rows.length === 0) {
          throw new Error(`Storage Box "${input.box_id}" tidak ditemukan.`);
        }
        targetBox = rows[0];
      } else {
        const rows = await executeQuery<{ id: string; kode: string }>(
          `SELECT id, kode FROM box WHERE aktif = 1${demoModeSqlPredicate(undefined, showDemo)} ORDER BY kode ASC LIMIT 1`
        );
        if (!rows || rows.length === 0) {
          throw new Error('Belum ada Storage Box aktif. Buat Storage Box terlebih dahulu sebelum mengisi saldo awal.');
        }
        targetBox = rows[0];
      }
    }

    const prodId = await runTransaction(async (conn) => {
      const inactiveDup = (await conn.query(
        `SELECT id, nama FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND aktif = 0${demoModeSqlPredicate(undefined, showDemo)}`,
        [input.jenis_id, cleanNama]
      )) as Array<{ id: number; nama: string }>;
      if (Array.isArray(inactiveDup) && inactiveDup.length > 0) {
        for (const arch of inactiveDup) {
          await conn.query('UPDATE produk SET nama = ? WHERE id = ?', [
            `${arch.nama} [arsip-${arch.id}-${Date.now().toString().slice(-4)}]`,
            arch.id
          ]);
        }
      }

      const res = (await conn.query(
        `INSERT INTO produk (jenis_id, nama, kategori, kategori_barang, tipe_stok, catatan, sumber_id, mode_stok, prefix_id, pola_id, roll_length_default, id_dikunci, aktif, dibuat_oleh, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
        [
          input.jenis_id,
          cleanNama,
          input.kategori,
          kategoriBarang,
          tipeStok,
          input.catatan || null,
          sumberId,
          modeStok,
          prefixId,
          rawPolaId,
          rollLengthDefault,
          userId,
          demoFlag
        ]
      )) as InsertResultRow;

      const createdId = Number(res.insertId || res.id);

      await ActivityLogService.recordActivity({
        aksi: 'tambah_produk',
        pelaku_id: userId,
        is_demo: demoFlag,
        catatan: `Menambahkan Produk baru: "${cleanNama}" (${kategoriBarang}, Mode: ${modeStok}, Satuan: ${tipeStok}${stokAwal > 0 ? `, Stok Awal: ${stokAwal} ${tipeStok}` : ''})`
      }, conn);

      if (stokAwal > 0 && modeStok === 'per_id' && sumberId === 'otomatis' && rawPolaId && targetBox) {
        const allKodeRows = (await conn.query('SELECT kode_id FROM item')) as Array<{ kode_id: string }>;
        const existingCodesSet = new Set<string>();
        for (const r of allKodeRows || []) {
          if (r.kode_id) existingCodesSet.add(String(r.kode_id).trim().toUpperCase());
        }
        const generatedCodes = generateUniqueSNBatch(rawPolaId, stokAwal, existingCodesSet, 1);
        for (const kode of generatedCodes) {
          const itemId = `item-init-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
          await conn.query(
            `INSERT INTO item (id, kode_id, produk_id, box_id, status, kondisi, catatan_kondisi, is_demo)
             VALUES (?, ?, ?, ?, 'aktif', 'Baik', ?, ?)`,
            [itemId, kode, createdId, targetBox.id, 'Saldo awal otomatis saat pendaftaran produk', demoFlag]
          );
        }
        await conn.query('UPDATE produk SET id_dikunci = 1 WHERE id = ?', [createdId]);

        await ActivityLogService.recordActivity({
          aksi: 'saldo_awal',
          pelaku_id: userId,
          tipe_mutasi: 'MASUK',
          reference_type: 'SALDO_AWAL',
          reference_number: `SALDO-AWAL-PRD-${createdId}`,
          recipient_destination: targetBox.kode,
          box_tujuan: targetBox.kode,
          qty_total: generatedCodes.length,
          is_demo: demoFlag,
          catatan: `Saldo awal otomatis saat pendaftaran produk baru "${cleanNama}" (${generatedCodes.length} ${tipeStok})`,
          details: generatedCodes.map((kode) => ({
            produk_id: createdId,
            item_id: null,
            kode_id: kode,
            nama_snapshot: cleanNama,
            jumlah: 1,
            status_sebelum: null,
            status_sesudah: 'aktif'
          }))
        }, conn);
      }

      return createdId;
    });

    const created = await this.getProdukById(prodId);
    return created!;
  }

  private static async regenerateActiveItemsForProduk(
    conn: DbTxConnection,
    params: {
      produkId: number;
      prodName: string;
      oldPola: string | null;
      newPola: string;
      userId: string;
      demoFlag: 0 | 1;
    }
  ): Promise<number> {
    const activeItems = (await conn.query(
      `SELECT id, kode_id FROM item WHERE produk_id = ? AND status = 'aktif' ORDER BY id ASC FOR UPDATE`,
      [params.produkId]
    )) as Array<{ id: string; kode_id: string }>;

    if (!activeItems || activeItems.length === 0) {
      return 0;
    }

    const allKodeRows = (await conn.query('SELECT kode_id FROM item')) as Array<{ kode_id: string }>;
    const existingCodesSet = new Set<string>();
    for (const r of allKodeRows || []) {
      if (r.kode_id) existingCodesSet.add(String(r.kode_id).trim().toUpperCase());
    }

    const newCodes = generateUniqueSNBatch(params.newPola, activeItems.length, existingCodesSet, 1);
    const samplePairs: string[] = [];

    for (let i = 0; i < activeItems.length; i += 1) {
      const it = activeItems[i];
      const nextCode = newCodes[i];
      if (!nextCode) continue;
      await conn.query('UPDATE item SET kode_id = ? WHERE id = ?', [nextCode, it.id]);
      if (samplePairs.length < 10) {
        samplePairs.push(`${it.kode_id} -> ${nextCode}`);
      }
    }

    const sampleSuffix =
      activeItems.length > samplePairs.length
        ? `, ... (+${activeItems.length - samplePairs.length} unit lainnya)`
        : '';

    await ActivityLogService.recordActivity(
      {
        aksi: 'regenerasi_sn_otomatis',
        pelaku_id: params.userId,
        is_demo: params.demoFlag,
        catatan: `Regenerasi ${activeItems.length} SN aktif produk "${params.prodName}" (pola: "${params.oldPola || '-'}" -> "${params.newPola}"). Contoh: ${samplePairs.join(', ')}${sampleSuffix}`
      },
      conn
    );

    return activeItems.length;
  }

  static async updateProduk(id: number, input: {
    nama: string;
    kategori: 'fast_moving' | 'recycle';
    kategori_barang?: 'Alat' | 'Barang Habis Pakai';
    tipe_stok?: string;
    catatan?: string;
    sumber_id?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
    prefix_id?: string | null;
    pola_id?: string | null;
    roll_length_default?: number | null;
  }, userId: string): Promise<Produk> {
    const existing = await this.getProdukById(id);
    if (!existing) {
      throw new Error(`Produk #${id} tidak ditemukan.`);
    }

    const cleanNama = input.nama.trim();
    if (!cleanNama) {
      throw new Error('Nama produk wajib diisi.');
    }

    const kategoriBarang = input.kategori_barang || 'Barang Habis Pakai';
    const tipeStok = (input.tipe_stok || existing.tipe_stok || 'unit').trim().toLowerCase();

    const hasIdRuleInput =
      input.sumber_id !== undefined ||
      input.mode_stok !== undefined ||
      input.prefix_id !== undefined ||
      input.pola_id !== undefined ||
      input.roll_length_default !== undefined;

    if (hasIdRuleInput && existing.id_dikunci) {
      const requestedMode: 'per_id' | 'jumlah' | 'roll_meter' =
        input.mode_stok === 'roll_meter'
          ? 'roll_meter'
          : input.mode_stok !== undefined
            ? 'per_id'
            : existing.mode_stok;
      const requestedSumber = normalizeSumberIdCanonical(input.sumber_id ?? existing.sumber_id, requestedMode);
      const existingCanonSumber = normalizeSumberIdCanonical(existing.sumber_id, existing.mode_stok);
      if (requestedSumber !== existingCanonSumber || requestedMode !== existing.mode_stok) {
        throw new Error('Sumber ID / mode stok sudah dikunci karena sudah ada stok. Gunakan Koreksi Aturan ID.');
      }
    }

    const demoFlag = await getActiveDemoFlag();
    let regeneratedCount = 0;

    if (hasIdRuleInput) {
      const nextMode: 'per_id' | 'jumlah' | 'roll_meter' =
        input.mode_stok === 'roll_meter' ? 'roll_meter' : 'per_id';
      const nextSumber: 'scan_sn' | 'otomatis' = normalizeSumberIdCanonical(
        input.sumber_id ?? existing.sumber_id,
        nextMode
      );
      const rawPola = input.pola_id !== undefined ? (input.pola_id ? String(input.pola_id).trim() : null) : existing.pola_id || null;
      if (rawPola) {
        try {
          new RegExp(rawPola, 'i');
        } catch {
          throw new Error(`Pola Regex "${rawPola}" tidak valid.`);
        }
      }
      let nextRollLen = input.roll_length_default !== undefined ? input.roll_length_default : existing.roll_length_default ?? null;
      if (nextMode === 'roll_meter') {
        const len = Number(nextRollLen);
        if (!Number.isFinite(len) || len <= 0) {
          throw new Error('Panjang per roll standar (meter) wajib lebih besar dari 0 untuk mode Roll (meter).');
        }
        nextRollLen = Number((Math.round(len * 100) / 100).toFixed(2));
      } else {
        nextRollLen = null;
      }
      const nextPrefix = input.prefix_id !== undefined ? (input.prefix_id ? String(input.prefix_id).trim() : null) : existing.prefix_id || null;
      const oldPolaTrimmed = (existing.pola_id || '').trim();
      const newPolaTrimmed = (rawPola || '').trim();
      const shouldRegenerate =
        nextSumber === 'otomatis' &&
        nextMode !== 'roll_meter' &&
        Boolean(newPolaTrimmed) &&
        newPolaTrimmed !== oldPolaTrimmed;

      await runTransaction(async (conn) => {
        await conn.query(
          `UPDATE produk SET nama = ?, kategori = ?, kategori_barang = ?, tipe_stok = ?, catatan = ?, sumber_id = ?, mode_stok = ?, prefix_id = ?, pola_id = ?, roll_length_default = ? WHERE id = ?`,
          [cleanNama, input.kategori, kategoriBarang, tipeStok, input.catatan || null, nextSumber, nextMode, nextPrefix, rawPola, nextRollLen, id]
        );
        if (shouldRegenerate) {
          regeneratedCount = await this.regenerateActiveItemsForProduk(conn, {
            produkId: id,
            prodName: cleanNama,
            oldPola: oldPolaTrimmed || null,
            newPola: newPolaTrimmed,
            userId,
            demoFlag
          });
        }
      });
    } else {
      await executeQuery(
        `UPDATE produk SET nama = ?, kategori = ?, kategori_barang = ?, tipe_stok = ?, catatan = ? WHERE id = ?`,
        [cleanNama, input.kategori, kategoriBarang, tipeStok, input.catatan || null, id]
      );
    }

    await ActivityLogService.recordActivity({
      aksi: 'ubah_produk',
      pelaku_id: userId,
      is_demo: demoFlag,
      catatan: `Memperbarui Produk #${id} ("${cleanNama}", ${kategoriBarang}, Satuan: ${tipeStok}${regeneratedCount > 0 ? `, Regenerasi ${regeneratedCount} SN aktif` : ''})`
    });

    const updated = await this.getProdukById(id);
    return { ...updated!, regeneratedCount };
  }

  /**
   * Koreksi Aturan ID & Mode Stok langsung pada Produk
   */
  static async updateAturanIdProduk(produkId: number, input: {
    nama?: string;
    sumber_id: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
    roll_length_default?: number | null;
    prefix_id?: string | null;
    pola_id?: string | null;
    alasan: string;
  }, userId: string): Promise<Produk> {
    const existing = await this.getProdukById(produkId);
    if (!existing) {
      throw new Error(`Produk #${produkId} tidak ditemukan.`);
    }

    const nextNama = input.nama !== undefined ? input.nama.trim() : existing.nama;
    if (!nextNama) {
      throw new Error('Nama produk tidak boleh kosong.');
    }

    if (input.pola_id && input.pola_id.trim().length > 0) {
      try {
        new RegExp(input.pola_id.trim());
      } catch {
        throw new Error(`Pola Regex "${input.pola_id.trim()}" tidak valid.`);
      }
    }

    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;

    if (nextNama.toLowerCase() !== existing.nama.toLowerCase()) {
      const dup = await executeQuery<{ id: number }>(
        `SELECT id FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND id != ? AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
        [existing.jenis_id, nextNama, produkId]
      );
      if (dup && dup.length > 0) {
        throw new Error(`Nama produk "${nextNama}" sudah digunakan di kategori ini.`);
      }
    }

    const targetModeStok: 'per_id' | 'jumlah' | 'roll_meter' =
      input.mode_stok === 'roll_meter'
        ? 'roll_meter'
        : input.mode_stok === 'per_id'
          ? 'per_id'
          : existing.mode_stok === 'roll_meter'
            ? 'roll_meter'
            : 'per_id';
    const canonicalSumberId: 'scan_sn' | 'otomatis' = normalizeSumberIdCanonical(input.sumber_id, targetModeStok);

    const isRollBoundaryCross =
      Boolean(existing.id_dikunci) &&
      (targetModeStok === 'roll_meter' || existing.mode_stok === 'roll_meter') &&
      targetModeStok !== existing.mode_stok;
    if (isRollBoundaryCross) {
      throw new Error(
        'Mode stok Roll (meter) tidak dapat diubah langsung setelah produk memiliki stok atau riwayat transaksi.'
      );
    }

    let rollLengthDefault: number | null = existing.roll_length_default ?? null;
    if (targetModeStok === 'roll_meter') {
      const candidateLen =
        input.roll_length_default !== undefined ? Number(input.roll_length_default) : Number(existing.roll_length_default);
      if (!Number.isFinite(candidateLen) || candidateLen <= 0) {
        throw new Error('Panjang per roll standar (meter) wajib lebih besar dari 0 untuk mode Roll (meter).');
      }
      rollLengthDefault = Number((Math.round(candidateLen * 100) / 100).toFixed(2));
    } else {
      rollLengthDefault = null;
    }

    const oldPolaTrimmed = (existing.pola_id || '').trim();
    const newPolaTrimmed = input.pola_id ? input.pola_id.trim() : '';
    const shouldRegenerate =
      canonicalSumberId === 'otomatis' &&
      targetModeStok !== 'roll_meter' &&
      Boolean(newPolaTrimmed) &&
      newPolaTrimmed !== oldPolaTrimmed;

    let regeneratedCount = 0;

    await runTransaction(async (conn) => {
      if (nextNama !== existing.nama) {
        await conn.query('UPDATE produk SET nama = ? WHERE id = ?', [nextNama, produkId]);
      }

      await conn.query(
        `UPDATE produk SET sumber_id = ?, mode_stok = ?, prefix_id = ?, pola_id = ?, roll_length_default = ? WHERE id = ?`,
        [
          canonicalSumberId,
          targetModeStok,
          input.prefix_id ? input.prefix_id.trim() : null,
          newPolaTrimmed || null,
          rollLengthDefault,
          produkId
        ]
      );

      if (shouldRegenerate) {
        regeneratedCount = await this.regenerateActiveItemsForProduk(conn, {
          produkId,
          prodName: nextNama,
          oldPola: oldPolaTrimmed || null,
          newPola: newPolaTrimmed,
          userId,
          demoFlag
        });
      }

      const renameNote = nextNama !== existing.nama ? `Nama: "${existing.nama}" -> "${nextNama}", ` : '';
      await ActivityLogService.recordActivity({
        aksi: 'koreksi_aturan_id',
        pelaku_id: userId,
        is_demo: demoFlag,
        catatan: `Koreksi Produk & Aturan ID "${nextNama}" (${renameNote}Sumber: ${existing.sumber_id} -> ${canonicalSumberId}, Mode: ${targetModeStok}${regeneratedCount > 0 ? `, Regenerasi ${regeneratedCount} SN aktif` : ''}): ${input.alasan}`
      }, conn);
    });

    const updated = await this.getProdukById(produkId);
    return { ...updated!, regeneratedCount };
  }

  static async getTipeStokSuggestions(): Promise<string[]> {
    const showDemo = await isDemoModeEnabled();
    const rows = await executeQuery<{ tipe_stok: string }>(
      `SELECT DISTINCT tipe_stok FROM produk WHERE tipe_stok IS NOT NULL AND tipe_stok != ''${demoModeSqlPredicate(undefined, showDemo)}`
    );
    const existing = rows.map(r => String(r.tipe_stok).toLowerCase().trim());
    const defaults = ['unit', 'roll', 'pcs', 'meter', 'box', 'pack', 'set'];
    return Array.from(new Set([...defaults, ...existing]));
  }

  static async canDeleteProduk(id: number): Promise<{ canDelete: boolean; message?: string; existing?: Produk }> {
    const showDemo = await isDemoModeEnabled();
    const existing = await this.getProdukById(id);
    if (!existing || !existing.aktif) {
      return { canDelete: false, message: 'Produk tidak ditemukan.' };
    }

    const itemRows = await executeQuery<TotalCountRow>(
      `SELECT COUNT(*) as total
       FROM item i
       WHERE i.produk_id = ? AND i.status IN ('aktif', 'dipesan') AND (i.roll_status IS NULL OR i.roll_status != 'HABIS')${demoModeSqlPredicate('i', showDemo)}`,
      [id]
    );
    const activeItems = Number(itemRows[0]?.total || 0);

    const sjRows = await executeQuery<{ total: number | string; reserved: number | string }>(
      `SELECT COALESCE(SUM(sj.jumlah), 0) as total,
              COALESCE(SUM(COALESCE(sj.reserved_qty, 0)), 0) as reserved
       FROM stok_jumlah sj
       WHERE sj.produk_id = ?${demoModeSqlPredicate('sj', showDemo)}`,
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
      await executeQuery('UPDATE produk SET aktif = 0 WHERE id = ?', [existing.id]);
    }
    return {
      success: true,
      deletedCount: check.items.length,
      message: `${check.items.length} produk berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
    };
  }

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

    const demoFlag = await getActiveDemoFlag();
    const showDemo = demoFlag === 1;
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
        `SELECT id FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND id != ? AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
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
          `SELECT id, nama FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND aktif = 0${demoModeSqlPredicate(undefined, showDemo)}`,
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
          is_demo: demoFlag,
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

  /**
   * Data Batch Labeling & Cetak Presisi A4 (level Produk langsung tanpa Tipe Varian)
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
      const pItems: Array<[string, string]> = prods.map(p => [
        p.nama,
        p.prefix_id || p.tipe_stok || 'unit'
      ]);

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
