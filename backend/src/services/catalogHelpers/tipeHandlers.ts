/**
 * Tipe (Varian Produk) handlers for CatalogService
 */

import { executeQuery, runTransaction } from '../../db/database';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../../utils/demoMode';
import { ActivityLogService } from '../activityLogService';
import { TrashService } from '../trashService';
import { addAtributOpsi, listAtributByJenis } from './atributHandlers';
import {
  Atribut,
  computeTipeStockSummary,
  findActiveProdukHeader,
  formatAttributeValue,
  InsertResultRow,
  ListTipeOptions,
  NilaiAtributInput,
  renameArchivedCollisions,
  Tipe,
  TipeBoxDistribution,
  TipeHistoryEntry,
  TipeNilaiRow,
  TipeNilaiView,
  TotalCountRow,
  validateBulkDeleteIds
} from './typesAndShared';

export function generateTipeName(atributs: Atribut[], values: NilaiAtributInput[]): string {
  const nameParts: string[] = [];
  const sortedAtributs = [...atributs].sort((a, b) => a.urutan - b.urutan);

  for (const a of sortedAtributs) {
    if (!a.masuk_nama) continue;

    const val = values.find((v) => v.atribut_id === a.id);
    if (!val) continue;

    const opsiNilai =
      val.opsi_baru ||
      (val.opsi_id && a.opsi ? a.opsi.find((o) => o.id === val.opsi_id)?.nilai : undefined) ||
      null;

    const formatted = formatAttributeValue(a.tipe_isian, {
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

export async function getBoxDistributionForTipe(tipeId: number): Promise<TipeBoxDistribution[]> {
  const showDemo = await isDemoModeEnabled();
  const itemBoxes = await executeQuery<TipeBoxDistribution>(
    `SELECT b.id as box_id, b.kode as box_kode, b.keterangan as box_keterangan, COUNT(i.id) as jumlah
     FROM item i
     JOIN box b ON i.box_id = b.id
     WHERE i.tipe_id = ? AND i.status = 'aktif'${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('b', showDemo)}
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
    boxMap[ib.box_id] = {
      box_id: ib.box_id,
      box_kode: ib.box_kode,
      box_keterangan: ib.box_keterangan,
      jumlah: Number(ib.jumlah)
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

export async function getNilaiAtributTipe(tipeId: number): Promise<TipeNilaiView[]> {
  const rows = await executeQuery<TipeNilaiRow>(
    `SELECT tn.*, a.nama as atribut_nama, a.tipe_isian, a.satuan, ao.nilai as opsi_nilai
     FROM tipe_nilai tn
     JOIN atribut a ON tn.atribut_id = a.id
     LEFT JOIN atribut_opsi ao ON tn.opsi_id = ao.id
     WHERE tn.tipe_id = ?
     ORDER BY a.urutan ASC`,
    [tipeId]
  );

  return rows.map((r) => ({
    atribut_id: r.atribut_id,
    atribut_nama: r.atribut_nama,
    tipe_isian: r.tipe_isian,
    satuan: r.satuan,
    nilai_tampil: formatAttributeValue(r.tipe_isian, {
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

export async function listTipeByProduk(
  produkId: number,
  options: ListTipeOptions = {}
): Promise<Tipe[]> {
  const {
    includeHistory = true,
    includeBoxDistribution = true,
    includeAttributes = true,
    includeStock = true
  } = options;

  const showDemo = await isDemoModeEnabled();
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
      t.nilai_atribut = await getNilaiAtributTipe(t.id);
    }

    if (includeStock) {
      const stockSummary = await computeTipeStockSummary(t.id);
      t.stok_tersedia = stockSummary.stok_tersedia;
      t.stok_dipesan = stockSummary.stok_dipesan;
      t.stok_rusak = stockSummary.stok_rusak;
      t.stok_total = stockSummary.stok_total;
      t.stok_per_kondisi = stockSummary.stok_per_kondisi;
    }

    if (includeBoxDistribution) {
      t.sebaran_box = await getBoxDistributionForTipe(t.id);
    }

    if (includeHistory) {
      t.riwayat_terakhir = await executeQuery<TipeHistoryEntry>(
        `SELECT tr.id_aktivitas, tr.aksi, COALESCE(tr.occurred_at, tr.waktu) as waktu, tr.catatan,
                COALESCE(tr.actor_nama, u.name) as nama_pelaku, td.jumlah, td.kode_id, td.status_sebelum, td.status_sesudah
         FROM transaksi_detail td
         JOIN transaksi tr ON td.transaksi_id = tr.id
         LEFT JOIN users u ON COALESCE(tr.actor_id, tr.pelaku_id) = u.id
         WHERE td.tipe_id = ?${demoModeSqlPredicate('tr', showDemo)}${demoModeSqlPredicate('td', showDemo)}
         ORDER BY COALESCE(tr.occurred_at, tr.waktu) DESC
         LIMIT 5`,
        [t.id]
      );
    }
  }

  return tipes;
}

export async function getTipeById(id: number): Promise<Tipe | null> {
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
  t.nilai_atribut = await getNilaiAtributTipe(id);

  const stockSummary = await computeTipeStockSummary(t.id);
  t.stok_tersedia = stockSummary.stok_tersedia;
  t.stok_rusak = stockSummary.stok_rusak;
  t.stok_total = stockSummary.stok_total;
  t.stok_per_kondisi = stockSummary.stok_per_kondisi;

  return t;
}

function validateRegexPattern(polaId?: string): string | null {
  if (!polaId || polaId.trim().length === 0) return null;
  const trimmed = polaId.trim();
  try {
    new RegExp(trimmed);
    return trimmed;
  } catch {
    throw new Error(`Pola Regex "${trimmed}" tidak valid.`);
  }
}

export async function createTipe(
  input: {
    produk_id: number;
    nama_tipe?: string;
    catatan?: string;
    sumber_id?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    prefix_id?: string;
    pola_id?: string;
    nilai_atribut?: NilaiAtributInput[];
  },
  userId: string
): Promise<Tipe> {
  const prod = await findActiveProdukHeader(input.produk_id);
  if (!prod || !prod.aktif) {
    throw new Error(`Produk #${input.produk_id} tidak ditemukan.`);
  }

  const manualName = input.nama_tipe ? input.nama_tipe.trim() : '';
  const nilaiAtributList = Array.isArray(input.nilai_atribut) ? input.nilai_atribut : [];

  let finalTipeName = manualName;
  if (!finalTipeName) {
    const atributs = await listAtributByJenis(prod.jenis_id);
    if (atributs.length > 0 && Array.isArray(input.nilai_atribut)) {
      for (const a of atributs) {
        if (a.wajib) {
          const val = nilaiAtributList.find((v) => v.atribut_id === a.id);
          const hasVal =
            val &&
            (val.nilai_angka !== undefined ||
              val.opsi_id !== undefined ||
              (val.opsi_baru && val.opsi_baru.trim().length > 0) ||
              (val.nilai_teks && val.nilai_teks.trim().length > 0));
          if (!hasVal) {
            throw new Error(`Atribut wajib "${a.nama}" belum diisi.`);
          }
        }
      }
      for (const v of nilaiAtributList) {
        if (v.opsi_baru && v.opsi_baru.trim().length > 0) {
          const added = await addAtributOpsi(v.atribut_id, v.opsi_baru.trim());
          v.opsi_id = added.id;
        }
      }
      finalTipeName = generateTipeName(atributs, nilaiAtributList);
    } else {
      throw new Error('Nama varian tipe wajib diisi.');
    }
  }

  const validPola = validateRegexPattern(input.pola_id);

  const duplicate = await executeQuery<{ id: number }>(
    'SELECT id FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND aktif = 1',
    [input.produk_id, finalTipeName]
  );
  if (duplicate && duplicate.length > 0) {
    throw new Error(`Tipe "${finalTipeName}" sudah terdaftar untuk produk "${prod.nama}".`);
  }

  const sumberId = input.sumber_id || 'manual';
  const modeStok = sumberId === 'tanpa_id' ? 'jumlah' : 'per_id';

  return await runTransaction(async (conn) => {
    await renameArchivedCollisions(
      conn,
      'tipe',
      'nama_tipe',
      'SELECT id, nama_tipe FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND aktif = 0',
      [input.produk_id, finalTipeName]
    );

    const res = (await conn.query(
      `INSERT INTO tipe (produk_id, nama_tipe, catatan, sumber_id, mode_stok, prefix_id, pola_id, id_dikunci, aktif)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)`,
      [
        input.produk_id,
        finalTipeName,
        input.catatan || null,
        sumberId,
        modeStok,
        input.prefix_id || null,
        validPola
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

    await ActivityLogService.recordActivity(
      {
        aksi: 'tambah_tipe',
        pelaku_id: userId,
        catatan: `Menambahkan Tipe varian baru "${finalTipeName}" pada produk "${prod.nama}"`
      },
      conn
    );

    const created = await getTipeById(tipeId);
    return created!;
  });
}

export async function updateAturanId(
  tipeId: number,
  input: {
    nama_tipe?: string;
    sumber_id: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    prefix_id?: string;
    pola_id?: string;
    alasan: string;
  },
  userId: string
): Promise<Tipe> {
  const existing = await getTipeById(tipeId);
  if (!existing) {
    throw new Error(`Tipe #${tipeId} tidak ditemukan.`);
  }

  const nextNamaTipe = input.nama_tipe !== undefined ? input.nama_tipe.trim() : existing.nama_tipe;
  if (!nextNamaTipe) {
    throw new Error('Nama varian tipe tidak boleh kosong.');
  }

  const validPola = validateRegexPattern(input.pola_id);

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

  const modeStok = input.sumber_id === 'tanpa_id' ? 'jumlah' : 'per_id';

  await runTransaction(async (conn) => {
    if (nextNamaTipe !== existing.nama_tipe) {
      await renameArchivedCollisions(
        conn,
        'tipe',
        'nama_tipe',
        'SELECT id, nama_tipe FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND id != ? AND aktif = 0',
        [existing.produk_id, nextNamaTipe, tipeId]
      );
    }

    await conn.query(
      `UPDATE tipe SET nama_tipe = ?, sumber_id = ?, mode_stok = ?, prefix_id = ?, pola_id = ? WHERE id = ?`,
      [nextNamaTipe, input.sumber_id, modeStok, input.prefix_id || null, validPola, tipeId]
    );

    const renameNote =
      nextNamaTipe !== existing.nama_tipe ? `Nama: "${existing.nama_tipe}" -> "${nextNamaTipe}", ` : '';
    await ActivityLogService.recordActivity(
      {
        aksi: 'koreksi_aturan_id',
        pelaku_id: userId,
        catatan: `Koreksi Tipe & Aturan ID (${renameNote}Sumber: ${existing.sumber_id} -> ${input.sumber_id}): ${input.alasan}`
      },
      conn
    );
  });

  const updated = await getTipeById(tipeId);
  return updated!;
}

export async function moveTipeToProduk(
  tipeId: number,
  targetProdukId: number,
  userId: string
): Promise<{ success: boolean; message: string; type: Tipe }> {
  const existing = await getTipeById(tipeId);
  if (!existing || !existing.aktif) {
    throw new Error(`Varian tipe #${tipeId} tidak ditemukan atau tidak aktif.`);
  }

  const targetProduk = await findActiveProdukHeader(targetProdukId);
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
    await renameArchivedCollisions(
      conn,
      'tipe',
      'nama_tipe',
      'SELECT id, nama_tipe FROM tipe WHERE produk_id = ? AND LOWER(nama_tipe) = LOWER(?) AND id != ? AND aktif = 0',
      [targetProdukId, existing.nama_tipe, tipeId]
    );

    await conn.query('UPDATE tipe SET produk_id = ? WHERE id = ?', [targetProdukId, tipeId]);

    await ActivityLogService.recordActivity(
      {
        aksi: 'pindah_tipe_produk',
        pelaku_id: userId,
        catatan: `Memindahkan varian tipe "${existing.nama_tipe}" dari produk "${existing.produk_nama || existing.produk_id}" ke "${targetProduk.nama}"`
      },
      conn
    );
  });

  const updated = await getTipeById(tipeId);
  return {
    success: true,
    message: `Varian tipe "${existing.nama_tipe}" berhasil dipindahkan ke produk "${targetProduk.nama}".`,
    type: updated!
  };
}

export async function canDeleteTipe(
  id: number
): Promise<{ canDelete: boolean; message?: string; existing?: Tipe }> {
  const existing = await getTipeById(id);
  if (!existing || !existing.aktif) {
    return { canDelete: false, message: 'Varian tipe tidak ditemukan.' };
  }

  const itemRows = await executeQuery<TotalCountRow>(
    `SELECT COUNT(*) as total FROM item WHERE tipe_id = ? AND status IN ('aktif', 'dipesan')`,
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

export async function deleteTipe(
  id: number,
  userId: string
): Promise<{ success: boolean; message: string }> {
  const check = await canDeleteTipe(id);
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

export async function canDeleteTipeBulk(
  ids: number[]
): Promise<{ canDelete: boolean; message?: string; items: Tipe[] }> {
  return validateBulkDeleteIds(
    ids,
    'Pilih minimal 1 varian tipe untuk dihapus.',
    'Tipe',
    canDeleteTipe
  );
}

export async function deleteTipeBulk(
  ids: number[],
  userId: string
): Promise<{ success: boolean; deletedCount: number; message: string }> {
  const check = await canDeleteTipeBulk(ids);
  if (!check.canDelete) {
    return {
      success: false,
      deletedCount: 0,
      message: check.message || 'Varian tipe terpilih tidak dapat dihapus.'
    };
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
