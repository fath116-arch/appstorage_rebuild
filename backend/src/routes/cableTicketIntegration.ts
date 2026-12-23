/**
 * Cable Ticket Integration Router (/api/integrasi/ticket/*)
 * FieldOps IT v1.4.0 — Integrasi Pemakaian Kabel dari Web Ticket (Produk-Only Model)
 * - Autentikasi X-API-Key (SHA-256 + crypto.timingSafeEqual) terhadap tabel api_keys
 * - Sliding-window rate limiter & audit log ticket_integration_logs
 * - Idempoten ketat per (ticket_id, jenis_kabel):
 *   * meter sama -> HTTP 200 { idempotent: true, duplicate: true } tanpa potong ulang
 *   * meter berbeda -> revert potongan lama lalu potong ulang secara atomik { updated: true }
 * - Revert pembatalan DELETE tanpa menghapus histori transaksi
 */

import crypto from 'crypto';
import express from 'express';
import { executeQuery, runTransaction } from '../db/database';
import { CableStockService, toCm, withProdukLock } from '../services/cableStockService';
import { normalizeModeStok } from '../services/catalogService';
import {
  getActiveDataSourceName,
  getRequestLogMeta,
  isDatabaseError,
  recordIntegrationLog,
  type IntegrationLogEventType,
  type IntegrationLogLevel
} from '../services/integrationLogService';
import {
  EXTERNAL_STOCK_KNOWN_QUERY_KEYS,
  detectUnknownQueryParams,
  parseExternalStockLimit,
  queryExternalIntegrationStockWithTrace
} from '../services/ticketInventoryService';
import { WhatsappAlertService } from '../services/whatsappAlertService';
import { getErrorMessage } from '../utils/errorUtils';
import { parseToDate } from '../utils/timezone';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../utils/demoMode';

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
}

interface CableProdukRow {
  id: number;
  nama: string;
  produk_nama: string;
  prefix_id?: string | null;
  mode_stok: string;
  roll_length_default?: number | null;
  is_demo?: boolean | number;
  tipe_stok?: string;
  jenis_nama?: string;
}

interface UserLookupRow {
  id: string;
  username: string;
  name: string;
  email?: string;
  role: string;
  status: string;
}

const router = express.Router();
const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/i;

// Sliding-window rate limiter (per API key rate_limit_per_min, default 60/min)
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;

function checkRateLimit(
  bucketKey: string,
  limitPerMin: number
): { allowed: boolean; limit: number; remaining: number; retryAfterSeconds: number } {
  const safeLimit = Math.max(1, Math.min(5000, Math.floor(Number(limitPerMin) || 60)));
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  const prev = rateBuckets.get(bucketKey) || [];
  const active = prev.filter((t) => t > cutoff);
  if (active.length >= safeLimit) {
    const oldest = active[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - now) / 1000));
    rateBuckets.set(bucketKey, active);
    return { allowed: false, limit: safeLimit, remaining: 0, retryAfterSeconds };
  }
  active.push(now);
  rateBuckets.set(bucketKey, active);
  return {
    allowed: true,
    limit: safeLimit,
    remaining: Math.max(0, safeLimit - active.length),
    retryAfterSeconds: 0
  };
}

function parseAllowedActions(raw: string | string[] | null | undefined): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      return ['tickets.consume', 'inventory.read'];
    }
  }
  return ['tickets.consume', 'inventory.read'];
}

