/**
 * Stock-Out, Bulk Out, Archive, Restore, & Condition update handlers for StockService
 */

import { executeQuery, runTransaction } from '../../db/database';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../../utils/demoMode';
import { toMysqlUtcDatetime } from '../../utils/timezone';
import { ActivityDetailInput, ActivityLogService } from '../activityLogService';
import { CatalogService } from '../catalogService';
import { ConfirmationService } from '../confirmationService';
import { getBoxById } from './boxHandlers';
import {
  ArchiveItemRow,
  buildAttributionFields,
  checkDuplicateKodeId,
  DuplicateItemRow,
  ItemFisik,
  StockAttributionInput
} from './typesAndQueries';

export async function barangKeluarSingle(
  input: StockAttributionInput & {
    kodeId?: string;
    itemId?: string;
    tipeId?: number;
    boxId?: string;
    jumlah?: number;
    userId: string;
    catatan?: string;
    confirmationToken?: string;
  }
) {
  if (input.kodeId || input.itemId) {
    const cleanKode = (input.kodeId || input.itemId || '').trim();
    const dupCheck = await checkDuplicateKodeId(cleanKode);
    let item = dupCheck.item;
    if (!item && input.itemId) {
      const byIdRows = await executeQuery<DuplicateItemRow>(
        `SELECT i.*, b.kode as kode_box, t.nama_tipe, p.nama as nama_produk
         FROM item i
         JOIN box b ON i.box_id = b.id
         JOIN tipe t ON i.tipe_id = t.id
         JOIN produk p ON t.produk_id = p.id
         WHERE i.id = ?`,
        [input.itemId]
      );
      item = byIdRows[0];
    }

    if (!item) {
      throw new Error(`Item dengan ID "${cleanKode}" tidak ditemukan di sistem.`);
    }
    if (item.status === 'keluar') {
      throw new Error(`Item "${item.kode_id}" sudah berstatus KELUAR dan tidak tersedia.`);
    }
    if (
      item.status === 'dipesan' &&
      (!input.requestId || item.reserved_for_request_id !== input.requestId)
    ) {
      throw new Error(
        `Item "${item.kode_id}" sedang dipesan untuk Request #${item.reserved_for_request_id || '-'}.`
      );
    }
    if (item.kondisi === 'Rusak') {
      throw new Error(`Item "${item.kode_id}" dalam kondisi RUSAK dan tidak dapat dikeluarkan.`);
    }

    const targetItem = item;
    return await runTransaction(async (conn) => {
      await conn.query('UPDATE item SET status = "keluar" WHERE id = ?', [targetItem.id]);

      const namaSnapshot = `${targetItem.nama_produk} - ${targetItem.nama_tipe}`;

      const txLog = await ActivityLogService.recordActivity(
        {
          aksi: input.requestId ? 'ambil_request' : 'barang_keluar',
          ...buildAttributionFields(input, input.userId),
          request_id: input.requestId || null,
          tipe_mutasi: 'KELUAR',
          reference_type: input.referenceType || (input.requestId ? 'REQUEST_PICKUP' : 'STOCK_OUT'),
          reference_number: input.referenceNumber || targetItem.kode_id,
          recipient_destination:
            input.recipientDestination || input.actorName || targetItem.kode_box || 'Lapangan',
          qty_total: 1,
          box_asal: targetItem.kode_box,
          catatan: input.catatan || `Barang keluar item ber-ID (${targetItem.kode_id})`,
          details: [
            {
              tipe_id: targetItem.tipe_id,
              item_id: targetItem.id,
              kode_id: targetItem.kode_id,
              nama_snapshot: namaSnapshot,
              jumlah: 1,
              status_sebelum: targetItem.status,
              status_sesudah: 'keluar'
            }
          ]
        },
        conn
      );

      if (input.requestId) {
        await conn.query(
          `UPDATE request SET status = 'diambil', taken_at = ?, transaction_out_id = ?, allocated_item_ids = ? WHERE id = ?`,
          [
            toMysqlUtcDatetime(txLog.occurredAtIso),
            txLog.transaksiId,
            JSON.stringify([targetItem.id]),
            input.requestId
          ]
        );
      }

      return {
        success: true,
        message: `Item "${targetItem.kode_id}" (${namaSnapshot}) berhasil dikeluarkan.`,
        activityId: txLog.idAktivitas,
        transaksiId: txLog.transaksiId
      };
    });
  } else if (input.tipeId && input.boxId && input.jumlah && input.jumlah > 0) {
    const tipe = await CatalogService.getTipeById(input.tipeId);
    if (!tipe) throw new Error(`Tipe #${input.tipeId} tidak ditemukan.`);

    const box = await getBoxById(input.boxId);
    if (!box) throw new Error(`Box ID "${input.boxId}" tidak ditemukan.`);

    return await runTransaction(async (conn) => {
      const sjRows = await conn.query(
        'SELECT jumlah, COALESCE(reserved_qty, 0) as reserved_qty FROM stok_jumlah WHERE tipe_id = ? AND box_id = ?',
        [input.tipeId, input.boxId]
      );

      const row = sjRows && sjRows[0];
      const totalQty = row ? Number(row.jumlah || 0) : 0;
      const reservedQty = row ? Number(row.reserved_qty || 0) : 0;
      const availableQty = input.requestId ? totalQty : Math.max(0, totalQty - reservedQty);

      if (availableQty < input.jumlah!) {
        throw new Error(
          `Stok tersedia di ${box.kode} tidak mencukupi (Tersedia: ${availableQty}, Diminta: ${input.jumlah}).`
        );
      }

      await conn.query(
        'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE tipe_id = ? AND box_id = ?',
        [input.jumlah, input.tipeId, input.boxId]
      );

      const namaSnapshot = `${tipe.produk_nama} - ${tipe.nama_tipe}`;
      const outQty = input.jumlah!;

      const txLog = await ActivityLogService.recordActivity(
        {
          aksi: input.requestId ? 'ambil_request' : 'barang_keluar_jumlah',
          ...buildAttributionFields(input, input.userId),
          request_id: input.requestId || null,
          tipe_mutasi: 'KELUAR',
          reference_type: input.referenceType || (input.requestId ? 'REQUEST_PICKUP' : 'STOCK_OUT'),
          reference_number: input.referenceNumber || `QTY-OUT-${outQty}`,
          recipient_destination: input.recipientDestination || box.kode,
          qty_total: outQty,
          box_asal: box.kode,
          catatan: input.catatan || `Pengurangan stok jumlah -${outQty} unit di ${box.kode}`,
          details: [
            {
              tipe_id: input.tipeId!,
              item_id: null,
              kode_id: null,
              nama_snapshot: namaSnapshot,
              jumlah: outQty,
              status_sebelum: 'aktif',
              status_sesudah: 'keluar'
            }
          ]
        },
        conn
      );

      if (input.requestId) {
        await conn.query(
          `UPDATE request SET status = 'diambil', taken_at = ?, transaction_out_id = ? WHERE id = ?`,
          [toMysqlUtcDatetime(txLog.occurredAtIso), txLog.transaksiId, input.requestId]
        );
      }

      return {
        success: true,
        message: `Stok jumlah -${outQty} unit (${namaSnapshot}) di ${box.kode} berhasil dikeluarkan.`,
        activityId: txLog.idAktivitas,
        transaksiId: txLog.transaksiId
      };
    });
  }

  throw new Error('Parameter barang keluar tidak lengkap.');
}

