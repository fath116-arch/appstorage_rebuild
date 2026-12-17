/**
 * Permanent Trash Service with 14-Day Retention (Sampah Hapus)
 * FieldOps Inventory v1.4.0 Produk-Only Model
 * Menangani snapshot hapus permanen, masa tenggang 14 hari, dan pemulihan CLI terminal
 */

import crypto from 'crypto';
import { executeQuery, runTransaction } from '../db/database';
import { SettingService } from './settingService';
import { ActivityLogService } from './activityLogService';
import { parseToDate, toMysqlUtcSeconds } from '../utils/timezone';
import { demoModeSqlPredicate, getActiveDemoFlag, isDemoModeEnabled } from '../utils/demoMode';

export type TrashObjectType = 'item' | 'stok_jumlah' | 'produk' | 'jenis' | 'box' | 'akun';

export interface TrashItem {
  id: string;
  jenis_objek: TrashObjectType;
  objek_id: string;
  snapshot: string;
  dihapus_oleh: string;
  nama_penghapus?: string;
  dihapus_pada: string;
  aktivitas_id: string;
  purge_setelah: string;
  status: 'menunggu' | 'dipulihkan' | 'dibersihkan';
  is_demo?: number | boolean;
  sisa_hari?: number;
}

export class TrashService {
  /**
   * Memindahkan objek dan turunannya ke tempat sampah (Permanent Delete Lapis 2)
   */
  static async moveToTrash(input: {
    jenis_objek: TrashObjectType;
    objek_id: string;
    snapshot: any;
    dihapus_oleh: string;
    catatan?: string;
    is_demo?: number | boolean;
  }): Promise<{ trashId: string; aktivitasId: string }> {
    const retensiHari = await SettingService.getInt('RETENSI_SAMPAH_HARI');
    const purgeSetelahSql = toMysqlUtcSeconds(new Date(Date.now() + retensiHari * 24 * 3600 * 1000));
    const trashId = `trash-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const demoFlag =
      input.is_demo !== undefined
        ? (input.is_demo ? 1 : 0)
        : Number(input.snapshot?.is_demo || 0) === 1
          ? 1
          : await getActiveDemoFlag();

    return await runTransaction(async (conn) => {
      const { idAktivitas } = await ActivityLogService.recordActivity(
        {
          aksi: 'hapus_permanen',
          pelaku_id: input.dihapus_oleh,
          is_demo: demoFlag,
          catatan:
            input.catatan ||
            `Hapus permanen ${input.jenis_objek} ID: ${input.objek_id} (Retensi ${retensiHari} hari)`,
          details: [
            {
              item_id: input.jenis_objek === 'item' ? input.objek_id : null,
              produk_id:
                input.jenis_objek === 'produk'
                  ? Number(input.objek_id) || null
                  : input.snapshot?.produk_id
                    ? Number(input.snapshot.produk_id)
                    : null,
              nama_snapshot:
                input.snapshot?.name || input.snapshot?.nama || `${input.jenis_objek} #${input.objek_id}`,
              status_sebelum: 'aktif',
              status_sesudah: 'dihapus_permanen'
            }
          ]
        },
        conn
      );

      const snapshotJson =
        typeof input.snapshot === 'string' ? input.snapshot : JSON.stringify(input.snapshot);

      await conn.query(
        `INSERT INTO sampah_hapus (id, jenis_objek, objek_id, snapshot, dihapus_oleh, dihapus_pada, aktivitas_id, purge_setelah, status, is_demo)
         VALUES (?, ?, ?, ?, ?, NOW(), ?, ?, 'menunggu', ?)`,
        [trashId, input.jenis_objek, input.objek_id, snapshotJson, input.dihapus_oleh, idAktivitas, purgeSetelahSql, demoFlag]
      );

      return { trashId, aktivitasId: idAktivitas };
    });
  }

  /**
   * Mengambil daftar sampah yang masih bisa dipulihkan
   */
  static async listTrash(): Promise<TrashItem[]> {
    const showDemo = await isDemoModeEnabled();
    const rows = await executeQuery<any>(
      `SELECT s.id, s.jenis_objek, s.objek_id, s.snapshot, s.dihapus_oleh, u.name as nama_penghapus,
              s.dihapus_pada, s.aktivitas_id, s.purge_setelah, s.status, s.is_demo
       FROM sampah_hapus s
       LEFT JOIN users u ON s.dihapus_oleh = u.id
       WHERE s.status = 'menunggu'${demoModeSqlPredicate('s', showDemo)}
       ORDER BY s.dihapus_pada DESC`
    );

    const now = Date.now();
    return rows.map((r) => {
      const purgeDate = parseToDate(r.purge_setelah);
      const purgeTime = purgeDate ? purgeDate.getTime() : now;
      const diffMs = purgeTime - now;
      const sisaHari = Math.max(0, Math.ceil(diffMs / (24 * 3600 * 1000)));
      return {
        ...r,
        sisa_hari: sisaHari
      };
    });
  }

  /**
   * Mengambil detail satu entri sampah berdasarkan ID
   */
  static async getTrashById(trashId: string): Promise<TrashItem | null> {
    const showDemo = await isDemoModeEnabled();
    const rows = await executeQuery<any>(
      `SELECT s.id, s.jenis_objek, s.objek_id, s.snapshot, s.dihapus_oleh, u.name as nama_penghapus,
              s.dihapus_pada, s.aktivitas_id, s.purge_setelah, s.status, s.is_demo
       FROM sampah_hapus s
       LEFT JOIN users u ON s.dihapus_oleh = u.id
       WHERE s.id = ?${demoModeSqlPredicate('s', showDemo)}`,
      [trashId]
    );

    if (!rows || rows.length === 0) return null;
    return rows[0];
  }

  /**
   * Memulihkan objek dari tempat sampah (Hanya via Terminal CLI server)
   */
  static async restoreTrash(
    trashId: string,
    dryRun: boolean = false
  ): Promise<{
    success: boolean;
    message: string;
    conflicts?: string[];
    restoredObject?: any;
  }> {
    const trash = await this.getTrashById(trashId);
    if (!trash) {
      return { success: false, message: `Entri sampah ID "${trashId}" tidak ditemukan.` };
    }

    if (trash.status !== 'menunggu') {
      return {
        success: false,
        message: `Entri sampah ini sudah berstatus "${trash.status}" dan tidak dapat dipulihkan lagi.`
      };
    }

    let snapshotData: any;
    try {
      snapshotData = JSON.parse(trash.snapshot);
    } catch (err: any) {
      return { success: false, message: `Gagal membaca snapshot data: ${err.message}` };
    }

    const conflicts: string[] = [];

    if (trash.jenis_objek === 'item') {
      const existing = await executeQuery<any>('SELECT id FROM item WHERE id = ?', [trash.objek_id]);
      if (existing.length > 0) {
        conflicts.push(`Item ID ${trash.objek_id} sudah ada di gudang.`);
      }
      const kodeId = snapshotData.kode_id || snapshotData.sku;
      if (kodeId) {
        const kodeConflict = await executeQuery<any>(
          'SELECT id FROM item WHERE UPPER(kode_id) = UPPER(?)',
          [kodeId]
        );
        if (kodeConflict.length > 0) {
          conflicts.push(`Kode ID "${kodeId}" saat ini sudah dipakai oleh item lain.`);
        }
      }
    } else if (trash.jenis_objek === 'akun') {
      const userConflict = await executeQuery<any>(
        'SELECT id FROM users WHERE username = ? OR email = ?',
        [snapshotData.username, snapshotData.email]
      );
      if (userConflict.length > 0) {
        conflicts.push(
          `Username "${snapshotData.username}" atau Email "${snapshotData.email}" sudah digunakan akun aktif.`
        );
      }
    }

    if (conflicts.length > 0) {
      return {
        success: false,
        message: 'Konflik data terdeteksi saat pemulihan:',
        conflicts
      };
    }

    if (dryRun) {
      return {
        success: true,
        message: '[DRY-RUN] Entri valid dan siap dipulihkan tanpa konflik.',
        restoredObject: snapshotData
      };
    }

    const restoreDemoFlag =
      Number(trash.is_demo || 0) === 1 || Number(snapshotData?.is_demo || 0) === 1 ? 1 : 0;

    return await runTransaction(async (conn) => {
      if (trash.jenis_objek === 'item') {
        const prodId = Number(snapshotData.produk_id ?? snapshotData.tipe_id ?? 1);
        await conn.query(
          `INSERT INTO item (id, kode_id, produk_id, box_id, status, kondisi, catatan_kondisi, length_initial, length_remaining, roll_status, is_demo)
           VALUES (?, ?, ?, ?, 'aktif', ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE status = 'aktif', box_id = VALUES(box_id)`,
          [
            snapshotData.id,
            snapshotData.kode_id || snapshotData.sku,
            prodId,
            snapshotData.box_id || 'box-1',
            snapshotData.kondisi || 'Baik',
            snapshotData.catatan_kondisi || null,
            snapshotData.length_initial ?? null,
            snapshotData.length_remaining ?? null,
            snapshotData.roll_status ?? null,
            restoreDemoFlag
          ]
        );
      } else if (trash.jenis_objek === 'stok_jumlah') {
        const prodId = Number(snapshotData.produk_id ?? snapshotData.tipe_id);
        const sjRows = await conn.query(
          'SELECT jumlah FROM stok_jumlah WHERE produk_id = ? AND box_id = ? AND COALESCE(is_demo, 0) = ?',
          [prodId, snapshotData.box_id, restoreDemoFlag]
        );
        const qtyRestore = Number(snapshotData.jumlah || 0);
        if (Array.isArray(sjRows) && sjRows.length > 0) {
          await conn.query(
            'UPDATE stok_jumlah SET jumlah = jumlah + ? WHERE produk_id = ? AND box_id = ? AND COALESCE(is_demo, 0) = ?',
            [qtyRestore, prodId, snapshotData.box_id, restoreDemoFlag]
          );
        } else {
          await conn.query(
            'INSERT INTO stok_jumlah (produk_id, box_id, jumlah, is_demo) VALUES (?, ?, ?, ?)',
            [prodId, snapshotData.box_id, qtyRestore, restoreDemoFlag]
          );
        }
      } else if (trash.jenis_objek === 'produk') {
        await conn.query(
          `INSERT INTO produk (jenis_id, nama, kategori, kategori_barang, tipe_stok, catatan, sumber_id, mode_stok, prefix_id, pola_id, roll_length_default, id_dikunci, aktif, is_demo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
           ON DUPLICATE KEY UPDATE aktif = 1`,
          [
            Number(snapshotData.jenis_id || 1),
            snapshotData.nama,
            snapshotData.kategori || 'fast_moving',
            snapshotData.kategori_barang || 'Barang Habis Pakai',
            snapshotData.tipe_stok || 'unit',
            snapshotData.catatan || null,
            snapshotData.sumber_id || 'scan_sn',
            snapshotData.mode_stok || 'per_id',
            snapshotData.prefix_id || null,
            snapshotData.pola_id || null,
            snapshotData.roll_length_default ?? null,
            snapshotData.id_dikunci ? 1 : 0,
            restoreDemoFlag
          ]
        );
      } else if (trash.jenis_objek === 'akun') {
        await conn.query(
          `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE status = 'ACTIVE'`,
          [
            snapshotData.id,
            snapshotData.username,
            snapshotData.name,
            snapshotData.email,
            snapshotData.role,
            snapshotData.department || '',
            snapshotData.phone || '',
            snapshotData.password_hash,
            snapshotData.salt,
            'ACTIVE'
          ]
        );
      }

      await conn.query("UPDATE sampah_hapus SET status = 'dipulihkan' WHERE id = ?", [trashId]);

      await ActivityLogService.recordActivity(
        {
          aksi: 'pulihkan',
          pelaku_id: 'terminal',
          is_demo: trash.jenis_objek === 'akun' ? 0 : restoreDemoFlag,
          catatan: `Pemulihan data dari sampah_hapus ID: ${trashId} (${trash.jenis_objek} #${trash.objek_id}) via CLI terminal`,
          details: [
            {
              item_id: trash.jenis_objek === 'item' ? trash.objek_id : null,
              produk_id:
                trash.jenis_objek === 'produk'
                  ? Number(trash.objek_id) || null
                  : snapshotData.produk_id
                    ? Number(snapshotData.produk_id)
                    : null,
              nama_snapshot:
                snapshotData.name || snapshotData.nama || `${trash.jenis_objek} #${trash.objek_id}`,
              status_sebelum: 'dihapus_permanen',
              status_sesudah: 'aktif'
            }
          ]
        },
        conn
      );

      return {
        success: true,
        message: `Berhasil memulihkan ${trash.jenis_objek} "${snapshotData.name || snapshotData.nama || snapshotData.username || trash.objek_id}" ke sistem aktif.`,
        restoredObject: snapshotData
      };
    });
  }

  /**
   * Job terjadwal untuk membersihkan entri sampah yang telah melewati masa retensi (purge_setelah)
   */
  static async purgeExpiredTrash(): Promise<{ purgedCount: number }> {
    const expired = await executeQuery<any>(
      `SELECT id, jenis_objek, objek_id, is_demo FROM sampah_hapus 
       WHERE status = 'menunggu' AND purge_setelah <= NOW()`
    );

    if (!expired || expired.length === 0) {
      return { purgedCount: 0 };
    }

    for (const item of expired) {
      await runTransaction(async (conn) => {
        await conn.query(
          `UPDATE sampah_hapus SET status = 'dibersihkan', snapshot = '' WHERE id = ?`,
          [item.id]
        );

        await ActivityLogService.recordActivity(
          {
            aksi: 'dibersihkan_otomatis',
            pelaku_id: 'system_cron',
            is_demo: Number(item.is_demo || 0) === 1 ? 1 : 0,
            catatan: `Retensi 14 hari kedaluwarsa. Snapshot ${item.jenis_objek} #${item.objek_id} telah dibersihkan permanen dari server.`
          },
          conn
        );
      });
    }

    console.log(
      `[FieldOps Trash Purge] Sebanyak ${expired.length} entri sampah kedaluwarsa berhasil dibersihkan.`
    );
    return { purgedCount: expired.length };
  }
}
