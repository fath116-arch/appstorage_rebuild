/**
 * Ticket Integration Router (Auto-Deduct Stock Webhook API, Stock Lookup, API Keys CRUD & Persistent Audit Logs)
 * FieldOps IT — Unified v1.2.11 Contract (Idempotent, Concurrency-Safe, Strict SN & Semantic Error Model)
 */

import express from 'express';
import crypto from 'crypto';
import { DbTxConnection, executeQuery, runTransaction } from '../db/database';
import { AuthenticatedRequest, requireAuth, requireFeature } from '../middleware/authMiddleware';
import { ActivityLogService } from '../services/activityLogService';
import { CatalogService } from '../services/catalogService';
import { getErrorMessage } from '../utils/errorUtils';

interface ApiKeyRecord {
  id: string;
  name: string;
  api_key_hash: string;
  system_name: string;
  allowed_actions?: string | string[] | null;
  is_active: boolean | number;
  created_at?: string;
  last_used_at?: string | null;
}

export type TicketIntegrationEventType =
  | 'CONSUME_SUCCESS'
  | 'CONSUME_FAILED'
  | 'STOCK_READ'
  | 'API_KEY_CREATED'
  | 'API_KEY_TOGGLED'
  | 'API_KEY_DELETED'
  | 'AUTH_FAILED';

export type TicketIntegrationSource = 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI';

export type TicketErrorCode =
  | 'INVALID_KEY'
  | 'FORBIDDEN'
  | 'OUT_OF_STOCK'
  | 'SKU_NOT_FOUND'
  | 'SERIAL_REQUIRED'
  | 'SERIAL_QUANTITY_INVALID'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

export class TicketApiError extends Error {
  public readonly httpStatus: number;
  public readonly code: TicketErrorCode;
  public readonly retryable: boolean;

  constructor(httpStatus: number, code: TicketErrorCode, message: string, retryable = false) {
    super(message);
    this.name = 'TicketApiError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.retryable = retryable;
  }
}

interface RecordTicketLogInput {
  eventType: TicketIntegrationEventType;
  source: TicketIntegrationSource;
  httpStatus: number;
  ticketId?: string | null;
  ticketTitle?: string | null;
  systemName?: string | null;
  technicianName?: string | null;
  apiKeyId?: string | null;
  apiKeyName?: string | null;
  actorName?: string | null;
  activityId?: string | null;
  items?: Array<{ sku?: string; name?: string; quantity: number; remainingQty?: number; unit?: string }> | null;
  message: string;
}

interface ConsumeProcessedItem {
  sku: string;
  name: string;
  deductedQty: number;
  remainingQty: number;
  unit: string;
  status: string;
}

export interface ConsumeResponsePayload {
  ok: true;
  duplicate: boolean;
  message: string;
  ticketId: string;
  ticketTitle: string;
  systemName: string;
  technicianName: string;
  source: 'WEBHOOK' | 'SIMULATOR';
  activityIds: string[];
  processedItems: ConsumeProcessedItem[];
  lowStockAlerts: string[];
}

const VALID_ALLOWED_ACTIONS = new Set(['tickets.consume', 'inventory.read']);
const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/i;

// In-process per-ticket lock to serialize concurrent calls on the same ticketId (protects both in-memory & MariaDB)
const ticketExecutionLocks = new Map<string, Promise<void>>();

async function withTicketLock<T>(ticketId: string, fn: () => Promise<T>): Promise<T> {
  const previous = ticketExecutionLocks.get(ticketId) || Promise.resolve();
  let releaseCurrent!: () => void;
  const currentGate = new Promise<void>(resolve => {
    releaseCurrent = resolve;
  });
  const chained = previous.then(() => currentGate, () => currentGate);
  ticketExecutionLocks.set(ticketId, chained);

  await previous;
  try {
    return await fn();
  } finally {
    releaseCurrent();
    if (ticketExecutionLocks.get(ticketId) === chained) {
      ticketExecutionLocks.delete(ticketId);
    }
  }
}

const router = express.Router();

function isDuplicateKeyDbError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; errno?: number };
  return e.code === 'ER_DUP_ENTRY' || e.errno === 1062;
}

function sendTicketError(res: express.Response, err: unknown, fallbackMessage = 'Terjadi kesalahan internal.') {
  if (err instanceof TicketApiError) {
    return res.status(err.httpStatus).json({
      ok: false,
      code: err.code,
      message: err.message,
      retryable: err.retryable
    });
  }
  return res.status(500).json({
    ok: false,
    code: 'INTERNAL_ERROR' satisfies TicketErrorCode,
    message: getErrorMessage(err, fallbackMessage),
    retryable: true
  });
}

function parseAllowedActions(raw: string | string[] | null | undefined): string[] {
  if (Array.isArray(raw)) {
    return raw.map(v => String(v));
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(v => String(v));
    } catch {
      return ['tickets.consume', 'inventory.read'];
    }
  }
  return ['tickets.consume', 'inventory.read'];
}

