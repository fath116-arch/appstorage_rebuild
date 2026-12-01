/**
 * Produk handlers for CatalogService
 */

import { executeQuery, runTransaction } from '../../db/database';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../../utils/demoMode';
import { ActivityLogService } from '../activityLogService';
import { TrashService } from '../trashService';
import { WhatsappAlertService } from '../whatsappAlertService';
import { listTipeByProduk } from './tipeHandlers';
import {
  computeTipeStockSummary,
  findActiveProdukHeader,
  InsertResultRow,
  Jenis,
  Produk,
  renameArchivedCollisions,
  TotalCountRow,
  validateBulkDeleteIds
} from './typesAndShared';

export async function listProduk(filters?: {
  jenis_id?: number;
  kategori?: string;
  kategori_barang?: string;
  search?: string;
}): Promise<Produk[]> {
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

    const tipes = await executeQuery<{ id: number }>(
      `SELECT id FROM tipe WHERE produk_id = ? AND aktif = 1${demoModeSqlPredicate(undefined, showDemo)}`,
      [pId]
    );
    let totalAvailable = 0;
    let totalRusak = 0;

    for (const t of tipes) {
      const summary = await computeTipeStockSummary(Number(t.id));
      totalAvailable += summary.stok_tersedia;
      totalRusak += summary.stok_rusak;
    }

    p.total_stok = totalAvailable;
    p.stok_rusak = totalRusak;
    p.total_tipe = Number(p.total_tipe || tipes.length);
  }

  return prods;
}

