/**
 * Unified Integration & Request Logging Service
 * FieldOps IT v1.4.2 — Memperluas tabel ticket_integration_logs yang sudah ada (single log system).
 * - Sanitasi otomatis token, API key, cookie, password (tidak pernah mencatat body login)
 * - Level log: INFO | WARN | ERROR
 * - Mode penelusuran detail: LOG_DEBUG=true
 * - Retensi otomatis 14 hari + batas jumlah baris
 * - Penulisan bersifat non-blocking: gagal menulis log tidak pernah menggagalkan request
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'crypto';
import type { Request } from 'express';
import { executeQuery, getDbRuntimeStatus } from '../db/database';
import { isDemoModeEnabled } from '../utils/demoMode';
import { toMysqlUtcDatetime } from '../utils/timezone';

export interface RequestLogContext {
  requestId: string;
  method: string;
  path: string;
  query: Record<string, unknown> | null;
  clientInfo: string;
  startMs: number;
  markRecorded: () => void;
}

const requestLogStorage = new AsyncLocalStorage<RequestLogContext>();

export function runWithRequestLogContext<T>(ctx: RequestLogContext, fn: () => T): T {
  return requestLogStorage.run(ctx, fn);
}

export type IntegrationLogLevel = 'INFO' | 'WARN' | 'ERROR';
export type IntegrationLogSource = 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI' | 'API' | 'SYSTEM';

export type IntegrationLogEventType =
  | 'CONSUME_SUCCESS'
  | 'CONSUME_FAILED'
  | 'CONSUME_IDEMPOTENT'
  | 'REFUND_SUCCESS'
  | 'REFUND_FAILED'
  | 'REFUND_IDEMPOTENT'
  | 'STOCK_READ'
  | 'API_REQUEST'
  | 'API_KEY_CREATED'
  | 'API_KEY_TOGGLED'
  | 'API_KEY_UPDATED'
  | 'API_KEY_DELETED'
  | 'AUTH_FAILED'
  | 'RATE_LIMITED'
  | 'NOT_FOUND'
  | 'INVALID_JSON'
  | 'VALIDATION_FAILED'
  | 'SERVER_ERROR'
  | 'DB_ERROR'
  | 'DB_FALLBACK';

export interface IntegrationLogItemEntry {
  sku?: string;
  name?: string;
  quantity: number;
  remainingQty?: number;
  unit?: string;
  boxKode?: string | null;
}

export interface RecordIntegrationLogInput {
  eventType: IntegrationLogEventType | string;
  source: IntegrationLogSource;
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
  items?: IntegrationLogItemEntry[] | null;
  message: string;
  isDemo?: boolean | number;
}

export const LOG_RETENTION_DAYS = 14;
export const LOG_MAX_ROWS = 10_000;
const PRUNE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const SENSITIVE_KEY_REGEX =
  /(password|passwd|pass|pwd|secret|token|api[-_]?key|apikey|authorization|auth_header|cookie|set-cookie|credential|hash|salt|refresh|session)/i;
const SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9._:-]{6,64}$/;
const MAX_JSON_CHARS = 16_000;
const MAX_STACK_CHARS = 12_000;
const AUTH_BODY_SKIP_PATHS = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/reset-password',
  '/api/auth/change-password',
  '/api/auth/confirm',
  '/api/auth/refresh'
];

let lastPruneTimestampMs = 0;

export function isLogDebugEnabled(): boolean {
  return String(process.env.LOG_DEBUG || '').trim().toLowerCase() === 'true';
}

export function isSensitiveAuthPath(reqPath: string): boolean {
  const clean = String(reqPath || '').toLowerCase();
  return AUTH_BODY_SKIP_PATHS.some((p) => clean === p || clean.startsWith(`${p}/`));
}

export function redactSensitiveString(input: string): string {
  return String(input || '')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/Basic\s+[A-Za-z0-9._~+/=-]+/gi, 'Basic [REDACTED]')
    .replace(/\b(fop_[A-Za-z0-9_-]{8,})\b/g, '[REDACTED]')
    .replace(/\b(fieldops_(?:access|refresh|device)=)[^;\s&]+/gi, '$1[REDACTED]')
    .replace(/((?:password|passwd|pwd|secret|token|api[-_]?key|apikey|cookie)\s*[:=]\s*["']?)[^\s"',;&}]+/gi, '$1[REDACTED]');
}

export function sanitizeLogValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactSensitiveString(value).slice(0, 1000);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((entry) => sanitizeLogValue(entry, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    const entries = Object.entries(value as Record<string, unknown>).slice(0, 60);
    for (const [key, val] of entries) {
      if (SENSITIVE_KEY_REGEX.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeLogValue(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

function safeJsonStringify(value: unknown, maxChars = MAX_JSON_CHARS): string | null {
  if (value === null || value === undefined) return null;
  try {
    const sanitized = sanitizeLogValue(value);
    const json = JSON.stringify(sanitized);
    if (!json || json === '{}') return null;
    return json.length > maxChars ? `${json.slice(0, maxChars - 16)}..."[TRUNCATED]"}` : json;
  } catch {
    return null;
  }
}

export function generateRequestId(incomingHeader?: string | string[]): string {
  const raw = Array.isArray(incomingHeader) ? incomingHeader[0] : incomingHeader;
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (SAFE_REQUEST_ID_REGEX.test(trimmed)) {
    return trimmed;
  }
  return `req-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

export function extractClientInfo(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const firstIp = typeof forwarded === 'string'
    ? forwarded.split(',')[0]?.trim()
    : Array.isArray(forwarded)
      ? forwarded[0]?.split(',')[0]?.trim()
      : '';
  const ip = firstIp || req.ip || req.socket?.remoteAddress || 'unknown';
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : '';
  const shortUa = ua ? redactSensitiveString(ua).slice(0, 120) : 'no-ua';
  return `${ip} | ${shortUa}`.slice(0, 255);
}

export function deriveIntegrationLogLevel(httpStatus: number, explicit?: IntegrationLogLevel): IntegrationLogLevel {
  if (explicit) return explicit;
  if (httpStatus >= 500) return 'ERROR';
  if (httpStatus >= 400) return 'WARN';
  return 'INFO';
}

export function getActiveDataSourceName(): string {
  try {
    return getDbRuntimeStatus().activeDriver;
  } catch {
    return 'unknown';
  }
}

export function isDatabaseError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string; name?: string };
  const code = String(e.code || '').toUpperCase();
  const msg = String(e.message || '').toLowerCase();
  if (
    /^(ECONNREFUSED|ECONNRESET|ETIMEDOUT|PROTOCOL_CONNECTION_LOST|ER_|0800|57P0|53300|42P01)/.test(code)
  ) {
    return true;
  }
  return /mariadb|postgres|mysql|database|connection refused|connect econn|pool is closed|terminating connection/.test(
    msg
  );
}

export async function pruneOldIntegrationLogs(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastPruneTimestampMs < PRUNE_INTERVAL_MS) {
    return;
  }
  lastPruneTimestampMs = now;

  try {
    const cutoffUtc = toMysqlUtcDatetime(new Date(now - LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000));
    await executeQuery('DELETE FROM ticket_integration_logs WHERE created_at < ?', [cutoffUtc]);

    const status = getDbRuntimeStatus();
    if (status.isSqlDbActive) {
      const countRows = await executeQuery<{ total: number | string }>(
        'SELECT COUNT(*) AS total FROM ticket_integration_logs'
      );
      const total = Number(countRows?.[0]?.total || 0);
      if (total > LOG_MAX_ROWS) {
        const boundaryRows = await executeQuery<{ created_at: string }>(
          'SELECT created_at FROM ticket_integration_logs ORDER BY created_at DESC LIMIT 1 OFFSET ?',
          [LOG_MAX_ROWS]
        );
        const boundaryTs = boundaryRows?.[0]?.created_at;
        if (boundaryTs) {
          await executeQuery('DELETE FROM ticket_integration_logs WHERE created_at <= ?', [
            toMysqlUtcDatetime(boundaryTs)
          ]);
        }
      }
    }
  } catch {
    // Non-blocking retention cleanup
  }
}

export async function recordIntegrationLog(input: RecordIntegrationLogInput): Promise<void> {
  try {
    const reqCtx = requestLogStorage.getStore();
    if (reqCtx) {
      reqCtx.markRecorded();
    }

    const id = `tlog-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const httpStatus = Number.isFinite(Number(input.httpStatus)) ? Math.floor(Number(input.httpStatus)) : 200;
    const level = deriveIntegrationLogLevel(httpStatus, input.level);
    const dataSource = input.dataSource || getActiveDataSourceName();
    const resolvedDemo =
      input.isDemo !== undefined ? (input.isDemo ? 1 : 0) : (await isDemoModeEnabled()) ? 1 : 0;

    const resolvedRequestId = input.requestId ?? reqCtx?.requestId ?? null;
    const resolvedMethod = input.method ?? reqCtx?.method ?? null;
    const resolvedPath = input.path ?? reqCtx?.path ?? null;
    const resolvedQuery = input.query !== undefined ? input.query : (reqCtx?.query ?? null);
    const resolvedClientInfo = input.clientInfo ?? reqCtx?.clientInfo ?? null;
    const resolvedDurationMs =
      input.durationMs !== null && input.durationMs !== undefined && Number.isFinite(Number(input.durationMs))
        ? Math.max(0, Math.round(Number(input.durationMs)))
        : reqCtx
          ? Math.max(0, Date.now() - reqCtx.startMs)
          : null;

    const cleanMessage = redactSensitiveString(String(input.message || '')).slice(0, 1000);
    const queryJson =
      resolvedPath && isSensitiveAuthPath(resolvedPath)
        ? null
        : safeJsonStringify(resolvedQuery ?? null);
    const debugJson = safeJsonStringify(input.debugInfo ?? null);
    const errorStack = input.errorStack
      ? redactSensitiveString(String(input.errorStack)).slice(0, MAX_STACK_CHARS)
      : null;
    const itemsJson = input.items ? safeJsonStringify(input.items, MAX_JSON_CHARS) : null;
    const actorName =
      input.source === 'WEBHOOK' && input.apiKeyName ? input.apiKeyName : input.actorName;

    await executeQuery(
      `INSERT INTO ticket_integration_logs
        (id, event_type, source, http_status, ticket_id, ticket_title, system_name, technician_name, api_key_id, api_key_name, actor_name, activity_id, items_json, message, is_demo, request_id, level, method, path, query_json, client_info, duration_ms, data_source, empty_reason, debug_json, error_stack)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        String(input.eventType || 'API_REQUEST').slice(0, 40),
        String(input.source || 'WEBHOOK').slice(0, 24),
        httpStatus,
        input.ticketId ? String(input.ticketId).slice(0, 128) : null,
        input.ticketTitle ? String(input.ticketTitle).slice(0, 255) : null,
        input.systemName ? String(input.systemName).slice(0, 128) : null,
        input.technicianName ? String(input.technicianName).slice(0, 128) : null,
        input.apiKeyId ? String(input.apiKeyId).slice(0, 64) : null,
        input.apiKeyName ? String(input.apiKeyName).slice(0, 128) : null,
        actorName ? String(actorName).slice(0, 128) : null,
        input.activityId ? String(input.activityId).slice(0, 64) : null,
        itemsJson,
        cleanMessage,
        resolvedDemo,
        resolvedRequestId ? String(resolvedRequestId).slice(0, 64) : null,
        level,
        resolvedMethod ? String(resolvedMethod).toUpperCase().slice(0, 12) : null,
        resolvedPath ? String(resolvedPath).slice(0, 255) : null,
        queryJson,
        resolvedClientInfo ? String(resolvedClientInfo).slice(0, 255) : null,
        resolvedDurationMs,
        dataSource ? String(dataSource).slice(0, 24) : null,
        input.emptyReason ? redactSensitiveString(String(input.emptyReason)).slice(0, 255) : null,
        debugJson,
        errorStack
      ]
    );

    if (Date.now() - lastPruneTimestampMs >= PRUNE_INTERVAL_MS) {
      void pruneOldIntegrationLogs(false);
    }
  } catch (err: unknown) {
    // Gagal menulis log tidak boleh pernah menggagalkan request
    const errMsg = err instanceof Error ? redactSensitiveString(err.message) : String(err);
    console.error(`[IntegrationLogWriteError] ${errMsg}`);
  }
}

export async function logDatabaseFallbackIfActive(): Promise<void> {
  const status = getDbRuntimeStatus();
  if (!status.isConfiguredFallback) {
    return;
  }
  const cause = status.fallbackReason || 'Koneksi database SQL gagal tanpa pesan detail.';
  const message = `Server memakai fallback memori lokal meskipun database (${status.client} ${status.host}:${status.port}/${status.database}) dikonfigurasi. Penyebab: ${cause}`;
  const formatted = redactSensitiveString(message);
  if (process.env.NODE_ENV === 'production') {
    console.error(`[FieldOps Database ERROR] ${formatted}`);
  } else {
    console.warn(`[FieldOps Database WARN] ${formatted}`);
  }

  await recordIntegrationLog({
    eventType: 'DB_FALLBACK',
    source: 'SYSTEM',
    level: 'ERROR',
    httpStatus: 503,
    dataSource: status.activeDriver,
    method: 'BOOT',
    path: 'db://init',
    message,
    debugInfo: {
      configuredClient: status.client,
      host: status.host,
      port: status.port,
      database: status.database,
      fallbackOccurredAt: status.fallbackOccurredAt
    },
    errorStack: cause,
    isDemo: 0
  });
}

export function getRequestLogMeta(req: Request, res: { locals: Record<string, unknown> }) {
  return {
    requestId: typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined,
    method: req.method.toUpperCase(),
    path: req.originalUrl ? req.originalUrl.split('?')[0] : req.path,
    query: (req.query && typeof req.query === 'object' ? (req.query as Record<string, unknown>) : null),
    clientInfo: typeof res.locals.clientInfo === 'string' ? res.locals.clientInfo : extractClientInfo(req),
    durationMs:
      typeof res.locals.requestStartMs === 'number'
        ? Math.max(0, Date.now() - res.locals.requestStartMs)
        : undefined
  };
}