function parseCachedConsumeResponse(rawJson: string): ConsumeResponsePayload | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      ok: true,
      duplicate: true,
      message: String(parsed.message || `Tiket "${parsed.ticketId || ''}" sudah diproses sebelumnya (idempoten).`),
      ticketId: String(parsed.ticketId || ''),
      ticketTitle: String(parsed.ticketTitle || ''),
      systemName: String(parsed.systemName || ''),
      technicianName: String(parsed.technicianName || ''),
      source: parsed.source === 'SIMULATOR' ? 'SIMULATOR' : 'WEBHOOK',
      activityIds: Array.isArray(parsed.activityIds) ? parsed.activityIds.map(String) : [],
      processedItems: Array.isArray(parsed.processedItems) ? parsed.processedItems : [],
      lowStockAlerts: Array.isArray(parsed.lowStockAlerts) ? parsed.lowStockAlerts.map(String) : []
    };
  } catch {
    return null;
  }
}

async function recordTicketIntegrationLog(input: RecordTicketLogInput): Promise<void> {
  try {
    const id = `tlog-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const itemsJson = input.items ? JSON.stringify(input.items) : null;
    await executeQuery(
      `INSERT INTO ticket_integration_logs
        (id, event_type, source, http_status, ticket_id, ticket_title, system_name, technician_name, api_key_id, api_key_name, actor_name, activity_id, items_json, message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.eventType,
        input.source,
        input.httpStatus,
        input.ticketId ? String(input.ticketId).slice(0, 128) : null,
        input.ticketTitle ? String(input.ticketTitle).slice(0, 255) : null,
        input.systemName ? String(input.systemName).slice(0, 128) : null,
        input.technicianName ? String(input.technicianName).slice(0, 128) : null,
        input.apiKeyId ? String(input.apiKeyId).slice(0, 64) : null,
        input.apiKeyName ? String(input.apiKeyName).slice(0, 128) : null,
        input.actorName ? String(input.actorName).slice(0, 128) : null,
        input.activityId ? String(input.activityId).slice(0, 64) : null,
        itemsJson,
        String(input.message || '').slice(0, 1000)
      ]
    );
  } catch {
    // Non-blocking audit logging: jangan gagalkan operasi utama jika tabel log sedang bermasalah
  }
}

async function authenticateApiKey(
  req: express.Request,
  requiredAction?: 'tickets.consume' | 'inventory.read'
): Promise<{
  valid: boolean;
  statusCode?: number;
  code?: TicketErrorCode;
  keyRecord?: ApiKeyRecord;
  error?: string;
}> {
  const apiKeyHeader = req.headers['x-api-key'] || req.headers['x-app-api-key'];
  const authHeader = req.headers['authorization'];
  const bearerKey = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const rawKey = String((Array.isArray(apiKeyHeader) ? apiKeyHeader[0] : apiKeyHeader) || bearerKey || '').trim();

  if (!rawKey) {
    return {
      valid: false,
      statusCode: 401,
      code: 'INVALID_KEY',
      error: 'API Key wajib disertakan pada header X-API-Key atau Authorization: Bearer <token>.'
    };
  }

  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

  const rows = await executeQuery<ApiKeyRecord>(
    'SELECT * FROM api_keys WHERE api_key_hash = ?',
    [keyHash]
  );

  const matched = rows[0];
  if (!matched || !SHA256_HEX_REGEX.test(matched.api_key_hash || '')) {
    return {
      valid: false,
      statusCode: 401,
      code: 'INVALID_KEY',
      error: 'API Key tidak valid atau telah dicabut.'
    };
  }

  const providedDigest = Buffer.from(keyHash, 'hex');
  const storedDigest = Buffer.from(matched.api_key_hash.toLowerCase(), 'hex');
  if (providedDigest.length !== storedDigest.length || !crypto.timingSafeEqual(providedDigest, storedDigest)) {
    return {
      valid: false,
      statusCode: 401,
      code: 'INVALID_KEY',
      error: 'API Key tidak valid atau telah dicabut.'
    };
  }

  if (!matched.is_active) {
    return {
      valid: false,
      statusCode: 401,
      code: 'INVALID_KEY',
      keyRecord: matched,
      error: 'API Key sedang dinonaktifkan.'
    };
  }

  if (requiredAction) {
    const allowed = parseAllowedActions(matched.allowed_actions);
    if (!allowed.includes(requiredAction)) {
      return {
        valid: false,
        statusCode: 403,
        code: 'FORBIDDEN',
        keyRecord: matched,
        error: `API Key tidak memiliki izin "${requiredAction}".`
      };
    }
  }

  return { valid: true, keyRecord: matched };
}

async function getStockInTx(conn: DbTxConnection, tipeId: number): Promise<number> {
  const sjRows = (await conn.query(
    'SELECT COALESCE(SUM(GREATEST(0, jumlah - COALESCE(reserved_qty, 0))), 0) as total FROM stok_jumlah WHERE tipe_id = ?',
    [tipeId]
  )) as Array<{ total?: number | string }>;
  const itemRows = (await conn.query(
    `SELECT COUNT(*) as total FROM item WHERE tipe_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')`,
    [tipeId]
  )) as Array<{ total?: number | string }>;
  return Number(sjRows?.[0]?.total || 0) + Number(itemRows?.[0]?.total || 0);
}

interface ConsumeInput {
  ticketId: string;
  ticketTitle: string;
  systemName?: string;
  technicianName?: string;
  items: Array<{ sku?: string; kode_id?: string; quantity?: number | string; qty?: number | string }>;
}

