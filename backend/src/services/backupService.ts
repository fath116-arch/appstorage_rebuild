/**
 * Backup & Restore Service (Canonical Single-Model Snapshots v1.4.1, Separated Business vs Account)
 * FieldOps IT Inventory
 */

import fs from 'fs';
import path from 'path';
import { PROJECT_ROOT_DIR, executeQuery, runTransaction, syncPostgresSequences } from '../db/database';

export class BackupService {
  private static backupsDir = path.resolve(PROJECT_ROOT_DIR, 'backups');

  static ensureBackupDir(): string {
    if (!fs.existsSync(this.backupsDir)) {
      fs.mkdirSync(this.backupsDir, { recursive: true });
    }
    return this.backupsDir;
  }

  /**
   * Ekspor Khusus Data Bisnis Inventaris Kanonis (BEBAS AKUN & PASSWORD)
   */
  static async createInventoryBackup(triggeredBy: string = 'system-cron'): Promise<{ filename: string; filePath: string; summary: any }> {
    this.ensureBackupDir();
    const dateStr = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `backup_inventory_items_${dateStr}.json`;
    const filePath = path.join(this.backupsDir, filename);

    const jenis = await executeQuery('SELECT * FROM jenis WHERE aktif = 1 AND COALESCE(is_demo, 0) = 0 ORDER BY id ASC');
    const produk = await executeQuery('SELECT * FROM produk WHERE aktif = 1 AND COALESCE(is_demo, 0) = 0 ORDER BY id ASC');
    const boxes = await executeQuery('SELECT * FROM box WHERE aktif = 1 AND COALESCE(is_demo, 0) = 0 ORDER BY kode ASC');
    const items = await executeQuery('SELECT * FROM item WHERE COALESCE(is_demo, 0) = 0 ORDER BY id ASC');
    const stokJumlah = await executeQuery('SELECT * FROM stok_jumlah WHERE COALESCE(is_demo, 0) = 0');
    const transaksi = await executeQuery('SELECT * FROM transaksi WHERE COALESCE(is_demo, 0) = 0 ORDER BY COALESCE(occurred_at, waktu) DESC');
    const transaksiDetail = await executeQuery('SELECT * FROM transaksi_detail WHERE COALESCE(is_demo, 0) = 0 ORDER BY id ASC');
    const checklists = await executeQuery('SELECT * FROM checklists WHERE COALESCE(is_demo, 0) = 0 ORDER BY created_at DESC');
    const whatsappConfig = await executeQuery('SELECT id, gateway_type, api_url, target_phones, auto_alert_enabled FROM whatsapp_config');
    const whatsappLogs = await executeQuery('SELECT * FROM whatsapp_logs ORDER BY created_at DESC LIMIT 100');

    const payload = {
      system: 'FieldOps IT Inventory',
      dataType: 'BUSINESS_INVENTORY_ONLY',
      version: '1.5.0',
      createdAt: new Date().toISOString(),
      triggeredBy,
      data: {
        jenis,
        produk,
        boxes,
        items,
        stokJumlah,
        transaksi,
        transaksiDetail,
        checklists,
        whatsappConfig: whatsappConfig[0] || null,
        whatsappLogs
      }
    };

    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');

    return {
      filename,
      filePath,
      summary: {
        jenisCount: jenis.length,
        productsCount: produk.length,
        itemsCount: items.length,
        transactionsCount: transaksi.length,
        checklistsCount: checklists.length
      }
    };
  }

  /**
   * Ekspor Khusus Data Akun Pengguna (FILE AKUN TERISOLASI - HANYA DEVELOPER)
   */
  static async createAccountsBackup(operatorUserId: string): Promise<{ filename: string; filePath: string; count: number }> {
    this.ensureBackupDir();
    const dateStr = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `backup_accounts_${dateStr}.json`;
    const filePath = path.join(this.backupsDir, filename);

    const users = await executeQuery('SELECT id, username, name, email, role, department, phone, password_hash, salt, status, created_at FROM users');

    const payload = {
      system: 'FieldOps IT Security Governance',
      dataType: 'ACCOUNTS_CREDENTIALS_BACKUP',
      exportedBy: operatorUserId,
      createdAt: new Date().toISOString(),
      users
    };

    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
    return { filename, filePath, count: users.length };
  }

