import express from 'express';
import crypto from 'crypto';
import { DbTxConnection, executeQuery } from '../../db/database';
import { StockService } from '../../services/stockService';
import { isDemoModeEnabled } from '../../utils/demoMode';
import { parseToDate } from '../../utils/timezone';
import {
  AllowedTicketAction,
  ApiKeyRecord,
  TicketApiError,
  TicketConsumptionRow,
  TicketErrorCode,
  TicketIdempotencyRow,
  parseAllowedActions
} from './typesAndErrors';

// Sliding 60-second rate limiter per API key ID
export const apiKeyRateLimitBuckets = new Map<string, number[]>();

export function checkApiKeyRateLimit(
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

export async function authenticateApiKey(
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

  // Pure SHA-256 lookup + constant-time buffer verification (zero plaintext fallback)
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

  if (Number(matched.is_demo || 0) === 1 && !(await isDemoModeEnabled())) {
    return {
      valid: false,
      statusCode: 401,
      errorCode: 'INVALID_KEY',
      eventType: 'AUTH_FAILED',
      keyRecord: matched,
      error: 'API Key demo sedang disembunyikan karena DEMO_MODE nonaktif.'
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

export async function getStockInTx(conn: DbTxConnection, tipeId: number): Promise<number> {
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

export async function resolveActiveBoxInTx(
  conn: DbTxConnection,
  boxKodeOrId: string
): Promise<{ id: string; kode: string }> {
  const clean = String(boxKodeOrId || '').trim();
  if (!clean) {
    throw new TicketApiError(400, 'VALIDATION_ERROR', 'Kode Storage Box tidak boleh kosong.');
  }

  const byKode = (await conn.query('SELECT * FROM box WHERE UPPER(kode) = ?', [clean.toUpperCase()])) as Array<{
    id: string;
    kode: string;
    aktif: number | boolean;
  }>;
  let found = byKode?.[0];
  if (!found) {
    const byId = (await conn.query('SELECT * FROM box WHERE id = ?', [clean])) as Array<{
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

export async function resolveDefaultActiveBoxInTx(conn: DbTxConnection): Promise<{ id: string; kode: string }> {
  const defaultBox = (await conn.query('SELECT id FROM box WHERE kode = "BOX-A-01" LIMIT 1')) as Array<{ id: string }>;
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

export async function findConsumptionIdempotencyInTx(
  conn: DbTxConnection,
  ticketId: string
): Promise<TicketConsumptionRow | null> {
  const rows = (await conn.query(
    'SELECT * FROM ticket_consumptions WHERE UPPER(ticket_id) = UPPER(?) LIMIT 1 FOR UPDATE',
    [ticketId]
  )) as TicketConsumptionRow[];
  return rows?.[0] || null;
}

export async function findIdempotencyRecord(
  actionType: 'CONSUME' | 'REFUND',
  ticketId: string,
  conn?: DbTxConnection
): Promise<TicketIdempotencyRow | null> {
  const sql = conn
    ? 'SELECT * FROM ticket_idempotency WHERE action_type = ? AND UPPER(ticket_id) = UPPER(?) LIMIT 1 FOR UPDATE'
    : 'SELECT * FROM ticket_idempotency WHERE action_type = ? AND UPPER(ticket_id) = UPPER(?) LIMIT 1';
  const rows = conn
    ? ((await conn.query(sql, [actionType, ticketId])) as TicketIdempotencyRow[])
    : await executeQuery<TicketIdempotencyRow>(sql, [actionType, ticketId]);
  return rows?.[0] || null;
}