interface LockedSerialRow {
  id: string;
  kode_id: string;
  tipe_id: number;
  box_id: string;
  status: string;
  kondisi?: string | null;
  kode_box?: string;
  nama_tipe?: string;
  nama_produk?: string;
  tipe_stok?: string;
}

interface MatchedTipeRow {
  id: number;
  nama_tipe: string;
  prefix_id?: string | null;
  mode_stok?: string | null;
  produk_nama?: string;
  tipe_stok?: string;
}

type PlannedConsumptionOp =
  | {
      kind: 'serial';
      sku: string;
      item: LockedSerialRow;
    }
  | {
      kind: 'quantity';
      sku: string;
      qty: number;
      matchedTipe: MatchedTipeRow;
      deductions: Array<{ boxId: string; take: number }>;
    };

function parsePositiveIntegerQty(rawQty: unknown, skuLabel: string): number {
  if (rawQty === undefined) return 1;
  if (typeof rawQty === 'boolean' || rawQty === null || String(rawQty).trim() === '') {
    throw new TicketApiError(
      400,
      'VALIDATION_ERROR',
      `Kuantitas untuk item "${skuLabel || '-'}" tidak valid. Wajib berupa bilangan bulat >= 1.`,
      false
    );
  }
  const num = Number(rawQty);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0) {
    throw new TicketApiError(
      400,
      'VALIDATION_ERROR',
      `Kuantitas untuk item "${skuLabel || '-'}" (${String(rawQty)}) tidak valid. Wajib berupa bilangan bulat >= 1.`,
      false
    );
  }
  return num;
}

async function fetchExistingTicketConsumption(ticketId: string): Promise<ConsumeResponsePayload | null> {
  const rows = await executeQuery<{ response_json?: string }>(
    'SELECT response_json FROM ticket_consumptions WHERE ticket_id = ?',
    [ticketId]
  );
  if (!rows || rows.length === 0 || !rows[0].response_json) return null;
  return parseCachedConsumeResponse(rows[0].response_json);
}

