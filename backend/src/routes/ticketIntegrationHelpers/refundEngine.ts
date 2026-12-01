import crypto from 'crypto';
import { executeQuery, runTransaction } from '../../db/database';
import { ActivityLogService } from '../../services/activityLogService';
import { StockService } from '../../services/stockService';
import {
  ApiKeyRecord,
  LockedSnItemRow,
  LockedTipeRow,
  TicketApiError,
  TicketConsumptionRow,
  VALID_ITEM_CONDITIONS,
  withTicketLock
} from './typesAndErrors';
import {
  findIdempotencyRecord,
  getStockInTx,
  resolveActiveBoxInTx,
  resolveDefaultActiveBoxInTx
} from './authAndTxHelpers';

export interface RefundInput {
  ticketId: string;
  ticketTitle?: string;
  reason?: string;
  systemName?: string;
  technicianName?: string;
  boxKode?: string;
  items: Array<{
    sku?: string;
    kode_id?: string;
    quantity?: number | string;
    qty?: number | string;
    boxKode?: string;
    boxId?: string;
    condition?: string;
  }>;
}

type PlannedRefundOp =
  | {
      kind: 'SN_SINGLE';
      item: LockedSnItemRow;
      boxToRestore: { id: string; kode: string };
      targetCondition: string;
    }
  | {
      kind: 'SN_VARIANT_FROM_ORIGIN';
      sku: string;
      qty: number;
      tipe: LockedTipeRow;
      itemsToRestore: Array<{ item: LockedSnItemRow; boxTarget: { id: string; kode: string } }>;
      targetCondition: string;
    }
  | {
      kind: 'QUANTITY';
      sku: string;
      qty: number;
      tipe: LockedTipeRow;
      targetBox: { id: string; kode: string };
      targetCondition: string;
    };