async function authenticateIntegrationKey(
  req: express.Request,
  res: express.Response,
  requiredAction: 'inventory.read' | 'tickets.consume' | 'tickets.refund',
  fallbackAction?: 'tickets.consume'
): Promise<{
  valid: boolean;
  statusCode?: number;
  code?: string;
  eventType?: 'AUTH_FAILED' | 'RATE_LIMITED';
  retryAfterSeconds?: number;
  error?: string;
  keyRecord?: ApiKeyRecord;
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
      error: 'API Key wajib disertakan pada header X-API-Key.'
    };
  }

  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
  const rows = await executeQuery<ApiKeyRecord>('SELECT * FROM api_keys WHERE api_key_hash = ?', [keyHash]);
  const matched = rows[0];

  if (!matched || !SHA256_HEX_REGEX.test(matched.api_key_hash || '')) {
    return {
      valid: false,
      statusCode: 401,
      code: 'INVALID_KEY',
      error: 'API Key tidak valid atau telah dicabut.'
    };
  }

  const providedBuf = Buffer.from(keyHash, 'hex');
  const storedBuf = Buffer.from(matched.api_key_hash.toLowerCase(), 'hex');
  if (providedBuf.length !== storedBuf.length || !crypto.timingSafeEqual(providedBuf, storedBuf)) {
    return {
      valid: false,
      statusCode: 401,
      code: 'INVALID_KEY',
      error: 'API Key tidak valid atau telah dicabut.'
    };
  }

  const demoEnabled = await isDemoModeEnabled();
  if (Number(matched.is_demo || 0) !== (demoEnabled ? 1 : 0)) {
    return {
      valid: false,
      statusCode: 401,
      code: 'INVALID_KEY',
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
      code: 'INVALID_KEY',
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
        code: 'INVALID_KEY',
        eventType: 'AUTH_FAILED',
        keyRecord: matched,
        error: 'API Key telah kedaluwarsa. Perpanjang atau buat kunci baru di menu API Keys.'
      };
    }
  }

  const rateLimitPerMin = Number(matched.rate_limit_per_min || 60);
  const rl = checkRateLimit(`key:${matched.id}`, rateLimitPerMin);
  res.setHeader('X-RateLimit-Limit', String(rl.limit));
  res.setHeader('X-RateLimit-Remaining', String(rl.remaining));

  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSeconds));
    return {
      valid: false,
      statusCode: 429,
      code: 'RATE_LIMITED',
      eventType: 'RATE_LIMITED',
      retryAfterSeconds: rl.retryAfterSeconds,
      keyRecord: matched,
      error: `Batas rate limit (${rl.limit} permintaan/menit) terlampaui. Coba lagi dalam ${rl.retryAfterSeconds} detik.`
    };
  }

  const allowed = parseAllowedActions(matched.allowed_actions);
  const hasPermission = allowed.includes(requiredAction) || (fallbackAction ? allowed.includes(fallbackAction) : false);
  if (!hasPermission) {
    return {
      valid: false,
      statusCode: 403,
      code: 'FORBIDDEN',
      eventType: 'AUTH_FAILED',
      keyRecord: matched,
      error: `API Key tidak memiliki izin "${requiredAction}".`
    };
  }

  await executeQuery('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [matched.id]).catch(() => {});

  return { valid: true, keyRecord: matched };
}

async function logIntegrationEvent(input: {
  eventType:
    | 'CONSUME_SUCCESS'
    | 'CONSUME_FAILED'
    | 'CONSUME_IDEMPOTENT'
    | 'REFUND_SUCCESS'
    | 'REFUND_FAILED'
    | 'STOCK_READ'
    | 'AUTH_FAILED'
    | 'RATE_LIMITED'
    | IntegrationLogEventType;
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
  systemName?: string | null;
  technicianName?: string | null;
  apiKeyId?: string | null;
  apiKeyName?: string | null;
  actorName?: string | null;
  activityId?: string | null;
  items?: Array<{ sku?: string; name?: string; quantity: number; remainingQty?: number; unit?: string }> | null;
  message: string;
  isDemo?: boolean | number;
}) {
  await recordIntegrationLog({
    eventType: input.eventType,
    source: 'WEBHOOK',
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
    systemName: input.systemName,
    technicianName: input.technicianName,
    apiKeyId: input.apiKeyId,
    apiKeyName: input.apiKeyName,
    actorName: input.actorName,
    activityId: input.activityId,
    items: input.items,
    message: input.message,
    isDemo: input.isDemo
  });
}

interface CableProdukDbRow {
  id: number | string;
  nama?: string | null;
  produk_nama?: string | null;
  prefix_id?: string | null;
  mode_stok?: string | null;
  sumber_id?: string | null;
  roll_length_default?: number | string | null;
  is_demo?: boolean | number | null;
  tipe_stok?: string | null;
  jenis_nama?: string | null;
}

async function listActiveCableProduks(): Promise<CableProdukRow[]> {
  const showDemo = await isDemoModeEnabled();
  const rows = await executeQuery<CableProdukDbRow>(
    `SELECT p.id, p.nama, p.nama as produk_nama, p.prefix_id, p.mode_stok, p.sumber_id, p.roll_length_default, p.is_demo,
            p.tipe_stok, j.nama as jenis_nama
     FROM produk p
     JOIN jenis j ON p.jenis_id = j.id
     WHERE p.aktif = 1 AND p.mode_stok = 'roll_meter'${demoModeSqlPredicate('p', showDemo)}${demoModeSqlPredicate('j', showDemo)}
     ORDER BY p.nama ASC`
  );
  return (Array.isArray(rows) ? rows : []).map((r) => ({
    id: Number(r.id),
    nama: String(r.nama || r.produk_nama || ''),
    produk_nama: String(r.produk_nama || r.nama || ''),
    prefix_id: r.prefix_id || null,
    mode_stok: normalizeModeStok(r.mode_stok, r.sumber_id),
    roll_length_default:
      r.roll_length_default !== null && r.roll_length_default !== undefined
        ? Number(r.roll_length_default)
        : null,
    is_demo: r.is_demo ?? 0,
    tipe_stok: r.tipe_stok || 'meter',
    jenis_nama: r.jenis_nama || ''
  }));
}

