/**
 * Stock-In handlers (Single ID, Bulk Scan/Auto, & Quantity) for StockService
 */

import crypto from 'crypto';
import { runTransaction } from '../../db/database';
import { ActivityDetailInput, ActivityLogService } from '../activityLogService';
import { CatalogService } from '../catalogService';
import { ConfirmationService } from '../confirmationService';
import { getBoxById } from './boxHandlers';
import {
  buildAttributionFields,
  checkDuplicateKodeId,
  StockAttributionInput
} from './typesAndQueries';

export async function inputStokItemSingle(
  input: StockAttributionInput & {
    tipe_id: number;
    box_id: string;
    kode_id: string;
    user_id: string;
    kondisi?: 'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak';
    catatan_kondisi?: string;
    catatan?: string;
  }
) {
  const cleanKode = input.kode_id.trim();
  if (!cleanKode) {
    throw new Error('Kode ID / Serial Number tidak boleh kosong.');
  }

  const tipe = await CatalogService.getTipeById(input.tipe_id);
  if (!tipe) throw new Error(`Tipe #${input.tipe_id} tidak ditemukan.`);

  const box = await getBoxById(input.box_id);
  if (!box) throw new Error(`Box ID "${input.box_id}" tidak ditemukan.`);

  const dupCheck = await checkDuplicateKodeId(cleanKode);
  if (dupCheck.exists && dupCheck.item) {
    const it = dupCheck.item;
    throw new Error(
      `ID "${cleanKode}" sudah terdaftar pada produk "${it.nama_produk} - ${it.nama_tipe}" (Status: ${it.status}, Posisi: Box ${it.kode_box}).`
    );
  }

  if (tipe.pola_id && tipe.pola_id.trim().length > 0) {
    const regex = new RegExp(tipe.pola_id.trim());
    if (!regex.test(cleanKode)) {
      throw new Error(
        `Kode ID "${cleanKode}" tidak sesuai pola validasi regex tipe ini: ${tipe.pola_id}`
      );
    }
  }

  const kondisiItem = input.kondisi || 'Baik';
  const catatanKondisi = input.catatan_kondisi ? input.catatan_kondisi.trim() : null;

  return await runTransaction(async (conn) => {
    const itemId = `item-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

    await conn.query(
      `INSERT INTO item (id, kode_id, tipe_id, box_id, status, kondisi, catatan_kondisi) VALUES (?, ?, ?, ?, 'aktif', ?, ?)`,
      [itemId, cleanKode, input.tipe_id, input.box_id, kondisiItem, catatanKondisi]
    );

    await conn.query(`UPDATE tipe SET id_dikunci = 1 WHERE id = ?`, [input.tipe_id]);

    const namaSnapshot = `${tipe.produk_nama} - ${tipe.nama_tipe}`;

    const txLog = await ActivityLogService.recordActivity(
      {
        aksi: 'tambah_item',
        ...buildAttributionFields(input, input.user_id),
        request_id: input.requestId || null,
        tipe_mutasi: 'MASUK',
        reference_type: input.referenceType || 'SINGLE_SCAN',
        reference_number: input.referenceNumber || cleanKode,
        recipient_destination: input.recipientDestination || box.kode,
        qty_total: 1,
        box_tujuan: box.kode,
        catatan: input.catatan || `Input stok item fisik ber-ID (${cleanKode}) di ${box.kode}`,
        details: [
          {
            tipe_id: input.tipe_id,
            item_id: itemId,
            kode_id: cleanKode,
            nama_snapshot: namaSnapshot,
            jumlah: 1,
            status_sebelum: null,
            status_sesudah: 'aktif'
          }
        ]
      },
      conn
    );

    return {
      success: true,
      message: `Berhasil menambahkan item [${cleanKode}] ke ${box.kode}.`,
      itemId,
      kodeId: cleanKode,
      activityId: txLog.idAktivitas,
      transaksiId: txLog.transaksiId
    };
  });
}

export async function inputStokItemBulk(
  input: StockAttributionInput & {
    tipe_id: number;
    box_id: string;
    kode_ids?: string[];
    auto_count?: number;
    user_id: string;
    catatan?: string;
    confirmation_token?: string;
  }
) {
  const tipe = await CatalogService.getTipeById(input.tipe_id);
  if (!tipe) throw new Error(`Tipe #${input.tipe_id} tidak ditemukan.`);

  const box = await getBoxById(input.box_id);
  if (!box) throw new Error(`Box ID "${input.box_id}" tidak ditemukan.`);

  let finalKodeIds: string[] = [];

  if (typeof input.auto_count === 'number' && input.auto_count > 0) {
    if (tipe.sumber_id !== 'otomatis') {
      throw new Error(
        'Fitur generate N unit otomatis hanya berlaku untuk tipe dengan sumber_id = "otomatis".'
      );
    }

    const prefix = (tipe.prefix_id || 'ITEM-').trim();
    const timestamp = Date.now().toString().slice(-6);

    for (let i = 1; i <= input.auto_count; i++) {
      const autoSeq = String(i).padStart(4, '0');
      finalKodeIds.push(`${prefix}${timestamp}-${autoSeq}`);
    }
  } else if (input.kode_ids && Array.isArray(input.kode_ids) && input.kode_ids.length > 0) {
    const rawList = input.kode_ids.map((s) => s.trim()).filter((s) => s.length > 0);
    finalKodeIds = Array.from(new Set(rawList));
  } else {
    throw new Error('Harus memberikan daftar kode_ids atau angka auto_count.');
  }

  if (finalKodeIds.length === 0) {
    throw new Error('Daftar ID item fisik tidak boleh kosong.');
  }

  for (const kode of finalKodeIds) {
    const dupCheck = await checkDuplicateKodeId(kode);
    if (dupCheck.exists && dupCheck.item) {
      const it = dupCheck.item;
      throw new Error(
        `Gagal input massal: ID "${kode}" sudah ada di sistem (${it.nama_produk} - ${it.nama_tipe}, Box ${it.kode_box}).`
      );
    }

    if (tipe.pola_id && tipe.pola_id.trim().length > 0) {
      const regex = new RegExp(tipe.pola_id.trim());
      if (!regex.test(kode)) {
        throw new Error(
          `Gagal input massal: ID "${kode}" tidak cocok dengan pola regex: ${tipe.pola_id}`
        );
      }
    }
  }

  if (input.confirmation_token) {
    await ConfirmationService.consumeConfirmationToken(
      input.confirmation_token,
      input.user_id,
      'bulk_stock_in',
      String(input.tipe_id)
    );
  }

  return await runTransaction(async (conn) => {
    const namaSnapshot = `${tipe.produk_nama} - ${tipe.nama_tipe}`;
    const detailsPayload: ActivityDetailInput[] = [];

    for (const kode of finalKodeIds) {
      const itemId = `item-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      await conn.query(
        `INSERT INTO item (id, kode_id, tipe_id, box_id, status) VALUES (?, ?, ?, ?, 'aktif')`,
        [itemId, kode, input.tipe_id, input.box_id]
      );

      detailsPayload.push({
        tipe_id: input.tipe_id,
        item_id: itemId,
        kode_id: kode,
        nama_snapshot: namaSnapshot,
        jumlah: 1,
        status_sebelum: null,
        status_sesudah: 'aktif'
      });
    }

    await conn.query(`UPDATE tipe SET id_dikunci = 1 WHERE id = ?`, [input.tipe_id]);

    const txLog = await ActivityLogService.recordActivity(
      {
        aksi: 'tambah_item_massal',
        ...buildAttributionFields(input, input.user_id),
        request_id: input.requestId || null,
        tipe_mutasi: 'MASUK',
        reference_type: input.referenceType || 'BULK_SCAN',
        reference_number: input.referenceNumber || `BULK-${finalKodeIds.length}`,
        recipient_destination: input.recipientDestination || box.kode,
        qty_total: finalKodeIds.length,
        box_tujuan: box.kode,
        catatan: input.catatan || `Input stok massal ${finalKodeIds.length} unit di ${box.kode}`,
        details: detailsPayload
      },
      conn
    );

    return {
      success: true,
      message: `Berhasil menambahkan batch ${finalKodeIds.length} unit item ke ${box.kode}.`,
      totalCount: finalKodeIds.length,
      activityId: txLog.idAktivitas,
      transaksiId: txLog.transaksiId,
      kodeIds: finalKodeIds
    };
  });
}

export async function inputStokJumlah(
  input: StockAttributionInput & {
    tipe_id: number;
    box_id: string;
    jumlah: number;
    user_id: string;
    catatan?: string;
  }
) {
  if (!input.jumlah || input.jumlah <= 0) {
    throw new Error('Jumlah unit masuk harus lebih besar dari 0.');
  }

  const tipe = await CatalogService.getTipeById(input.tipe_id);
  if (!tipe) throw new Error(`Tipe #${input.tipe_id} tidak ditemukan.`);

  const box = await getBoxById(input.box_id);
  if (!box) throw new Error(`Box ID "${input.box_id}" tidak ditemukan.`);

  return await runTransaction(async (conn) => {
    const existing = await conn.query(
      'SELECT * FROM stok_jumlah WHERE tipe_id = ? AND box_id = ?',
      [input.tipe_id, input.box_id]
    );

    if (existing && existing.length > 0) {
      await conn.query(
        'UPDATE stok_jumlah SET jumlah = jumlah + ? WHERE tipe_id = ? AND box_id = ?',
        [input.jumlah, input.tipe_id, input.box_id]
      );
    } else {
      await conn.query('INSERT INTO stok_jumlah (tipe_id, box_id, jumlah) VALUES (?, ?, ?)', [
        input.tipe_id,
        input.box_id,
        input.jumlah
      ]);
    }

    await conn.query('UPDATE tipe SET id_dikunci = 1 WHERE id = ?', [input.tipe_id]);

    const namaSnapshot = `${tipe.produk_nama} - ${tipe.nama_tipe}`;

    const txLog = await ActivityLogService.recordActivity(
      {
        aksi: 'tambah_stok_jumlah',
        ...buildAttributionFields(input, input.user_id),
        request_id: input.requestId || null,
        tipe_mutasi: 'MASUK',
        reference_type: input.referenceType || 'QUANTITY_INPUT',
        reference_number: input.referenceNumber || `QTY-${input.jumlah}`,
        recipient_destination: input.recipientDestination || box.kode,
        qty_total: input.jumlah,
        box_tujuan: box.kode,
        catatan: input.catatan || `Input stok jumlah +${input.jumlah} unit di ${box.kode}`,
        details: [
          {
            tipe_id: input.tipe_id,
            item_id: null,
            kode_id: null,
            nama_snapshot: namaSnapshot,
            jumlah: input.jumlah,
            status_sebelum: null,
            status_sesudah: 'aktif'
          }
        ]
      },
      conn
    );

    return {
      success: true,
      message: `Berhasil menambahkan +${input.jumlah} unit ke ${box.kode}.`,
      activityId: txLog.idAktivitas,
      transaksiId: txLog.transaksiId
    };
  });
}
