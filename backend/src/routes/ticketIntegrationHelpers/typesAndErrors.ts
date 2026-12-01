import express from 'express';
import crypto from 'crypto';
import { executeQuery } from '../../db/database';
import { getErrorMessage } from '../../utils/errorUtils';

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

export function toTicketError(err: unknown, fallbackMessage: string): TicketApiError {
  if (err instanceof TicketApiError) return err;
  return new TicketApiError(500, 'INTERNAL_ERROR', getErrorMessage(err, fallbackMessage), {
    retryable: true
  });
}

export function sendTicketError(res: express.Response, err: TicketApiError) {
  return res.status(err.status).json({
    ok: false,
    code: err.code,
    message: err.message,
    retryable: err.retryable,
    ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {})
  });
}

export function isDuplicateEntryError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; errno?: number; message?: string };
  return (
    e.code === 'ER_DUP_ENTRY' ||
    e.errno === 1062 ||
    String(e.message || '').includes('Duplicate entry')
  );
}

export interface ApiKeyRecord {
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

export interface TicketConsumptionRow {
  ticket_id: string;
  source: string;
  system_name?: string | null;
  technician_name?: string | null;
  activity_ids_json?: string | null;
  response_json: string;
  created_at?: string;
}

export interface TicketIdempotencyRow {
  id: string;
  action_type: string;
  ticket_id: string;
  system_name?: string | null;
  api_key_id?: string | null;
  activity_ids_json?: string | null;
  response_json: string;
  created_at?: string;
}

export interface LockedSnItemRow {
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

export interface LockedTipeRow {
  id: number;
  nama_tipe: string;
  prefix_id?: string | null;
  mode_stok?: string;
  produk_nama?: string;
  tipe_stok?: string;
}

export interface LockedStokJumlahRow {
  tipe_id: number;
  box_id: string;
  jumlah: number;
  reserved_qty?: number;
  box_kode?: string;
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

export interface RecordTicketLogInput {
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
  items?: Array<{
    sku?: string;
    name?: string;
    quantity: number;
    remainingQty?: number;
    unit?: string;
    boxKode?: string | null;
  }> | null;
  message: string;
  isDemo?: boolean;
}

export const VALID_ALLOWED_ACTIONS = new Set<string>(['tickets.consume', 'tickets.refund', 'inventory.read']);
export const VALID_ITEM_CONDITIONS = new Set<string>(['Baru', 'Baik', 'Perlu Perbaikan', 'Rusak']);

// Per-ticket in-process mutex to serialize concurrent retries for the same ticketId
const ticketLocks = new Map<string, Promise<void>>();

export async function withTicketLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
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

export function parseAllowedActions(raw: string | string[] | null | undefined): string[] {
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

export async function recordTicketIntegrationLog(input: RecordTicketLogInput): Promise<void> {
  try {
    const id = `tlog-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const itemsJson = input.items ? JSON.stringify(input.items) : null;
    await executeQuery(
      `INSERT INTO ticket_integration_logs
        (id, event_type, source, http_status, ticket_id, ticket_title, system_name, technician_name, api_key_id, api_key_name, actor_name, activity_id, items_json, message, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        String(input.message || '').slice(0, 1000),
        input.isDemo ? 1 : 0
      ]
    );
  } catch {
    // Non-blocking audit logging: jangan gagalkan operasi utama jika tabel log sedang bermasalah
  }
}

export function buildRequestedItemsLogFallback(
  requestedItems: unknown,
  defaultBoxKode?: string | null
) {
  if (!Array.isArray(requestedItems)) return null;
  return requestedItems.map((it: any) => ({
    sku: String(it?.sku || it?.kode_id || ''),
    name: String(it?.sku || it?.kode_id || ''),
    quantity: Number(it?.quantity ?? it?.qty ?? 1),
    boxKode: it?.boxKode || defaultBoxKode || null
  }));
}