async function resolveCableProduk(jenisKabel: string): Promise<CableProdukRow | null> {
  const q = String(jenisKabel || '').trim();
  if (!q) return null;
  const qUpper = q.toUpperCase();
  const list = await listActiveCableProduks();

  return (
    list.find((p) => (p.prefix_id || '').trim().toUpperCase() === qUpper) ||
    list.find((p) => `PROD-${p.id}` === qUpper || String(p.id) === q) ||
    list.find((p) => p.nama.trim().toUpperCase() === qUpper) ||
    null
  );
}

async function resolveUserActor(identifier: string): Promise<UserLookupRow | null> {
  const clean = String(identifier || '').trim();
  if (!clean) return null;
  const qLower = clean.toLowerCase();
  const users = await executeQuery<UserLookupRow>('SELECT id, username, name, email, role, status FROM users');
  const activeUsers = (Array.isArray(users) ? users : []).filter(
    (u) => String(u.status || '').toUpperCase() === 'ACTIVE'
  );
  return (
    activeUsers.find((u) => String(u.id).toLowerCase() === qLower) ||
    activeUsers.find((u) => String(u.username || '').toLowerCase().trim() === qLower) ||
    activeUsers.find((u) => String(u.email || '').toLowerCase().trim() === qLower) ||
    activeUsers.find((u) => String(u.name || '').toLowerCase().trim() === qLower) ||
    null
  );
}