  /**
   * Pulihkan Data Bisnis Kanonis dari File Cadangan (Tanpa Menyentuh Akun Pengguna)
   */
  static async restoreInventory(jsonData: any): Promise<{ success: boolean; message: string; counts: any }> {
    if (!jsonData || jsonData.dataType !== 'BUSINESS_INVENTORY_ONLY' || !jsonData.data) {
      throw new Error('Format file backup tidak valid. Hanya file backup khusus data bisnis (BUSINESS_INVENTORY_ONLY) yang diterima.');
    }

    const { jenis, produk, boxes, items, stokJumlah } = jsonData.data;

    const result = await runTransaction(async (conn) => {
      if (Array.isArray(jenis)) {
        for (const j of jenis) {
          await conn.query(
            `INSERT INTO jenis (id, nama, sumber_id_bawaan, prefix_id_bawaan, aktif)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE nama = VALUES(nama), sumber_id_bawaan = VALUES(sumber_id_bawaan), prefix_id_bawaan = VALUES(prefix_id_bawaan), aktif = VALUES(aktif)`,
            [j.id, j.nama, j.sumber_id_bawaan || 'manual', j.prefix_id_bawaan || null, j.aktif !== undefined ? (j.aktif ? 1 : 0) : 1]
          );
        }
      }

      if (Array.isArray(produk)) {
        for (const p of produk) {
          await conn.query(
            `INSERT INTO produk (id, jenis_id, nama, kategori, kategori_barang, tipe_stok, catatan, sumber_id, mode_stok, prefix_id, pola_id, roll_length_default, id_dikunci, aktif)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE nama = VALUES(nama), kategori = VALUES(kategori), kategori_barang = VALUES(kategori_barang), tipe_stok = VALUES(tipe_stok), sumber_id = VALUES(sumber_id), mode_stok = VALUES(mode_stok), prefix_id = VALUES(prefix_id), pola_id = VALUES(pola_id), roll_length_default = VALUES(roll_length_default), aktif = VALUES(aktif)`,
            [
              p.id,
              p.jenis_id,
              p.nama,
              p.kategori || 'fast_moving',
              p.kategori_barang || 'Barang Habis Pakai',
              p.tipe_stok || 'unit',
              p.catatan || null,
              p.sumber_id || 'scan_sn',
              p.mode_stok || 'per_id',
              p.prefix_id || null,
              p.pola_id || null,
              p.roll_length_default ?? null,
              p.id_dikunci ? 1 : 0,
              p.aktif !== undefined ? (p.aktif ? 1 : 0) : 1
            ]
          );
        }
      }

      if (Array.isArray(boxes)) {
        for (const b of boxes) {
          await conn.query(
            `INSERT INTO box (id, kode, keterangan, aktif)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE keterangan = VALUES(keterangan), aktif = VALUES(aktif)`,
            [b.id, b.kode, b.keterangan || null, b.aktif !== undefined ? (b.aktif ? 1 : 0) : 1]
          );
        }
      }

      if (Array.isArray(items)) {
        for (const it of items) {
          const prodId = it.produk_id ?? it.tipe_id;
          if (it.kode_id && prodId && it.box_id) {
            await conn.query(
              `INSERT INTO item (id, kode_id, produk_id, box_id, status, kondisi, catatan_kondisi, length_initial, length_remaining, roll_status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE status = VALUES(status), box_id = VALUES(box_id), kondisi = VALUES(kondisi), length_remaining = VALUES(length_remaining), roll_status = VALUES(roll_status)`,
              [
                it.id,
                it.kode_id,
                prodId,
                it.box_id,
                it.status || 'aktif',
                it.kondisi || 'Baik',
                it.catatan_kondisi || null,
                it.length_initial ?? null,
                it.length_remaining ?? null,
                it.roll_status ?? null
              ]
            );
          }
        }
      }

      if (Array.isArray(stokJumlah)) {
        for (const sj of stokJumlah) {
          const prodId = sj.produk_id ?? sj.tipe_id;
          if (!prodId || !sj.box_id) continue;
          await conn.query(
            `INSERT INTO stok_jumlah (produk_id, box_id, jumlah)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE jumlah = VALUES(jumlah)`,
            [prodId, sj.box_id, Number(sj.jumlah || 0)]
          );
        }
      }

      return {
        success: true,
        message: 'Pemulihan data inventori kanonis berhasil diselesaikan.',
        counts: {
          products: Array.isArray(produk) ? produk.length : 0,
          boxes: Array.isArray(boxes) ? boxes.length : 0,
          items: Array.isArray(items) ? items.length : 0,
          stokJumlah: Array.isArray(stokJumlah) ? stokJumlah.length : 0
        }
      };
    });

    await syncPostgresSequences();
    return result;
  }

  /**
   * Inisialisasi backup harian terjadwal (Setiap 24 jam)
   */
  static initDailyBackupCron() {
    setInterval(async () => {
      try {
        const res = await this.createInventoryBackup('scheduled-daily-cron');
        console.log(`[Backup Service] Backup harian inventori berhasil dibuat: ${res.filename}`);
      } catch (err) {
        console.error('[Backup Service Error]:', err);
      }
    }, 24 * 3600 * 1000);
  }
}