export async function barangKeluarBulk(
  input: StockAttributionInput & {
    items: Array<{
      kodeId?: string;
      itemId?: string;
      tipeId?: number;
      boxId?: string;
      jumlah?: number;
    }>;
    userId: string;
    catatan?: string;
    confirmationToken?: string;
  }
) {
  if (!input.items || input.items.length === 0) {
    throw new Error('Daftar barang keluar tidak boleh kosong.');
  }

  if (input.confirmationToken) {
    const validation = await ConfirmationService.consumeConfirmationToken(
      input.confirmationToken,
      input.userId,
      'bulk_stock_out',
      'bulk'
    );
    if (!validation.valid) {
      throw new Error(`Konfirmasi Tingkat 2 gagal: ${validation.message}`);
    }
  }

  const seenItemIds = new Set<string>();
  const validatedIdItems: DuplicateItemRow[] = [];
  const validatedQtyItems: Array<{
    tipeId: number;
    boxId: string;
    boxKode: string;
    namaSnapshot: string;
    jumlah: number;
  }> = [];

  for (const entry of input.items) {
    if (entry.kodeId || entry.itemId) {
      const lookupKey = (entry.kodeId || entry.itemId || '').trim();
      let found: DuplicateItemRow | undefined;
      if (entry.kodeId) {
        const dup = await checkDuplicateKodeId(lookupKey);
        found = dup.item;
      }
      if (!found && entry.itemId) {
        const rows = await executeQuery<DuplicateItemRow>(
          `SELECT i.*, b.kode as kode_box, t.nama_tipe, p.nama as nama_produk
           FROM item i
           JOIN box b ON i.box_id = b.id
           JOIN tipe t ON i.tipe_id = t.id
           JOIN produk p ON t.produk_id = p.id
           WHERE i.id = ? OR UPPER(i.kode_id) = UPPER(?)`,
          [entry.itemId, lookupKey]
        );
        found = rows[0];
      }

      if (!found) {
        throw new Error(`Item "${lookupKey}" tidak ditemukan di katalog inventori.`);
      }
      if (found.status === 'keluar') {
        throw new Error(`Item "${found.kode_id}" sudah keluar dan tidak tersedia.`);
      }
      if (
        found.status === 'dipesan' &&
        (!input.requestId || found.reserved_for_request_id !== input.requestId)
      ) {
        throw new Error(
          `Item "${found.kode_id}" sedang dipesan untuk Request #${found.reserved_for_request_id || '-'}.`
        );
      }
      if (found.kondisi === 'Rusak') {
        throw new Error(`Item "${found.kode_id}" berstatus RUSAK dan tidak boleh dikeluarkan.`);
      }
      if (seenItemIds.has(found.id)) {
        throw new Error(`Item "${found.kode_id}" duplikat di daftar barang keluar.`);
      }
      seenItemIds.add(found.id);
      validatedIdItems.push(found);
    } else if (entry.tipeId && entry.boxId && entry.jumlah && entry.jumlah > 0) {
      const tipe = await CatalogService.getTipeById(entry.tipeId);
      if (!tipe) throw new Error(`Tipe #${entry.tipeId} tidak ditemukan.`);
      const box = await getBoxById(entry.boxId);
      if (!box) throw new Error(`Box "${entry.boxId}" tidak ditemukan.`);

      const sjRows = await executeQuery<{ jumlah: number; reserved_qty?: number }>(
        'SELECT jumlah, COALESCE(reserved_qty, 0) as reserved_qty FROM stok_jumlah WHERE tipe_id = ? AND box_id = ?',
        [entry.tipeId, entry.boxId]
      );
      const total = sjRows[0] ? Number(sjRows[0].jumlah || 0) : 0;
      const reserved = sjRows[0] ? Number(sjRows[0].reserved_qty || 0) : 0;
      const avail = input.requestId ? total : Math.max(0, total - reserved);
      if (avail < entry.jumlah) {
        throw new Error(
          `Stok "${tipe.produk_nama} - ${tipe.nama_tipe}" di ${box.kode} tidak mencukupi (Tersedia: ${avail}, Diminta: ${entry.jumlah}).`
        );
      }
      validatedQtyItems.push({
        tipeId: entry.tipeId,
        boxId: entry.boxId,
        boxKode: box.kode,
        namaSnapshot: `${tipe.produk_nama} - ${tipe.nama_tipe}`,
        jumlah: entry.jumlah
      });
    } else {
      throw new Error('Entri barang keluar tidak valid.');
    }
  }

  return await runTransaction(async (conn) => {
    const detailsPayload: ActivityDetailInput[] = [];
    let totalOutCount = 0;
    const boxCodes = new Set<string>();
    const allocatedIds: string[] = [];

    for (const item of validatedIdItems) {
      await conn.query('UPDATE item SET status = "keluar" WHERE id = ?', [item.id]);
      allocatedIds.push(item.id);
      if (item.kode_box) boxCodes.add(item.kode_box);

      detailsPayload.push({
        tipe_id: item.tipe_id,
        item_id: item.id,
        kode_id: item.kode_id,
        nama_snapshot: `${item.nama_produk} - ${item.nama_tipe}`,
        jumlah: 1,
        status_sebelum: item.status,
        status_sesudah: 'keluar'
      });
      totalOutCount++;
    }

    for (const qItem of validatedQtyItems) {
      await conn.query(
        'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE tipe_id = ? AND box_id = ?',
        [qItem.jumlah, qItem.tipeId, qItem.boxId]
      );
      boxCodes.add(qItem.boxKode);

      detailsPayload.push({
        tipe_id: qItem.tipeId,
        item_id: null,
        kode_id: null,
        nama_snapshot: qItem.namaSnapshot,
        jumlah: qItem.jumlah,
        status_sebelum: 'aktif',
        status_sesudah: 'keluar'
      });
      totalOutCount += qItem.jumlah;
    }

    const boxAsalJoined = Array.from(boxCodes).join(', ') || null;

    const txLog = await ActivityLogService.recordActivity(
      {
        aksi: input.requestId ? 'ambil_request' : 'barang_keluar_massal',
        ...buildAttributionFields(input, input.userId),
        request_id: input.requestId || null,
        tipe_mutasi: 'KELUAR',
        reference_type: input.referenceType || (input.requestId ? 'REQUEST_PICKUP' : 'BULK_DISPATCH'),
        reference_number: input.referenceNumber || `OUT-${totalOutCount}`,
        recipient_destination: input.recipientDestination || input.actorName || 'Lapangan',
        qty_total: totalOutCount,
        box_asal: boxAsalJoined,
        catatan: input.catatan || `Barang keluar (${totalOutCount} unit)`,
        details: detailsPayload
      },
      conn
    );

    if (input.requestId) {
      await conn.query(
        `UPDATE request SET status = 'diambil', taken_at = ?, transaction_out_id = ?, allocated_item_ids = ? WHERE id = ?`,
        [
          toMysqlUtcDatetime(txLog.occurredAtIso),
          txLog.transaksiId,
          allocatedIds.length > 0 ? JSON.stringify(allocatedIds) : null,
          input.requestId
        ]
      );
    }

    return {
      success: true,
      message: `Berhasil mengeluarkan ${totalOutCount} unit barang.`,
      totalCount: totalOutCount,
      activityId: txLog.idAktivitas,
      transaksiId: txLog.transaksiId
    };
  });
}

