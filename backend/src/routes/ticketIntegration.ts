/**
 * Ticket Integration Router (v1.4.0 Produk-Only Contract)
 * - Auto-Deduct & Refund with Per-Ticket Mutex, ticket_consumptions / ticket_idempotency, & 2-Phase Atomic Transactions
 * - Pure SHA-256 + crypto.timingSafeEqual API Key Auth, Expiry, Sliding Rate Limit (429)
 * - Tokenized Stock Search (including "modem/zte", SN, notes, boxes), Optional SN Listing, & Semantic Error Codes
 */

import express from 'express';
import crypto from 'crypto';
import { DbTxConnection, executeQuery, runTransaction } from '../db/database';
import { AuthenticatedRequest, requireAuth, requireFeature, requireRole } from '../middleware/authMiddleware';
import { ActivityDetailInput, ActivityLogService } from '../services/activityLogService';
import { CableStockService, computeRollStatus, fromCm, toCm } from '../services/cableStockService';
import { normalizeModeStok } from '../services/catalogService';
import {
  getActiveDataSourceName,
  getRequestLogMeta,
  isDatabaseError,
  isLogDebugEnabled,
  recordIntegrationLog,
  type IntegrationLogEventType,
  type IntegrationLogLevel
} from '../services/integrationLogService';
import { StockService } from '../services/stockService';
import {
  EXTERNAL_STOCK_KNOWN_QUERY_KEYS,
  detectUnknownQueryParams,
  parseExternalStockLimit,
  queryExternalIntegrationStockWithTrace
} from '../services/ticketInventoryService';
import { WhatsappAlertService } from '../services/whatsappAlertService';
import { getErrorMessage } from '../utils/errorUtils';
import { parseToDate, toMysqlUtcDatetime, toMysqlUtcSeconds } from '../utils/timezone';
import { demoModeSqlPredicate, getActiveDemoFlag, isDemoModeEnabled } from '../utils/demoMode';
import { getDbRuntimeStatus } from '../db/database';

export type TicketErrorCode =
  | 'INVALID_KEY'
  | 'FORBIDDEN'
  | 'RATE_LIMITED'
  | 'SKU_NOT_FOUND'
  | 'OUT_OF_STOCK'
  | 'SERIAL_REQUIRED'
  | 'SERIAL_QUANTITY_INVALID'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

export class TicketApiError extends Error {
  status: number;
  code: TicketErrorCode;
  retryable: boolean;
  retryAfterSeconds?: number;

  constructor(
    status: number,
    code: TicketErrorCode,
    message: string,
    options?: { retryable?: boolean; retryAfterSeconds?: number }
  ) {
    super(message);
    this.name = 'TicketApiError';
    this.status = status;
    this.code = code;
    this.retryable = options?.retryable ?? (status === 429 || status >= 500);
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

function toTicketError(err: unknown, fallbackMessage: string): TicketApiError {
  if (err instanceof TicketApiError) return err;
  return new TicketApiError(500, 'INTERNAL_ERROR', getErrorMessage(err, fallbackMessage), {
    retryable: true
  });
}

function sendTicketError(res: express.Response, err: TicketApiError) {
  return res.status(err.status).json({
    ok: false,
    code: err.code,
    message: err.message,
    retryable: err.retryable,
    ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {})
  });
}

function isDuplicateEntryError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; errno?: number; message?: string };
  return (
    e.code === 'ER_DUP_ENTRY' ||
    e.errno === 1062 ||
    String(e.message || '').includes('Duplicate entry')
  );
}

interface ApiKeyRecord {
  id: string;
  name: string;
  api_key_hash: string;
  system_name: string;
  allowed_actions?: string | string[] | null;
  expires_at?: string | null;
  rate_limit_per_min?: number | null;
  is_active: boolean | number;
  is_demo?: boolean | number;
  created_at?: string;
  last_used_at?: string | null;
}

interface TicketConsumptionRow {
  ticket_id: string;
  source: string;
  system_name?: string | null;
  technician_name?: string | null;
  activity_ids_json?: string | null;
  response_json: string;
  created_at?: string;
}

interface TicketIdempotencyRow {
  id: string;
  action_type: string;
  ticket_id: string;
  system_name?: string | null;
  api_key_id?: string | null;
  activity_ids_json?: string | null;
  response_json: string;
  created_at?: string;
}

export type TicketIntegrationEventType =
  | 'CONSUME_SUCCESS'
  | 'CONSUME_FAILED'
  | 'CONSUME_IDEMPOTENT'
  | 'REFUND_SUCCESS'
  | 'REFUND_FAILED'
  | 'REFUND_IDEMPOTENT'
  | 'STOCK_READ'
  | 'API_KEY_CREATED'
  | 'API_KEY_TOGGLED'
  | 'API_KEY_UPDATED'
  | 'API_KEY_DELETED'
  | 'AUTH_FAILED'
  | 'RATE_LIMITED';

export type TicketIntegrationSource = 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI';
export type AllowedTicketAction = 'tickets.consume' | 'tickets.refund' | 'inventory.read';

interface RecordTicketLogInput {
  eventType: TicketIntegrationEventType | IntegrationLogEventType;
  source: TicketIntegrationSource;
  level?: IntegrationLogLevel;
  httpStatus: number;
  requestId?: string | null;
  method?: string | null;
  path?: string | null;
  query?: Record<string, unknown> | null;
  clientInfo?: string | null;
  durationMs?: number | null;
  dataSource?: string | null;
  emptyReason?: string | null;
  debugInfo?: Record<string, unknown> | null;
  errorStack?: string | null;
  ticketId?: string | null;
  ticketTitle?: string | null;
  systemName?: string | null;
  technicianName?: string | null;
  apiKeyId?: string | null;
  apiKeyName?: string | null;
  actorName?: string | null;
  activityId?: string | null;
  items?: Array<{
    sku?: string;
    name?: string;
    quantity: number;
    remainingQty?: number;
    unit?: string;
    boxKode?: string | null;
  }> | null;
  message: string;
  isDemo?: boolean | number;
}

const VALID_ALLOWED_ACTIONS = new Set<string>(['tickets.consume', 'tickets.refund', 'inventory.read']);
const VALID_ITEM_CONDITIONS = new Set<string>(['Baru', 'Baik', 'Perlu Perbaikan', 'Rusak']);

// Per-ticket in-process mutex to serialize concurrent retries for the same ticketId
const ticketLocks = new Map<string, Promise<void>>();

async function withTicketLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
  const prev = ticketLocks.get(lockKey) || Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  ticketLocks.set(lockKey, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (ticketLocks.get(lockKey) === chained) {
      ticketLocks.delete(lockKey);
    }
  }
}

// Sliding 60-second rate limiter per API key ID
const apiKeyRateLimitBuckets = new Map<string, number[]>();

function checkApiKeyRateLimit(
  keyId: string,
  limitPerMin: number
): { allowed: boolean; limit: number; remaining: number; retryAfterSeconds: number } {
  const safeLimit = Math.max(1, Math.min(5000, Math.floor(Number(limitPerMin) || 60)));
  const now = Date.now();
  const cutoff = now - 60_000;
  const existing = apiKeyRateLimitBuckets.get(keyId) || [];
  const recent = existing.filter(ts => ts > cutoff);

  if (recent.length >= safeLimit) {
    const oldest = recent[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000));
    apiKeyRateLimitBuckets.set(keyId, recent);
    return {
      allowed: false,
      limit: safeLimit,
      remaining: 0,
      retryAfterSeconds
    };
  }

  recent.push(now);
  apiKeyRateLimitBuckets.set(keyId, recent);
  return {
    allowed: true,
    limit: safeLimit,
    remaining: Math.max(0, safeLimit - recent.length),
    retryAfterSeconds: 0
  };
}

const router = express.Router();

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

async function recordTicketIntegrationLog(input: RecordTicketLogInput): Promise<void> {
  await recordIntegrationLog({
    eventType: input.eventType,
    source: input.source,
    level: input.level,
    httpStatus: input.httpStatus,
    requestId: input.requestId,
    method: input.method,
    path: input.path,
    query: input.query,
    clientInfo: input.clientInfo,
    durationMs: input.durationMs,
    dataSource: input.dataSource,
    emptyReason: input.emptyReason,
    debugInfo: input.debugInfo,
    errorStack: input.errorStack,
    ticketId: input.ticketId,
    ticketTitle: input.ticketTitle,
    systemName: input.systemName,
    technicianName: input.technicianName,
    apiKeyId: input.apiKeyId,
    apiKeyName: input.apiKeyName,
    actorName: input.actorName ?? (input.source === 'WEBHOOK' ? input.apiKeyName : null),
    activityId: input.activityId,
    items: input.items,
    message: input.message,
    isDemo: input.isDemo
  });
}

async function authenticateApiKey(
  req: express.Request,
  res: express.Response,
  requiredAction?: AllowedTicketAction
): Promise<{
  valid: boolean;
  statusCode?: number;
  errorCode?: TicketErrorCode;
  eventType?: 'AUTH_FAILED' | 'RATE_LIMITED';
  retryAfterSeconds?: number;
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
      errorCode: 'INVALID_KEY',
      eventType: 'AUTH_FAILED',
      error: 'API Key wajib disertakan pada header X-API-Key atau Authorization: Bearer <token>.'
    };
  }

  const keyDigest = crypto.createHash('sha256').update(rawKey).digest();
  const keyHashHex = keyDigest.toString('hex');

  const rows = await executeQuery<ApiKeyRecord>(
    'SELECT * FROM api_keys WHERE api_key_hash = ?',
    [keyHashHex]
  );

  const candidate = rows?.[0];
  let matched: ApiKeyRecord | undefined;

  if (candidate && /^[a-f0-9]{64}$/i.test(String(candidate.api_key_hash || '').trim())) {
    const storedDigest = Buffer.from(String(candidate.api_key_hash).trim().toLowerCase(), 'hex');
    if (storedDigest.length === keyDigest.length && crypto.timingSafeEqual(storedDigest, keyDigest)) {
      matched = candidate;
    }
  }

  if (!matched) {
    return {
      valid: false,
      statusCode: 401,
      errorCode: 'INVALID_KEY',
      eventType: 'AUTH_FAILED',
      error: 'API Key tidak valid atau telah dicabut.'
    };
  }

  res.locals.integrationActorName = matched.name || matched.system_name || null;

  const demoEnabled = await isDemoModeEnabled();
  if (Number(matched.is_demo || 0) !== (demoEnabled ? 1 : 0)) {
    return {
      valid: false,
      statusCode: 401,
      errorCode: 'INVALID_KEY',
      eventType: 'AUTH_FAILED',
      keyRecord: matched,
      error: demoEnabled
        ? 'API Key produksi tidak aktif saat Mode Demo Sandbox menyala.'
        : 'API Key demo sedang disembunyikan karena DEMO_MODE nonaktif.'
    };
  }

  if (!matched.is_active) {
    return {
      valid: false,
      statusCode: 401,
      errorCode: 'INVALID_KEY',
      eventType: 'AUTH_FAILED',
      keyRecord: matched,
      error: 'API Key sedang dinonaktifkan.'
    };
  }

  if (matched.expires_at) {
    const expDate = parseToDate(matched.expires_at);
    if (expDate && expDate.getTime() <= Date.now()) {
      return {
        valid: false,
        statusCode: 401,
        errorCode: 'INVALID_KEY',
        eventType: 'AUTH_FAILED',
        keyRecord: matched,
        error: 'API Key telah kedaluwarsa. Perpanjang atau buat kunci baru di menu API Keys.'
      };
    }
  }

  const rateLimitPerMin = Number(matched.rate_limit_per_min || 60);
  const rl = checkApiKeyRateLimit(matched.id, rateLimitPerMin);
  res.setHeader('X-RateLimit-Limit', String(rl.limit));
  res.setHeader('X-RateLimit-Remaining', String(rl.remaining));

  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSeconds));
    return {
      valid: false,
      statusCode: 429,
      errorCode: 'RATE_LIMITED',
      eventType: 'RATE_LIMITED',
      retryAfterSeconds: rl.retryAfterSeconds,
      keyRecord: matched,
      error: `Batas rate limit (${rl.limit} permintaan/menit) terlampaui. Coba lagi dalam ${rl.retryAfterSeconds} detik.`
    };
  }

  if (requiredAction) {
    const allowed = parseAllowedActions(matched.allowed_actions);
    if (!allowed.includes(requiredAction)) {
      return {
        valid: false,
        statusCode: 403,
        errorCode: 'FORBIDDEN',
        eventType: 'AUTH_FAILED',
        keyRecord: matched,
        error: `API Key tidak memiliki izin "${requiredAction}".`
      };
    }
  }

  return { valid: true, keyRecord: matched };
}