async function executeTicketConsumption(
  input: ConsumeInput,
  ctx: {
    source: 'WEBHOOK' | 'SIMULATOR';
    keyRecord?: ApiKeyRecord;
    actorUser?: { id: string; name: string };
  }
): Promise<ConsumeResponsePayload> {
  const cleanTicketId = String(input.ticketId || '').trim();
  const cleanTicketTitle = String(input.ticketTitle || '').trim();
  const cleanSystemName = String(
    input.systemName || ctx.keyRecord?.system_name || (ctx.source === 'SIMULATOR' ? 'Simulator Integrasi' : 'Sistem Tiket')
  ).trim();
  const cleanTechnician = String(input.technicianName || ctx.actorUser?.name || 'Teknisi Lapangan Tiket').trim();

  if (!cleanTicketId || !cleanTicketTitle || !Array.isArray(input.items) || input.items.length === 0) {
    throw new TicketApiError(
      400,
      'VALIDATION_ERROR',
      'Payload tidak lengkap. Wajib menyertakan ticketId, ticketTitle, dan array items [{ sku, quantity }].',
      false
    );
  }

  if (cleanTicketId.length > 128) {
    throw new TicketApiError(
      400,
      'VALIDATION_ERROR',
      'ticketId maksimal 128 karakter.',
      false
    );
  }

  const parsedItems: Array<{ sku: string; qty: number }> = [];
  for (const reqIt of input.items) {
    const sku = String(reqIt?.sku || reqIt?.kode_id || '').trim();
    if (!sku) {
      throw new TicketApiError(
        400,
        'VALIDATION_ERROR',
        `Item ${JSON.stringify(reqIt)} tidak valid. SKU/kode_id wajib diisi.`,
        false
      );
    }
    const rawQty = reqIt?.quantity !== undefined ? reqIt.quantity : reqIt?.qty;
    const qty = parsePositiveIntegerQty(rawQty, sku);
    parsedItems.push({ sku, qty });
  }

  return await withTicketLock(cleanTicketId, async () => {
    try {
      return await runTransaction(async (conn) => {
        // 1. Cek idempotensi secara atomik (row lock FOR UPDATE pada MariaDB)
        const existingRows = (await conn.query(
          'SELECT response_json FROM ticket_consumptions WHERE ticket_id = ? FOR UPDATE',
          [cleanTicketId]
        )) as Array<{ response_json?: string }>;

        if (existingRows && existingRows.length > 0 && existingRows[0].response_json) {
          const cached = parseCachedConsumeResponse(existingRows[0].response_json);
          if (cached) return cached;
        }

        // 2. Phase A: Kunci baris stok & validasi seluruh item terlebih dahulu (jamin atomicity di MariaDB & memory mode)
        const plannedOps: PlannedConsumptionOp[] = [];
        const claimedSerialIds = new Set<string>();
        const boxAvailCache = new Map<string, number>();

        for (const { sku, qty } of parsedItems) {
          const itemRows = (await conn.query(
            `SELECT i.*, b.kode as kode_box, t.nama_tipe, p.nama as nama_produk,
                    p.id as produk_id, p.kategori_barang, p.tipe_stok
             FROM item i
             JOIN box b ON i.box_id = b.id
             JOIN tipe t ON i.tipe_id = t.id
             JOIN produk p ON t.produk_id = p.id
             WHERE UPPER(i.kode_id) = UPPER(?)
             FOR UPDATE`,
            [sku]
          )) as LockedSerialRow[];

          if (itemRows && itemRows.length > 0) {
            const serialItem = itemRows[0];
            if (qty !== 1) {
              throw new TicketApiError(
                400,
                'SERIAL_QUANTITY_INVALID',
                `SKU "${sku}" adalah Serial Number unit tunggal. Kuantitas wajib tepat 1.`,
                false
              );
            }
            if (claimedSerialIds.has(serialItem.id)) {
              throw new TicketApiError(
                409,
                'OUT_OF_STOCK',
                `Serial Number "${sku}" diduplikasi dalam satu permintaan tiket.`,
                false
              );
            }
            if (serialItem.status !== 'aktif' || serialItem.kondisi === 'Rusak') {
              throw new TicketApiError(
                409,
                'OUT_OF_STOCK',
                `Item "${sku}" tidak tersedia (status: ${serialItem.status}, kondisi: ${serialItem.kondisi || 'Baik'}).`,
                false
              );
            }
            claimedSerialIds.add(serialItem.id);
            plannedOps.push({ kind: 'serial', sku, item: serialItem });
            continue;
          }

          // Cek kecocokan ke varian tipe katalog
          const tipeRows = (await conn.query(
            `SELECT t.id, t.nama_tipe, t.prefix_id, t.mode_stok, p.nama as produk_nama, p.tipe_stok
             FROM tipe t
             JOIN produk p ON t.produk_id = p.id
             WHERE t.aktif = 1 AND p.aktif = 1
               AND (UPPER(t.prefix_id) = UPPER(?) OR UPPER(t.nama_tipe) = UPPER(?) OR CONCAT('TIPE-', t.id) = UPPER(?) OR UPPER(p.nama) = UPPER(?))
             LIMIT 1`,
            [sku, sku, sku, sku]
          )) as MatchedTipeRow[];

          const matchedTipe = tipeRows[0];
          if (!matchedTipe) {
            throw new TicketApiError(
              404,
              'SKU_NOT_FOUND',
              `SKU / Serial Number "${sku}" tidak ditemukan di master katalog.`,
              false
            );
          }

          const modeStok = matchedTipe.mode_stok || 'per_id';
          if (modeStok !== 'jumlah') {
            throw new TicketApiError(
              400,
              'SERIAL_REQUIRED',
              `Item "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" (${sku}) dilacak berdasarkan Serial Number (tracking: serial). Wajib kirimkan Serial Number fisik dengan quantity = 1.`,
              false
            );
          }

          const boxRows = (await conn.query(
            `SELECT sj.tipe_id, sj.box_id, sj.jumlah, sj.reserved_qty,
                    b.kode as box_kode, b.keterangan as box_keterangan
             FROM stok_jumlah sj
             JOIN box b ON sj.box_id = b.id
             WHERE sj.tipe_id = ? AND sj.jumlah > 0
             ORDER BY b.kode ASC
             FOR UPDATE`,
            [matchedTipe.id]
          )) as Array<{ tipe_id: number; box_id: string; jumlah: number; reserved_qty?: number | null }>;

          let totalAvailableForTipe = 0;
          let remainingToDeduct = qty;
          const deductions: Array<{ boxId: string; take: number }> = [];

          for (const sj of boxRows || []) {
            const cacheKey = `${matchedTipe.id}::${sj.box_id}`;
            if (!boxAvailCache.has(cacheKey)) {
              boxAvailCache.set(cacheKey, Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0)));
            }
            const availBox = boxAvailCache.get(cacheKey) || 0;
            totalAvailableForTipe += availBox;
            if (remainingToDeduct > 0 && availBox > 0) {
              const take = Math.min(availBox, remainingToDeduct);
              deductions.push({ boxId: sj.box_id, take });
              boxAvailCache.set(cacheKey, availBox - take);
              remainingToDeduct -= take;
            }
          }

          if (remainingToDeduct > 0) {
            throw new TicketApiError(
              409,
              'OUT_OF_STOCK',
              `Stok "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" (${sku}) tidak mencukupi! Tersedia: ${totalAvailableForTipe}, Diminta: ${qty}.`,
              false
            );
          }

          plannedOps.push({
            kind: 'quantity',
            sku,
            qty,
            matchedTipe,
            deductions
          });
        }

        // 3. Phase B: Eksekusi seluruh mutasi stok & catatan aktivitas
        const processed: ConsumeProcessedItem[] = [];
        const lowStockAlerts: string[] = [];
        const activityIds: string[] = [];
        const actorId = ctx.actorUser?.id || 'api-system';
        const recordedByNama = ctx.source === 'SIMULATOR'
          ? `${ctx.actorUser?.name || 'Admin'} (Simulator)`
          : (cleanSystemName || ctx.keyRecord?.name || 'Sistem Tiket');

        for (const op of plannedOps) {
          if (op.kind === 'serial') {
            await conn.query("UPDATE item SET status = 'keluar' WHERE id = ?", [op.item.id]);
            const remaining = await getStockInTx(conn, op.item.tipe_id);

            const act = await ActivityLogService.recordActivity({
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
            }, conn);

            if (act?.idAktivitas) activityIds.push(act.idAktivitas);

            processed.push({
              sku: op.item.kode_id,
              name: `${op.item.nama_produk} - ${op.item.nama_tipe}`,
              deductedQty: 1,
              remainingQty: remaining,
              unit: op.item.tipe_stok || 'unit',
              status: remaining === 0 ? 'OUT_OF_STOCK' : remaining <= 3 ? 'LOW_STOCK' : 'NORMAL'
            });
            if (remaining <= 3) lowStockAlerts.push(`${op.item.nama_produk} - ${op.item.nama_tipe}`);
          } else {
            for (const d of op.deductions) {
              await conn.query(
                'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE tipe_id = ? AND box_id = ?',
                [d.take, op.matchedTipe.id, d.boxId]
              );
            }

            const nextStock = await getStockInTx(conn, op.matchedTipe.id);
            const act = await ActivityLogService.recordActivity({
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
              qty_total: op.qty,
              catatan: `${cleanSystemName}: ${cleanTicketTitle}`,
              details: [
                {
                  tipe_id: op.matchedTipe.id,
                  item_id: null,
                  kode_id: op.matchedTipe.prefix_id || `TIPE-${op.matchedTipe.id}`,
                  nama_snapshot: `${op.matchedTipe.produk_nama} - ${op.matchedTipe.nama_tipe}`,
                  jumlah: op.qty,
                  status_sebelum: 'aktif',
                  status_sesudah: 'keluar'
                }
              ]
            }, conn);

            if (act?.idAktivitas) activityIds.push(act.idAktivitas);

            processed.push({
              sku: op.sku,
              name: `${op.matchedTipe.produk_nama} - ${op.matchedTipe.nama_tipe}`,
              deductedQty: op.qty,
              remainingQty: nextStock,
              unit: op.matchedTipe.tipe_stok || 'unit',
              status: nextStock === 0 ? 'OUT_OF_STOCK' : nextStock <= 3 ? 'LOW_STOCK' : 'NORMAL'
            });

            if (nextStock <= 3) {
              lowStockAlerts.push(`${op.matchedTipe.produk_nama} - ${op.matchedTipe.nama_tipe}`);
            }
          }
        }

        if (ctx.keyRecord?.id) {
          await conn.query('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [ctx.keyRecord.id]);
        }

        const responsePayload: ConsumeResponsePayload = {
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
            JSON.stringify(responsePayload)
          ]
        );

        return responsePayload;
      });
    } catch (err: unknown) {
      if (isDuplicateKeyDbError(err)) {
        const cached = await fetchExistingTicketConsumption(cleanTicketId);
        if (cached) return cached;
      }
      throw err;
    }
  });
}

