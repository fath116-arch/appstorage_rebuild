import { executeQuery, runTransaction } from '../../db/database';
import { ActivityLogService } from '../../services/activityLogService';
import {
  ApiKeyRecord,
  LockedSnItemRow,
  LockedStokJumlahRow,
  LockedTipeRow,
  TicketApiError,
  TicketConsumptionRow,
  isDuplicateEntryError,
  withTicketLock
} from './typesAndErrors';
import {
  findConsumptionIdempotencyInTx,
  getStockInTx,
  resolveActiveBoxInTx
} from './authAndTxHelpers';

export interface ConsumeInput {
  ticketId: string;
  ticketTitle: string;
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
  }>;
}

type PlannedConsumeOp =
  | {
      kind: 'SN';
      sku: string;
      item: LockedSnItemRow;
    }
  | {
      kind: 'QUANTITY';
      sku: string;
      qty: number;
      tipe: LockedTipeRow;
      targetBox: { id: string; kode: string } | null;
      boxDeductions: Array<{ box_id: string; box_kode: string; take: number }>;
    };

function buildConsumptionReplayPayload(
  existing: TicketConsumptionRow,
  cleanTicketId: string
) {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(existing.response_json);
  } catch {
    parsed = {};
  }
  return {
    ...parsed,
    ok: true,
    duplicate: true,
    ticketId: cleanTicketId,
    message: `Tiket "${cleanTicketId}" sudah pernah diproses sebelumnya. Mengembalikan respons idempoten tanpa memotong stok ulang.`,
    _idempotentReplay: true
  };
}