async function getStockInTx(conn: DbTxConnection, produkId: number): Promise<number> {
  const showDemo = await isDemoModeEnabled();
  const demoFilter = demoModeSqlPredicate(undefined, showDemo);
  const sjRows = (await conn.query(
    `SELECT COALESCE(SUM(GREATEST(0, jumlah - COALESCE(reserved_qty, 0))), 0) as total FROM stok_jumlah WHERE produk_id = ?${demoFilter}`,
    [produkId]
  )) as Array<{ total?: number | string }>;
  const itemRows = (await conn.query(
    `SELECT COUNT(*) as total FROM item WHERE produk_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')${demoFilter}`,
    [produkId]
  )) as Array<{ total?: number | string }>;
  return Number(sjRows?.[0]?.total || 0) + Number(itemRows?.[0]?.total || 0);
}

async function resolveActiveBoxInTx(
  conn: DbTxConnection,
  boxKodeOrId: string
): Promise<{ id: string; kode: string }> {
  const clean = String(boxKodeOrId || '').trim();
  if (!clean) {
    throw new TicketApiError(400, 'VALIDATION_ERROR', 'Kode Storage Box tidak boleh kosong.');
  }

  const showDemo = await isDemoModeEnabled();
  const demoFilter = demoModeSqlPredicate(undefined, showDemo);
  const byKode = (await conn.query(`SELECT * FROM box WHERE UPPER(kode) = ?${demoFilter}`, [clean.toUpperCase()])) as Array<{
    id: string;
    kode: string;
    aktif: number | boolean;
  }>;
  let found = byKode?.[0];
  if (!found) {
    const byId = (await conn.query(`SELECT * FROM box WHERE id = ?${demoFilter}`, [clean])) as Array<{
      id: string;
      kode: string;
      aktif: number | boolean;
    }>;
    found = byId?.[0];
  }

  if (!found || (found.aktif !== 1 && found.aktif !== true)) {
    throw new TicketApiError(400, 'VALIDATION_ERROR', `Storage Box "${clean}" tidak ditemukan atau tidak aktif.`);
  }
  return { id: found.id, kode: found.kode };
}

async function resolveDefaultActiveBoxInTx(conn: DbTxConnection): Promise<{ id: string; kode: string }> {
  const showDemo = await isDemoModeEnabled();
  const defaultBox = (await conn.query(
    `SELECT id FROM box WHERE kode = 'BOX-A-01'${demoModeSqlPredicate(undefined, showDemo)} LIMIT 1`
  )) as Array<{ id: string }>;
  if (defaultBox?.[0]?.id) {
    return { id: defaultBox[0].id, kode: 'BOX-A-01' };
  }
  const boxes = await StockService.listBoxes();
  const active = boxes.find(b => b.aktif === 1 || b.aktif === true);
  if (!active) {
    throw new TicketApiError(400, 'VALIDATION_ERROR', 'Belum ada Storage Box aktif di sistem untuk menampung pengembalian stok.');
  }
  return { id: active.id, kode: active.kode };
}

async function findConsumptionIdempotencyInTx(
  conn: DbTxConnection,
  ticketId: string
): Promise<TicketConsumptionRow | null> {
  const showDemo = await isDemoModeEnabled();
  const rows = (await conn.query(
    `SELECT * FROM ticket_consumptions WHERE UPPER(ticket_id) = UPPER(?)${demoModeSqlPredicate(undefined, showDemo)} LIMIT 1 FOR UPDATE`,
    [ticketId]
  )) as TicketConsumptionRow[];
  return rows?.[0] || null;
}

async function findIdempotencyRecord(
  actionType: 'CONSUME' | 'REFUND',
  ticketId: string,
  conn?: DbTxConnection
): Promise<TicketIdempotencyRow | null> {
  const showDemo = await isDemoModeEnabled();
  const demoFilter = demoModeSqlPredicate(undefined, showDemo);
  const sql = conn
    ? `SELECT * FROM ticket_idempotency WHERE action_type = ? AND UPPER(ticket_id) = UPPER(?)${demoFilter} LIMIT 1 FOR UPDATE`
    : `SELECT * FROM ticket_idempotency WHERE action_type = ? AND UPPER(ticket_id) = UPPER(?)${demoFilter} LIMIT 1`;
  const rows = conn
    ? ((await conn.query(sql, [actionType, ticketId])) as TicketIdempotencyRow[])
    : await executeQuery<TicketIdempotencyRow>(sql, [actionType, ticketId]);
  return rows?.[0] || null;
}