export async function listArsip(filters?: { search?: string }): Promise<ArchiveItemRow[]> {
  const showDemo = await isDemoModeEnabled();
  let sql = `
    SELECT i.*, b.kode as kode_box, t.nama_tipe, p.nama as nama_produk, j.nama as jenis_nama
    FROM item i
    JOIN box b ON i.box_id = b.id
    JOIN tipe t ON i.tipe_id = t.id
    JOIN produk p ON t.produk_id = p.id
    JOIN jenis j ON p.jenis_id = j.id
    WHERE i.status = 'keluar'${demoModeSqlPredicate('i', showDemo)}
  `;
  const params: unknown[] = [];

  if (filters?.search) {
    sql +=
      ' AND (UPPER(i.kode_id) LIKE UPPER(?) OR UPPER(p.nama) LIKE UPPER(?) OR UPPER(t.nama_tipe) LIKE UPPER(?))';
    const q = `%${filters.search.trim()}%`;
    params.push(q, q, q);
  }

  sql += ' ORDER BY i.dibuat_pada DESC';

  return await executeQuery<ArchiveItemRow>(sql, params);
}

export async function restoreItemFromArchive(
  input: StockAttributionInput & {
    kodeId: string;
    targetBoxId: string;
    userId: string;
    confirmProductMatched: boolean;
    catatan?: string;
    kondisi?: 'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak';
    catatanKondisi?: string;
  }
) {
  const cleanKode = input.kodeId.trim();
  if (!cleanKode) {
    throw new Error('Kode ID / Serial Number tidak boleh kosong.');
  }

  const checkRes = await checkDuplicateKodeId(cleanKode);

  if (checkRes.exists && checkRes.item?.status === 'aktif') {
    return {
      success: false,
      isAlreadyActive: true,
      message: `ID "${cleanKode}" saat ini sudah AKTIF di Box ${checkRes.item.kode_box} (${checkRes.item.nama_produk} - ${checkRes.item.nama_tipe}). Tidak dapat diduplikasi.`
    };
  }

  if (!checkRes.exists || !checkRes.item) {
    return {
      success: false,
      isNotInArchive: true,
      message: `ID "${cleanKode}" tidak ditemukan di Arsip maupun stok aktif. Apakah Anda ingin menginputnya sebagai stok baru?`
    };
  }

  const item = checkRes.item;
  const targetBox = await getBoxById(input.targetBoxId);
  if (!targetBox) {
    throw new Error(`Box tujuan ID "${input.targetBoxId}" tidak ditemukan.`);
  }

  if (!input.confirmProductMatched) {
    return {
      success: false,
      requiresMatchConfirmation: true,
      itemData: item,
      message: `Mohon konfirmasi bahwa produk yang dikembalikan adalah "${item.nama_produk} - ${item.nama_tipe}".`
    };
  }

  const targetKondisi = input.kondisi || item.kondisi || 'Baik';
  const targetCatatanKondisi =
    input.catatanKondisi !== undefined
      ? input.catatanKondisi
        ? input.catatanKondisi.trim()
        : null
      : item.catatan_kondisi || null;

  return await runTransaction(async (conn) => {
    await conn.query(
      'UPDATE item SET status = "aktif", box_id = ?, kondisi = ?, catatan_kondisi = ? WHERE id = ?',
      [input.targetBoxId, targetKondisi, targetCatatanKondisi, item.id]
    );

    const namaSnapshot = `${item.nama_produk} - ${item.nama_tipe}`;

    const txLog = await ActivityLogService.recordActivity(
      {
        aksi: 'restore_item',
        ...buildAttributionFields(input, input.userId),
        request_id: input.requestId || null,
        tipe_mutasi: 'MASUK',
        reference_type: input.referenceType || 'RESTORE_ARSIP',
        reference_number: input.referenceNumber || cleanKode,
        recipient_destination: targetBox.kode,
        qty_total: 1,
        box_tujuan: targetBox.kode,
        catatan:
          input.catatan ||
          `Restore barang dari Arsip (${cleanKode}) ke ${targetBox.kode} [Kondisi: ${targetKondisi}]`,
        details: [
          {
            tipe_id: item.tipe_id,
            item_id: item.id,
            kode_id: cleanKode,
            nama_snapshot: namaSnapshot,
            jumlah: 1,
            status_sebelum: 'keluar',
            status_sesudah: 'aktif'
          }
        ]
      },
      conn
    );

    return {
      success: true,
      message: `Berhasil mengembalikan barang "${cleanKode}" (${namaSnapshot}) ke stok aktif di ${targetBox.kode} [Kondisi: ${targetKondisi}].`,
      activityId: txLog.idAktivitas,
      transaksiId: txLog.transaksiId
    };
  });
}