export async function executeTicketRefund(
  input: RefundInput,
  ctx: {
    source: 'WEBHOOK' | 'SIMULATOR';
    keyRecord?: ApiKeyRecord;
    actorUser?: { id: string; name: string };
  }
) {
  const cleanTicketId = String(input.ticketId || '').trim();
  const cleanReason = String(input.reason || input.ticketTitle || 'Pembatalan / pengembalian stok tiket eksternal').trim();
  const cleanSystemName = String(
    input.systemName || ctx.keyRecord?.system_name || (ctx.source === 'SIMULATOR' ? 'Simulator Integrasi' : 'Sistem Tiket')
  ).trim();
  const cleanTechnician = String(input.technicianName || ctx.actorUser?.name || 'Teknisi Lapangan Tiket').trim();
  const defaultBoxRaw = input.boxKode ? String(input.boxKode).trim() : '';

  if (!cleanTicketId || !Array.isArray(input.items) || input.items.length === 0) {
    throw new TicketApiError(
      400,
      'VALIDATION_ERROR',
      'Payload refund tidak lengkap. Wajib menyertakan ticketId dan array items [{ sku, quantity }].'
    );
  }

  const normalizedRefundItems = input.items.map((reqIt) => {
    const sku = String(reqIt?.sku || reqIt?.kode_id || '').trim();
    const rawQtyVal = reqIt?.quantity !== undefined ? reqIt.quantity : reqIt?.qty;
    const qtyNum = rawQtyVal === undefined ? 1 : Number(rawQtyVal);
    const conditionRaw = String(reqIt?.condition || 'Baik').trim();
    const targetCondition = VALID_ITEM_CONDITIONS.has(conditionRaw) ? conditionRaw : '';
    if (!targetCondition) {
      throw new TicketApiError(
        400,
        'VALIDATION_ERROR',
        `Kondisi "${conditionRaw}" tidak valid. Gunakan: Baru, Baik, Perlu Perbaikan, atau Rusak.`
      );
    }
    if (
      !sku ||
      rawQtyVal === null ||
      rawQtyVal === '' ||
      !Number.isFinite(qtyNum) ||
      !Number.isInteger(qtyNum) ||
      qtyNum <= 0
    ) {
      throw new TicketApiError(
        400,
        'VALIDATION_ERROR',
        `Item refund ${JSON.stringify(reqIt)} tidak valid. SKU/Kode dan kuantitas bilangan bulat (> 0) wajib diisi.`
      );
    }
    return {
      sku,
      qty: qtyNum,
      targetCondition,
      requestedBoxRaw: String(reqIt?.boxKode || reqIt?.boxId || defaultBoxRaw || '').trim()
    };
  });

  return await withTicketLock(`REFUND::${cleanTicketId.toUpperCase()}`, async () => {
    let originProcessedItems: Array<{
      sku?: string;
      boxKode?: string | null;
      itemCodes?: string[];
    }> = [];
    const consumptionRows = await executeQuery<TicketConsumptionRow>(
      'SELECT * FROM ticket_consumptions WHERE UPPER(ticket_id) = UPPER(?) LIMIT 1',
      [cleanTicketId]
    );
    const originRecord = consumptionRows?.[0] || (await findIdempotencyRecord('CONSUME', cleanTicketId));
    if (originRecord) {
      try {
        const parsedOrigin = JSON.parse(originRecord.response_json);
        if (Array.isArray(parsedOrigin?.processedItems)) {
          originProcessedItems = parsedOrigin.processedItems;
        }
      } catch {
        originProcessedItems = [];
      }
    }

    return await runTransaction(async (conn) => {
      const existingRefund = await findIdempotencyRecord('REFUND', cleanTicketId, conn);
      if (existingRefund) {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(existingRefund.response_json);
        } catch {
          parsed = {};
        }
        if (ctx.keyRecord?.id) {
          await conn.query('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [ctx.keyRecord.id]);
        }
        return {
          ...parsed,
          ok: true,
          duplicate: true,
          ticketId: cleanTicketId,
          message: `Pengembalian stok tiket "${cleanTicketId}" sudah pernah diproses. Mengembalikan respons idempoten tanpa duplikasi stok.`,
          _idempotentReplay: true
        };
      }

      // PHASE 1 — Validate all refund items before mutating anything
      const plannedOps: PlannedRefundOp[] = [];
      const seenSnIds = new Set<string>();

      for (const itemSpec of normalizedRefundItems) {
        const { sku, qty, targetCondition, requestedBoxRaw } = itemSpec;
        const explicitBox = requestedBoxRaw ? await resolveActiveBoxInTx(conn, requestedBoxRaw) : null;

        const itemRows = (await conn.query(
          `SELECT i.*, b.kode AS kode_box, t.nama_tipe, p.nama AS nama_produk, p.id AS produk_id, p.kategori_barang, p.tipe_stok
           FROM item i
           JOIN box b ON i.box_id = b.id
           JOIN tipe t ON i.tipe_id = t.id
           JOIN produk p ON t.produk_id = p.id
           WHERE UPPER(i.kode_id) = UPPER(?)
           FOR UPDATE`,
          [sku]
        )) as LockedSnItemRow[];
        const itemRow = itemRows?.[0];

        if (itemRow) {
          if (qty !== 1) {
            throw new TicketApiError(
              400,
              'SERIAL_QUANTITY_INVALID',
              `SKU "${sku}" adalah Serial Number unit tunggal. Kuantitas refund wajib bernilai 1.`
            );
          }
          if (itemRow.status !== 'keluar' || seenSnIds.has(itemRow.id)) {
            throw new TicketApiError(
              409,
              'OUT_OF_STOCK',
              `Item "${sku}" berstatus "${itemRow.status}" (bukan keluar) sehingga tidak dapat direfund.`
            );
          }
          seenSnIds.add(itemRow.id);
          plannedOps.push({
            kind: 'SN_SINGLE',
            item: itemRow,
            boxToRestore: explicitBox || { id: itemRow.box_id, kode: itemRow.kode_box || 'BOX' },
            targetCondition
          });
          continue;
        }

        const tipeRows = (await conn.query(
          `SELECT t.id, t.nama_tipe, t.prefix_id, t.mode_stok, p.nama as produk_nama, p.tipe_stok
           FROM tipe t
           JOIN produk p ON t.produk_id = p.id
           WHERE t.aktif = 1 AND p.aktif = 1
             AND (UPPER(t.prefix_id) = UPPER(?) OR UPPER(t.nama_tipe) = UPPER(?) OR CONCAT('TIPE-', t.id) = UPPER(?) OR UPPER(p.nama) = UPPER(?))
           LIMIT 1
           FOR UPDATE`,
          [sku, sku, sku, sku]
        )) as LockedTipeRow[];

        const matchedTipe = tipeRows?.[0];
        if (!matchedTipe) {
          throw new TicketApiError(
            404,
            'SKU_NOT_FOUND',
            `SKU / Tipe "${sku}" tidak ditemukan di master katalog.`
          );
        }

        const originHint = originProcessedItems.find(
          op =>
            String(op.sku || '').toUpperCase() === sku.toUpperCase() ||
            String(op.sku || '').toUpperCase() === String(matchedTipe.prefix_id || '').toUpperCase() ||
            String(op.sku || '').toUpperCase() === `TIPE-${matchedTipe.id}`
        );

        if (matchedTipe.mode_stok !== 'jumlah') {
          const trackedCodes = originHint?.itemCodes || [];
          if (trackedCodes.length < qty) {
            throw new TicketApiError(
              400,
              'SERIAL_REQUIRED',
              `Varian "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" menggunakan Serial Number (serial). Sertakan kode_id / SN spesifik per unit untuk refund.`
            );
          }
          const codesToRestore = trackedCodes.slice(0, qty);
          const itemsToRestore: Array<{ item: LockedSnItemRow; boxTarget: { id: string; kode: string } }> = [];
          for (const snCode of codesToRestore) {
            const snRows = (await conn.query(
              `SELECT i.*, b.kode AS kode_box, t.nama_tipe, p.nama AS nama_produk, p.id AS produk_id, p.kategori_barang, p.tipe_stok
               FROM item i
               JOIN box b ON i.box_id = b.id
               JOIN tipe t ON i.tipe_id = t.id
               JOIN produk p ON t.produk_id = p.id
               WHERE UPPER(i.kode_id) = UPPER(?)
               FOR UPDATE`,
              [snCode]
            )) as LockedSnItemRow[];
            const snItem = snRows?.[0];
            if (!snItem || snItem.status !== 'keluar' || seenSnIds.has(snItem.id)) {
              throw new TicketApiError(
                409,
                'OUT_OF_STOCK',
                `Unit SN "${snCode}" dari tiket asal tidak lagi berstatus keluar.`
              );
            }
            seenSnIds.add(snItem.id);
            itemsToRestore.push({
              item: snItem,
              boxTarget: explicitBox || { id: snItem.box_id, kode: snItem.kode_box || 'BOX' }
            });
          }
          plannedOps.push({
            kind: 'SN_VARIANT_FROM_ORIGIN',
            sku,
            qty,
            tipe: matchedTipe,
            itemsToRestore,
            targetCondition
          });
          continue;
        }

        let targetBox = explicitBox;
        if (!targetBox && originHint?.boxKode) {
          const firstOriginBox = String(originHint.boxKode).split(',')[0].trim();
          if (firstOriginBox) {
            targetBox = await resolveActiveBoxInTx(conn, firstOriginBox).catch(() => null);
          }
        }
        if (!targetBox) {
          const tipeItems = await StockService.getItemsByTipe(matchedTipe.id);
          const firstExistingSj = tipeItems.stokJumlah[0];
          if (firstExistingSj?.box_id) {
            targetBox = { id: firstExistingSj.box_id, kode: firstExistingSj.box_kode || firstExistingSj.box_id };
          }
        }
        if (!targetBox) {
          targetBox = await resolveDefaultActiveBoxInTx(conn);
        }

        plannedOps.push({
          kind: 'QUANTITY',
          sku,
          qty,
          tipe: matchedTipe,
          targetBox,
          targetCondition
        });
      }

      // PHASE 2 — Execute mutations & activity logs atomically
      const refunded: Array<{
        sku: string;
        name: string;
        refundedQty: number;
        remainingQty: number;
        unit: string;
        boxKode: string;
        condition: string;
        itemCodes?: string[];
      }> = [];
      const activityIds: string[] = [];

      const actorId = ctx.actorUser?.id || 'api-system';
      const recordedByNama =
        ctx.source === 'SIMULATOR'
          ? `${ctx.actorUser?.name || 'Admin'} (Simulator)`
          : cleanSystemName || ctx.keyRecord?.name || 'Sistem Tiket';

      for (const op of plannedOps) {
        if (op.kind === 'SN_SINGLE') {
          await conn.query(
            "UPDATE item SET status = 'aktif', box_id = ?, kondisi = ?, catatan_kondisi = ? WHERE id = ?",
            [op.boxToRestore.id, op.targetCondition, `Refund tiket ${cleanTicketId}: ${cleanReason}`, op.item.id]
          );

          const nextStock = await getStockInTx(conn, op.item.tipe_id);
          const act = await ActivityLogService.recordActivity(
            {
              aksi: 'tambah_item',
              pelaku_id: actorId,
              actor_id: actorId,
              actor_nama: cleanTechnician,
              recorded_by_id: actorId,
              recorded_by_nama: recordedByNama,
              tipe_mutasi: 'MASUK',
              reference_type: 'EXTERNAL_TICKET_REFUND',
              reference_number: cleanTicketId,
              recipient_destination: `${cleanTechnician} (${cleanSystemName})`,
              box_tujuan: op.boxToRestore.kode,
              qty_total: 1,
              catatan: `Refund ${cleanSystemName}: ${cleanReason}`,
              details: [
                {
                  tipe_id: op.item.tipe_id,
                  item_id: op.item.id,
                  kode_id: op.item.kode_id,
                  nama_snapshot: `${op.item.nama_produk} - ${op.item.nama_tipe}`,
                  jumlah: 1,
                  status_sebelum: 'keluar',
                  status_sesudah: 'aktif'
                }
              ]
            },
            conn
          );

          if (act?.idAktivitas) activityIds.push(act.idAktivitas);

          refunded.push({
            sku: op.item.kode_id,
            name: `${op.item.nama_produk} - ${op.item.nama_tipe}`,
            refundedQty: 1,
            remainingQty: nextStock,
            unit: op.item.tipe_stok || 'unit',
            boxKode: op.boxToRestore.kode,
            condition: op.targetCondition,
            itemCodes: [op.item.kode_id]
          });
        } else if (op.kind === 'SN_VARIANT_FROM_ORIGIN') {
          const restoredBoxKodes = new Set<string>();
          const restoredCodes: string[] = [];
          for (const entry of op.itemsToRestore) {
            await conn.query(
              "UPDATE item SET status = 'aktif', box_id = ?, kondisi = ?, catatan_kondisi = ? WHERE id = ?",
              [entry.boxTarget.id, op.targetCondition, `Refund tiket ${cleanTicketId}: ${cleanReason}`, entry.item.id]
            );
            restoredBoxKodes.add(entry.boxTarget.kode);
            restoredCodes.push(entry.item.kode_id);
          }

          const nextStock = await getStockInTx(conn, op.tipe.id);
          const boxSummary = Array.from(restoredBoxKodes).join(', ');

          const act = await ActivityLogService.recordActivity(
            {
              aksi: 'tambah_item',
              pelaku_id: actorId,
              actor_id: actorId,
              actor_nama: cleanTechnician,
              recorded_by_id: actorId,
              recorded_by_nama: recordedByNama,
              tipe_mutasi: 'MASUK',
              reference_type: 'EXTERNAL_TICKET_REFUND',
              reference_number: cleanTicketId,
              recipient_destination: `${cleanTechnician} (${cleanSystemName})`,
              box_tujuan: boxSummary,
              qty_total: op.qty,
              catatan: `Refund ${cleanSystemName}: ${cleanReason}`,
              details: [
                {
                  tipe_id: op.tipe.id,
                  item_id: null,
                  kode_id: op.tipe.prefix_id || `TIPE-${op.tipe.id}`,
                  nama_snapshot: `${op.tipe.produk_nama} - ${op.tipe.nama_tipe}`,
                  jumlah: op.qty,
                  status_sebelum: 'keluar',
                  status_sesudah: 'aktif'
                }
              ]
            },
            conn
          );

          if (act?.idAktivitas) activityIds.push(act.idAktivitas);

          refunded.push({
            sku: op.sku,
            name: `${op.tipe.produk_nama} - ${op.tipe.nama_tipe}`,
            refundedQty: op.qty,
            remainingQty: nextStock,
            unit: op.tipe.tipe_stok || 'unit',
            boxKode: boxSummary,
            condition: op.targetCondition,
            itemCodes: restoredCodes
          });
        } else {
          const sjExisting = (await conn.query(
            'SELECT jumlah FROM stok_jumlah WHERE tipe_id = ? AND box_id = ?',
            [op.tipe.id, op.targetBox.id]
          )) as Array<{ jumlah: number }>;

          if (sjExisting && sjExisting.length > 0) {
            await conn.query(
              'UPDATE stok_jumlah SET jumlah = jumlah + ? WHERE tipe_id = ? AND box_id = ?',
              [op.qty, op.tipe.id, op.targetBox.id]
            );
          } else {
            await conn.query(
              'INSERT INTO stok_jumlah (tipe_id, box_id, jumlah, reserved_qty) VALUES (?, ?, ?, 0)',
              [op.tipe.id, op.targetBox.id, op.qty]
            );
          }

          const nextStock = await getStockInTx(conn, op.tipe.id);
          const act = await ActivityLogService.recordActivity(
            {
              aksi: 'tambah_item',
              pelaku_id: actorId,
              actor_id: actorId,
              actor_nama: cleanTechnician,
              recorded_by_id: actorId,
              recorded_by_nama: recordedByNama,
              tipe_mutasi: 'MASUK',
              reference_type: 'EXTERNAL_TICKET_REFUND',
              reference_number: cleanTicketId,
              recipient_destination: `${cleanTechnician} (${cleanSystemName})`,
              box_tujuan: op.targetBox.kode,
              qty_total: op.qty,
              catatan: `Refund ${cleanSystemName}: ${cleanReason}`,
              details: [
                {
                  tipe_id: op.tipe.id,
                  item_id: null,
                  kode_id: op.tipe.prefix_id || `TIPE-${op.tipe.id}`,
                  nama_snapshot: `${op.tipe.produk_nama} - ${op.tipe.nama_tipe}`,
                  jumlah: op.qty,
                  status_sebelum: 'keluar',
                  status_sesudah: 'aktif'
                }
              ]
            },
            conn
          );

          if (act?.idAktivitas) activityIds.push(act.idAktivitas);

          refunded.push({
            sku: op.sku,
            name: `${op.tipe.produk_nama} - ${op.tipe.nama_tipe}`,
            refundedQty: op.qty,
            remainingQty: nextStock,
            unit: op.tipe.tipe_stok || 'unit',
            boxKode: op.targetBox.kode,
            condition: op.targetCondition
          });
        }
      }

      if (ctx.keyRecord?.id) {
        await conn.query('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [ctx.keyRecord.id]);
      }

      const resultPayload = {
        ok: true,
        duplicate: false,
        message: `Pengembalian stok otomatis untuk tiket "${cleanTicketId}" berhasil diproses.`,
        ticketId: cleanTicketId,
        reason: cleanReason,
        systemName: cleanSystemName,
        technicianName: cleanTechnician,
        source: ctx.source,
        activityIds,
        refundedItems: refunded
      };

      const idemId = `tidem-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      await conn.query(
        `INSERT INTO ticket_idempotency (id, action_type, ticket_id, system_name, api_key_id, activity_ids_json, response_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          idemId,
          'REFUND',
          cleanTicketId,
          cleanSystemName,
          ctx.keyRecord?.id || null,
          JSON.stringify(activityIds),
          JSON.stringify(resultPayload)
        ]
      );

      return {
        ...resultPayload,
        _idempotentReplay: false
      };
    });
  });
}