interface ConsumeInput {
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

interface LockedSnItemRow {
  id: string;
  kode_id: string;
  produk_id: number;
  box_id: string;
  status: string;
  kondisi?: string | null;
  roll_status?: string | null;
  length_initial?: number | null;
  length_remaining?: number | null;
  kode_box?: string;
  nama_produk?: string;
  produk_nama?: string;
  mode_stok?: string;
  tipe_stok?: string;
  is_demo?: boolean | number;
}

interface LockedProdukRow {
  id: number;
  nama: string;
  produk_nama?: string;
  prefix_id?: string | null;
  mode_stok?: string;
  sumber_id?: string;
  roll_length_default?: number | null;
  is_demo?: boolean | number;
  tipe_stok?: string;
}

interface LockedStokJumlahRow {
  produk_id: number;
  box_id: string;
  jumlah: number;
  reserved_qty?: number;
  box_kode?: string;
}

type PlannedConsumeOp =
  | {
      kind: 'SN';
      sku: string;
      item: LockedSnItemRow;
    }
  | {
      kind: 'SN_AUTO_FIFO';
      sku: string;
      produk: LockedProdukRow;
      items: LockedSnItemRow[];
      targetBox: { id: string; kode: string } | null;
    }
  | {
      kind: 'ROLL_METER';
      sku: string;
      meters: number;
      produk: LockedProdukRow;
    }
  | {
      kind: 'QUANTITY';
      sku: string;
      qty: number;
      produk: LockedProdukRow;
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

async function executeTicketConsumption(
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
      qtyNum <= 0
    ) {
      throw new TicketApiError(
        400,
        'VALIDATION_ERROR',
        `Item ${JSON.stringify(reqIt)} tidak valid. SKU/Kode dan kuantitas (> 0) wajib diisi.`
      );
    }
    return {
      sku,
      qty: qtyNum,
      requestedBoxRaw: String(reqIt?.boxKode || reqIt?.boxId || defaultRequestedBox || '').trim()
    };
  });

  const pendingCableAlerts: Array<{ produkId: number; stokMinus: boolean; deficitMeters: number }> = [];

  const result = await withTicketLock(`CONSUME::${cleanTicketId.toUpperCase()}`, async () => {
    try {
      return await runTransaction(async (conn) => {
        // 1. Check ticket_consumptions idempotency inside transaction with FOR UPDATE
        const existingConsumption = await findConsumptionIdempotencyInTx(conn, cleanTicketId);
        if (existingConsumption) {
          if (ctx.keyRecord?.id) {
            await conn.query('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [ctx.keyRecord.id]);
          }
          return buildConsumptionReplayPayload(existingConsumption, cleanTicketId);
        }

        // 2. PHASE 1 — Validate & Lock ALL items BEFORE any stock mutation
        const showDemo = await isDemoModeEnabled();
        const plannedOps: PlannedConsumeOp[] = [];
        const usedSnIds = new Set<string>();
        const usedBoxQty = new Map<string, number>();

        for (const itemSpec of normalizedItems) {
          const { sku, qty, requestedBoxRaw } = itemSpec;
          const targetBox = requestedBoxRaw ? await resolveActiveBoxInTx(conn, requestedBoxRaw) : null;

          // 2a. Check physical item Serial Number (kode_id)
          const itemRows = (await conn.query(
            `SELECT i.*, b.kode AS kode_box, p.nama AS nama_produk, p.mode_stok, p.kategori_barang, p.tipe_stok
             FROM item i
             JOIN box b ON i.box_id = b.id
             JOIN produk p ON i.produk_id = p.id
             WHERE TRIM(UPPER(i.kode_id)) = TRIM(UPPER(?))${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('p', showDemo)}
             FOR UPDATE OF i`,
            [sku]
          )) as LockedSnItemRow[];
          const itemRow = itemRows?.[0];

          if (itemRow) {
            const rollStatusUpper = String(itemRow.roll_status || '').trim().toUpperCase();
            if (
              normalizeModeStok(itemRow.mode_stok) === 'roll_meter' ||
              rollStatusUpper === 'UTUH' ||
              rollStatusUpper === 'TERBUKA' ||
              rollStatusUpper === 'HABIS'
            ) {
              throw new TicketApiError(
                400,
                'VALIDATION_ERROR',
                `Kode "${sku}" adalah ID roll kabel individual. Untuk pemakaian kabel roll_meter, kirimkan SKU produk kabel dan jumlah meter.`
              );
            }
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

          // 2b. Match product SKU (prefix_id / PROD-<id> / p.nama)
          const produkRows = (await conn.query(
            `SELECT p.id, p.nama, p.nama as produk_nama, p.prefix_id, p.mode_stok, p.sumber_id, p.roll_length_default, p.is_demo, p.tipe_stok
             FROM produk p
             WHERE p.aktif = 1${demoModeSqlPredicate('p', showDemo)}
               AND (
                 TRIM(UPPER(p.prefix_id)) = TRIM(UPPER(?))
                 OR CONCAT('PROD-', p.id) = TRIM(UPPER(?))
                 OR CONCAT('', p.id) = TRIM(?)
                 OR TRIM(UPPER(p.nama)) = TRIM(UPPER(?))
               )
             LIMIT 1
             FOR UPDATE`,
            [sku, sku, sku, sku]
          )) as LockedProdukRow[];

          const matchedProduk = produkRows?.[0];
          if (!matchedProduk) {
            throw new TicketApiError(
              404,
              'SKU_NOT_FOUND',
              `SKU / Produk "${sku}" tidak ditemukan di master katalog.`
            );
          }

          const prodName = matchedProduk.nama || matchedProduk.produk_nama || sku;
          const canonicalProdMode = normalizeModeStok(matchedProduk.mode_stok, matchedProduk.sumber_id);

          if (canonicalProdMode === 'roll_meter') {
            const metersCm = toCm(qty);
            const maxAllowedMeters = Math.max(Number(matchedProduk.roll_length_default || 1000) * 10, 20000);
            if (metersCm <= 0 || qty > maxAllowedMeters) {
              throw new TicketApiError(
                400,
                'VALIDATION_ERROR',
                `Panjang meter (${qty} m) untuk "${prodName}" harus > 0 dan maksimal ${maxAllowedMeters} m.`
              );
            }
            const existingCableOp = plannedOps.find(
              (op): op is Extract<PlannedConsumeOp, { kind: 'ROLL_METER' }> =>
                op.kind === 'ROLL_METER' && op.produk.id === matchedProduk.id
            );
            if (existingCableOp) {
              existingCableOp.meters = fromCm(toCm(existingCableOp.meters) + metersCm);
            } else {
              plannedOps.push({
                kind: 'ROLL_METER',
                sku,
                meters: fromCm(metersCm),
                produk: matchedProduk
              });
            }
            continue;
          }

          // Auto Generate SN (`otomatis`): allow SKU + qty consumption by auto-picking active non-Rusak items FIFO
          if (canonicalProdMode === 'per_id' && String(matchedProduk.sumber_id || '').toLowerCase() === 'otomatis') {
            if (!Number.isInteger(qty)) {
              throw new TicketApiError(
                400,
                'VALIDATION_ERROR',
                `SKU "${sku}" menggunakan mode unit Auto Generate SN dan kuantitas wajib bilangan bulat (> 0).`
              );
            }
            const autoItemSql = targetBox
              ? `SELECT i.*, b.kode AS kode_box, p.nama AS nama_produk, p.mode_stok, p.tipe_stok
                 FROM item i
                 JOIN box b ON i.box_id = b.id
                 JOIN produk p ON i.produk_id = p.id
                 WHERE i.produk_id = ? AND i.status = 'aktif' AND i.box_id = ?
                   AND (i.kondisi IS NULL OR LOWER(TRIM(i.kondisi)) != 'rusak')${demoModeSqlPredicate('i', showDemo)}
                 ORDER BY i.dibuat_pada ASC, i.id ASC
                 FOR UPDATE OF i`
              : `SELECT i.*, b.kode AS kode_box, p.nama AS nama_produk, p.mode_stok, p.tipe_stok
                 FROM item i
                 JOIN box b ON i.box_id = b.id
                 JOIN produk p ON i.produk_id = p.id
                 WHERE i.produk_id = ? AND i.status = 'aktif'
                   AND (i.kondisi IS NULL OR LOWER(TRIM(i.kondisi)) != 'rusak')${demoModeSqlPredicate('i', showDemo)}
                 ORDER BY i.dibuat_pada ASC, i.id ASC
                 FOR UPDATE OF i`;
            const autoItemParams = targetBox ? [matchedProduk.id, targetBox.id] : [matchedProduk.id];
            const activePool = (await conn.query(autoItemSql, autoItemParams)) as LockedSnItemRow[];
            const eligibleItems = (activePool || []).filter(
              (it) =>
                !usedSnIds.has(it.id) &&
                it.status === 'aktif' &&
                String(it.kondisi || '').trim().toLowerCase() !== 'rusak' &&
                (!targetBox || it.box_id === targetBox.id)
            );
            if (eligibleItems.length < qty) {
              throw new TicketApiError(
                409,
                'OUT_OF_STOCK',
                targetBox
                  ? `Stok "${prodName}" di box "${targetBox.kode}" tidak mencukupi! Tersedia: ${eligibleItems.length}, Diminta: ${qty}.`
                  : `Stok "${prodName}" (${sku}) tidak mencukupi! Tersedia: ${eligibleItems.length}, Diminta: ${qty}.`
              );
            }
            const chosenItems = eligibleItems.slice(0, qty);
            for (const ci of chosenItems) {
              usedSnIds.add(ci.id);
            }
            plannedOps.push({
              kind: 'SN_AUTO_FIFO',
              sku,
              produk: matchedProduk,
              items: chosenItems,
              targetBox
            });
            continue;
          }

          // Strict SN Enforcement: scan_sn serial-tracked products MUST provide physical SN (kode_id)
          if (canonicalProdMode !== 'jumlah') {
            throw new TicketApiError(
              400,
              'SERIAL_REQUIRED',
              `Produk "${prodName}" (${sku}) menggunakan pelacakan Serial Number (serial). Kirimkan kode Serial Number fisik (kode_id) dengan kuantitas 1.`
            );
          }

          if (!Number.isInteger(qty)) {
            throw new TicketApiError(
              400,
              'VALIDATION_ERROR',
              `SKU "${sku}" menggunakan mode kuantitas unit dan wajib bernilai bilangan bulat (> 0).`
            );
          }

          // Lock & check stok_jumlah rows
          const sjRows = (await conn.query(
            `SELECT sj.*, b.kode AS box_kode
             FROM stok_jumlah sj
             JOIN box b ON sj.box_id = b.id
             WHERE sj.produk_id = ? AND sj.jumlah > 0${demoModeSqlPredicate('sj', showDemo)}
             FOR UPDATE OF sj`,
            [matchedProduk.id]
          )) as LockedStokJumlahRow[];

          const eligibleBoxRows = (sjRows || []).filter((sj) => {
            if (targetBox && sj.box_id !== targetBox.id) return false;
            const alreadyUsed = usedBoxQty.get(`${matchedProduk.id}::${sj.box_id}`) || 0;
            const avail = Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0) - alreadyUsed);
            return avail > 0;
          });

          const availPool = eligibleBoxRows.reduce((sum, sj) => {
            const alreadyUsed = usedBoxQty.get(`${matchedProduk.id}::${sj.box_id}`) || 0;
            return sum + Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0) - alreadyUsed);
          }, 0);

          if (availPool < qty) {
            throw new TicketApiError(
              409,
              'OUT_OF_STOCK',
              targetBox
                ? `Stok "${prodName}" di box "${targetBox.kode}" tidak mencukupi! Tersedia: ${availPool}, Diminta: ${qty}.`
                : `Stok "${prodName}" (${sku}) tidak mencukupi! Tersedia: ${availPool}, Diminta: ${qty}.`
            );
          }

          let remainingToDeduct = qty;
          const boxDeductions: Array<{ box_id: string; box_kode: string; take: number }> = [];
          for (const sj of eligibleBoxRows) {
            if (remainingToDeduct <= 0) break;
            const boxMapKey = `${matchedProduk.id}::${sj.box_id}`;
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
              `Stok bebas di box untuk "${prodName}" tidak mencukupi.`
            );
          }

          plannedOps.push({
            kind: 'QUANTITY',
            sku,
            qty,
            produk: matchedProduk,
            targetBox,
            boxDeductions
          });
        }

        // 3. PHASE 2 — Execute all validated stock mutations & activity logs atomically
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
          if (op.kind === 'ROLL_METER') {
            const cableRes = await CableStockService.consumeCable(
              {
                produkId: op.produk.id,
                meters: op.meters,
                userId: actorId,
                actorId,
                actorName: cleanTechnician,
                recordedById: actorId,
                recordedByName: recordedByNama,
                recordedByRole: ctx.actorUser ? undefined : 'developer',
                source: 'TICKET',
                externalRef: cleanTicketId,
                recipientDestination: `${cleanTechnician} (${cleanSystemName})`,
                catatan: `${cleanSystemName}: ${cleanTicketTitle} (${op.meters} m)`,
                skipWaAlert: true
              },
              { conn, _skipLock: true }
            );

            if (cableRes.id_aktivitas) activityIds.push(cableRes.id_aktivitas);
            pendingCableAlerts.push({
              produkId: op.produk.id,
              stokMinus: cableRes.stok_minus,
              deficitMeters: cableRes.deficit_meters
            });

            const rollBoxCodes = Array.from(
              new Set(cableRes.deductions.map((d) => d.box_kode).filter(Boolean) as string[])
            ).join(', ') || null;
            const prodLabel = op.produk.nama || op.produk.produk_nama || op.sku;

            processed.push({
              sku: op.sku,
              name: prodLabel,
              deductedQty: cableRes.requested_meters,
              remainingQty: cableRes.summary_after.total_meter,
              unit: 'meter',
              boxKode: rollBoxCodes,
              itemCodes: cableRes.deductions.map((d) => d.kode_id),
              status: cableRes.stok_minus
                ? 'STOK_MINUS'
                : cableRes.summary_after.total_meter <= 0
                  ? 'OUT_OF_STOCK'
                  : 'NORMAL'
            });

            if (cableRes.stok_minus) {
              lowStockAlerts.push(`${prodLabel} (Stok Minus ${cableRes.deficit_meters} m)`);
            } else if (cableRes.summary_after.total_meter <= 0) {
              lowStockAlerts.push(`${prodLabel} (Habis)`);
            }
          } else if (op.kind === 'SN') {
            await conn.query("UPDATE item SET status = 'keluar' WHERE id = ?", [op.item.id]);
            const remaining = await getStockInTx(conn, op.item.produk_id);
            const itemName = op.item.nama_produk || op.item.produk_nama || op.item.kode_id;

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
                is_demo: Number(op.item.is_demo || 0) === 1 ? 1 : 0,
                catatan: `${cleanSystemName}: ${cleanTicketTitle}`,
                details: [
                  {
                    produk_id: op.item.produk_id,
                    item_id: op.item.id,
                    kode_id: op.item.kode_id,
                    nama_snapshot: itemName,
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
              name: itemName,
              deductedQty: 1,
              remainingQty: remaining,
              unit: op.item.tipe_stok || 'unit',
              boxKode: op.item.kode_box || null,
              itemCodes: [op.item.kode_id],
              status: remaining === 0 ? 'OUT_OF_STOCK' : remaining <= 3 ? 'LOW_STOCK' : 'NORMAL'
            });
            if (remaining <= 3) lowStockAlerts.push(itemName);
          } else if (op.kind === 'SN_AUTO_FIFO') {
            const boxCodesSet = new Set<string>();
            const pickedCodes: string[] = [];
            const detailEntries: ActivityDetailInput[] = [];
            const prodLabel = op.produk.nama || op.produk.produk_nama || op.sku;

            for (const it of op.items) {
              await conn.query("UPDATE item SET status = 'keluar' WHERE id = ?", [it.id]);
              if (it.kode_box) boxCodesSet.add(it.kode_box);
              pickedCodes.push(it.kode_id);
              detailEntries.push({
                produk_id: op.produk.id,
                item_id: it.id,
                kode_id: it.kode_id,
                nama_snapshot: prodLabel,
                jumlah: 1,
                status_sebelum: 'aktif',
                status_sesudah: 'keluar'
              });
            }

            const remaining = await getStockInTx(conn, op.produk.id);
            const boxSummary = op.targetBox?.kode || Array.from(boxCodesSet).join(', ') || null;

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
                qty_total: op.items.length,
                is_demo: Number(op.produk.is_demo || 0) === 1 ? 1 : 0,
                catatan: `${cleanSystemName}: ${cleanTicketTitle} (Auto FIFO: ${pickedCodes.join(', ')})`,
                details: detailEntries
              },
              conn
            );

            if (act?.idAktivitas) activityIds.push(act.idAktivitas);

            processed.push({
              sku: op.sku,
              name: prodLabel,
              deductedQty: op.items.length,
              remainingQty: remaining,
              unit: op.produk.tipe_stok || 'unit',
              boxKode: boxSummary,
              itemCodes: pickedCodes,
              status: remaining === 0 ? 'OUT_OF_STOCK' : remaining <= 3 ? 'LOW_STOCK' : 'NORMAL'
            });
            if (remaining <= 3) lowStockAlerts.push(prodLabel);
          } else {
            const usedBoxes = new Set<string>();
            for (const bd of op.boxDeductions) {
              await conn.query(
                'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE produk_id = ? AND box_id = ?',
                [bd.take, op.produk.id, bd.box_id]
              );
              usedBoxes.add(bd.box_kode);
            }

            const nextStock = await getStockInTx(conn, op.produk.id);
            const boxSummary = op.targetBox?.kode || Array.from(usedBoxes).join(', ') || null;
            const prodName = op.produk.nama || op.produk.produk_nama || op.sku;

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
                is_demo: Number(op.produk.is_demo || 0) === 1 ? 1 : 0,
                catatan: `${cleanSystemName}: ${cleanTicketTitle}`,
                details: [
                  {
                    produk_id: op.produk.id,
                    item_id: null,
                    kode_id: op.produk.prefix_id || `PROD-${op.produk.id}`,
                    nama_snapshot: prodName,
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
              name: prodName,
              deductedQty: op.qty,
              remainingQty: nextStock,
              unit: op.produk.tipe_stok || 'unit',
              boxKode: boxSummary,
              status: nextStock === 0 ? 'OUT_OF_STOCK' : nextStock <= 3 ? 'LOW_STOCK' : 'NORMAL'
            });

            if (nextStock <= 3) {
              lowStockAlerts.push(prodName);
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

        const activeDemoFlag = showDemo ? 1 : 0;
        await conn.query(
          `INSERT INTO ticket_consumptions (ticket_id, source, system_name, technician_name, activity_ids_json, response_json, is_demo)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            cleanTicketId,
            ctx.source,
            cleanSystemName,
            cleanTechnician,
            JSON.stringify(activityIds),
            JSON.stringify(resultPayload),
            activeDemoFlag
          ]
        );

        return {
          ...resultPayload,
          _idempotentReplay: false
        };
      });
    } catch (err: unknown) {
      if (isDuplicateEntryError(err)) {
        const showDemo = await isDemoModeEnabled();
        const rows = await executeQuery<TicketConsumptionRow>(
          `SELECT * FROM ticket_consumptions WHERE UPPER(ticket_id) = UPPER(?)${demoModeSqlPredicate(undefined, showDemo)} LIMIT 1`,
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

  if (!result._idempotentReplay && pendingCableAlerts.length > 0) {
    for (const al of pendingCableAlerts) {
      WhatsappAlertService.evaluateAndNotifyCable(al.produkId, {
        stokMinus: al.stokMinus,
        deficitMeters: al.deficitMeters,
        triggerSource: `Integrasi Tiket (${cleanTicketId})`
      }).catch(() => {});
    }
  }

  return result;
}

interface RefundInput {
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
      kind: 'SN_PRODUCT_FROM_ORIGIN';
      sku: string;
      qty: number;
      produk: LockedProdukRow;
      itemsToRestore: Array<{ item: LockedSnItemRow; boxTarget: { id: string; kode: string } }>;
      targetCondition: string;
    }
  | {
      kind: 'ROLL_METER';
      sku: string;
      meters: number;
      produk: LockedProdukRow;
      explicitBox: { id: string; kode: string } | null;
      targetCondition: string;
    }
  | {
      kind: 'QUANTITY';
      sku: string;
      qty: number;
      produk: LockedProdukRow;
      targetBox: { id: string; kode: string };
      targetCondition: string;
    };

async function executeTicketRefund(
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
      qtyNum <= 0
    ) {
      throw new TicketApiError(
        400,
        'VALIDATION_ERROR',
        `Item refund ${JSON.stringify(reqIt)} tidak valid. SKU/Kode dan kuantitas (> 0) wajib diisi.`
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
    const showDemo = await isDemoModeEnabled();
    const consumptionRows = await executeQuery<TicketConsumptionRow>(
      `SELECT * FROM ticket_consumptions WHERE UPPER(ticket_id) = UPPER(?)${demoModeSqlPredicate(undefined, showDemo)} LIMIT 1`,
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
      const showDemo = await isDemoModeEnabled();
      const plannedOps: PlannedRefundOp[] = [];
      const seenSnIds = new Set<string>();

      for (const itemSpec of normalizedRefundItems) {
        const { sku, qty, targetCondition, requestedBoxRaw } = itemSpec;
        const explicitBox = requestedBoxRaw ? await resolveActiveBoxInTx(conn, requestedBoxRaw) : null;

        // 1. Check physical SN kode_id
        const itemRows = (await conn.query(
          `SELECT i.*, b.kode AS kode_box, p.nama AS nama_produk, p.mode_stok, p.kategori_barang, p.tipe_stok
           FROM item i
           JOIN box b ON i.box_id = b.id
           JOIN produk p ON i.produk_id = p.id
           WHERE TRIM(UPPER(i.kode_id)) = TRIM(UPPER(?))${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('p', showDemo)}
           FOR UPDATE OF i`,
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

        // 2. Match product SKU
        const produkRows = (await conn.query(
          `SELECT p.id, p.nama, p.nama as produk_nama, p.prefix_id, p.mode_stok, p.sumber_id, p.roll_length_default, p.is_demo, p.tipe_stok
           FROM produk p
           WHERE p.aktif = 1${demoModeSqlPredicate('p', showDemo)}
             AND (
               TRIM(UPPER(p.prefix_id)) = TRIM(UPPER(?))
               OR CONCAT('PROD-', p.id) = TRIM(UPPER(?))
               OR CONCAT('', p.id) = TRIM(?)
               OR TRIM(UPPER(p.nama)) = TRIM(UPPER(?))
             )
           LIMIT 1
           FOR UPDATE`,
          [sku, sku, sku, sku]
        )) as LockedProdukRow[];

        const matchedProduk = produkRows?.[0];
        if (!matchedProduk) {
          throw new TicketApiError(
            404,
            'SKU_NOT_FOUND',
            `SKU / Produk "${sku}" tidak ditemukan di master katalog.`
          );
        }

        const prodName = matchedProduk.nama || matchedProduk.produk_nama || sku;

        if (matchedProduk.mode_stok === 'roll_meter') {
          plannedOps.push({
            kind: 'ROLL_METER',
            sku,
            meters: fromCm(toCm(qty)),
            produk: matchedProduk,
            explicitBox,
            targetCondition
          });
          continue;
        }

        const originHint = originProcessedItems.find(
          op =>
            String(op.sku || '').toUpperCase() === sku.toUpperCase() ||
            String(op.sku || '').toUpperCase() === String(matchedProduk.prefix_id || '').toUpperCase() ||
            String(op.sku || '').toUpperCase() === `PROD-${matchedProduk.id}`
        );

        if (matchedProduk.mode_stok !== 'jumlah') {
          const trackedCodes = originHint?.itemCodes || [];
          if (trackedCodes.length < qty) {
            throw new TicketApiError(
              400,
              'SERIAL_REQUIRED',
              `Produk "${prodName}" menggunakan Serial Number (serial). Sertakan kode_id / SN spesifik per unit untuk refund.`
            );
          }
          const codesToRestore = trackedCodes.slice(0, qty);
          const itemsToRestore: Array<{ item: LockedSnItemRow; boxTarget: { id: string; kode: string } }> = [];
          for (const snCode of codesToRestore) {
            const snRows = (await conn.query(
              `SELECT i.*, b.kode AS kode_box, p.nama AS nama_produk, p.mode_stok, p.kategori_barang, p.tipe_stok
               FROM item i
               JOIN box b ON i.box_id = b.id
               JOIN produk p ON i.produk_id = p.id
               WHERE TRIM(UPPER(i.kode_id)) = TRIM(UPPER(?))${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('p', showDemo)}
               FOR UPDATE OF i`,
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
            kind: 'SN_PRODUCT_FROM_ORIGIN',
            sku,
            qty,
            produk: matchedProduk,
            itemsToRestore,
            targetCondition
          });
          continue;
        }

        // Mode jumlah (non-SN)
        if (!Number.isInteger(qty)) {
          throw new TicketApiError(
            400,
            'VALIDATION_ERROR',
            `SKU "${sku}" menggunakan mode kuantitas unit dan wajib bernilai bilangan bulat (> 0).`
          );
        }
        let targetBox = explicitBox;
        if (!targetBox && originHint?.boxKode) {
          const firstOriginBox = String(originHint.boxKode).split(',')[0].trim();
          if (firstOriginBox) {
            targetBox = await resolveActiveBoxInTx(conn, firstOriginBox).catch(() => null);
          }
        }
        if (!targetBox) {
          const prodItems = await StockService.getItemsByProduk(matchedProduk.id);
          const firstExistingSj = prodItems.stokJumlah[0];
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
          produk: matchedProduk,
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

      const activeDemoFlag = showDemo ? 1 : 0;
      for (const op of plannedOps) {
        if (op.kind === 'ROLL_METER') {
          const prodName = op.produk.nama || op.produk.produk_nama || op.sku;
          const originTxs = (await conn.query(
            `SELECT * FROM transaksi WHERE external_ref = ? AND cable_produk_id = ? AND tx_status = 'AKTIF'${demoModeSqlPredicate(undefined, showDemo)}`,
            [cleanTicketId, op.produk.id]
          )) as Array<{ id: string; id_aktivitas?: string; requested_meters?: number; active_ticket_key?: string }>;

          let remRefundCm = toCm(op.meters);
          let totalOriginCm = 0;
          const originEntries: Array<{ id: string; transaction_id: string; item_id: string; meters: number }> = [];
          for (const otx of Array.isArray(originTxs) ? originTxs : []) {
            const entries = (await conn.query(
              'SELECT * FROM cable_usage_entries WHERE transaction_id = ?',
              [otx.id]
            )) as Array<{ id: string; transaction_id: string; item_id: string; meters: number }>;
            for (const ent of Array.isArray(entries) ? entries : []) {
              const mCm = toCm(Number(ent.meters || 0));
              if (mCm > 0) {
                totalOriginCm += mCm;
                originEntries.push(ent);
              }
            }
          }

          const nowUtcSql = toMysqlUtcDatetime(new Date());
          const restoredDetails: ActivityDetailInput[] = [];
          const restoredCodes: string[] = [];
          const restoredBoxes = new Set<string>();
          const negativeCueInserts: Array<{ itemId: string; meters: number }> = [];
          let restoredCmTotal = 0;

          const restoreRollByCm = async (itemId: string, requestCm: number): Promise<number> => {
            if (requestCm <= 0) return 0;
            const iRows = (await conn.query(
              `SELECT i.*, b.kode as kode_box FROM item i LEFT JOIN box b ON i.box_id = b.id WHERE i.id = ? FOR UPDATE OF i`,
              [itemId]
            )) as LockedSnItemRow[];
            const roll = iRows?.[0];
            if (!roll) return 0;
            const initCm = toCm(Number(roll.length_initial || 0));
            const curCm = toCm(Number(roll.length_remaining ?? 0));
            const nextCm = Math.min(initCm, Math.max(0, curCm + requestCm));
            const actualRestoredCm = nextCm - curCm;
            if (actualRestoredCm <= 0) return 0;
            const nextStatus = computeRollStatus(nextCm, initCm);
            const nextOpenedAt = nextStatus === 'UTUH' ? null : nowUtcSql;
            await conn.query(
              'UPDATE item SET length_remaining = ?, roll_status = ?, opened_at = ? WHERE id = ?',
              [fromCm(nextCm), nextStatus, nextOpenedAt, roll.id]
            );
            restoredCmTotal += actualRestoredCm;
            const rollBoxKode = roll.kode_box || (roll as any).box_kode;
            if (rollBoxKode) restoredBoxes.add(rollBoxKode);
            if (!restoredCodes.includes(roll.kode_id)) restoredCodes.push(roll.kode_id);
            restoredDetails.push({
              produk_id: op.produk.id,
              item_id: roll.id,
              kode_id: roll.kode_id,
              nama_snapshot: prodName,
              jumlah: fromCm(actualRestoredCm),
              status_sebelum: `${roll.roll_status || 'TERBUKA'} (${fromCm(curCm)} m)`,
              status_sesudah: `${nextStatus} (${fromCm(nextCm)} m)`
            });
            negativeCueInserts.push({ itemId: roll.id, meters: -fromCm(actualRestoredCm) });
            return actualRestoredCm;
          };

          if (originEntries.length > 0) {
            const isFullOriginRevert = remRefundCm >= totalOriginCm;
            for (const ent of [...originEntries].reverse()) {
              if (remRefundCm <= 0) break;
              const entCm = toCm(Number(ent.meters || 0));
              const wantCm = isFullOriginRevert ? entCm : Math.min(remRefundCm, entCm);
              const actual = await restoreRollByCm(ent.item_id, wantCm);
              remRefundCm -= actual > 0 ? actual : wantCm;
            }
            if (isFullOriginRevert) {
              for (const otx of originTxs) {
                await conn.query(
                  `UPDATE transaksi SET tx_status = 'DIBATALKAN', active_ticket_key = NULL WHERE id = ?`,
                  [otx.id]
                );
              }
            }
          }

          if (remRefundCm > 0) {
            const underCapRolls = (await conn.query(
              `SELECT i.*, b.kode as kode_box
               FROM item i
               LEFT JOIN box b ON i.box_id = b.id
               WHERE i.produk_id = ? AND i.status = 'aktif'${demoModeSqlPredicate('i', showDemo)}
               FOR UPDATE OF i`,
              [op.produk.id]
            )) as LockedSnItemRow[];
            const eligible = (Array.isArray(underCapRolls) ? underCapRolls : [])
              .filter(r => toCm(Number(r.length_remaining ?? 0)) < toCm(Number(r.length_initial || 0)))
              .sort((a, b) => Number(a.length_remaining || 0) - Number(b.length_remaining || 0));
            for (const r of eligible) {
              if (remRefundCm <= 0) break;
              const capCm = toCm(Number(r.length_initial || 0)) - toCm(Number(r.length_remaining ?? 0));
              const actual = await restoreRollByCm(r.id, Math.min(remRefundCm, capCm));
              remRefundCm -= actual;
            }
          }

          if (restoredCmTotal === 0 && remRefundCm > 0 && originEntries.length === 0) {
            const fallbackBox = op.explicitBox || (await resolveDefaultActiveBoxInTx(conn));
            const defaultLen = Number(op.produk.roll_length_default || fromCm(remRefundCm));
            const remLen = fromCm(remRefundCm);
            const initLen = Math.max(defaultLen, remLen);
            const itemId = `item-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
            const rawPref = (op.produk.prefix_id || `CBL-${op.produk.id}`).trim().replace(/-+$/, '');
            const rollKode = `${rawPref}-RET-${Date.now().toString().slice(-4)}`;
            const statusRoll = computeRollStatus(toCm(remLen), toCm(initLen));
            await conn.query(
              `INSERT INTO item (id, kode_id, produk_id, box_id, status, kondisi, catatan_kondisi, length_initial, length_remaining, roll_status, opened_at, is_demo)
               VALUES (?, ?, ?, ?, 'aktif', 'Baik', ?, ?, ?, ?, ?, ?)`,
              [
                itemId,
                rollKode,
                op.produk.id,
                fallbackBox.id,
                `Refund tiket ${cleanTicketId}`,
                initLen,
                remLen,
                statusRoll,
                statusRoll === 'UTUH' ? null : nowUtcSql,
                activeDemoFlag
              ]
            );
            restoredCmTotal += remRefundCm;
            restoredBoxes.add(fallbackBox.kode);
            restoredCodes.push(rollKode);
            restoredDetails.push({
              produk_id: op.produk.id,
              item_id: itemId,
              kode_id: rollKode,
              nama_snapshot: prodName,
              jumlah: remLen,
              status_sebelum: 'KELUAR',
              status_sesudah: `${statusRoll} (${remLen} m)`
            });
            negativeCueInserts.push({ itemId, meters: -remLen });
          }

          const finalRefundedMeters = fromCm(restoredCmTotal > 0 ? restoredCmTotal : toCm(op.meters));
          const summaryAfter = await CableStockService.getCableSummaryByProduk(op.produk.id, conn);
          const boxSummary = Array.from(restoredBoxes).join(', ') || op.explicitBox?.kode || 'ROLL-ASAL';

          const act = await ActivityLogService.recordActivity(
            {
              aksi: 'batal_pemakaian_kabel',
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
              cable_produk_id: op.produk.id,
              requested_meters: finalRefundedMeters,
              qty_total: Math.max(1, Math.round(finalRefundedMeters)),
              is_demo: Number(op.produk.is_demo || 0) === 1 ? 1 : 0,
              catatan: `Refund kabel ${cleanSystemName}: ${cleanReason} (+${finalRefundedMeters} m ke ${restoredCodes.join(', ') || 'roll asal'})`,
              details: restoredDetails
            },
            conn
          );

          for (const cue of negativeCueInserts) {
            const cueId = `cue-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
            await conn.query(
              `INSERT INTO cable_usage_entries (id, transaction_id, item_id, meters, created_at, is_demo)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [cueId, act.transaksiId, cue.itemId, cue.meters, nowUtcSql, activeDemoFlag]
            );
          }

          if (act?.idAktivitas) activityIds.push(act.idAktivitas);

          refunded.push({
            sku: op.sku,
            name: prodName,
            refundedQty: finalRefundedMeters,
            remainingQty: summaryAfter.total_meter,
            unit: 'meter',
            boxKode: boxSummary,
            condition: op.targetCondition,
            itemCodes: restoredCodes
          });
        } else if (op.kind === 'SN_SINGLE') {
          await conn.query(
            "UPDATE item SET status = 'aktif', box_id = ?, kondisi = ?, catatan_kondisi = ? WHERE id = ?",
            [op.boxToRestore.id, op.targetCondition, `Refund tiket ${cleanTicketId}: ${cleanReason}`, op.item.id]
          );

          const nextStock = await getStockInTx(conn, op.item.produk_id);
          const itemName = op.item.nama_produk || op.item.produk_nama || op.item.kode_id;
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
              is_demo: Number(op.item.is_demo || 0) === 1 ? 1 : 0,
              catatan: `Refund ${cleanSystemName}: ${cleanReason}`,
              details: [
                {
                  produk_id: op.item.produk_id,
                  item_id: op.item.id,
                  kode_id: op.item.kode_id,
                  nama_snapshot: itemName,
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
            name: itemName,
            refundedQty: 1,
            remainingQty: nextStock,
            unit: op.item.tipe_stok || 'unit',
            boxKode: op.boxToRestore.kode,
            condition: op.targetCondition,
            itemCodes: [op.item.kode_id]
          });
        } else if (op.kind === 'SN_PRODUCT_FROM_ORIGIN') {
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

          const nextStock = await getStockInTx(conn, op.produk.id);
          const boxSummary = Array.from(restoredBoxKodes).join(', ');
          const prodName = op.produk.nama || op.produk.produk_nama || op.sku;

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
              is_demo: Number(op.produk.is_demo || 0) === 1 ? 1 : 0,
              catatan: `Refund ${cleanSystemName}: ${cleanReason}`,
              details: [
                {
                  produk_id: op.produk.id,
                  item_id: null,
                  kode_id: op.produk.prefix_id || `PROD-${op.produk.id}`,
                  nama_snapshot: prodName,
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
            name: prodName,
            refundedQty: op.qty,
            remainingQty: nextStock,
            unit: op.produk.tipe_stok || 'unit',
            boxKode: boxSummary,
            condition: op.targetCondition,
            itemCodes: restoredCodes
          });
        } else {
          const sjExisting = (await conn.query(
            `SELECT jumlah FROM stok_jumlah WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
            [op.produk.id, op.targetBox.id]
          )) as Array<{ jumlah: number }>;

          if (sjExisting && sjExisting.length > 0) {
            await conn.query(
              `UPDATE stok_jumlah SET jumlah = jumlah + ? WHERE produk_id = ? AND box_id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
              [op.qty, op.produk.id, op.targetBox.id]
            );
          } else {
            await conn.query(
              'INSERT INTO stok_jumlah (produk_id, box_id, jumlah, reserved_qty, is_demo) VALUES (?, ?, ?, 0, ?)',
              [op.produk.id, op.targetBox.id, op.qty, activeDemoFlag]
            );
          }

          const nextStock = await getStockInTx(conn, op.produk.id);
          const prodName = op.produk.nama || op.produk.produk_nama || op.sku;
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
              is_demo: Number(op.produk.is_demo || 0) === 1 ? 1 : 0,
              catatan: `Refund ${cleanSystemName}: ${cleanReason}`,
              details: [
                {
                  produk_id: op.produk.id,
                  item_id: null,
                  kode_id: op.produk.prefix_id || `PROD-${op.produk.id}`,
                  nama_snapshot: prodName,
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
            name: prodName,
            refundedQty: op.qty,
            remainingQty: nextStock,
            unit: op.produk.tipe_stok || 'unit',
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
        `INSERT INTO ticket_idempotency (id, action_type, ticket_id, system_name, api_key_id, activity_ids_json, response_json, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          idemId,
          'REFUND',
          cleanTicketId,
          cleanSystemName,
          ctx.keyRecord?.id || null,
          JSON.stringify(activityIds),
          JSON.stringify(resultPayload),
          activeDemoFlag
        ]
      );

      return {
        ...resultPayload,
        _idempotentReplay: false
      };
    });
  });
}

/**
 * GET /api/tickets/stock
 * Endpoint eksternal terautentikasi API Key untuk mengecek daftar SKU produk, sisa stok, tracking mode, dan opsional daftar Serial Number aktif.
 */
router.get('/stock', async (req: express.Request, res: express.Response) => {
  const reqMeta = () => getRequestLogMeta(req, res);
  try {
    const authRes = await authenticateApiKey(req, res, 'inventory.read');
    if (!authRes.valid) {
      const status = authRes.statusCode || 401;
      res.locals.integrationLogRecorded = true;
      await recordTicketIntegrationLog({
        ...reqMeta(),
        eventType: authRes.eventType || 'AUTH_FAILED',
        source: 'WEBHOOK',
        level: 'WARN',
        httpStatus: status,
        systemName: authRes.keyRecord?.system_name || null,
        apiKeyId: authRes.keyRecord?.id || null,
        apiKeyName: authRes.keyRecord?.name || null,
        message: `GET /api/tickets/stock ditolak: ${authRes.error || 'Otentikasi gagal'}`
      });
      return sendTicketError(
        res,
        new TicketApiError(
          status,
          authRes.errorCode || 'INVALID_KEY',
          authRes.error || 'Otentikasi API Key gagal.',
          { retryAfterSeconds: authRes.retryAfterSeconds }
        )
      );
    }

    const search = String(req.query.search ?? req.query.q ?? '').trim();
    const skuFilter = req.query.sku ? String(req.query.sku).trim() : '';
    const trackingParam =
      (req.query.tracking ?? req.query.modeStok ?? req.query.mode_stok ?? req.query.mode) as
        | string
        | string[]
        | undefined;
    const jenisIdRaw = req.query.jenisId ?? req.query.jenis_id ?? req.query.kategoriId;
    const jenisId = jenisIdRaw ? parseInt(String(jenisIdRaw), 10) : undefined;
    const kategori = req.query.kategori ? String(req.query.kategori).trim() : undefined;
    const kategoriBarang = req.query.kategoriBarang ? String(req.query.kategoriBarang).trim() : undefined;
    const stockStatus = req.query.stockStatus
      ? String(req.query.stockStatus).trim()
      : req.query.status
        ? String(req.query.status).trim()
        : undefined;
    const inStockRaw = String(req.query.inStockOnly ?? req.query.onlyAvailable ?? '').trim().toLowerCase();
    const inStockOnly = inStockRaw === 'true' || inStockRaw === '1';
    const includeSnRaw = String(req.query.includeSn || req.query.include_sn || '').trim().toLowerCase();
    const includeSn = includeSnRaw === 'true' || includeSnRaw === '1';
    const snLimitRaw = req.query.snLimit ? parseInt(String(req.query.snLimit), 10) : 100;
    const snLimit = Number.isFinite(snLimitRaw) ? Math.min(500, Math.max(1, snLimitRaw)) : 100;
    const limit = parseExternalStockLimit(req.query.limit, 200);
    const offsetRaw = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

    const unknownParams = detectUnknownQueryParams(
      req.query as Record<string, unknown>,
      EXTERNAL_STOCK_KNOWN_QUERY_KEYS
    );

    const { result: stockResult, trace } = await queryExternalIntegrationStockWithTrace({
      search,
      sku: skuFilter,
      trackingRaw: trackingParam,
      jenisId: jenisId && Number.isFinite(jenisId) ? jenisId : undefined,
      rawJenisId: jenisIdRaw,
      unknownParams,
      kategori,
      kategoriBarang,
      stockStatus,
      inStockOnly,
      includeSn,
      snLimit,
      limit,
      offset
    });

    if (authRes.keyRecord?.id) {
      await executeQuery('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [authRes.keyRecord.id]);
    }

    const hasWarnings = trace.warnings.length > 0;
    const isEmpty = stockResult.items.length === 0;
    const level: IntegrationLogLevel = hasWarnings || isEmpty ? 'WARN' : 'INFO';
    const warningSuffix = hasWarnings ? ` | WARN: ${trace.warnings.join('; ')}` : '';
    const emptySuffix = isEmpty && trace.emptyReason ? ` | Kosong: ${trace.emptyReason}` : '';

    res.locals.integrationLogRecorded = true;
    await recordTicketIntegrationLog({
      ...reqMeta(),
      eventType: 'STOCK_READ',
      source: 'WEBHOOK',
      level,
      httpStatus: 200,
      dataSource: trace.dataSource,
      emptyReason: trace.emptyReason,
      debugInfo: {
        resultCount: stockResult.items.length,
        totalCount: stockResult.total,
        effectiveFilters: trace.effectiveFilters,
        unknownParams,
        warnings: trace.warnings,
        responseFields: trace.responseFields,
        ...(trace.stageCounts ? { stageCounts: trace.stageCounts } : {}),
        ...(trace.sqlDebug ? { sqlDebug: trace.sqlDebug } : {})
      },
      systemName: authRes.keyRecord?.system_name || null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      isDemo: Number(authRes.keyRecord?.is_demo || 0) === 1,
      message: `Query stok katalog (${stockResult.items.length} dari ${stockResult.total} produk${includeSn ? ', dengan SN' : ''}${skuFilter ? `, filter SKU: ${skuFilter.toUpperCase()}` : search ? `, pencarian: "${search.toLowerCase()}"` : ''})${warningSuffix}${emptySuffix}`
    });

    return res.json({
      ok: true,
      ...stockResult
    });
  } catch (err: unknown) {
    const dbErr = isDatabaseError(err);
    const errMsg = getErrorMessage(err, 'Gagal membaca stok katalog.');
    const errStack = err instanceof Error ? err.stack || err.message : String(err);
    res.locals.integrationLogRecorded = true;
    await recordTicketIntegrationLog({
      ...reqMeta(),
      eventType: dbErr ? 'DB_ERROR' : 'SERVER_ERROR',
      source: 'WEBHOOK',
      level: 'ERROR',
      httpStatus: 500,
      dataSource: getActiveDataSourceName(),
      errorStack: errStack,
      message: `GET /api/tickets/stock gagal (500): ${errMsg}`
    });
    return sendTicketError(res, toTicketError(err, 'Gagal membaca stok katalog.'));
  }
});

/**
 * POST /api/tickets/consume
 */
router.post('/consume', async (req: express.Request, res: express.Response) => {
  const { ticketId, ticketTitle, systemName, technicianName, boxKode, items: requestedItems } = req.body || {};

  const authRes = await authenticateApiKey(req, res, 'tickets.consume');
  if (!authRes.valid) {
    const status = authRes.statusCode || 401;
    await recordTicketIntegrationLog({
      eventType: authRes.eventType || 'AUTH_FAILED',
      source: 'WEBHOOK',
      httpStatus: status,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: ticketTitle ? String(ticketTitle) : null,
      systemName: systemName ? String(systemName) : authRes.keyRecord?.system_name || null,
      technicianName: technicianName ? String(technicianName) : null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      message: `POST /api/tickets/consume ditolak: ${authRes.error || 'Otentikasi gagal'}`
    });
    return sendTicketError(
      res,
      new TicketApiError(
        status,
        authRes.errorCode || 'INVALID_KEY',
        authRes.error || 'Otentikasi API Key gagal.',
        { retryAfterSeconds: authRes.retryAfterSeconds }
      )
    );
  }

  try {
    const rawResult: any = await executeTicketConsumption(
      { ticketId, ticketTitle, systemName, technicianName, boxKode, items: requestedItems },
      { source: 'WEBHOOK', keyRecord: authRes.keyRecord }
    );

    const { _idempotentReplay, ...publicResult } = rawResult;

    await recordTicketIntegrationLog({
      eventType: _idempotentReplay ? 'CONSUME_IDEMPOTENT' : 'CONSUME_SUCCESS',
      source: 'WEBHOOK',
      httpStatus: 200,
      ticketId: publicResult.ticketId,
      ticketTitle: publicResult.ticketTitle,
      systemName: publicResult.systemName,
      technicianName: publicResult.technicianName,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      activityId: publicResult.activityIds?.[0] || null,
      isDemo: Number(authRes.keyRecord?.is_demo || 0) === 1,
      items: Array.isArray(publicResult.processedItems)
        ? publicResult.processedItems.map((p: any) => ({
            sku: p.sku,
            name: p.name,
            quantity: p.deductedQty,
            remainingQty: p.remainingQty,
            unit: p.unit,
            boxKode: p.boxKode || null
          }))
        : null,
      message: publicResult.message
    });

    return res.status(200).json(publicResult);
  } catch (err: unknown) {
    const apiErr = toTicketError(err, 'Gagal memproses pemotongan stok tiket.');
    await recordTicketIntegrationLog({
      eventType: 'CONSUME_FAILED',
      source: 'WEBHOOK',
      httpStatus: apiErr.status,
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
            quantity: Number(it?.quantity ?? it?.qty ?? 1),
            boxKode: it?.boxKode || boxKode || null
          }))
        : null,
      message: apiErr.message
    });
    return sendTicketError(res, apiErr);
  }
});

/**
 * POST /api/tickets/refund
 */
router.post('/refund', async (req: express.Request, res: express.Response) => {
  const { ticketId, ticketTitle, reason, systemName, technicianName, boxKode, items: requestedItems } = req.body || {};

  const authRes = await authenticateApiKey(req, res, 'tickets.refund');
  if (!authRes.valid) {
    const status = authRes.statusCode || 401;
    await recordTicketIntegrationLog({
      eventType: authRes.eventType || 'AUTH_FAILED',
      source: 'WEBHOOK',
      httpStatus: status,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: reason || ticketTitle ? String(reason || ticketTitle) : null,
      systemName: systemName ? String(systemName) : authRes.keyRecord?.system_name || null,
      technicianName: technicianName ? String(technicianName) : null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      message: `POST /api/tickets/refund ditolak: ${authRes.error || 'Otentikasi gagal'}`
    });
    return sendTicketError(
      res,
      new TicketApiError(
        status,
        authRes.errorCode || 'INVALID_KEY',
        authRes.error || 'Otentikasi API Key gagal.',
        { retryAfterSeconds: authRes.retryAfterSeconds }
      )
    );
  }

  try {
    const rawResult: any = await executeTicketRefund(
      { ticketId, ticketTitle, reason, systemName, technicianName, boxKode, items: requestedItems },
      { source: 'WEBHOOK', keyRecord: authRes.keyRecord }
    );

    const { _idempotentReplay, ...publicResult } = rawResult;

    await recordTicketIntegrationLog({
      eventType: _idempotentReplay ? 'REFUND_IDEMPOTENT' : 'REFUND_SUCCESS',
      source: 'WEBHOOK',
      httpStatus: 200,
      ticketId: publicResult.ticketId,
      ticketTitle: publicResult.reason || null,
      systemName: publicResult.systemName,
      technicianName: publicResult.technicianName,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      activityId: publicResult.activityIds?.[0] || null,
      isDemo: Number(authRes.keyRecord?.is_demo || 0) === 1,
      items: Array.isArray(publicResult.refundedItems)
        ? publicResult.refundedItems.map((r: any) => ({
            sku: r.sku,
            name: r.name,
            quantity: r.refundedQty,
            remainingQty: r.remainingQty,
            unit: r.unit,
            boxKode: r.boxKode || null
          }))
        : null,
      message: publicResult.message
    });

    return res.status(200).json(publicResult);
  } catch (err: unknown) {
    const apiErr = toTicketError(err, 'Gagal memproses pengembalian stok tiket.');
    await recordTicketIntegrationLog({
      eventType: 'REFUND_FAILED',
      source: 'WEBHOOK',
      httpStatus: apiErr.status,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: reason || ticketTitle ? String(reason || ticketTitle) : null,
      systemName: systemName ? String(systemName) : authRes.keyRecord?.system_name || null,
      technicianName: technicianName ? String(technicianName) : null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      items: Array.isArray(requestedItems)
        ? requestedItems.map((it: any) => ({
            sku: String(it?.sku || it?.kode_id || ''),
            name: String(it?.sku || it?.kode_id || ''),
            quantity: Number(it?.quantity ?? it?.qty ?? 1),
            boxKode: it?.boxKode || boxKode || null
          }))
        : null,
      message: apiErr.message
    });
    return sendTicketError(res, apiErr);
  }
});

/**
 * POST /api/tickets/simulate
 */
router.post('/simulate', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res: express.Response) => {
  const { ticketId, ticketTitle, systemName, technicianName, boxKode, items: requestedItems } = req.body || {};
  try {
    const rawResult: any = await executeTicketConsumption(
      { ticketId, ticketTitle, systemName, technicianName, boxKode, items: requestedItems },
      {
        source: 'SIMULATOR',
        actorUser: { id: req.user!.id, name: req.user!.name }
      }
    );

    const { _idempotentReplay, ...publicResult } = rawResult;
    const isDemo = await isDemoModeEnabled();

    if (!_idempotentReplay) {
      await recordTicketIntegrationLog({
        eventType: 'CONSUME_SUCCESS',
        source: 'SIMULATOR',
        httpStatus: 200,
        ticketId: publicResult.ticketId,
        ticketTitle: publicResult.ticketTitle,
        systemName: publicResult.systemName,
        technicianName: publicResult.technicianName,
        actorName: req.user!.name,
        activityId: publicResult.activityIds?.[0] || null,
        isDemo,
        items: Array.isArray(publicResult.processedItems)
          ? publicResult.processedItems.map((p: any) => ({
              sku: p.sku,
              name: p.name,
              quantity: p.deductedQty,
              remainingQty: p.remainingQty,
              unit: p.unit,
              boxKode: p.boxKode || null
            }))
          : null,
        message: publicResult.message
      });
    }

    return res.status(200).json(publicResult);
  } catch (err: unknown) {
    const apiErr = toTicketError(err, 'Simulasi pemotongan stok tiket gagal.');
    const isDemo = await isDemoModeEnabled();
    await recordTicketIntegrationLog({
      eventType: 'CONSUME_FAILED',
      source: 'SIMULATOR',
      httpStatus: apiErr.status,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: ticketTitle ? String(ticketTitle) : null,
      systemName: systemName ? String(systemName) : 'Simulator Integrasi',
      technicianName: technicianName ? String(technicianName) : req.user!.name,
      actorName: req.user!.name,
      isDemo,
      items: Array.isArray(requestedItems)
        ? requestedItems.map((it: any) => ({
            sku: String(it?.sku || it?.kode_id || ''),
            name: String(it?.sku || it?.kode_id || ''),
            quantity: Number(it?.quantity ?? it?.qty ?? 1),
            boxKode: it?.boxKode || boxKode || null
          }))
        : null,
      message: apiErr.message
    });
    return sendTicketError(res, apiErr);
  }
});

/**
 * POST /api/tickets/simulate-refund
 */
router.post('/simulate-refund', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res: express.Response) => {
  const { ticketId, ticketTitle, reason, systemName, technicianName, boxKode, items: requestedItems } = req.body || {};
  try {
    const rawResult: any = await executeTicketRefund(
      { ticketId, ticketTitle, reason, systemName, technicianName, boxKode, items: requestedItems },
      {
        source: 'SIMULATOR',
        actorUser: { id: req.user!.id, name: req.user!.name }
      }
    );

    const { _idempotentReplay, ...publicResult } = rawResult;
    const isDemo = await isDemoModeEnabled();

    await recordTicketIntegrationLog({
      eventType: _idempotentReplay ? 'REFUND_IDEMPOTENT' : 'REFUND_SUCCESS',
      source: 'SIMULATOR',
      httpStatus: 200,
      ticketId: publicResult.ticketId,
      ticketTitle: publicResult.reason || null,
      systemName: publicResult.systemName,
      technicianName: publicResult.technicianName,
      actorName: req.user!.name,
      activityId: publicResult.activityIds?.[0] || null,
      isDemo,
      items: Array.isArray(publicResult.refundedItems)
        ? publicResult.refundedItems.map((r: any) => ({
            sku: r.sku,
            name: r.name,
            quantity: r.refundedQty,
            remainingQty: r.remainingQty,
            unit: r.unit,
            boxKode: r.boxKode || null
          }))
        : null,
      message: publicResult.message
    });

    return res.status(200).json(publicResult);
  } catch (err: unknown) {
    const apiErr = toTicketError(err, 'Simulasi pengembalian stok tiket gagal.');
    const isDemo = await isDemoModeEnabled();
    await recordTicketIntegrationLog({
      eventType: 'REFUND_FAILED',
      source: 'SIMULATOR',
      httpStatus: apiErr.status,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: reason || ticketTitle ? String(reason || ticketTitle) : null,
      systemName: systemName ? String(systemName) : 'Simulator Integrasi',
      technicianName: technicianName ? String(technicianName) : req.user!.name,
      actorName: req.user!.name,
      isDemo,
      items: Array.isArray(requestedItems)
        ? requestedItems.map((it: any) => ({
            sku: String(it?.sku || it?.kode_id || ''),
            name: String(it?.sku || it?.kode_id || ''),
            quantity: Number(it?.quantity ?? it?.qty ?? 1),
            boxKode: it?.boxKode || boxKode || null
          }))
        : null,
      message: apiErr.message
    });
    return sendTicketError(res, apiErr);
  }
});

// GET /api/tickets/keys
router.get('/keys', requireAuth, requireFeature('integration_tickets'), async (_req, res) => {
  try {
    const showDemo = await isDemoModeEnabled();
    const keys = await executeQuery<Omit<ApiKeyRecord, 'api_key_hash'>>(
      `SELECT id, name, system_name, allowed_actions, expires_at, rate_limit_per_min, is_active, is_demo, created_at, last_used_at
       FROM api_keys
       WHERE 1=1${demoModeSqlPredicate(undefined, showDemo)}
       ORDER BY created_at DESC`
    );
    const normalized = keys.map(k => ({
      id: k.id,
      name: k.name,
      system_name: k.system_name,
      allowed_actions: parseAllowedActions(k.allowed_actions),
      expires_at: k.expires_at ? (parseToDate(k.expires_at)?.toISOString() || null) : null,
      rate_limit_per_min: Number(k.rate_limit_per_min || 60),
      is_active: Boolean(k.is_active),
      is_demo: Boolean(k.is_demo),
      created_at: k.created_at,
      last_used_at: k.last_used_at || null
    }));
    res.json({ ok: true, keys: normalized });
  } catch (err: unknown) {
    sendTicketError(res, toTicketError(err, 'Gagal memuat daftar API Key.'));
  }
});

// POST /api/tickets/keys
router.post('/keys', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res) => {
  try {
    const { name, systemName, allowedActions, expiresAt, rateLimitPerMin } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanSystem = String(systemName || '').trim();
    if (!cleanName || !cleanSystem) {
      return sendTicketError(res, new TicketApiError(400, 'VALIDATION_ERROR', 'Nama dan Nama Sistem wajib diisi.'));
    }

    let sanitizedActions = ['tickets.consume', 'tickets.refund', 'inventory.read'];
    if (Array.isArray(allowedActions) && allowedActions.length > 0) {
      const filtered = allowedActions.map(String).filter(a => VALID_ALLOWED_ACTIONS.has(a));
      if (filtered.length === 0) {
        return sendTicketError(res, new TicketApiError(400, 'VALIDATION_ERROR', 'Minimal pilih 1 izin aksi API Key yang valid.'));
      }
      sanitizedActions = Array.from(new Set(filtered));
    }

    let parsedExpiresSql: string | null = null;
    let parsedExpiresIso: string | null = null;
    if (expiresAt !== undefined && expiresAt !== null && String(expiresAt).trim() !== '') {
      const expDate = parseToDate(String(expiresAt));
      if (!expDate) {
        return sendTicketError(res, new TicketApiError(400, 'VALIDATION_ERROR', 'Format tanggal kedaluwarsa API Key tidak valid.'));
      }
      parsedExpiresSql = toMysqlUtcSeconds(expDate);
      parsedExpiresIso = expDate.toISOString();
    }

    const rateNum = rateLimitPerMin !== undefined && rateLimitPerMin !== null
      ? Math.floor(Number(rateLimitPerMin))
      : 60;
    if (!Number.isFinite(rateNum) || rateNum < 1 || rateNum > 5000) {
      return sendTicketError(res, new TicketApiError(400, 'VALIDATION_ERROR', 'Rate limit per menit wajib bernilai antara 1 hingga 5000.'));
    }

    const rawKey = `fops_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const keyId = `key-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const demoFlag = await getActiveDemoFlag();

    await executeQuery(
      `INSERT INTO api_keys (id, name, api_key_hash, system_name, allowed_actions, expires_at, rate_limit_per_min, is_active, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?)`,
      [keyId, cleanName, keyHash, cleanSystem, JSON.stringify(sanitizedActions), parsedExpiresSql, rateNum, demoFlag]
    );

    await recordTicketIntegrationLog({
      eventType: 'API_KEY_CREATED',
      source: 'ADMIN_UI',
      httpStatus: 201,
      systemName: cleanSystem,
      apiKeyId: keyId,
      apiKeyName: cleanName,
      actorName: req.user!.name,
      isDemo: demoFlag === 1,
      message: `API Key baru "${cleanName}" (${cleanSystem}) dibuat oleh ${req.user!.name} · Limit ${rateNum}/mnt${parsedExpiresIso ? ` · Exp ${parsedExpiresIso.slice(0, 10)}` : ''}.`
    });

    res.status(201).json({
      ok: true,
      message: 'API Key berhasil digenerate. Harap simpan key ini sekarang, karena tidak akan ditampilkan kembali.',
      apiKey: rawKey,
      keyId,
      name: cleanName,
      systemName: cleanSystem,
      allowedActions: sanitizedActions,
      expiresAt: parsedExpiresIso,
      rateLimitPerMin: rateNum,
      is_demo: demoFlag === 1
    });
  } catch (err: unknown) {
    sendTicketError(res, toTicketError(err, 'Gagal membuat API Key.'));
  }
});

// PATCH /api/tickets/keys/:id
router.patch('/keys/:id', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res) => {
  try {
    const keyId = String(req.params.id || '').trim();
    const showDemo = await isDemoModeEnabled();
    const existingRows = await executeQuery<ApiKeyRecord>(
      `SELECT * FROM api_keys WHERE id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [keyId]
    );
    if (!existingRows || existingRows.length === 0) {
      return sendTicketError(res, new TicketApiError(404, 'NOT_FOUND', 'API Key tidak ditemukan.'));
    }
    const existing = existingRows[0];
    const requestedActive = req.body?.isActive ?? req.body?.is_active;
    const hasActiveUpdate = requestedActive !== undefined;
    const nextActive = hasActiveUpdate ? Boolean(requestedActive) : Boolean(existing.is_active);

    let nextExpiresSql: string | null = existing.expires_at ? toMysqlUtcSeconds(existing.expires_at) : null;
    let nextExpiresIso: string | null = existing.expires_at ? (parseToDate(existing.expires_at)?.toISOString() || null) : null;
    let hasConfigUpdate = false;

    if (req.body?.expiresAt !== undefined) {
      hasConfigUpdate = true;
      if (req.body.expiresAt === null || String(req.body.expiresAt).trim() === '') {
        nextExpiresSql = null;
        nextExpiresIso = null;
      } else {
        const expDate = parseToDate(String(req.body.expiresAt));
        if (!expDate) {
          return sendTicketError(res, new TicketApiError(400, 'VALIDATION_ERROR', 'Format tanggal kedaluwarsa tidak valid.'));
        }
        nextExpiresSql = toMysqlUtcSeconds(expDate);
        nextExpiresIso = expDate.toISOString();
      }
    }

    let nextRateLimit = Number(existing.rate_limit_per_min || 60);
    if (req.body?.rateLimitPerMin !== undefined) {
      hasConfigUpdate = true;
      const rl = Math.floor(Number(req.body.rateLimitPerMin));
      if (!Number.isFinite(rl) || rl < 1 || rl > 5000) {
        return sendTicketError(res, new TicketApiError(400, 'VALIDATION_ERROR', 'Rate limit per menit wajib antara 1 hingga 5000.'));
      }
      nextRateLimit = rl;
    }

    if (!hasActiveUpdate && !hasConfigUpdate) {
      const toggled = !Boolean(existing.is_active);
      await executeQuery(`UPDATE api_keys SET is_active = ? WHERE id = ?${demoModeSqlPredicate(undefined, showDemo)}`, [Boolean(toggled), keyId]);
      await recordTicketIntegrationLog({
        eventType: 'API_KEY_TOGGLED',
        source: 'ADMIN_UI',
        httpStatus: 200,
        systemName: existing.system_name,
        apiKeyId: existing.id,
        apiKeyName: existing.name,
        actorName: req.user!.name,
        isDemo: showDemo,
        message: `Status API Key "${existing.name}" diubah menjadi ${toggled ? 'AKTIF' : 'NONAKTIF'} oleh ${req.user!.name}.`
      });
      return res.json({
        ok: true,
        message: `API Key "${existing.name}" berhasil ${toggled ? 'diaktifkan' : 'dinonaktifkan'}.`,
        key: {
          id: existing.id,
          name: existing.name,
          system_name: existing.system_name,
          is_active: toggled,
          expires_at: nextExpiresIso,
          rate_limit_per_min: nextRateLimit,
          allowed_actions: parseAllowedActions(existing.allowed_actions),
          created_at: existing.created_at,
          last_used_at: existing.last_used_at || null
        }
      });
    }

    await executeQuery(
      `UPDATE api_keys SET is_active = ?, expires_at = ?, rate_limit_per_min = ? WHERE id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [Boolean(nextActive), nextExpiresSql, nextRateLimit, keyId]
    );

    const statusChanged = hasActiveUpdate && nextActive !== Boolean(existing.is_active);
    await recordTicketIntegrationLog({
      eventType: statusChanged && !hasConfigUpdate ? 'API_KEY_TOGGLED' : 'API_KEY_UPDATED',
      source: 'ADMIN_UI',
      httpStatus: 200,
      systemName: existing.system_name,
      apiKeyId: existing.id,
      apiKeyName: existing.name,
      actorName: req.user!.name,
      isDemo: showDemo,
      message: statusChanged && !hasConfigUpdate
        ? `Status API Key "${existing.name}" diubah menjadi ${nextActive ? 'AKTIF' : 'NONAKTIF'} oleh ${req.user!.name}.`
        : `Pengaturan API Key "${existing.name}" diperbarui oleh ${req.user!.name} (Status: ${nextActive ? 'AKTIF' : 'NONAKTIF'}, Limit: ${nextRateLimit}/mnt${nextExpiresIso ? `, Exp: ${nextExpiresIso.slice(0, 10)}` : ''}).`
    });

    return res.json({
      ok: true,
      message: `API Key "${existing.name}" berhasil diperbarui.`,
      key: {
        id: existing.id,
        name: existing.name,
        system_name: existing.system_name,
        is_active: nextActive,
        expires_at: nextExpiresIso,
        rate_limit_per_min: nextRateLimit,
        allowed_actions: parseAllowedActions(existing.allowed_actions),
        created_at: existing.created_at,
        last_used_at: existing.last_used_at || null
      }
    });
  } catch (err: unknown) {
    return sendTicketError(res, toTicketError(err, 'Gagal memperbarui API Key.'));
  }
});

// DELETE /api/tickets/keys/:id
router.delete('/keys/:id', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res) => {
  try {
    const keyId = String(req.params.id || '').trim();
    const showDemo = await isDemoModeEnabled();
    const existingRows = await executeQuery<ApiKeyRecord>(
      `SELECT * FROM api_keys WHERE id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [keyId]
    );
    if (!existingRows || existingRows.length === 0) {
      return sendTicketError(res, new TicketApiError(404, 'NOT_FOUND', 'API Key tidak ditemukan.'));
    }
    const existing = existingRows[0];

    await executeQuery(`DELETE FROM api_keys WHERE id = ?${demoModeSqlPredicate(undefined, showDemo)}`, [keyId]);
    apiKeyRateLimitBuckets.delete(keyId);

    await recordTicketIntegrationLog({
      eventType: 'API_KEY_DELETED',
      source: 'ADMIN_UI',
      httpStatus: 200,
      systemName: existing.system_name,
      apiKeyId: existing.id,
      apiKeyName: existing.name,
      actorName: req.user!.name,
      isDemo: showDemo,
      message: `API Key "${existing.name}" (${existing.system_name}) dihapus permanen oleh ${req.user!.name}.`
    });

    return res.json({
      ok: true,
      message: `API Key "${existing.name}" berhasil dihapus.`
    });
  } catch (err: unknown) {
    return sendTicketError(res, toTicketError(err, 'Gagal menghapus API Key.'));
  }
});

