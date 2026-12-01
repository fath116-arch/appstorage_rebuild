/**
 * Jenis (Kategori) & Batch Labeling handlers for CatalogService
 */

import { executeQuery, runTransaction } from '../../db/database';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../../utils/demoMode';
import { ActivityLogService } from '../activityLogService';
import { TrashService } from '../trashService';
import { listAtributByJenis } from './atributHandlers';
import {
  canDeleteProduk,
  deleteProduk,
  listProduk,
  moveProdukToCategory
} from './produkHandlers';
import { listTipeByProduk } from './tipeHandlers';
import { InsertResultRow, Jenis, validateBulkDeleteIds } from './typesAndShared';

export async function listJenis(): Promise<Jenis[]> {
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
    j.atributs = await listAtributByJenis(j.id);
  }

  return list;
}

export async function getJenisById(id: number): Promise<Jenis | null> {
  const rows = await executeQuery<Jenis>('SELECT * FROM jenis WHERE id = ?', [id]);
  if (!rows || rows.length === 0) return null;
  const j = rows[0];
  j.atributs = await listAtributByJenis(id);
  return j;
}

export async function createJenis(
  input: {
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
  },
  userId: string
): Promise<Jenis> {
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

    const created = await getJenisById(jenisId);
    return created!;
  });
}

export async function updateJenis(
  id: number,
  input: {
    nama: string;
    sumber_id_bawaan?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    prefix_id_bawaan?: string;
  },
  userId: string
): Promise<Jenis> {
  const existing = await getJenisById(id);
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

  const updated = await getJenisById(id);
  return updated!;
}

export async function canDeleteJenis(
  id: number
): Promise<{ canDelete: boolean; message?: string; existing?: Jenis }> {
  const existing = await getJenisById(id);
  if (!existing || !existing.aktif) {
    return { canDelete: false, message: 'Kategori tidak ditemukan.' };
  }

  const prods = await executeQuery<{ id: number }>(
    'SELECT id FROM produk WHERE jenis_id = ? AND aktif = 1',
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

export async function deleteJenis(
  id: number,
  userId: string
): Promise<{ success: boolean; message: string }> {
  const check = await canDeleteJenis(id);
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
  return {
    success: true,
    message: `Kategori "${existing.nama}" berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
  };
}

export async function canDeleteJenisBulk(
  ids: number[]
): Promise<{ canDelete: boolean; message?: string; items: Jenis[] }> {
  return validateBulkDeleteIds(
    ids,
    'Pilih minimal 1 kategori untuk dihapus.',
    'Kategori',
    canDeleteJenis
  );
}

export async function deleteJenisBulk(
  ids: number[],
  userId: string
): Promise<{ success: boolean; deletedCount: number; message: string }> {
  const check = await canDeleteJenisBulk(ids);
  if (!check.canDelete) {
    return {
      success: false,
      deletedCount: 0,
      message: check.message || 'Kategori terpilih tidak dapat dihapus.'
    };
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

export async function canDeleteJenisWithOptions(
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
    const base = await canDeleteJenis(id);
    return { ...base, activeProductCount: base.canDelete ? 0 : undefined };
  }

  const existing = await getJenisById(id);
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
        message:
          'Pilih kategori tujuan yang valid untuk menampung produk sebelum menghapus kategori ini.'
      };
    }
    const targetJenis = await getJenisById(targetId);
    if (!targetJenis || !targetJenis.aktif) {
      return {
        canDelete: false,
        existing,
        message: 'Kategori tujuan tidak ditemukan atau tidak aktif.'
      };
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

  const blockers: string[] = [];
  for (const p of prods) {
    const prodCheck = await canDeleteProduk(p.id);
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

export async function deleteJenisWithOptions(
  id: number,
  userId: string,
  options?: { mode?: 'block' | 'move_products' | 'cascade'; target_jenis_id?: number }
): Promise<{
  success: boolean;
  message: string;
  movedCount?: number;
  deletedProductsCount?: number;
}> {
  const mode = options?.mode || 'block';
  if (mode === 'block') {
    return await deleteJenis(id, userId);
  }

  const check = await canDeleteJenisWithOptions(id, options);
  if (!check.canDelete || !check.existing) {
    return { success: false, message: check.message || 'Kategori tidak dapat dihapus.' };
  }
  const existing = check.existing;

  const prods = await executeQuery<{ id: number; nama: string }>(
    'SELECT id, nama FROM produk WHERE jenis_id = ? AND aktif = 1',
    [id]
  );

  if (mode === 'move_products') {
    const targetId = Number(options!.target_jenis_id);
    const movedIds = prods.map((p) => p.id);
    if (movedIds.length > 0) {
      await moveProdukToCategory(movedIds, targetId, userId);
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

  for (const p of prods) {
    await deleteProduk(p.id, userId);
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

export async function getLabelData(filters?: { jenis_id?: number }) {
  const jenisList = await listJenis();
  const result: Array<{
    id: string;
    nama: string;
    p: Array<[string, string]>;
  }> = [];

  for (const j of jenisList) {
    if (filters?.jenis_id && j.id !== filters.jenis_id) continue;
    const prods = await listProduk({ jenis_id: j.id });
    const pItems: Array<[string, string]> = [];

    for (const p of prods) {
      const tipes = await listTipeByProduk(p.id, {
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