export async function executeTicketConsumption(
  input: ConsumeInput,
  ctx: {
    source: 'WEBHOOK' | 'SIMULATOR';
    keyRecord?: ApiKeyRecord;
    actorUser?: { id: string; name: string };
  }
) {
  const cleanTicketId = String(input.ticketId || '').trim();
  const cleanTicketTitle = String(input.ticketTitle || '').trim();
  const cleanSystemName = String(
    input.systemName || ctx.keyRecord?.system_name || (ctx.source === 'SIMULATOR' ? 'Simulator Integrasi' : 'Sistem Tiket')
  ).trim();
  const cleanTechnician = String(input.technicianName || ctx.actorUser?.name || 'Teknisi Lapangan Tiket').trim();
  const defaultRequestedBox = input.boxKode ? String(input.boxKode).trim() : '';

  if (!cleanTicketId || !cleanTicketTitle || !Array.isArray(input.items) || input.items.length === 0) {
    throw new TicketApiError(
      400,
      'VALIDATION_ERROR',
      'Payload tidak lengkap. Wajib menyertakan ticketId, ticketTitle, dan array items [{ sku, quantity }].'
    );
  }

  const normalizedItems = input.items.map((reqIt) => {
    const sku = String(reqIt?.sku || reqIt?.kode_id || '').trim();
    const rawQtyVal = reqIt?.quantity !== undefined ? reqIt.quantity : reqIt?.qty;
    const qtyNum = rawQtyVal === undefined ? 1 : Number(rawQtyVal);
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
        `Item ${JSON.stringify(reqIt)} tidak valid. SKU/Kode dan kuantitas bilangan bulat (> 0) wajib diisi.`
      );
    }
    return {
      sku,
      qty: qtyNum,
      requestedBoxRaw: String(reqIt?.boxKode || reqIt?.boxId || defaultRequestedBox || '').trim()
    };
  });

  return await withTicketLock(`CONSUME::${cleanTicketId.toUpperCase()}`, async () => {
    try {
      return await runTransaction(async (conn) => {
        const existingConsumption = await findConsumptionIdempotencyInTx(conn, cleanTicketId);
        if (existingConsumption) {
          if (ctx.keyRecord?.id) {
            await conn.query('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [ctx.keyRecord.id]);
          }
          return buildConsumptionReplayPayload(existingConsumption, cleanTicketId);
        }

        // PHASE 1 — Validate & Lock ALL items BEFORE any stock mutation
        const plannedOps: PlannedConsumeOp[] = [];
        const usedSnIds = new Set<string>();
        const usedBoxQty = new Map<string, number>();

        for (const itemSpec of normalizedItems) {
          const { sku, qty, requestedBoxRaw } = itemSpec;
          const targetBox = requestedBoxRaw ? await resolveActiveBoxInTx(conn, requestedBoxRaw) : null;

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
                `SKU "${sku}" adalah Serial Number unit tunggal. Kuantitas wajib bernilai 1.`
              );
            }
            if (itemRow.status !== 'aktif' || itemRow.kondisi === 'Rusak' || usedSnIds.has(itemRow.id)) {
              throw new TicketApiError(
                409,
                'OUT_OF_STOCK',
                `Item "${sku}" tidak tersedia (${itemRow.status} / ${itemRow.kondisi || 'Baik'}).`
              );
            }
            if (targetBox && itemRow.box_id !== targetBox.id) {
              throw new TicketApiError(
                409,
                'OUT_OF_STOCK',
                `Item "${sku}" tersimpan di box "${itemRow.kode_box}", bukan di box "${targetBox.kode}".`
              );
            }
            usedSnIds.add(itemRow.id);
            plannedOps.push({ kind: 'SN', sku, item: itemRow });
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

          if (matchedTipe.mode_stok !== 'jumlah') {
            throw new TicketApiError(
              400,
              'SERIAL_REQUIRED',
              `Varian "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" (${sku}) menggunakan pelacakan Serial Number (serial). Kirimkan kode Serial Number fisik (kode_id) dengan kuantitas 1.`
            );
          }

          const sjRows = (await conn.query(
            `SELECT sj.*, b.kode AS box_kode
             FROM stok_jumlah sj
             JOIN box b ON sj.box_id = b.id
             WHERE sj.tipe_id = ? AND sj.jumlah > 0
             FOR UPDATE`,
            [matchedTipe.id]
          )) as LockedStokJumlahRow[];

          const eligibleBoxRows = (sjRows || []).filter((sj) => {
            if (targetBox && sj.box_id !== targetBox.id) return false;
            const alreadyUsed = usedBoxQty.get(`${matchedTipe.id}::${sj.box_id}`) || 0;
            const avail = Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0) - alreadyUsed);
            return avail > 0;
          });

          const availPool = eligibleBoxRows.reduce((sum, sj) => {
            const alreadyUsed = usedBoxQty.get(`${matchedTipe.id}::${sj.box_id}`) || 0;
            return sum + Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0) - alreadyUsed);
          }, 0);

          if (availPool < qty) {
            throw new TicketApiError(
              409,
              'OUT_OF_STOCK',
              targetBox
                ? `Stok "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" di box "${targetBox.kode}" tidak mencukupi! Tersedia: ${availPool}, Diminta: ${qty}.`
                : `Stok "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" (${sku}) tidak mencukupi! Tersedia: ${availPool}, Diminta: ${qty}.`
            );
          }

          let remainingToDeduct = qty;
          const boxDeductions: Array<{ box_id: string; box_kode: string; take: number }> = [];
          for (const sj of eligibleBoxRows) {
            if (remainingToDeduct <= 0) break;
            const boxMapKey = `${matchedTipe.id}::${sj.box_id}`;
            const alreadyUsed = usedBoxQty.get(boxMapKey) || 0;
            const availBox = Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0) - alreadyUsed);
            if (availBox <= 0) continue;
            const take = Math.min(availBox, remainingToDeduct);
            usedBoxQty.set(boxMapKey, alreadyUsed + take);
            boxDeductions.push({
              box_id: sj.box_id,
              box_kode: sj.box_kode || targetBox?.kode || sj.box_id,
              take
            });
            remainingToDeduct -= take;
          }

          if (remainingToDeduct > 0) {
            throw new TicketApiError(
              409,
              'OUT_OF_STOCK',
              `Stok bebas di box untuk "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" tidak mencukupi.`
            );
          }

          plannedOps.push({
            kind: 'QUANTITY',
            sku,
            qty,
            tipe: matchedTipe,
            targetBox,
            boxDeductions
          });
        }

        // PHASE 2 — Execute all validated stock mutations & activity logs atomically
        const processed: Array<{
          sku: string;
          name: string;
          deductedQty: number;
          remainingQty: number;
          unit: string;
          boxKode?: string | null;
          itemCodes?: string[];
          status: string;
        }> = [];
        const lowStockAlerts: string[] = [];
        const activityIds: string[] = [];

        const actorId = ctx.actorUser?.id || 'api-system';
        const recordedByNama =
          ctx.source === 'SIMULATOR'
            ? `${ctx.actorUser?.name || 'Admin'} (Simulator)`
            : cleanSystemName || ctx.keyRecord?.name || 'Sistem Tiket';

        for (const op of plannedOps) {
          if (op.kind === 'SN') {
            await conn.query("UPDATE item SET status = 'keluar' WHERE id = ?", [op.item.id]);
            const remaining = await getStockInTx(conn, op.item.tipe_id);

            const act = await ActivityLogService.recordActivity(
              {
                aksi: 'barang_keluar',
                pelaku_id: actorId,
                actor_id: actorId,
                actor_nama: cleanTechnician,
                recorded_by_id: actorId,
                recorded_by_nama: recordedByNama,
                tipe_mutasi: 'KELUAR',
                reference_type: 'EXTERNAL_TICKET',
                reference_number: cleanTicketId,
                recipient_destination: `${cleanTechnician} (${cleanSystemName})`,
                box_asal: op.item.kode_box,
                qty_total: 1,
                catatan: `${cleanSystemName}: ${cleanTicketTitle}`,
                details: [
                  {
                    tipe_id: op.item.tipe_id,
                    item_id: op.item.id,
                    kode_id: op.item.kode_id,
                    nama_snapshot: `${op.item.nama_produk} - ${op.item.nama_tipe}`,
                    jumlah: 1,
                    status_sebelum: 'aktif',
                    status_sesudah: 'keluar'
                  }
                ]
              },
              conn
            );

            if (act?.idAktivitas) activityIds.push(act.idAktivitas);

            processed.push({
              sku: op.item.kode_id,
              name: `${op.item.nama_produk} - ${op.item.nama_tipe}`,
              deductedQty: 1,
              remainingQty: remaining,
              unit: op.item.tipe_stok || 'unit',
              boxKode: op.item.kode_box || null,
              itemCodes: [op.item.kode_id],
              status: remaining === 0 ? 'OUT_OF_STOCK' : remaining <= 3 ? 'LOW_STOCK' : 'NORMAL'
            });
            if (remaining <= 3) lowStockAlerts.push(`${op.item.nama_produk} - ${op.item.nama_tipe}`);
          } else {
            const usedBoxes = new Set<string>();
            for (const bd of op.boxDeductions) {
              await conn.query(
                'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE tipe_id = ? AND box_id = ?',
                [bd.take, op.tipe.id, bd.box_id]
              );
              usedBoxes.add(bd.box_kode);
            }

            const nextStock = await getStockInTx(conn, op.tipe.id);
            const boxSummary = op.targetBox?.kode || Array.from(usedBoxes).join(', ') || null;

            const act = await ActivityLogService.recordActivity(
              {
                aksi: 'barang_keluar',
                pelaku_id: actorId,
                actor_id: actorId,
                actor_nama: cleanTechnician,
                recorded_by_id: actorId,
                recorded_by_nama: recordedByNama,
                tipe_mutasi: 'KELUAR',
                reference_type: 'EXTERNAL_TICKET',
                reference_number: cleanTicketId,
                recipient_destination: `${cleanTechnician} (${cleanSystemName})`,
                box_asal: boxSummary || undefined,
                qty_total: op.qty,
                catatan: `${cleanSystemName}: ${cleanTicketTitle}`,
                details: [
                  {
                    tipe_id: op.tipe.id,
                    item_id: null,
                    kode_id: op.tipe.prefix_id || `TIPE-${op.tipe.id}`,
                    nama_snapshot: `${op.tipe.produk_nama} - ${op.tipe.nama_tipe}`,
                    jumlah: op.qty,
                    status_sebelum: 'aktif',
                    status_sesudah: 'keluar'
                  }
                ]
              },
              conn
            );

            if (act?.idAktivitas) activityIds.push(act.idAktivitas);

            processed.push({
              sku: op.sku,
              name: `${op.tipe.produk_nama} - ${op.tipe.nama_tipe}`,
              deductedQty: op.qty,
              remainingQty: nextStock,
              unit: op.tipe.tipe_stok || 'unit',
              boxKode: boxSummary,
              status: nextStock === 0 ? 'OUT_OF_STOCK' : nextStock <= 3 ? 'LOW_STOCK' : 'NORMAL'
            });

            if (nextStock <= 3) {
              lowStockAlerts.push(`${op.tipe.produk_nama} - ${op.tipe.nama_tipe}`);
            }
          }
        }

        if (ctx.keyRecord?.id) {
          await conn.query('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [ctx.keyRecord.id]);
        }

        const resultPayload = {
          ok: true,
          duplicate: false,
          message: `Pemotongan stok otomatis untuk tiket "${cleanTicketId}" berhasil diproses.`,
          ticketId: cleanTicketId,
          ticketTitle: cleanTicketTitle,
          systemName: cleanSystemName,
          technicianName: cleanTechnician,
          source: ctx.source,
          activityIds,
          processedItems: processed,
          lowStockAlerts
        };

        await conn.query(
          `INSERT INTO ticket_consumptions (ticket_id, source, system_name, technician_name, activity_ids_json, response_json)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            cleanTicketId,
            ctx.source,
            cleanSystemName,
            cleanTechnician,
            JSON.stringify(activityIds),
            JSON.stringify(resultPayload)
          ]
        );

        return {
          ...resultPayload,
          _idempotentReplay: false
        };
      });
    } catch (err: unknown) {
      if (isDuplicateEntryError(err)) {
        const rows = await executeQuery<TicketConsumptionRow>(
          'SELECT * FROM ticket_consumptions WHERE UPPER(ticket_id) = UPPER(?) LIMIT 1',
          [cleanTicketId]
        );
        if (rows?.[0]) {
          if (ctx.keyRecord?.id) {
            await executeQuery('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [ctx.keyRecord.id]);
          }
          return buildConsumptionReplayPayload(rows[0], cleanTicketId);
        }
      }
      throw err;
    }
  });
}