export async function listProdukWithFullDetails(filters?: {
  jenis_id?: number;
  kategori_id?: number;
  kategori?: string;
  kategori_barang?: string;
  search?: string;
  status?: string;
}): Promise<Produk[]> {
  const jId = filters?.jenis_id || filters?.kategori_id;
  const prods = await listProduk({
    jenis_id: jId,
    kategori: filters?.kategori,
    kategori_barang: filters?.kategori_barang,
    search: filters?.search
  });

  const enrichedProducts: Produk[] = [];

  for (const p of prods) {
    const tipes = await listTipeByProduk(p.id);

    let allOutOfStock = true;
    let hasLowStockOrOutOfStock = false;

    for (const t of tipes) {
      const threshold = await WhatsappAlertService.resolveThreshold(p.id, t.id);
      t.threshold = threshold;

      const available = t.stok_tersedia ?? 0;
      if (available > 0) {
        allOutOfStock = false;
      }

      if (available === 0) {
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

export async function getProdukById(id: number): Promise<Produk | null> {
  const prod = await findActiveProdukHeader(id);
  if (!prod) return null;
  prod.kategori_barang = prod.kategori_barang || 'Barang Habis Pakai';
  prod.tipe_stok = prod.tipe_stok || 'unit';
  prod.tipes = await listTipeByProduk(id);
  return prod;
}

export async function createProduk(
  input: {
    jenis_id: number;
    nama: string;
    kategori: 'fast_moving' | 'recycle';
    kategori_barang?: 'Alat' | 'Barang Habis Pakai';
    tipe_stok?: string;
    catatan?: string;
    stok_awal?: number;
  },
  userId: string
): Promise<Produk> {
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

    const boxes = await executeQuery<{ id: string; kode?: string }>(
      'SELECT id, kode FROM box WHERE kode = "BOX-A-01"'
    );
    const boxId = boxes && boxes.length > 0 ? boxes[0].id : 'box-1';
    const boxKode = boxes && boxes.length > 0 && boxes[0].kode ? boxes[0].kode : 'BOX-A-01';

    await executeQuery(`INSERT INTO stok_jumlah (tipe_id, box_id, jumlah) VALUES (?, ?, ?)`, [
      tipeId,
      boxId,
      stokAwal
    ]);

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

  const created = await getProdukById(prodId);
  return created!;
}

export async function updateProduk(
  id: number,
  input: {
    nama: string;
    kategori: 'fast_moving' | 'recycle';
    kategori_barang?: 'Alat' | 'Barang Habis Pakai';
    tipe_stok?: string;
    catatan?: string;
  },
  userId: string
): Promise<Produk> {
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

  const updated = await getProdukById(id);
  return updated!;
}

export async function getTipeStokSuggestions(): Promise<string[]> {
  const rows = await executeQuery<{ tipe_stok: string }>(
    'SELECT DISTINCT tipe_stok FROM produk WHERE tipe_stok IS NOT NULL AND tipe_stok != ""'
  );
  const existing = rows.map((r) => String(r.tipe_stok).toLowerCase().trim());
  const defaults = ['unit', 'roll', 'pcs', 'meter', 'box', 'pack', 'set'];
  return Array.from(new Set([...defaults, ...existing]));
}

export async function canDeleteProduk(
  id: number
): Promise<{ canDelete: boolean; message?: string; existing?: Produk }> {
  const existing = await getProdukById(id);
  if (!existing || !existing.aktif) {
    return { canDelete: false, message: 'Produk tidak ditemukan.' };
  }

  const itemRows = await executeQuery<TotalCountRow>(
    `SELECT COUNT(*) as total
     FROM item i
     JOIN tipe t ON i.tipe_id = t.id
     WHERE t.produk_id = ? AND i.status IN ('aktif', 'dipesan')`,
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

export async function deleteProduk(
  id: number,
  userId: string
): Promise<{ success: boolean; message: string }> {
  const check = await canDeleteProduk(id);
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
  return {
    success: true,
    message: `Produk "${existing.nama}" berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
  };
}

export async function canDeleteProdukBulk(
  ids: number[]
): Promise<{ canDelete: boolean; message?: string; items: Produk[] }> {
  return validateBulkDeleteIds(
    ids,
    'Pilih minimal 1 produk untuk dihapus.',
    'Produk',
    canDeleteProduk
  );
}

export async function deleteProdukBulk(
  ids: number[],
  userId: string
): Promise<{ success: boolean; deletedCount: number; message: string }> {
  const check = await canDeleteProdukBulk(ids);
  if (!check.canDelete) {
    return {
      success: false,
      deletedCount: 0,
      message: check.message || 'Produk terpilih tidak dapat dihapus.'
    };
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

export async function moveProdukToCategory(
  produkIds: number[],
  targetJenisId: number,
  userId: string
): Promise<{ success: boolean; movedCount: number; message: string }> {
  const uniqueIds = Array.from(
    new Set(produkIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))
  );
  if (uniqueIds.length === 0) {
    throw new Error('Pilih minimal 1 produk untuk dipindahkan.');
  }

  const jenisRows = await executeQuery<Jenis>('SELECT * FROM jenis WHERE id = ?', [targetJenisId]);
  const targetJenis = jenisRows && jenisRows.length > 0 ? jenisRows[0] : null;
  if (!targetJenis || !targetJenis.aktif) {
    throw new Error(`Kategori tujuan #${targetJenisId} tidak ditemukan atau tidak aktif.`);
  }

  const productsToMove: Produk[] = [];
  for (const pid of uniqueIds) {
    const prod = await getProdukById(pid);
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
      throw new Error(`Produk dengan nama "${prod.nama}" sudah ada di kategori "${targetJenis.nama}".`);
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
      await renameArchivedCollisions(
        conn,
        'produk',
        'nama',
        'SELECT id, nama FROM produk WHERE jenis_id = ? AND LOWER(nama) = LOWER(?) AND aktif = 0',
        [targetJenisId, prod.nama]
      );
      await conn.query('UPDATE produk SET jenis_id = ? WHERE id = ?', [targetJenisId, prod.id]);
    }

    await ActivityLogService.recordActivity(
      {
        aksi: 'pindah_produk_kategori',
        pelaku_id: userId,
        catatan: `Memindahkan ${productsToMove.length} produk (${productsToMove.map((p) => p.nama).join(', ')}) ke kategori "${targetJenis.nama}"`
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