export async function updateKondisiItem(input: {
  itemId: string;
  kondisi: 'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak';
  catatanKondisi?: string;
  userId: string;
}) {
  const rows = await executeQuery<ItemFisik>('SELECT * FROM item WHERE id = ? OR kode_id = ?', [
    input.itemId,
    input.itemId
  ]);
  if (!rows || rows.length === 0) {
    throw new Error(`Item "${input.itemId}" tidak ditemukan.`);
  }

  const item = rows[0];
  const kondisiLama = item.kondisi || 'Baik';
  const kondisiBaru = input.kondisi;
  const catatan = input.catatanKondisi ? input.catatanKondisi.trim() : null;

  await executeQuery('UPDATE item SET kondisi = ?, catatan_kondisi = ? WHERE id = ?', [
    kondisiBaru,
    catatan,
    item.id
  ]);

  await ActivityLogService.recordActivity({
    aksi: 'ubah_kondisi_item',
    pelaku_id: input.userId,
    catatan: `Mengubah kondisi item "${item.kode_id}": dari ${kondisiLama} ke ${kondisiBaru}${catatan ? ` (${catatan})` : ''}`
  });

  return {
    success: true,
    message: `Kondisi item "${item.kode_id}" berhasil diperbarui dari ${kondisiLama} ke ${kondisiBaru}.`,
    item: { ...item, kondisi: kondisiBaru, catatan_kondisi: catatan }
  };
}