// GET /api/tickets/logs — Dapat diakses oleh developer & admin (izin kelola API Key tetap integration_tickets)
router.get('/logs', requireAuth, requireRole(['developer', 'admin']), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const source = req.query.source ? String(req.query.source).trim().toUpperCase() : '';
    const eventType = req.query.eventType ? String(req.query.eventType).trim().toUpperCase() : '';
    const level = req.query.level ? String(req.query.level).trim().toUpperCase() : '';
    const pathFilter = req.query.path ? String(req.query.path).trim() : '';
    const requestIdFilter = req.query.requestId ? String(req.query.requestId).trim() : '';
    const dateFromRaw = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
    const dateToRaw = req.query.dateTo ? String(req.query.dateTo).trim() : '';
    const status = req.query.status ? String(req.query.status).trim().toLowerCase() : '';
    const search = req.query.search ? String(req.query.search).trim() : '';
    const limitRaw = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
    const offsetRaw = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    const limit = Number.isFinite(limitRaw) ? Math.min(1000, Math.max(1, limitRaw)) : 100;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

    const showDemo = await isDemoModeEnabled();
    const conditions: string[] = [showDemo ? 'COALESCE(is_demo, 0) = 1' : 'COALESCE(is_demo, 0) = 0'];
    const params: unknown[] = [];

    if (source && source !== 'ALL') {
      conditions.push('source = ?');
      params.push(source);
    }
    if (eventType && eventType !== 'ALL') {
      conditions.push('event_type = ?');
      params.push(eventType);
    }
    if (level && level !== 'ALL' && (level === 'INFO' || level === 'WARN' || level === 'ERROR')) {
      conditions.push("COALESCE(level, 'INFO') = ?");
      params.push(level);
    }
    if (pathFilter) {
      conditions.push("LOWER(COALESCE(path, '')) LIKE ?");
      params.push(`%${pathFilter.toLowerCase()}%`);
    }
    if (requestIdFilter) {
      conditions.push("LOWER(COALESCE(request_id, '')) LIKE ?");
      params.push(`%${requestIdFilter.toLowerCase()}%`);
    }
    if (dateFromRaw) {
      const fromMatch = dateFromRaw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const fromDate = fromMatch
        ? new Date(Date.UTC(Number(fromMatch[1]), Number(fromMatch[2]) - 1, Number(fromMatch[3]) - 1, 17, 0, 0, 0))
        : parseToDate(dateFromRaw);
      if (fromDate) {
        conditions.push('created_at >= ?');
        params.push(toMysqlUtcDatetime(fromDate));
      }
    }
    if (dateToRaw) {
      const toMatch = dateToRaw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const toDate = toMatch
        ? new Date(Date.UTC(Number(toMatch[1]), Number(toMatch[2]) - 1, Number(toMatch[3]), 16, 59, 59, 999))
        : parseToDate(dateToRaw);
      if (toDate) {
        conditions.push('created_at <= ?');
        params.push(toMysqlUtcDatetime(toDate));
      }
    }
    if (status === 'success') {
      conditions.push('http_status < 400');
    } else if (status === 'failed') {
      conditions.push('http_status >= 400');
    }
    if (search) {
      const like = `%${search.toLowerCase()}%`;
      conditions.push(
        "(LOWER(COALESCE(ticket_id, '')) LIKE ? OR LOWER(COALESCE(ticket_title, '')) LIKE ? OR LOWER(COALESCE(system_name, '')) LIKE ? OR LOWER(COALESCE(technician_name, '')) LIKE ? OR LOWER(COALESCE(api_key_name, '')) LIKE ? OR LOWER(COALESCE(actor_name, '')) LIKE ? OR LOWER(COALESCE(activity_id, '')) LIKE ? OR LOWER(COALESCE(message, '')) LIKE ? OR LOWER(COALESCE(items_json, '')) LIKE ? OR LOWER(COALESCE(request_id, '')) LIKE ? OR LOWER(COALESCE(path, '')) LIKE ? OR LOWER(COALESCE(empty_reason, '')) LIKE ?)"
      );
      for (let i = 0; i < 12; i++) params.push(like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRows = await executeQuery<{ total: number | string }>(
      `SELECT COUNT(*) AS total FROM ticket_integration_logs ${whereClause}`,
      params
    );
    const total = Number(countRows?.[0]?.total || 0);

    interface TicketLogDbRow {
      id: string;
      event_type: string;
      source: string;
      http_status: number | string;
      request_id?: string | null;
      level?: string | null;
      method?: string | null;
      path?: string | null;
      query_json?: string | null;
      client_info?: string | null;
      duration_ms?: number | string | null;
      data_source?: string | null;
      empty_reason?: string | null;
      debug_json?: string | null;
      error_stack?: string | null;
      ticket_id?: string | null;
      ticket_title?: string | null;
      system_name?: string | null;
      technician_name?: string | null;
      api_key_id?: string | null;
      api_key_name?: string | null;
      actor_name?: string | null;
      activity_id?: string | null;
      items_json?: string | null;
      message?: string | null;
      created_at?: string;
    }

    const rows = await executeQuery<TicketLogDbRow>(
      `SELECT * FROM ticket_integration_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const parseJsonObject = (raw?: string | null): Record<string, unknown> | null => {
      if (!raw) return null;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
        return null;
      } catch {
        return null;
      }
    };

    const logs = rows.map(row => {
      let items: Array<{
        sku?: string;
        name?: string;
        quantity: number;
        remainingQty?: number;
        unit?: string;
        boxKode?: string | null;
      }> = [];
      if (row.items_json) {
        try {
          const parsed: unknown = JSON.parse(row.items_json);
          if (Array.isArray(parsed)) items = parsed;
        } catch {
          items = [];
        }
      }
      const httpStatus = Number(row.http_status || 200);
      const normalizedLevel: IntegrationLogLevel =
        row.level === 'ERROR' || row.level === 'WARN' || row.level === 'INFO'
          ? row.level
          : httpStatus >= 500
            ? 'ERROR'
            : httpStatus >= 400
              ? 'WARN'
              : 'INFO';
      return {
        id: row.id,
        requestId: row.request_id || null,
        level: normalizedLevel,
        eventType: row.event_type,
        source: row.source,
        httpStatus,
        method: row.method || null,
        path: row.path || null,
        query: parseJsonObject(row.query_json),
        clientInfo: row.client_info || null,
        durationMs:
          row.duration_ms !== null && row.duration_ms !== undefined && Number.isFinite(Number(row.duration_ms))
            ? Number(row.duration_ms)
            : null,
        dataSource: row.data_source || null,
        emptyReason: row.empty_reason || null,
        debugInfo: parseJsonObject(row.debug_json),
        errorStack: row.error_stack || null,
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

    const dbRuntime = getDbRuntimeStatus();

    return res.json({
      ok: true,
      total,
      limit,
      offset,
      activeDataSource: dbRuntime.activeDriver,
      isConfiguredFallback: dbRuntime.isConfiguredFallback,
      fallbackReason: dbRuntime.fallbackReason || null,
      fallbackOccurredAt: dbRuntime.fallbackOccurredAt || null,
      logDebugEnabled: isLogDebugEnabled(),
      logs
    });
  } catch (err: unknown) {
    return sendTicketError(res, toTicketError(err, 'Gagal membaca log aktivitas integrasi tiket.'));
  }
});

export default router;
