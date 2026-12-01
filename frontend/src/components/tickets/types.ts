import { parseDateSafe } from '../../utils/timezone';

export interface TicketApiKey {
  id: string;
  name: string;
  system: string;
  key: string;
  allowedActions: string[];
  expiresAt: string | null;
  rateLimitPerMin: number;
  createdAt: string;
  lastUsedAt?: string;
  isActive: boolean;
}

export interface BackendApiKeyRow {
  id: string;
  name: string;
  system_name: string;
  allowed_actions?: string[] | string | null;
  expires_at?: string | null;
  rate_limit_per_min?: number | null;
  is_active: boolean | number;
  created_at: string;
  last_used_at?: string | null;
}

export type TicketLogEventType =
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

export interface TicketIntegrationLogEntry {
  id: string;
  eventType: TicketLogEventType;
  source: 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI';
  httpStatus: number;
  ticketId: string | null;
  ticketTitle: string | null;
  systemName: string | null;
  technicianName: string | null;
  apiKeyId: string | null;
  apiKeyName: string | null;
  actorName: string | null;
  activityId: string | null;
  items: Array<{
    sku?: string;
    name?: string;
    quantity: number;
    remainingQty?: number;
    unit?: string;
    boxKode?: string | null;
  }>;
  message: string;
  createdAt: string;
}

export interface SimResponseState {
  status: 'SUCCESS' | 'FAILED';
  code: number;
  mode: 'consume' | 'refund';
  message: string;
  payload: Record<string, unknown>;
}

export type ExpiryPreset = 'never' | '30d' | '90d' | '180d' | '365d' | 'custom';
export type ItemCondition = 'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak';

export interface SimLineItem {
  sku: string;
  serialCode: string;
  customSku: string;
  useCustomSku: boolean;
  quantity: number;
  boxKode: string;
  condition: ItemCondition;
}

export interface SerialOptionItem {
  id: string;
  kode_id: string;
  box_kode?: string;
  kondisi?: string;
}

export interface SerialOptionsState {
  loading: boolean;
  error?: string;
  items: SerialOptionItem[];
}

export interface VariantOption {
  sku: string;
  tipeId: number;
  name: string;
  avail: number;
  unit: string;
  modeStok: string;
  sebaranBox: Array<{ boxKode: string; jumlah: number }>;
}

export const SOURCE_LABELS: Record<TicketIntegrationLogEntry['source'], string> = {
  WEBHOOK: 'Webhook Eksternal',
  SIMULATOR: 'Simulator UI',
  ADMIN_UI: 'Kelola API Key',
};

export const EVENT_LABELS: Record<TicketLogEventType, string> = {
  CONSUME_SUCCESS: 'Potong Stok Sukses',
  CONSUME_FAILED: 'Potong Stok Gagal',
  CONSUME_IDEMPOTENT: 'Retry Idempoten (Potong)',
  REFUND_SUCCESS: 'Refund Stok Sukses',
  REFUND_FAILED: 'Refund Stok Gagal',
  REFUND_IDEMPOTENT: 'Retry Idempoten (Refund)',
  STOCK_READ: 'Cek Stok Eksternal',
  API_KEY_CREATED: 'Buat API Key',
  API_KEY_TOGGLED: 'Ubah Status Key',
  API_KEY_UPDATED: 'Perbarui Pengaturan Key',
  API_KEY_DELETED: 'Hapus API Key',
  AUTH_FAILED: 'Otentikasi Ditolak',
  RATE_LIMITED: 'Ditolak Rate Limit (429)',
};

export function computeExpiryIso(preset: ExpiryPreset, customDate: string): string | null {
  if (preset === 'never') return null;
  if (preset === 'custom') {
    if (!customDate.trim()) return null;
    const match = customDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const [, y, m, d] = match;
    const utcMs = Date.UTC(Number(y), Number(m) - 1, Number(d), 16, 59, 59, 0);
    return new Date(utcMs).toISOString();
  }
  const daysMap: Record<Exclude<ExpiryPreset, 'never' | 'custom'>, number> = {
    '30d': 30,
    '90d': 90,
    '180d': 180,
    '365d': 365,
  };
  const days = daysMap[preset];
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function isKeyExpired(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  return parseDateSafe(expiresAt).getTime() <= Date.now();
}
