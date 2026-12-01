/**
 * Atribut & Opsi handlers for CatalogService
 */

import { executeQuery, runTransaction } from '../../db/database';
import { ActivityLogService } from '../activityLogService';
import {
  Atribut,
  AtributOpsi,
  InsertResultRow,
  TotalCountRow,
  validateBulkDeleteIds
} from './typesAndShared';

export async function getAtributById(id: number): Promise<Atribut | null> {
  const rows = await executeQuery<Atribut>('SELECT * FROM atribut WHERE id = ?', [id]);
  if (!rows || rows.length === 0) return null;
  const a = rows[0];
  a.opsi =
    a.tipe_isian === 'pilihan'
      ? await executeQuery<AtributOpsi>(
          'SELECT * FROM atribut_opsi WHERE atribut_id = ? ORDER BY urutan ASC, id ASC',
          [a.id]
        )
      : [];
  return a;
}

export async function listAtributByJenis(jenisId: number): Promise<Atribut[]> {
  const atributs = await executeQuery<Atribut>(
    `SELECT * FROM atribut WHERE jenis_id = ? ORDER BY urutan ASC, id ASC`,
    [jenisId]
  );

  for (const a of atributs) {
    a.opsi =
      a.tipe_isian === 'pilihan'
        ? await executeQuery<AtributOpsi>(
            `SELECT * FROM atribut_opsi WHERE atribut_id = ? ORDER BY urutan ASC, id ASC`,
            [a.id]
          )
        : [];
  }

  return atributs;
}

export async function createAtribut(input: {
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
          opsiList.push({
            id: Number(oRes.insertId || oRes.id),
            atribut_id: atributId,
            nilai: val,
            urutan: i
          });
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

export async function updateAtribut(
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
  const existing = await getAtributById(id);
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
        .map((item) =>
          typeof item === 'string'
            ? { nilai: item.trim() }
            : { id: item.id, nilai: String(item.nilai || '').trim() }
        )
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

    await ActivityLogService.recordActivity(
      {
        aksi: 'ubah_atribut',
        pelaku_id: userId,
        catatan: `Memperbarui atribut "${cleanNama}" (${cleanKode}) pada Kategori #${existing.jenis_id}`
      },
      conn
    );
  });

  const updated = await getAtributById(id);
  return updated!;
}

export async function canDeleteAtribut(
  id: number
): Promise<{ canDelete: boolean; message?: string; existing?: Atribut }> {
  const existing = await getAtributById(id);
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

export async function deleteAtribut(
  id: number,
  userId: string
): Promise<{ success: boolean; message: string }> {
  const check = await canDeleteAtribut(id);
  if (!check.canDelete || !check.existing) {
    return { success: false, message: check.message || 'Atribut tidak dapat dihapus.' };
  }
  const existing = check.existing;

  await runTransaction(async (conn) => {
    await conn.query('DELETE FROM tipe_nilai WHERE atribut_id = ?', [id]);
    await conn.query('DELETE FROM atribut_opsi WHERE atribut_id = ?', [id]);
    await conn.query('DELETE FROM atribut WHERE id = ?', [id]);

    await ActivityLogService.recordActivity(
      {
        aksi: 'hapus_atribut',
        pelaku_id: userId,
        catatan: `Menghapus atribut "${existing.nama}" (${existing.kode}) dari Kategori #${existing.jenis_id}`
      },
      conn
    );
  });

  return { success: true, message: `Atribut "${existing.nama}" berhasil dihapus.` };
}

export async function canDeleteAtributBulk(
  ids: number[]
): Promise<{ canDelete: boolean; message?: string; items: Atribut[] }> {
  return validateBulkDeleteIds(
    ids,
    'Pilih minimal 1 atribut untuk dihapus.',
    'Atribut',
    canDeleteAtribut
  );
}

export async function deleteAtributBulk(
  ids: number[],
  userId: string
): Promise<{ success: boolean; deletedCount: number; message: string }> {
  const check = await canDeleteAtributBulk(ids);
  if (!check.canDelete) {
    return { success: false, deletedCount: 0, message: check.message || 'Atribut terpilih tidak dapat dihapus.' };
  }
  await runTransaction(async (conn) => {
    for (const existing of check.items) {
      await conn.query('DELETE FROM tipe_nilai WHERE atribut_id = ?', [existing.id]);
      await conn.query('DELETE FROM atribut_opsi WHERE atribut_id = ?', [existing.id]);
      await conn.query('DELETE FROM atribut WHERE id = ?', [existing.id]);
    }
    await ActivityLogService.recordActivity(
      {
        aksi: 'hapus_atribut',
        pelaku_id: userId,
        catatan: `Menghapus massal ${check.items.length} atribut (${check.items.map((i) => i.nama).join(', ')})`
      },
      conn
    );
  });
  return {
    success: true,
    deletedCount: check.items.length,
    message: `${check.items.length} atribut berhasil dihapus.`
  };
}

export async function addAtributOpsi(atributId: number, nilai: string): Promise<AtributOpsi> {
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
