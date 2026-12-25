/**
 * SN Mode Simplification Migration Service (v1.5.1)
 * Idempotently migrates legacy `manual` and `tanpa_id` (`jumlah`) records to `otomatis` (`per_id`),
 * keeping `roll_meter` (cable) products intact, and converting any positive `stok_jumlah` rows
 * into active `item` rows using template-generated Serial Numbers so no stock is lost.
 *
 * Works identically across MariaDB, PostgreSQL, and the local in-memory store.
 */

import crypto from 'node:crypto';
import { executeQuery, runTransaction } from '../db/database';
import { generateUniqueSNBatch } from '../utils/snGenerator';
import { getErrorMessage } from '../utils/errorUtils';

export interface SnModeMigrationResult {
  migratedJenis: number;
  migratedProduk: number;
  convertedStokRows: number;
  createdItems: number;
}

interface JenisMigrationRow {
  id: number;
  sumber_id_bawaan?: string | null;
}

interface ProdukMigrationRow {
  id: number;
  nama?: string | null;
  sumber_id?: string | null;
  mode_stok?: string | null;
  prefix_id?: string | null;
  pola_id?: string | null;
  is_demo?: number | boolean | null;
}

interface StokJumlahMigrationRow {
  produk_id: number;
  box_id: string;
  jumlah: number;
  reserved_qty?: number;
  is_demo?: number | boolean | null;
}

interface ExistingKodeRow {
  kode_id: string;
}

const DEFAULT_AUTO_SN_TEMPLATE = '^AUTO-[0-9A-Z]{8}$';

export function normalizeCanonicalSumberId(
  rawSumber?: unknown,
  modeStok?: unknown
): 'scan_sn' | 'otomatis' {
  const mode = String(modeStok ?? '').trim().toLowerCase();
  if (mode === 'roll_meter' || mode === 'roll' || mode === 'kabel' || mode === 'cable') {
    return 'otomatis';
  }
  const s = String(rawSumber ?? '').trim().toLowerCase();
  if (s === 'scan_sn') return 'scan_sn';
  return 'otomatis';
}

