/**
 * Storage Box CRUD & transfer handlers for StockService
 */

import crypto from 'crypto';
import { executeQuery, runTransaction } from '../../db/database';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../../utils/demoMode';
import { ActivityLogService } from '../activityLogService';
import { CatalogService } from '../catalogService';
import { TrashService } from '../trashService';
import {
  Box,
  BoxItemDetailRow,
  BoxStokJumlahDetailRow,
  buildAttributionFields,
  KodeIdRow,
  StockAttributionInput,
  TotalCountRow
} from './typesAndQueries';

export async function listBoxes(): Promise<Box[]> {
  const showDemo = await isDemoModeEnabled();
  return await executeQuery<Box>(
    `SELECT b.*,
      (SELECT COUNT(i.id) FROM item i WHERE i.box_id = b.id AND i.status IN ('aktif', 'dipesan')${demoModeSqlPredicate('i', showDemo)}) +
      (SELECT COALESCE(SUM(sj.jumlah), 0) FROM stok_jumlah sj WHERE sj.box_id = b.id${demoModeSqlPredicate('sj', showDemo)}) as total_item
     FROM box b
     WHERE b.aktif = 1${demoModeSqlPredicate('b', showDemo)}
     ORDER BY b.kode ASC`
  );
}

export async function getBoxById(id: string): Promise<Box | null> {
  const rows = await executeQuery<Box>('SELECT * FROM box WHERE id = ?', [id]);
  return rows && rows.length > 0 ? rows[0] : null;
}

export async function getBoxByKode(kode: string): Promise<Box | null> {
  const cleanKode = kode.trim().toUpperCase();
  const rows = await executeQuery<Box>('SELECT * FROM box WHERE UPPER(kode) = ?', [cleanKode]);
  return rows && rows.length > 0 ? rows[0] : null;
}

export async function createBox(kode: string, keterangan?: string, userId?: string): Promise<Box> {
  const cleanKode = kode.trim().toUpperCase();
  const existing = await getBoxByKode(cleanKode);
  if (existing) {
    throw new Error(`Box dengan kode "${cleanKode}" sudah terdaftar.`);
  }

  const boxId = `box-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  await executeQuery(`INSERT INTO box (id, kode, keterangan, aktif) VALUES (?, ?, ?, 1)`, [
    boxId,
    cleanKode,
    keterangan ? keterangan.trim() : null
  ]);

  if (userId) {
    await ActivityLogService.recordActivity({
      aksi: 'tambah_box',
      pelaku_id: userId,
      box_tujuan: cleanKode,
      catatan: `Membuat Box penyimpanan baru "${cleanKode}"`
    });
  }

  const created = await getBoxById(boxId);
  return created!;
}

export async function canDeleteBox(
  id: string
): Promise<{ canDelete: boolean; message?: string; existing?: Box }> {
  const existing = await getBoxById(id);
  if (!existing || !existing.aktif) {
    return { canDelete: false, message: 'Storage Box tidak ditemukan.' };
  }

  const itemRows = await executeQuery<TotalCountRow>(
    `SELECT COUNT(*) as total FROM item WHERE box_id = ? AND status IN ('aktif', 'dipesan')`,
    [id]
  );
  const activeItems = Number(itemRows[0]?.total || 0);

  const sjRows = await executeQuery<{ total: number | string; reserved: number | string }>(
    `SELECT COALESCE(SUM(jumlah), 0) as total, COALESCE(SUM(COALESCE(reserved_qty, 0)), 0) as reserved FROM stok_jumlah WHERE box_id = ?`,
    [id]
  );
  const activeSj = Number(sjRows[0]?.total || 0);
  const reservedSj = Number(sjRows[0]?.reserved || 0);

  if (activeItems > 0 || activeSj > 0 || reservedSj > 0) {
    return {
      canDelete: false,
      existing,
      message: `Tidak dapat menghapus Storage Box "${existing.kode}" karena masih menyimpan ${activeItems} item ber-ID dan ${activeSj} stok jumlah.`
    };
  }

  const reqRows = await executeQuery<TotalCountRow>(
    `SELECT COUNT(*) as total FROM request WHERE (box_id = ? OR return_box_id = ?) AND status IN ('diajukan', 'menunggu', 'disetujui')`,
    [id, id]
  );
  const openReqs = Number(reqRows[0]?.total || 0);
  if (openReqs > 0) {
    return {
      canDelete: false,
      existing,
      message: `Tidak dapat menghapus Storage Box "${existing.kode}" karena masih direferensikan oleh ${openReqs} request aktif.`
    };
  }

  return { canDelete: true, existing };
}

export async function deleteBox(
  id: string,
  userId: string
): Promise<{ success: boolean; message: string }> {
  const check = await canDeleteBox(id);
  if (!check.canDelete || !check.existing) {
    return { success: false, message: check.message || 'Storage Box tidak dapat dihapus.' };
  }
  const existing = check.existing;

  await TrashService.moveToTrash({
    jenis_objek: 'box',
    objek_id: existing.id,
    snapshot: existing,
    dihapus_oleh: userId,
    catatan: `Hapus Storage Box "${existing.kode}"`
  });

  await executeQuery('UPDATE box SET aktif = 0 WHERE id = ?', [existing.id]);
  return {
    success: true,
    message: `Storage Box "${existing.kode}" berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
  };
}