/**
 * GET /api/tickets/stock
 * Endpoint eksternal terautentikasi API Key untuk mengecek daftar SKU & sisa stok katalog
 */
router.get('/stock', async (req: express.Request, res: express.Response) => {
  try {
    const authRes = await authenticateApiKey(req, 'inventory.read');
    if (!authRes.valid) {
      const status = authRes.statusCode || 401;
      const code = authRes.code || 'INVALID_KEY';
      await recordTicketIntegrationLog({
        eventType: 'AUTH_FAILED',
        source: 'WEBHOOK',
        httpStatus: status,
        systemName: authRes.keyRecord?.system_name || null,
        apiKeyId: authRes.keyRecord?.id || null,
        apiKeyName: authRes.keyRecord?.name || null,
        message: `GET /api/tickets/stock ditolak [${code}]: ${authRes.error || 'Otentikasi gagal'}`
      });
      return res.status(status).json({
        ok: false,
        code,
        message: authRes.error || 'Otentikasi API Key gagal.',
        retryable: false
      });
    }

    const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';
    const skuFilter = req.query.sku ? String(req.query.sku).trim().toUpperCase() : '';
    const limitRaw = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
    const offsetRaw = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    const limit = Number.isFinite(limitRaw) ? Math.min(200, Math.max(1, limitRaw)) : 50;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

    const prods = await CatalogService.listProdukWithFullDetails();
    const allVariants: Array<{
      sku: string;
      name: string;
      unit: string;
      available: number;
      tracking: 'serial' | 'quantity';
      stockStatus: string;
      tipeId: number;
      produkId: number;
      kategoriNama: string;
      kategoriBarang: string;
      reserved: number;
      damaged: number;
      boxes: Array<{ boxKode: string; jumlah: number }>;
    }> = [];

    for (const p of prods) {
      for (const t of p.tipes || []) {
        const sku = (t.prefix_id && t.prefix_id.trim()) ? t.prefix_id.trim() : `TIPE-${t.id}`;
        const tracking: 'serial' | 'quantity' = t.mode_stok === 'jumlah' ? 'quantity' : 'serial';
        const row = {
          sku,
          name: `${p.nama} - ${t.nama_tipe}`,
          unit: p.tipe_stok || 'unit',
          available: Number(t.stok_tersedia || 0),
          tracking,
          stockStatus: t.status_stok || 'aman',
          tipeId: t.id,
          produkId: p.id,
          kategoriNama: p.jenis_nama || p.kategori_nama || '-',
          kategoriBarang: p.kategori_barang || 'Barang Habis Pakai',
          reserved: Number(t.stok_dipesan || 0),
          damaged: Number(t.stok_rusak || 0),
          boxes: (t.sebaran_box || []).map(sb => ({
            boxKode: sb.box_kode,
            jumlah: Number(sb.jumlah || 0)
          }))
        };

        if (skuFilter) {
          const matchesSku =
            row.sku.toUpperCase() === skuFilter ||
            `TIPE-${t.id}` === skuFilter ||
            (t.prefix_id && t.prefix_id.trim().toUpperCase() === skuFilter) ||
            t.nama_tipe.trim().toUpperCase() === skuFilter;
          if (!matchesSku) continue;
        }

        if (search) {
          const hay = [
            row.sku,
            `TIPE-${t.id}`,
            row.name,
            p.nama,
            t.nama_tipe,
            row.kategoriNama,
            t.prefix_id || ''
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(search)) continue;
        }

        allVariants.push(row);
      }
    }

    const total = allVariants.length;
    const items = allVariants.slice(offset, offset + limit);

    if (authRes.keyRecord?.id) {
      await executeQuery('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [authRes.keyRecord.id]);
    }

    await recordTicketIntegrationLog({
      eventType: 'STOCK_READ',
      source: 'WEBHOOK',
      httpStatus: 200,
      systemName: authRes.keyRecord?.system_name || null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      message: `Query stok katalog (${items.length} dari ${total} varian${skuFilter ? `, filter SKU: ${skuFilter}` : search ? `, pencarian: "${search}"` : ''})`
    });

    return res.json({
      ok: true,
      total,
      limit,
      offset,
      items
    });
  } catch (err: unknown) {
    return sendTicketError(res, err, 'Gagal membaca stok katalog.');
  }
});

/**
 * POST /api/tickets/consume
 * Webhook resmi auto-deduct data barang oleh sistem tiket eksternal (Jira, GLPI, Zendesk, Custom Web)
 */
router.post('/consume', async (req: express.Request, res: express.Response) => {
  const { ticketId, ticketTitle, systemName, technicianName, items: requestedItems } = req.body || {};

  const authRes = await authenticateApiKey(req, 'tickets.consume');
  if (!authRes.valid) {
    const status = authRes.statusCode || 401;
    const code = authRes.code || 'INVALID_KEY';
    await recordTicketIntegrationLog({
      eventType: 'AUTH_FAILED',
      source: 'WEBHOOK',
      httpStatus: status,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: ticketTitle ? String(ticketTitle) : null,
      systemName: systemName ? String(systemName) : authRes.keyRecord?.system_name || null,
      technicianName: technicianName ? String(technicianName) : null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      message: `POST /api/tickets/consume ditolak [${code}]: ${authRes.error || 'Otentikasi gagal'}`
    });
    return res.status(status).json({
      ok: false,
      code,
      message: authRes.error || 'Otentikasi API Key gagal.',
      retryable: false
    });
  }

  try {
    const result = await executeTicketConsumption(
      { ticketId, ticketTitle, systemName, technicianName, items: requestedItems },
      { source: 'WEBHOOK', keyRecord: authRes.keyRecord }
    );

    if (!result.duplicate) {
      await recordTicketIntegrationLog({
        eventType: 'CONSUME_SUCCESS',
        source: 'WEBHOOK',
        httpStatus: 200,
        ticketId: result.ticketId,
        ticketTitle: result.ticketTitle,
        systemName: result.systemName,
        technicianName: result.technicianName,
        apiKeyId: authRes.keyRecord?.id || null,
        apiKeyName: authRes.keyRecord?.name || null,
        activityId: result.activityIds[0] || null,
        items: result.processedItems.map(p => ({
          sku: p.sku,
          name: p.name,
          quantity: p.deductedQty,
          remainingQty: p.remainingQty,
          unit: p.unit
        })),
        message: result.message
      });
    }

    return res.status(200).json(result);
  } catch (err: unknown) {
    const httpStatus = err instanceof TicketApiError ? err.httpStatus : 500;
    const errCode = err instanceof TicketApiError ? err.code : 'INTERNAL_ERROR';
    const errMsg = getErrorMessage(err, 'Gagal memproses pemotongan stok tiket.');

    await recordTicketIntegrationLog({
      eventType: 'CONSUME_FAILED',
      source: 'WEBHOOK',
      httpStatus,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: ticketTitle ? String(ticketTitle) : null,
      systemName: systemName ? String(systemName) : authRes.keyRecord?.system_name || null,
      technicianName: technicianName ? String(technicianName) : null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      items: Array.isArray(requestedItems)
        ? requestedItems.map((it: any) => ({
            sku: String(it?.sku || it?.kode_id || ''),
            name: String(it?.sku || it?.kode_id || ''),
            quantity: Number(it?.quantity ?? it?.qty ?? 1)
          }))
        : null,
      message: `[${errCode}] ${errMsg}`
    });

    return sendTicketError(res, err, 'Gagal memproses pemotongan stok tiket.');
  }
});

/**
 * POST /api/tickets/simulate
 * Endpoint simulator resmi di dalam UI Hub Integrasi Tiket (memanggil engine pemotongan tiket yang sama)
 */
router.post('/simulate', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res: express.Response) => {
  const { ticketId, ticketTitle, systemName, technicianName, items: requestedItems } = req.body || {};
  try {
    const result = await executeTicketConsumption(
      { ticketId, ticketTitle, systemName, technicianName, items: requestedItems },
      {
        source: 'SIMULATOR',
        actorUser: { id: req.user!.id, name: req.user!.name }
      }
    );

    if (!result.duplicate) {
      await recordTicketIntegrationLog({
        eventType: 'CONSUME_SUCCESS',
        source: 'SIMULATOR',
        httpStatus: 200,
        ticketId: result.ticketId,
        ticketTitle: result.ticketTitle,
        systemName: result.systemName,
        technicianName: result.technicianName,
        actorName: req.user!.name,
        activityId: result.activityIds[0] || null,
        items: result.processedItems.map(p => ({
          sku: p.sku,
          name: p.name,
          quantity: p.deductedQty,
          remainingQty: p.remainingQty,
          unit: p.unit
        })),
        message: result.message
      });
    }

    return res.status(200).json(result);
  } catch (err: unknown) {
    const httpStatus = err instanceof TicketApiError ? err.httpStatus : 500;
    const errCode = err instanceof TicketApiError ? err.code : 'INTERNAL_ERROR';
    const errMsg = getErrorMessage(err, 'Simulasi pemotongan stok tiket gagal.');

    await recordTicketIntegrationLog({
      eventType: 'CONSUME_FAILED',
      source: 'SIMULATOR',
      httpStatus,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: ticketTitle ? String(ticketTitle) : null,
      systemName: systemName ? String(systemName) : 'Simulator Integrasi',
      technicianName: technicianName ? String(technicianName) : req.user!.name,
      actorName: req.user!.name,
      items: Array.isArray(requestedItems)
        ? requestedItems.map((it: any) => ({
            sku: String(it?.sku || it?.kode_id || ''),
            name: String(it?.sku || it?.kode_id || ''),
            quantity: Number(it?.quantity ?? it?.qty ?? 1)
          }))
        : null,
      message: `[${errCode}] ${errMsg}`
    });

    return sendTicketError(res, err, 'Simulasi pemotongan stok tiket gagal.');
  }
});