async function handleUnifiedIntegrationStockRead(req: express.Request, res: express.Response) {
  const reqMeta = () => getRequestLogMeta(req, res);
  try {
    const auth = await authenticateIntegrationKey(req, res, 'inventory.read');
    if (!auth.valid) {
      res.locals.integrationLogRecorded = true;
      await logIntegrationEvent({
        ...reqMeta(),
        eventType: auth.eventType || 'AUTH_FAILED',
        level: 'WARN',
        httpStatus: auth.statusCode || 401,
        apiKeyId: auth.keyRecord?.id,
        apiKeyName: auth.keyRecord?.name,
        message: auth.error || 'Autentikasi gagal.'
      });
      return res.status(auth.statusCode || 401).json({
        ok: false,
        code: auth.code,
        message: auth.error,
        retryable: auth.statusCode === 429,
        ...(auth.retryAfterSeconds ? { retryAfterSeconds: auth.retryAfterSeconds } : {})
      });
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
    const includeSnRaw = String(req.query.includeSn ?? req.query.include_sn ?? '').trim().toLowerCase();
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

    const hasWarnings = trace.warnings.length > 0;
    const isEmpty = stockResult.items.length === 0;
    const level: IntegrationLogLevel = hasWarnings || isEmpty ? 'WARN' : 'INFO';
    const warningSuffix = hasWarnings ? ` | WARN: ${trace.warnings.join('; ')}` : '';
    const emptySuffix = isEmpty && trace.emptyReason ? ` | Kosong: ${trace.emptyReason}` : '';

    res.locals.integrationLogRecorded = true;
    await logIntegrationEvent({
      ...reqMeta(),
      eventType: 'STOCK_READ',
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
      systemName: auth.keyRecord?.system_name,
      apiKeyId: auth.keyRecord?.id,
      apiKeyName: auth.keyRecord?.name,
      isDemo: Number(auth.keyRecord?.is_demo || 0) === 1,
      message: `Pembacaan katalog integrasi (${stockResult.items.length} dari ${stockResult.total} produk${includeSn ? ', dengan SN' : ''}).${warningSuffix}${emptySuffix}`
    });

    return res.json({ ok: true, success: true, ...stockResult });
  } catch (err: unknown) {
    const dbErr = isDatabaseError(err);
    const errMsg = getErrorMessage(err);
    const errStack = err instanceof Error ? err.stack || err.message : String(err);
    res.locals.integrationLogRecorded = true;
    await logIntegrationEvent({
      ...reqMeta(),
      eventType: dbErr ? 'DB_ERROR' : 'SERVER_ERROR',
      level: 'ERROR',
      httpStatus: 500,
      dataSource: getActiveDataSourceName(),
      errorStack: errStack,
      message: `Pembacaan stok integrasi gagal (500): ${errMsg}`
    });
    return res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', message: errMsg });
  }
}

/**
 * GET /api/integrasi/ticket/stock (dan alias /barang, /produk)
 * Endpoint terpadu untuk membaca seluruh stok standar (serial/per_id & quantity/jumlah) maupun roll_meter.
 */
router.get('/stock', handleUnifiedIntegrationStockRead);
router.get('/barang', handleUnifiedIntegrationStockRead);
router.get('/produk', handleUnifiedIntegrationStockRead);

/**
 * GET /api/integrasi/ticket/jenis-kabel
 * Daftar produk kabel aktif (default roll_meter), serta mendukung ?include_all=true atau ?mode_stok=...
 */
const JENIS_KABEL_KNOWN_QUERY_KEYS = new Set<string>([
  ...Array.from(EXTERNAL_STOCK_KNOWN_QUERY_KEYS),
  'include_all',
  'includeAll',
  'all'
]);

router.get('/jenis-kabel', async (req, res) => {
  const reqMeta = () => getRequestLogMeta(req, res);
  try {
    const auth = await authenticateIntegrationKey(req, res, 'inventory.read');
    if (!auth.valid) {
      res.locals.integrationLogRecorded = true;
      await logIntegrationEvent({
        ...reqMeta(),
        eventType: auth.eventType || 'AUTH_FAILED',
        level: 'WARN',
        httpStatus: auth.statusCode || 401,
        apiKeyId: auth.keyRecord?.id,
        apiKeyName: auth.keyRecord?.name,
        message: auth.error || 'Autentikasi gagal.'
      });
      return res.status(auth.statusCode || 401).json({
        ok: false,
        code: auth.code,
        message: auth.error,
        retryable: auth.statusCode === 429,
        ...(auth.retryAfterSeconds ? { retryAfterSeconds: auth.retryAfterSeconds } : {})
      });
    }

    const unknownParams = detectUnknownQueryParams(
      req.query as Record<string, unknown>,
      JENIS_KABEL_KNOWN_QUERY_KEYS
    );

    const includeAllRaw = String(req.query.include_all ?? req.query.includeAll ?? req.query.all ?? '').trim().toLowerCase();
    const includeAll = includeAllRaw === 'true' || includeAllRaw === '1';
    const explicitModeParam =
      (req.query.mode_stok ?? req.query.modeStok ?? req.query.tracking) as string | string[] | undefined;

    if (includeAll || explicitModeParam) {
      const trackingParam = includeAll && !explicitModeParam ? 'all' : explicitModeParam;
      const includeSnRaw = String(req.query.includeSn ?? req.query.include_sn ?? '').trim().toLowerCase();
      const { result: stockResult, trace } = await queryExternalIntegrationStockWithTrace({
        search: String(req.query.search ?? req.query.q ?? '').trim(),
        sku: req.query.sku ? String(req.query.sku).trim() : '',
        trackingRaw: trackingParam,
        unknownParams,
        includeSn: includeSnRaw === 'true' || includeSnRaw === '1',
        limit: parseExternalStockLimit(req.query.limit, 200),
        offset: req.query.offset ? Math.max(0, parseInt(String(req.query.offset), 10) || 0) : 0
      });
      const mapped = stockResult.items.map((item) => ({
        ...item,
        roll_length_default: item.cableSummary?.rollLengthDefault ?? null,
        total_meter: item.cableSummary?.totalMeter ?? 0,
        roll_utuh: item.cableSummary?.rollUtuh ?? 0,
        roll_terbuka: item.cableSummary?.rollTerbuka ?? 0,
        roll_habis: item.cableSummary?.rollHabis ?? 0,
        open_rolls: item.cableSummary?.openRolls ?? []
      }));

      const hasWarnings = trace.warnings.length > 0;
      const isEmpty = mapped.length === 0;
      const warningSuffix = hasWarnings ? ` | WARN: ${trace.warnings.join('; ')}` : '';
      const emptySuffix = isEmpty && trace.emptyReason ? ` | Kosong: ${trace.emptyReason}` : '';

      res.locals.integrationLogRecorded = true;
      await logIntegrationEvent({
        ...reqMeta(),
        eventType: 'STOCK_READ',
        level: hasWarnings || isEmpty ? 'WARN' : 'INFO',
        httpStatus: 200,
        dataSource: trace.dataSource,
        emptyReason: trace.emptyReason,
        debugInfo: {
          branch: 'unified_include_all_or_mode',
          resultCount: mapped.length,
          totalCount: stockResult.total,
          effectiveFilters: trace.effectiveFilters,
          unknownParams,
          warnings: trace.warnings,
          responseFields: mapped.length > 0 ? Object.keys(mapped[0]) : trace.responseFields,
          ...(trace.stageCounts ? { stageCounts: trace.stageCounts } : {}),
          ...(trace.sqlDebug ? { sqlDebug: trace.sqlDebug } : {})
        },
        systemName: auth.keyRecord?.system_name,
        apiKeyId: auth.keyRecord?.id,
        apiKeyName: auth.keyRecord?.name,
        isDemo: Number(auth.keyRecord?.is_demo || 0) === 1,
        message: `Pembacaan daftar produk via /jenis-kabel (${mapped.length} produk).${warningSuffix}${emptySuffix}`
      });

      return res.json({
        ok: true,
        success: true,
        total: stockResult.total,
        limit: stockResult.limit,
        offset: stockResult.offset,
        hasMore: stockResult.hasMore,
        items: mapped
      });
    }

    // Perilaku lama dipertahankan (Temuan #5): tanpa include_all=true, search/sku diabaikan namun dicatat sebagai WARN
    const warnings: string[] = [];
    if (unknownParams.length > 0) {
      warnings.push(`Parameter query tidak dikenali: ${unknownParams.join(', ')}`);
    }
    const ignoredFilterKeys = ['search', 'q', 'sku'].filter((k) => {
      const v = req.query[k];
      return v !== undefined && String(v).trim() !== '';
    });
    if (ignoredFilterKeys.length > 0) {
      warnings.push(
        `Parameter ${ignoredFilterKeys.join(', ')} diabaikan pada /jenis-kabel tanpa include_all=true (perilaku lama dipertahankan).`
      );
    }

    const produks = await listActiveCableProduks();
    const items = [];
    for (const p of produks) {
      const summary = await CableStockService.getCableSummaryByProduk(p.id);
      items.push({
        produk_id: p.id,
        kode: p.prefix_id || `PROD-${p.id}`,
        nama: p.nama,
        produk_nama: p.nama,
        jenis_nama: p.jenis_nama || '',
        mode_stok: 'roll_meter',
        tracking: 'roll_meter',
        roll_length_default: p.roll_length_default ?? null,
        total_meter: summary.total_meter,
        roll_utuh: summary.roll_utuh,
        roll_terbuka: summary.roll_terbuka,
        roll_habis: summary.roll_habis,
        open_rolls: summary.open_rolls
      });
    }

    const emptyReason = items.length === 0 ? 'Tidak ada produk kabel aktif (mode_stok=roll_meter).' : null;
    const hasWarnings = warnings.length > 0;
    const warningSuffix = hasWarnings ? ` | WARN: ${warnings.join('; ')}` : '';
    const emptySuffix = emptyReason ? ` | Kosong: ${emptyReason}` : '';

    res.locals.integrationLogRecorded = true;
    await logIntegrationEvent({
      ...reqMeta(),
      eventType: 'STOCK_READ',
      level: hasWarnings || items.length === 0 ? 'WARN' : 'INFO',
      httpStatus: 200,
      dataSource: getActiveDataSourceName(),
      emptyReason,
      debugInfo: {
        branch: 'active_cable_produks_only',
        resultCount: items.length,
        ignoredFilterKeys,
        unknownParams,
        warnings,
        responseFields: items.length > 0 ? Object.keys(items[0]) : ['items']
      },
      systemName: auth.keyRecord?.system_name,
      apiKeyId: auth.keyRecord?.id,
      apiKeyName: auth.keyRecord?.name,
      isDemo: Number(auth.keyRecord?.is_demo || 0) === 1,
      message: `Pembacaan daftar produk kabel aktif (${items.length} produk).${warningSuffix}${emptySuffix}`
    });

    return res.json({ ok: true, success: true, items });
  } catch (err: unknown) {
    const dbErr = isDatabaseError(err);
    const errMsg = getErrorMessage(err);
    const errStack = err instanceof Error ? err.stack || err.message : String(err);
    res.locals.integrationLogRecorded = true;
    await logIntegrationEvent({
      ...reqMeta(),
      eventType: dbErr ? 'DB_ERROR' : 'SERVER_ERROR',
      level: 'ERROR',
      httpStatus: 500,
      dataSource: getActiveDataSourceName(),
      errorStack: errStack,
      message: `GET /api/integrasi/ticket/jenis-kabel gagal (500): ${errMsg}`
    });
    return res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', message: errMsg });
  }
});

/**
 * POST /api/integrasi/ticket/pemakaian-kabel
 * Body: { ticket_id, jenis_kabel, meter, user, catatan? }
 */
router.post('/pemakaian-kabel', async (req, res) => {
  const auth = await authenticateIntegrationKey(req, res, 'tickets.consume');
  if (!auth.valid) {
    await logIntegrationEvent({
      eventType: auth.eventType || 'AUTH_FAILED',
      httpStatus: auth.statusCode || 401,
      apiKeyId: auth.keyRecord?.id,
      apiKeyName: auth.keyRecord?.name,
      message: auth.error || 'Autentikasi gagal.'
    });
    return res.status(auth.statusCode || 401).json({
      ok: false,
      code: auth.code,
      message: auth.error,
      retryable: auth.statusCode === 429,
      ...(auth.retryAfterSeconds ? { retryAfterSeconds: auth.retryAfterSeconds } : {})
    });
  }

  const rawTicketId = req.body?.ticket_id;
  const rawJenisKabel = req.body?.jenis_kabel;
  const rawMeter = req.body?.meter;
  const rawUser = req.body?.user;
  const rawCatatan = req.body?.catatan;

  const ticketId = typeof rawTicketId === 'string' || typeof rawTicketId === 'number' ? String(rawTicketId).trim() : '';
  const jenisKabel = typeof rawJenisKabel === 'string' || typeof rawJenisKabel === 'number' ? String(rawJenisKabel).trim() : '';
  const userIdent = typeof rawUser === 'string' ? rawUser.trim() : '';
  const meterNum = Number(rawMeter);

  if (!ticketId || !jenisKabel || !userIdent || !Number.isFinite(meterNum) || meterNum <= 0) {
    const msg = 'Payload wajib memuat ticket_id, jenis_kabel, meter (> 0), dan user yang valid.';
    await logIntegrationEvent({
      eventType: 'CONSUME_FAILED',
      httpStatus: 400,
      ticketId: ticketId || null,
      systemName: auth.keyRecord?.system_name,
      technicianName: userIdent || null,
      apiKeyId: auth.keyRecord?.id,
      apiKeyName: auth.keyRecord?.name,
      message: msg
    });
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', message: msg });
  }

  try {
    const produk = await resolveCableProduk(jenisKabel);
    if (!produk) {
      const msg = `Produk kabel "${jenisKabel}" tidak ditemukan atau belum dikonfigurasi dalam mode Roll (meter).`;
      await logIntegrationEvent({
        eventType: 'CONSUME_FAILED',
        httpStatus: 404,
        ticketId,
        systemName: auth.keyRecord?.system_name,
        technicianName: userIdent,
        apiKeyId: auth.keyRecord?.id,
        apiKeyName: auth.keyRecord?.name,
        message: msg
      });
      return res.status(404).json({ ok: false, code: 'SKU_NOT_FOUND', message: msg });
    }

    const maxAllowedMeters = Math.max(Number(produk.roll_length_default || 1000) * 10, 20000);
    if (meterNum > maxAllowedMeters) {
      const msg = `Panjang meter (${meterNum} m) melebihi batas wajar maksimum (${maxAllowedMeters} m) per tiket.`;
      await logIntegrationEvent({
        eventType: 'CONSUME_FAILED',
        httpStatus: 400,
        ticketId,
        systemName: auth.keyRecord?.system_name,
        technicianName: userIdent,
        apiKeyId: auth.keyRecord?.id,
        apiKeyName: auth.keyRecord?.name,
        message: msg
      });
      return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', message: msg });
    }

    const actorUser = await resolveUserActor(userIdent);
    if (!actorUser) {
      const msg = `Pengguna/teknisi "${userIdent}" tidak ditemukan atau tidak aktif di sistem.`;
      await logIntegrationEvent({
        eventType: 'CONSUME_FAILED',
        httpStatus: 400,
        ticketId,
        systemName: auth.keyRecord?.system_name,
        technicianName: userIdent,
        apiKeyId: auth.keyRecord?.id,
        apiKeyName: auth.keyRecord?.name,
        message: msg
      });
      return res.status(400).json({ ok: false, code: 'USER_NOT_FOUND', message: msg });
    }

    const result = await withProdukLock(produk.id, async () => {
      const existing = await CableStockService.findActiveTicketTransaction(ticketId, produk.id);

      if (existing) {
        const existingCm = toCm(Number(existing.requested_meters || 0));
        const newCm = toCm(meterNum);

        if (existingCm === newCm) {
          const summary = await CableStockService.getCableSummaryByProduk(produk.id);
          return {
            httpStatus: 200,
            payload: {
              ok: true,
              idempotent: true,
              duplicate: true,
              updated: false,
              message: `Pemakaian kabel tiket "${ticketId}" (${existing.requested_meters} m) sudah tercatat sebelumnya.`,
              ticket_id: ticketId,
              jenis_kabel: produk.prefix_id || `PROD-${produk.id}`,
              produk_id: produk.id,
              transaction_id: existing.id,
              id_aktivitas: existing.id_aktivitas,
              meters_recorded: Number(existing.requested_meters),
              summary_after: summary
            }
          };
        }

        const updatedRes = await runTransaction(async (conn) => {
          await CableStockService.revertCableUsage(existing.id, actorUser.id, {
            conn,
            _skipLock: true,
            reason: `Pembaruan meter tiket #${ticketId}: membatalkan potongan lama (${existing.requested_meters} m)`
          });
          const consumed = await CableStockService.consumeCable(
            {
              produkId: produk.id,
              meters: meterNum,
              userId: actorUser.id,
              actorId: actorUser.id,
              actorName: actorUser.name,
              recordedById: actorUser.id,
              recordedByName: `${auth.keyRecord?.name || 'Ticket Webhook'} -> ${actorUser.name}`,
              recordedByRole: actorUser.role,
              source: 'TICKET',
              externalRef: ticketId,
              recipientDestination: actorUser.name,
              catatan:
                typeof rawCatatan === 'string' && rawCatatan.trim()
                  ? rawCatatan.trim()
                  : `Pembaruan pemakaian kabel tiket #${ticketId} (${meterNum} m) oleh ${actorUser.name}`,
              skipWaAlert: true
            },
            { conn, _skipLock: true }
          );
          return consumed;
        });

        WhatsappAlertService.evaluateAndNotifyCable(produk.id, {
          stokMinus: updatedRes.stok_minus,
          deficitMeters: updatedRes.deficit_meters,
          triggerSource: `Pembaruan Tiket ${ticketId}`
        }).catch(() => {});

        return {
          httpStatus: 200,
          payload: {
            ok: true,
            idempotent: false,
            duplicate: false,
            updated: true,
            message: `Pemakaian kabel tiket "${ticketId}" diperbarui dari ${existing.requested_meters} m menjadi ${updatedRes.requested_meters} m.`,
            ticket_id: ticketId,
            jenis_kabel: produk.prefix_id || `PROD-${produk.id}`,
            produk_id: produk.id,
            previous_transaction_id: existing.id,
            transaction_id: updatedRes.transaction_id,
            id_aktivitas: updatedRes.id_aktivitas,
            meters_recorded: updatedRes.requested_meters,
            meters_deducted: updatedRes.meters_deducted,
            stok_minus: updatedRes.stok_minus,
            deficit_meters: updatedRes.deficit_meters,
            deductions: updatedRes.deductions,
            summary_after: updatedRes.summary_after
          }
        };
      }

      const createdRes = await CableStockService.consumeCable(
        {
          produkId: produk.id,
          meters: meterNum,
          userId: actorUser.id,
          actorId: actorUser.id,
          actorName: actorUser.name,
          recordedById: actorUser.id,
          recordedByName: `${auth.keyRecord?.name || 'Ticket Webhook'} -> ${actorUser.name}`,
          recordedByRole: actorUser.role,
          source: 'TICKET',
          externalRef: ticketId,
          recipientDestination: actorUser.name,
          catatan:
            typeof rawCatatan === 'string' && rawCatatan.trim()
              ? rawCatatan.trim()
              : `Pemakaian kabel tiket #${ticketId} (${meterNum} m) oleh ${actorUser.name}`,
          skipWaAlert: true
        },
        { _skipLock: true }
      );

      WhatsappAlertService.evaluateAndNotifyCable(produk.id, {
        stokMinus: createdRes.stok_minus,
        deficitMeters: createdRes.deficit_meters,
        triggerSource: `Integrasi Tiket ${ticketId}`
      }).catch(() => {});

      return {
        httpStatus: 201,
        payload: {
          ok: true,
          idempotent: false,
          duplicate: false,
          updated: false,
          message: `Pemakaian kabel tiket "${ticketId}" (${createdRes.requested_meters} m) berhasil dicatat.`,
          ticket_id: ticketId,
          jenis_kabel: produk.prefix_id || `PROD-${produk.id}`,
          produk_id: produk.id,
          transaction_id: createdRes.transaction_id,
          id_aktivitas: createdRes.id_aktivitas,
          meters_recorded: createdRes.requested_meters,
          meters_deducted: createdRes.meters_deducted,
          stok_minus: createdRes.stok_minus,
          deficit_meters: createdRes.deficit_meters,
          deductions: createdRes.deductions,
          summary_after: createdRes.summary_after
        }
      };
    });

    await logIntegrationEvent({
      eventType: result!.payload.idempotent ? 'CONSUME_IDEMPOTENT' : 'CONSUME_SUCCESS',
      httpStatus: result!.httpStatus,
      ticketId,
      systemName: auth.keyRecord?.system_name,
      technicianName: actorUser.name,
      apiKeyId: auth.keyRecord?.id,
      apiKeyName: auth.keyRecord?.name,
      actorName: actorUser.name,
      activityId: result!.payload.id_aktivitas,
      items: [
        {
          sku: produk.prefix_id || `PROD-${produk.id}`,
          name: produk.nama,
          quantity: result!.payload.meters_recorded,
          remainingQty: result!.payload.summary_after.total_meter,
          unit: 'meter'
        }
      ],
      isDemo: Number(auth.keyRecord?.is_demo || 0) === 1 || Number(produk.is_demo || 0) === 1,
      message: result!.payload.message
    });

    return res.status(result!.httpStatus).json(result!.payload);
  } catch (err) {
    const msg = getErrorMessage(err, 'Gagal mencatat pemakaian kabel.');
    await logIntegrationEvent({
      eventType: 'CONSUME_FAILED',
      httpStatus: 500,
      ticketId,
      systemName: auth.keyRecord?.system_name,
      technicianName: userIdent,
      apiKeyId: auth.keyRecord?.id,
      apiKeyName: auth.keyRecord?.name,
      isDemo: Number(auth.keyRecord?.is_demo || 0) === 1,
      message: msg
    });
    return res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', message: msg });
  }
});

/**
 * DELETE /api/integrasi/ticket/pemakaian-kabel/:ticket_id
 * Membatalkan pemakaian kabel untuk tiket terkait dan mengembalikan meter ke roll asal (tanpa menghapus baris transaksi)
 */
router.delete('/pemakaian-kabel/:ticket_id', async (req, res) => {
  const auth = await authenticateIntegrationKey(req, res, 'tickets.refund', 'tickets.consume');
  if (!auth.valid) {
    await logIntegrationEvent({
      eventType: auth.eventType || 'AUTH_FAILED',
      httpStatus: auth.statusCode || 401,
      apiKeyId: auth.keyRecord?.id,
      apiKeyName: auth.keyRecord?.name,
      message: auth.error || 'Autentikasi gagal.'
    });
    return res.status(auth.statusCode || 401).json({
      ok: false,
      code: auth.code,
      message: auth.error,
      retryable: auth.statusCode === 429,
      ...(auth.retryAfterSeconds ? { retryAfterSeconds: auth.retryAfterSeconds } : {})
    });
  }

  const ticketId = String(req.params.ticket_id || '').trim();
  const jenisKabelFilter = req.query.jenis_kabel ? String(req.query.jenis_kabel).trim() : req.body?.jenis_kabel ? String(req.body.jenis_kabel).trim() : '';
  const userIdent = req.body?.user ? String(req.body.user).trim() : req.query.user ? String(req.query.user).trim() : '';

  if (!ticketId) {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', message: 'ticket_id wajib diisi.' });
  }

  try {
    let filterProdukId: number | undefined;
    if (jenisKabelFilter) {
      const produk = await resolveCableProduk(jenisKabelFilter);
      if (!produk) {
        return res.status(404).json({ ok: false, code: 'SKU_NOT_FOUND', message: `Produk kabel "${jenisKabelFilter}" tidak ditemukan.` });
      }
      filterProdukId = produk.id;
    }

    const showDemo = await isDemoModeEnabled();
    const activeRows = await executeQuery<{ id: string; cable_produk_id: number; requested_meters: number; actor_id?: string; pelaku_id?: string }>(
      `SELECT id, cable_produk_id, requested_meters, actor_id, pelaku_id
       FROM transaksi
       WHERE source = 'TICKET' AND external_ref = ? AND tx_status = 'AKTIF'${demoModeSqlPredicate(undefined, showDemo)}`,
      [ticketId]
    );

    const matching = activeRows.filter((tx) => (filterProdukId ? Number(tx.cable_produk_id) === filterProdukId : true));
    if (matching.length === 0) {
      return res.status(404).json({
        ok: false,
        code: 'NOT_FOUND',
        message: `Tidak ada pemakaian kabel aktif untuk tiket "${ticketId}".`
      });
    }

    let actorUserId = matching[0].actor_id || matching[0].pelaku_id || 'system';
    if (userIdent) {
      const resolved = await resolveUserActor(userIdent);
      if (resolved) actorUserId = resolved.id;
    }

    const revertedList = [];
    for (const tx of matching) {
      const rev = await CableStockService.revertCableUsage(tx.id, actorUserId, {
        reason: `Pembatalan pemakaian kabel tiket #${ticketId}`
      });
      revertedList.push(rev);
    }

    await logIntegrationEvent({
      eventType: 'REFUND_SUCCESS',
      httpStatus: 200,
      ticketId,
      systemName: auth.keyRecord?.system_name,
      apiKeyId: auth.keyRecord?.id,
      apiKeyName: auth.keyRecord?.name,
      isDemo: Number(auth.keyRecord?.is_demo || 0) === 1,
      message: `Pembatalan pemakaian kabel tiket "${ticketId}" (${revertedList.length} transaksi dikembalikan ke roll asal).`
    });

    return res.json({
      ok: true,
      ticket_id: ticketId,
      reverted_count: revertedList.length,
      reverted_transactions: revertedList
    });
  } catch (err) {
    return res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', message: getErrorMessage(err) });
  }
});

export default router;