export class SnModeMigrationService {
  static async migrateLegacyModes(): Promise<SnModeMigrationResult> {
    const result: SnModeMigrationResult = {
      migratedJenis: 0,
      migratedProduk: 0,
      convertedStokRows: 0,
      createdItems: 0
    };

    try {
      await runTransaction(async (conn) => {
        // 1. Migrate jenis default source: manual / tanpa_id -> otomatis
        const allJenis = (await conn.query(
          'SELECT id, sumber_id_bawaan FROM jenis WHERE aktif = 1'
        )) as JenisMigrationRow[];
        for (const j of allJenis || []) {
          const raw = String(j.sumber_id_bawaan || '').trim().toLowerCase();
          if (raw === 'manual' || raw === 'tanpa_id' || !raw) {
            await conn.query('UPDATE jenis SET sumber_id_bawaan = ? WHERE id = ?', ['otomatis', Number(j.id)]);
            result.migratedJenis += 1;
          }
        }

        // 2. Migrate products: manual / tanpa_id / jumlah -> otomatis (per_id); keep roll_meter intact
        const allProduk = (await conn.query(
          'SELECT id, nama, sumber_id, mode_stok, prefix_id, pola_id, COALESCE(is_demo, 0) as is_demo FROM produk WHERE aktif = 1'
        )) as ProdukMigrationRow[];

        const existingKodeRows = (await conn.query('SELECT kode_id FROM item')) as ExistingKodeRow[];
        const existingCodesSet = new Set<string>();
        for (const r of existingKodeRows || []) {
          if (r.kode_id) existingCodesSet.add(String(r.kode_id).trim().toUpperCase());
        }

        const produkById = new Map<number, ProdukMigrationRow>();

        for (const p of allProduk || []) {
          const pId = Number(p.id);
          const rawMode = String(p.mode_stok || '').trim().toLowerCase();
          const rawSumber = String(p.sumber_id || '').trim().toLowerCase();
          const isCable = rawMode === 'roll_meter';

          const effectivePola =
            p.pola_id && String(p.pola_id).trim().length > 0
              ? String(p.pola_id).trim()
              : p.prefix_id && String(p.prefix_id).trim().length > 0
                ? `^${String(p.prefix_id).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')}-[0-9A-Z]{6}$`
                : DEFAULT_AUTO_SN_TEMPLATE;

          if (isCable) {
            if (rawSumber === 'manual' || rawSumber === 'tanpa_id' || !rawSumber) {
              await conn.query('UPDATE produk SET sumber_id = ? WHERE id = ?', ['otomatis', pId]);
              result.migratedProduk += 1;
            }
            produkById.set(pId, { ...p, sumber_id: 'otomatis', mode_stok: 'roll_meter', pola_id: p.pola_id || null });
            continue;
          }

          if (rawSumber === 'manual' || rawSumber === 'tanpa_id' || rawMode === 'jumlah' || !rawSumber) {
            await conn.query(
              'UPDATE produk SET sumber_id = ?, mode_stok = ?, pola_id = ? WHERE id = ?',
              ['otomatis', 'per_id', effectivePola, pId]
            );
            result.migratedProduk += 1;
            produkById.set(pId, { ...p, sumber_id: 'otomatis', mode_stok: 'per_id', pola_id: effectivePola });
          } else {
            produkById.set(pId, p);
          }
        }

        // 3. Convert any positive stok_jumlah rows for non-cable products into active SN items
        const sjRows = (await conn.query(
          'SELECT produk_id, box_id, jumlah, COALESCE(reserved_qty, 0) as reserved_qty, COALESCE(is_demo, 0) as is_demo FROM stok_jumlah WHERE jumlah > 0'
        )) as StokJumlahMigrationRow[];

        for (const sj of sjRows || []) {
          const prodId = Number(sj.produk_id);
          const prod = produkById.get(prodId);
          if (!prod || String(prod.mode_stok || '').toLowerCase() === 'roll_meter') {
            continue;
          }

          const qty = Math.floor(Number(sj.jumlah || 0));
          if (qty <= 0) continue;

          const template =
            prod.pola_id && String(prod.pola_id).trim().length > 0
              ? String(prod.pola_id).trim()
              : DEFAULT_AUTO_SN_TEMPLATE;
          const generatedCodes = generateUniqueSNBatch(template, qty, existingCodesSet, 1);
          const isDemoFlag = Number(sj.is_demo ?? prod.is_demo ?? 0) === 1 ? 1 : 0;

          for (const kode of generatedCodes) {
            const itemId = `item-mig-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
            await conn.query(
              `INSERT INTO item (id, kode_id, produk_id, box_id, status, kondisi, catatan_kondisi, is_demo)
               VALUES (?, ?, ?, ?, 'aktif', 'Baik', ?, ?)`,
              [itemId, kode, prodId, sj.box_id, 'Hasil migrasi otomatis dari stok jumlah', isDemoFlag]
            );
            result.createdItems += 1;
          }

          await conn.query('DELETE FROM stok_jumlah WHERE produk_id = ? AND box_id = ?', [prodId, sj.box_id]);
          result.convertedStokRows += 1;
        }
      });

      // Fallback double-check for standalone memory rows without throwing
      if (result.migratedJenis > 0 || result.migratedProduk > 0 || result.convertedStokRows > 0) {
        console.log(
          `[FieldOps Migration] v1.5.1 SN mode simplification: ${result.migratedJenis} jenis, ${result.migratedProduk} produk dimigrasikan ke otomatis; ${result.convertedStokRows} baris stok_jumlah dikonversi menjadi ${result.createdItems} item ber-SN.`
        );
      }
    } catch (err: unknown) {
      console.warn('[FieldOps Migration] Warning saat migrasi mode SN v1.5.1:', getErrorMessage(err));
    }

    return result;
  }

  /**
   * Utility for unit/smoke verification or direct invocation without circular imports.
   */
  static async listAllItemCodes(): Promise<Set<string>> {
    const rows = await executeQuery<ExistingKodeRow>('SELECT kode_id FROM item');
    const set = new Set<string>();
    for (const r of rows || []) {
      if (r.kode_id) set.add(String(r.kode_id).trim().toUpperCase());
    }
    return set;
  }
}