// GET /api/tickets/keys
router.get('/keys', requireAuth, requireFeature('integration_tickets'), async (_req, res) => {
  try {
    const keys = await executeQuery<Omit<ApiKeyRecord, 'api_key_hash'>>(
      'SELECT id, name, system_name, allowed_actions, is_active, created_at, last_used_at FROM api_keys ORDER BY created_at DESC'
    );
    const normalized = keys.map(k => ({
      id: k.id,
      name: k.name,
      system_name: k.system_name,
      allowed_actions: parseAllowedActions(k.allowed_actions),
      is_active: Boolean(k.is_active),
      created_at: k.created_at,
      last_used_at: k.last_used_at || null
    }));
    return res.json({ ok: true, keys: normalized });
  } catch (err: unknown) {
    return sendTicketError(res, err, 'Gagal memuat daftar API Key.');
  }
});

// POST /api/tickets/keys
router.post('/keys', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res) => {
  try {
    const { name, systemName, allowedActions } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanSystem = String(systemName || '').trim();
    if (!cleanName || !cleanSystem) {
      throw new TicketApiError(400, 'VALIDATION_ERROR', 'Nama dan Nama Sistem wajib diisi.', false);
    }

    let sanitizedActions = ['tickets.consume', 'inventory.read'];
    if (Array.isArray(allowedActions) && allowedActions.length > 0) {
      const filtered = allowedActions.map(String).filter(a => VALID_ALLOWED_ACTIONS.has(a));
      if (filtered.length === 0) {
        throw new TicketApiError(400, 'VALIDATION_ERROR', 'Minimal pilih 1 izin aksi API Key yang valid.', false);
      }
      sanitizedActions = Array.from(new Set(filtered));
    }

    const rawKey = `fops_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const keyId = `key-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    await executeQuery(
      `INSERT INTO api_keys (id, name, api_key_hash, system_name, allowed_actions, is_active)
       VALUES (?, ?, ?, ?, ?, TRUE)`,
      [keyId, cleanName, keyHash, cleanSystem, JSON.stringify(sanitizedActions)]
    );

    await recordTicketIntegrationLog({
      eventType: 'API_KEY_CREATED',
      source: 'ADMIN_UI',
      httpStatus: 201,
      systemName: cleanSystem,
      apiKeyId: keyId,
      apiKeyName: cleanName,
      actorName: req.user!.name,
      message: `API Key baru "${cleanName}" (${cleanSystem}) dibuat oleh ${req.user!.name}.`
    });

    return res.status(201).json({
      ok: true,
      message: 'API Key berhasil digenerate. Harap simpan key ini sekarang, karena tidak akan ditampilkan kembali.',
      apiKey: rawKey,
      keyId,
      name: cleanName,
      systemName: cleanSystem,
      allowedActions: sanitizedActions
    });
  } catch (err: unknown) {
    return sendTicketError(res, err, 'Gagal membuat API Key.');
  }
});