export async function canDeleteBoxBulk(
  ids: string[]
): Promise<{ canDelete: boolean; message?: string; items: Box[] }> {
  const uniqueIds = Array.from(new Set(ids.map((s) => String(s).trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { canDelete: false, message: 'Pilih minimal 1 Storage Box untuk dihapus.', items: [] };
  }
  const items: Box[] = [];
  for (const id of uniqueIds) {
    const check = await canDeleteBox(id);
    if (!check.canDelete || !check.existing) {
      return {
        canDelete: false,
        message: check.message || `Storage Box "${id}" tidak dapat dihapus.`,
        items: []
      };
    }
    items.push(check.existing);
  }
  return { canDelete: true, items };
}

export async function deleteBoxBulk(
  ids: string[],
  userId: string
): Promise<{ success: boolean; deletedCount: number; message: string }> {
  const check = await canDeleteBoxBulk(ids);
  if (!check.canDelete) {
    return {
      success: false,
      deletedCount: 0,
      message: check.message || 'Storage Box terpilih tidak dapat dihapus.'
    };
  }
  for (const existing of check.items) {
    await TrashService.moveToTrash({
      jenis_objek: 'box',
      objek_id: existing.id,
      snapshot: existing,
      dihapus_oleh: userId,
      catatan: `Hapus Massal Storage Box "${existing.kode}"`
    });
    await executeQuery('UPDATE box SET aktif = 0 WHERE id = ?', [existing.id]);
  }
  return {
    success: true,
    deletedCount: check.items.length,
    message: `${check.items.length} Storage Box berhasil dihapus (disimpan di Kotak Sampah 14 hari).`
  };
}

export async function getBoxContents(boxId: string) {
  const box = await getBoxById(boxId);
  if (!box) {
    throw new Error(`Box ID "${boxId}" tidak ditemukan.`);
  }

  const showDemo = await isDemoModeEnabled();

  const items = await executeQuery<BoxItemDetailRow>(
    `SELECT i.*, t.nama_tipe, p.nama as nama_produk, j.nama as jenis_nama
     FROM item i
     JOIN tipe t ON i.tipe_id = t.id
     JOIN produk p ON t.produk_id = p.id
     JOIN jenis j ON p.jenis_id = j.id
     WHERE i.box_id = ? AND i.status = 'aktif'${demoModeSqlPredicate('i', showDemo)}
     ORDER BY p.nama ASC, t.nama_tipe ASC, i.kode_id ASC`,
    [boxId]
  );

  const stokJumlahList = await executeQuery<BoxStokJumlahDetailRow>(
    `SELECT sj.*, t.nama_tipe, p.nama as nama_produk, j.nama as jenis_nama
     FROM stok_jumlah sj
     JOIN tipe t ON sj.tipe_id = t.id
     JOIN produk p ON t.produk_id = p.id
     JOIN jenis j ON p.jenis_id = j.id
     WHERE sj.box_id = ? AND sj.jumlah > 0${demoModeSqlPredicate('sj', showDemo)}
     ORDER BY p.nama ASC, t.nama_tipe ASC`,
    [boxId]
  );

  const grouped: {
    [produkNama: string]: {
      [tipeNama: string]: { items: BoxItemDetailRow[]; stokJumlah: number };
    };
  } = {};

  for (const it of items) {
    if (!grouped[it.nama_produk]) grouped[it.nama_produk] = {};
    if (!grouped[it.nama_produk][it.nama_tipe]) {
      grouped[it.nama_produk][it.nama_tipe] = { items: [], stokJumlah: 0 };
    }
    grouped[it.nama_produk][it.nama_tipe].items.push(it);
  }

  for (const sj of stokJumlahList) {
    if (!grouped[sj.nama_produk]) grouped[sj.nama_produk] = {};
    if (!grouped[sj.nama_produk][sj.nama_tipe]) {
      grouped[sj.nama_produk][sj.nama_tipe] = { items: [], stokJumlah: 0 };
    }
    grouped[sj.nama_produk][sj.nama_tipe].stokJumlah += sj.jumlah;
  }

  return {
    box,
    total_items: items.length,
    total_stok_jumlah: stokJumlahList.reduce((acc, cur) => acc + cur.jumlah, 0),
    contents: grouped,
    raw_items: items,
    raw_stok_jumlah: stokJumlahList
  };
}

export async function pindahBox(
  input: StockAttributionInput & {
    itemId?: string;
    tipeId?: number;
    boxAsalId: string;
    boxTujuanId: string;
    jumlah?: number;
    userId: string;
    catatan?: string;
  }
) {
  const boxAsal = await getBoxById(input.boxAsalId);
  const boxTujuan = await getBoxById(input.boxTujuanId);

  if (!boxAsal || !boxTujuan) {
    throw new Error('Box asal atau box tujuan tidak ditemukan.');
  }

  return await runTransaction(async (conn) => {
    let namaSnapshot = '';
    let movedCount = 0;
    let tipeId = input.tipeId;

    if (input.itemId) {
      const itemRows = await conn.query('SELECT * FROM item WHERE id = ? AND status = "aktif"', [
        input.itemId
      ]);
      if (!itemRows || itemRows.length === 0) {
        throw new Error(`Item fisik #${input.itemId} tidak aktif atau tidak ditemukan.`);
      }
      const item = itemRows[0];
      tipeId = item.tipe_id;

      const tipe = await CatalogService.getTipeById(tipeId!);
      namaSnapshot = tipe ? `${tipe.produk_nama} - ${tipe.nama_tipe}` : `Tipe #${tipeId}`;

      await conn.query('UPDATE item SET box_id = ? WHERE id = ?', [input.boxTujuanId, input.itemId]);
      movedCount = 1;
    } else if (input.tipeId && input.jumlah && input.jumlah > 0) {
      const sjRows = await conn.query(
        'SELECT * FROM stok_jumlah WHERE tipe_id = ? AND box_id = ?',
        [input.tipeId, input.boxAsalId]
      );
      const available =
        sjRows && sjRows.length > 0
          ? Math.max(0, Number(sjRows[0].jumlah) - Number(sjRows[0].reserved_qty || 0))
          : 0;
      if (available < input.jumlah) {
        throw new Error(
          `Stok tersedia di ${boxAsal.kode} (${available}) tidak mencukupi untuk dipindahkan.`
        );
      }

      const tipe = await CatalogService.getTipeById(input.tipeId);
      namaSnapshot = tipe ? `${tipe.produk_nama} - ${tipe.nama_tipe}` : `Tipe #${input.tipeId}`;

      await conn.query(
        'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE tipe_id = ? AND box_id = ?',
        [input.jumlah, input.tipeId, input.boxAsalId]
      );

      const destRows = await conn.query(
        'SELECT * FROM stok_jumlah WHERE tipe_id = ? AND box_id = ?',
        [input.tipeId, input.boxTujuanId]
      );

      if (destRows && destRows.length > 0) {
        await conn.query(
          'UPDATE stok_jumlah SET jumlah = jumlah + ? WHERE tipe_id = ? AND box_id = ?',
          [input.jumlah, input.tipeId, input.boxTujuanId]
        );
      } else {
        await conn.query(
          'INSERT INTO stok_jumlah (tipe_id, box_id, jumlah) VALUES (?, ?, ?)',
          [input.tipeId, input.boxTujuanId, input.jumlah]
        );
      }

      movedCount = input.jumlah;
    } else {
      throw new Error('Harus menyertakan itemId atau tipeId + jumlah.');
    }

    const txLog = await ActivityLogService.recordActivity(
      {
        aksi: 'pindah_box',
        ...buildAttributionFields(input, input.userId),
        tipe_mutasi: 'TRANSFER',
        reference_type: input.referenceType || 'PINDAH_BOX',
        reference_number: input.referenceNumber,
        recipient_destination: boxTujuan.kode,
        qty_total: movedCount,
        box_asal: boxAsal.kode,
        box_tujuan: boxTujuan.kode,
        catatan:
          input.catatan || `Pindah ${movedCount} unit dari ${boxAsal.kode} ke ${boxTujuan.kode}`,
        details: [
          {
            tipe_id: tipeId!,
            item_id: input.itemId || null,
            kode_id: input.itemId
              ? (await conn.query<KodeIdRow[]>('SELECT kode_id FROM item WHERE id = ?', [input.itemId]))[0]
                  ?.kode_id
              : null,
            nama_snapshot: namaSnapshot,
            jumlah: movedCount,
            status_sebelum: boxAsal.kode,
            status_sesudah: boxTujuan.kode
          }
        ]
      },
      conn
    );

    return {
      success: true,
      message: `Berhasil memindahkan ${movedCount} unit dari ${boxAsal.kode} ke ${boxTujuan.kode}.`,
      activityId: txLog.idAktivitas
    };
  });
}
