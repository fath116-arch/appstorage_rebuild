/**
 * Data Consolidation & Historical Timestamp Audit Service (v1.4.0 Produk-Only)
 * Migrates legacy SQL items/transactions once (if present in pre-v2 DBs) into the single canonical model
 * (jenis -> produk -> item / stok_jumlah -> transaksi / transaksi_detail).
 * Fresh databases stay completely clean with zero pre-seeded boxes, catalog items, or sample data.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { executeQuery, memoryStore } from '../db/database';
import { toMysqlUtcDatetime, toMysqlUtcSeconds } from '../utils/timezone';

export interface ConsolidationSummary {
  alreadyConsolidated: boolean;
  totalSuccess: number;
  totalFailed: number;
  backupCreated?: string;
}

export class DataConsolidationService {
  private static categoryToJenisMap: Record<
    string,
    { nama: string; prefix: string; sumber: 'tanpa_id' | 'otomatis' | 'scan_sn' | 'manual' }
  > = {
    'cat-cables': { nama: 'Kabel & Konektor', prefix: 'CAB', sumber: 'tanpa_id' },
    'cat-network': { nama: 'Perangkat Jaringan', prefix: 'NET', sumber: 'scan_sn' },
    'cat-hardware': { nama: 'Hardware & Komponen PC', prefix: 'HW', sumber: 'otomatis' },
    'cat-cctv': { nama: 'CCTV & Keamanan', prefix: 'SEC', sumber: 'scan_sn' },
    'cat-tools': { nama: 'Alat Kerja & Consumable', prefix: 'TLS', sumber: 'tanpa_id' },
    'cat-peripheral': { nama: 'Periferal & Aksesori', prefix: 'PER', sumber: 'tanpa_id' }
  };

  /**
   * Backs up legacy SQL tables if present and consolidates only real pre-existing legacy rows.
   * Does NOT inject dummy items or boxes on a fresh database startup.
   */
  static async consolidateAll(): Promise<ConsolidationSummary> {
    const summary: ConsolidationSummary = {
      alreadyConsolidated: false,
      totalSuccess: 0,
      totalFailed: 0
    };

    try {
      const checkSettings = await executeQuery<any>(
        'SELECT nilai FROM pengaturan WHERE kunci = ?',
        ['SINGLE_MODEL_CONSOLIDATION_DONE']
      );
      if (checkSettings && checkSettings.length > 0 && checkSettings[0].nilai === 'true') {
        summary.alreadyConsolidated = true;
        return summary;
      }

      // Check only actual legacy SQL tables (do NOT fall back to items_seed.json)
      let legacyItems: any[] = [];
      let legacyTxs: any[] = [];
      try {
        legacyItems = await executeQuery<any>('SELECT * FROM items WHERE is_deleted = FALSE');
        legacyTxs = await executeQuery<any>('SELECT * FROM transactions ORDER BY created_at ASC');
        if (legacyItems.length > 0 || legacyTxs.length > 0) {
          const { PROJECT_ROOT_DIR } = await import('../db/database');
          const backupsDir = path.resolve(PROJECT_ROOT_DIR, 'backups');
          if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });
          const backupPath = path.join(backupsDir, `pre_unification_snapshot_${Date.now()}.json`);
          fs.writeFileSync(
            backupPath,
            JSON.stringify({ exportedAt: new Date().toISOString(), items: legacyItems, transactions: legacyTxs }, null, 2),
            'utf-8'
          );
          summary.backupCreated = backupPath;
        }
      } catch {
        // Legacy tables may not exist in fresh installations
      }

      if (legacyItems.length > 0 || legacyTxs.length > 0) {
        const existingBoxes = await executeQuery<any>('SELECT * FROM box WHERE kode = "BOX-A-01"');
        let defaultBoxId = 'box-1';
        if (!existingBoxes || existingBoxes.length === 0) {
          await executeQuery(
            'INSERT INTO box (id, kode, keterangan, aktif) VALUES (?, ?, ?, 1)',
            ['box-1', 'BOX-A-01', 'Gudang Utama - Rak A-01']
          );
        } else {
          defaultBoxId = existingBoxes[0].id;
        }

        const skuToProdukMap: Record<string, number> = {};

        for (const item of legacyItems) {
          try {
            const sku = String(item.sku).trim().toUpperCase();
            const itemName = String(item.name).trim();
            const unit = (item.unit || 'pcs').trim().toLowerCase();
            const initialStock = Math.max(0, Number(item.quantity || 0));
            const categoryId = item.category_id || 'cat-cables';
            const jenisMeta = this.categoryToJenisMap[categoryId] || {
              nama: 'Kabel & Konektor',
              prefix: 'CAB',
              sumber: 'tanpa_id'
            };

            let jenisId: number;
            const existingJenis = await executeQuery<any>('SELECT id FROM jenis WHERE LOWER(nama) = LOWER(?)', [jenisMeta.nama]);
            if (existingJenis && existingJenis.length > 0) {
              jenisId = Number(existingJenis[0].id);
            } else {
              const jRes: any = await executeQuery(
                'INSERT INTO jenis (nama, sumber_id_bawaan, prefix_id_bawaan, aktif) VALUES (?, ?, ?, 1)',
                [jenisMeta.nama, jenisMeta.sumber, jenisMeta.prefix]
              );
              jenisId = Number(jRes.insertId || jRes.id || memoryStore.jenis.size);
            }

            let produkId: number;
            const existingProd = await executeQuery<any>(
              'SELECT id FROM produk WHERE LOWER(nama) = LOWER(?) AND jenis_id = ?',
              [itemName, jenisId]
            );
            if (existingProd && existingProd.length > 0) {
              produkId = Number(existingProd[0].id);
            } else {
              const kategoriBarang = categoryId === 'cat-tools' ? 'Alat' : 'Barang Habis Pakai';
              const pRes: any = await executeQuery(
                `INSERT INTO produk (jenis_id, nama, kategori, kategori_barang, tipe_stok, catatan, sumber_id, mode_stok, prefix_id, pola_id, id_dikunci, aktif, dibuat_oleh)
                 VALUES (?, ?, ?, ?, ?, ?, 'tanpa_id', 'jumlah', ?, NULL, 0, 1, 'system')`,
                [jenisId, itemName, 'fast_moving', kategoriBarang, unit, item.specs || null, sku]
              );
              produkId = Number(pRes.insertId || pRes.id || memoryStore.produk.size);
            }

            skuToProdukMap[sku] = produkId;
            skuToProdukMap[item.id] = produkId;

            const existingSj = await executeQuery<any>(
              'SELECT jumlah FROM stok_jumlah WHERE produk_id = ? AND box_id = ?',
              [produkId, defaultBoxId]
            );
            if (!existingSj || existingSj.length === 0) {
              await executeQuery(
                'INSERT INTO stok_jumlah (produk_id, box_id, jumlah) VALUES (?, ?, ?)',
                [produkId, defaultBoxId, initialStock]
              );
            }

            const txId = `tx-init-${produkId}`;
            const existingCanonical = await executeQuery<any>('SELECT id FROM transaksi WHERE id = ?', [txId]);
            if (!existingCanonical || existingCanonical.length === 0) {
              const nowDate = new Date();
              const nowUtc = toMysqlUtcDatetime(nowDate);
              const nowWaktuSql = toMysqlUtcSeconds(nowDate);
              const aktId = `AKT-INIT-${String(produkId).padStart(4, '0')}`;
              await executeQuery(
                `INSERT INTO transaksi (
                  id, id_aktivitas, aksi, pelaku_id, actor_id, actor_nama,
                  recorded_by_id, recorded_by_nama, is_on_behalf, on_behalf_reason,
                  penyetuju_id, box_asal, box_tujuan, catatan,
                  waktu, occurred_at, recorded_at, correction_of_id,
                  reference_type, reference_number, recipient_destination, qty_total, tipe_mutasi
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, NULL, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
                [
                  txId,
                  aktId,
                  'saldo_awal',
                  'system',
                  'system',
                  'Sistem Inventori',
                  'system',
                  'Sistem Inventori',
                  'BOX-A-01',
                  `Saldo awal katalog (${initialStock} ${unit})`,
                  nowWaktuSql,
                  nowUtc,
                  nowUtc,
                  'SALDO_AWAL',
                  `SALDO-AWAL-${sku}`,
                  item.location || 'BOX-A-01',
                  initialStock,
                  'MASUK'
                ]
              );

              await executeQuery(
                `INSERT INTO transaksi_detail (transaksi_id, produk_id, item_id, kode_id, nama_snapshot, jumlah, status_sebelum, status_sesudah)
                 VALUES (?, ?, NULL, ?, ?, ?, NULL, 'aktif')`,
                [txId, produkId, sku, itemName, initialStock]
              );
            }

            summary.totalSuccess++;
          } catch {
            summary.totalFailed++;
          }
        }

        for (const ltx of legacyTxs) {
          if (ltx.reference_type === 'SALDO_AWAL') continue;
          const canonicalId = `tx-leg-${ltx.id}`;
          const dup = await executeQuery<any>('SELECT id FROM transaksi WHERE id = ?', [canonicalId]);
          if (dup && dup.length > 0) continue;

          const produkId = ltx.produk_id || skuToProdukMap[String(ltx.sku || '').toUpperCase()] || skuToProdukMap[ltx.item_id] || null;
          const isOut = ltx.type === 'OUT' || ltx.tipe_mutasi === 'KELUAR';
          const tsDate = ltx.created_at || new Date();
          const ts = toMysqlUtcDatetime(tsDate);
          const tsWaktuSql = toMysqlUtcSeconds(tsDate);
          const aktId = `AKT-HIS-${crypto.createHash('md5').update(String(ltx.id)).digest('hex').slice(0, 8).toUpperCase()}`;

          await executeQuery(
            `INSERT INTO transaksi (
              id, id_aktivitas, aksi, pelaku_id, actor_id, actor_nama,
              recorded_by_id, recorded_by_nama, is_on_behalf, on_behalf_reason,
              penyetuju_id, box_asal, box_tujuan, catatan,
              waktu, occurred_at, recorded_at, correction_of_id,
              reference_type, reference_number, recipient_destination, qty_total, tipe_mutasi
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
            [
              canonicalId,
              aktId,
              isOut ? 'barang_keluar_jumlah' : 'tambah_stok_jumlah',
              ltx.user_id || 'system',
              ltx.user_id || 'system',
              ltx.performed_by || 'Admin',
              ltx.user_id || 'system',
              ltx.performed_by || 'Admin',
              isOut ? (ltx.recipient_destination || 'Gudang') : null,
              !isOut ? (ltx.recipient_destination || 'BOX-A-01') : null,
              ltx.notes || `${ltx.reference_type || 'MUTASI'} ${ltx.reference_number || ''}`.trim(),
              tsWaktuSql,
              ts,
              ts,
              ltx.reference_type || 'MANUAL',
              ltx.reference_number || '',
              ltx.recipient_destination || '',
              Number(ltx.quantity || 1),
              isOut ? 'KELUAR' : 'MASUK'
            ]
          );

          await executeQuery(
            `INSERT INTO transaksi_detail (transaksi_id, produk_id, item_id, kode_id, nama_snapshot, jumlah, status_sebelum, status_sesudah)
             VALUES (?, ?, NULL, ?, ?, ?, ?, ?)`,
            [
              canonicalId,
              produkId,
              ltx.sku || null,
              ltx.nama_barang || ltx.item_name || 'Barang IT',
              Number(ltx.quantity || 1),
              isOut ? 'aktif' : null,
              isOut ? 'keluar' : 'aktif'
            ]
          );
        }
      }

      await executeQuery(
        `INSERT INTO pengaturan (kunci, nilai, keterangan) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)`,
        ['SINGLE_MODEL_CONSOLIDATION_DONE', 'true', 'Penanda konsolidasi ke model data tunggal selesai']
      );

      await executeQuery(
        `INSERT INTO pengaturan (kunci, nilai, keterangan) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)`,
        ['V2_LEGACY_MIGRATION_DONE', 'true', 'Backward-compat flag']
      );

      return summary;
    } catch (err) {
      console.error('[DataConsolidationService Error]:', err);
      return summary;
    }
  }
}