// PATCH /api/tickets/keys/:id (Toggle / set is_active secara permanen)
router.patch('/keys/:id', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res) => {
  try {
    const keyId = String(req.params.id || '').trim();
    const existingRows = await executeQuery<ApiKeyRecord>('SELECT * FROM api_keys WHERE id = ?', [keyId]);
    if (!existingRows || existingRows.length === 0) {
      throw new TicketApiError(404, 'NOT_FOUND', 'API Key tidak ditemukan.', false);
    }
    const existing = existingRows[0];
    const requested = req.body?.isActive ?? req.body?.is_active;
    const nextActive = requested !== undefined ? Boolean(requested) : !Boolean(existing.is_active);

    await executeQuery('UPDATE api_keys SET is_active = ? WHERE id = ?', [nextActive ? 1 : 0, keyId]);

    await recordTicketIntegrationLog({
      eventType: 'API_KEY_TOGGLED',
      source: 'ADMIN_UI',
      httpStatus: 200,
      systemName: existing.system_name,
      apiKeyId: existing.id,
      apiKeyName: existing.name,
      actorName: req.user!.name,
      message: `Status API Key "${existing.name}" diubah menjadi ${nextActive ? 'AKTIF' : 'NONAKTIF'} oleh ${req.user!.name}.`
    });

    return res.json({
      ok: true,
      message: `API Key "${existing.name}" berhasil ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`,
      key: {
        id: existing.id,
        name: existing.name,
        system_name: existing.system_name,
        is_active: nextActive,
        allowed_actions: parseAllowedActions(existing.allowed_actions),
        created_at: existing.created_at,
        last_used_at: existing.last_used_at || null
      }
    });
  } catch (err: unknown) {
    return sendTicketError(res, err, 'Gagal memperbarui status API Key.');
  }
});

// DELETE /api/tickets/keys/:id (Hapus API Key secara permanen)
router.delete('/keys/:id', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res) => {
  try {
    const keyId = String(req.params.id || '').trim();
    const existingRows = await executeQuery<ApiKeyRecord>('SELECT * FROM api_keys WHERE id = ?', [keyId]);
    if (!existingRows || existingRows.length === 0) {
      throw new TicketApiError(404, 'NOT_FOUND', 'API Key tidak ditemukan.', false);
    }
    const existing = existingRows[0];

    await executeQuery('DELETE FROM api_keys WHERE id = ?', [keyId]);

    await recordTicketIntegrationLog({
      eventType: 'API_KEY_DELETED',
      source: 'ADMIN_UI',
      httpStatus: 200,
      systemName: existing.system_name,
      apiKeyId: existing.id,
      apiKeyName: existing.name,
      actorName: req.user!.name,
      message: `API Key "${existing.name}" (${existing.system_name}) dihapus permanen oleh ${req.user!.name}.`
    });

    return res.json({
      ok: true,
      message: `API Key "${existing.name}" berhasil dihapus.`
    });
  } catch (err: unknown) {
    return sendTicketError(res, err, 'Gagal menghapus API Key.');
  }
});

// GET /api/tickets/logs (Log Aktivitas Persisten di dalam fitur Integrasi Tiket)
router.get('/logs', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const source = req.query.source ? String(req.query.source).trim().toUpperCase() : '';
    const eventType = req.query.eventType ? String(req.query.eventType).trim().toUpperCase() : '';
    const status = req.query.status ? String(req.query.status).trim().toLowerCase() : '';
    const search = req.query.search ? String(req.query.search).trim() : '';
    const limitRaw = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
    const offsetRaw = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    const limit = Number.isFinite(limitRaw) ? Math.min(500, Math.max(1, limitRaw)) : 100;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (source && source !== 'ALL') {
      conditions.push('source = ?');
      params.push(source);
    }
    if (eventType && eventType !== 'ALL') {
      conditions.push('event_type = ?');
      params.push(eventType);
    }
    if (status === 'success') {
      conditions.push('http_status < 400');
    } else if (status === 'failed') {
      conditions.push('http_status >= 400');
    }
    if (search) {
      const like = `%${search}%`;
      conditions.push(
        '(ticket_id LIKE ? OR ticket_title LIKE ? OR system_name LIKE ? OR technician_name LIKE ? OR api_key_name LIKE ? OR actor_name LIKE ? OR activity_id LIKE ? OR message LIKE ? OR items_json LIKE ?)'
      );
      for (let i = 0; i < 9; i++) params.push(like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRows = await executeQuery<{ total: number | string }>(
      `SELECT COUNT(*) AS total FROM ticket_integration_logs ${whereClause}`,
      params
    );
    const total = Number(countRows?.[0]?.total || 0);

    const rows = await executeQuery<any>(
      `SELECT * FROM ticket_integration_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const logs = rows.map(row => {
      let items: Array<{ sku?: string; name?: string; quantity: number; remainingQty?: number; unit?: string }> = [];
      if (row.items_json) {
        try {
          const parsed = JSON.parse(row.items_json);
          if (Array.isArray(parsed)) items = parsed;
        } catch {
          items = [];
        }
      }
      return {
        id: row.id,
        eventType: row.event_type,
        source: row.source,
        httpStatus: Number(row.http_status || 200),
        ticketId: row.ticket_id || null,
        ticketTitle: row.ticket_title || null,
        systemName: row.system_name || null,
        technicianName: row.technician_name || null,
        apiKeyId: row.api_key_id || null,
        apiKeyName: row.api_key_name || null,
        actorName: row.actor_name || null,
        activityId: row.activity_id || null,
        items,
        message: row.message || '',
        createdAt: row.created_at
      };
    });

    return res.json({
      ok: true,
      total,
      limit,
      offset,
      logs
    });
  } catch (err: unknown) {
    return sendTicketError(res, err, 'Gagal memuat log integrasi tiket.');
  }
});

export default router;
