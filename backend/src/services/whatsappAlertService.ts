/**
 * WhatsApp Alert Service (FieldOps IT v1.4.0 Produk-Only Model)
 * - Ambang per Produk > Global
 * - Daftar Pantauan (Watchlist) & Peringatan Dini
 * - Filter Stok Rusak (Item Rusak tidak dihitung sebagai stok tersedia)
 * - Pembatasan Jeda 15 Menit di Backend & Penggabungan Pesan Ringkasan
 * - Anti-Duplikat Berbasis Status
 * - Penerima Bebas Duplikat (Grup / Nomor)
 */

import { executeQuery, memoryStore } from '../db/database';
import { FonnteProvider, WaGatewayProviderType } from '../integrations/whatsapp/fonnte';
import { SendMessageOptions, WaWebhookAuthMode, WhatsAppProvider } from '../integrations/whatsapp/provider';
import {
  calculateTypingSimulation,
  defaultSleep,
  redactOtpInMessage,
  validateExternalWebhookUrl,
  whatsappDeliveryQueue
} from '../integrations/whatsapp/typingQueue';
import {
  ConsolidatedAlertEntry,
  formatCableStockAlertMessage,
  formatConsolidatedStockAlertMessage,
  formatTestConnectionMessage
} from '../integrations/whatsapp/templates';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../utils/demoMode';
import { getErrorMessage } from '../utils/errorUtils';
import { normalizeWaPhoneFormat, WaPhoneFormat } from '../utils/phoneUtils';
import { formatWibTimeHHmm } from '../utils/timezone';

export const MAX_WA_RECIPIENT_SLOTS = 4;

export type WaGatewayId = 'gateway1' | 'gateway2';
export type WaGatewayMode = 'failover' | 'parallel';

export interface WaGatewayConfig {
  id: WaGatewayId;
  label: string;
  name?: string;
  enabled: boolean;
  provider: WaGatewayProviderType;
  apiUrl: string;
  apiToken: string;
  maskedToken?: string;
  phoneFormat?: WaPhoneFormat;
  webhookAuthMode?: WaWebhookAuthMode;
  webhookHeaderName?: string;
}

export interface WaRecipientSlot {
  slot: number;
  label: string;
  number: string;
  enabled: boolean;
}

export interface WaConfigData {
  id: string;
  isEnabled: boolean;
  cooldownMinutes: number; // Minimal 1, default 15, DILARANG 0
  lastSentAt: string | null;
  activeHoursStart: string | null; // Contoh: "08:00"
  activeHoursEnd: string | null;   // Contoh: "17:00"
  alertOnOutOfStock: boolean;
  alertOnLowStock: boolean;
  alertOnEarlyWarning: boolean;
  globalLowStockThreshold: number;
  globalEarlyWarningThreshold: number;
  recipients: string[]; // Nomor/grup aktif (maks 4, diturunkan dari slot ON)
  recipientSlots: WaRecipientSlot[]; // Tepat 4 slot dengan saklar ON/OFF
  apiUrl: string;
  apiToken: string;
  maskedToken?: string;
  gatewayMode: WaGatewayMode;
  gateways: {
    gateway1: WaGatewayConfig;
    gateway2: WaGatewayConfig;
  };
  hasGatewayAccess?: boolean;
}

export interface ThresholdResolution {
  lowStockThreshold: number;
  lowStockSource: 'dari produk' | 'dari global';
  earlyWarningThreshold: number;
  earlyWarningSource: 'dari produk' | 'dari global';
  isWatchlist: boolean;
}

export interface WaDeliveryLogRecord {
  id: string;
  sent_at: string;
  trigger_type: string;
  recipients: string;
  message_snippet: string;
  summary_counts?: string;
  fonnte_status: 'SUCCESS' | 'FAILED' | 'SIMULATED' | 'COOLDOWN_QUEUED';
  fonnte_response?: string;
  operator_id?: string;
}

export type StockAlertStatus = 'NORMAL' | 'PERINGATAN_DINI' | 'MENIPIS' | 'HABIS';

export interface ThresholdMatrixEntry {
  produkId: number;
  produkNama: string;
  kategoriBarang: string;
  jenisNama?: string;
  kodeProduk: string;
  modeStok: 'per_id' | 'jumlah' | 'roll_meter';
  availableStock: number;
  lowStockThreshold: number;
  lowStockSource: 'dari produk' | 'dari global';
  earlyWarningThreshold: number;
  earlyWarningSource: 'dari produk' | 'dari global';
  isWatchlist: boolean;
  currentStatus: StockAlertStatus;
  isCable?: boolean;
  unit?: string;
  rollUtuh?: number;
  rollTerbuka?: number;
  totalMeter?: number;
  rollLengthDefault?: number | null;
  openRolls?: Array<{ kode_id: string; length_remaining: number }>;
}

interface WaConfigRow {
  id?: string;
  is_enabled?: number | boolean;
  cooldown_minutes?: number | string;
  last_sent_at?: string | Date | null;
  active_hours_start?: string | null;
  active_hours_end?: string | null;
  alert_on_out_of_stock?: number | boolean;
  alert_on_low_stock?: number | boolean;
  alert_on_early_warning?: number | boolean;
  global_low_stock_threshold?: number | string;
  global_early_warning_threshold?: number | string;
  recipients_json?: string;
  recipient_slots_json?: string | null;
  api_url?: string;
  api_token?: string;
  gateways_json?: string | null;
  gateway_mode?: string | null;
}

interface WaThresholdRow {
  id: string;
  level: 'produk';
  produk_id: number | null;
  low_stock_threshold: number | null;
  early_warning_threshold: number | null;
  is_watchlist: boolean | number;
}

interface ProdukSummaryRow {
  id: number;
  jenis_id?: number;
  jenis_nama?: string;
  nama: string;
  kategori_barang?: string;
  tipe_stok?: string;
  prefix_id?: string | null;
  mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
  roll_length_default?: number | null;
  is_demo?: number | boolean;
}

interface CountRow {
  count?: number | string;
  total?: number | string;
  rusak?: number | string;
  total_meter?: number | string;
}

function buildDefaultGateways(primaryUrl?: string, primaryToken?: string): {
  gateway1: WaGatewayConfig;
  gateway2: WaGatewayConfig;
} {
  const gw1Url = (primaryUrl || process.env.WHATSAPP_API_URL || 'https://api.fonnte.com/send').trim();
  const gw1Token = (primaryToken !== undefined ? primaryToken : process.env.WHATSAPP_API_TOKEN || '').trim();
  const gw2Url = (process.env.WHATSAPP_GATEWAY2_URL || 'https://api.fonnte.com/send').trim();
  const gw2Token = (process.env.WHATSAPP_GATEWAY2_TOKEN || '').trim();
  return {
    gateway1: {
      id: 'gateway1',
      label: 'Gateway 1 (Utama)',
      name: 'Gateway 1 (Utama)',
      enabled: true,
      provider: 'fonnte',
      apiUrl: gw1Url,
      apiToken: gw1Token,
      phoneFormat: '08'
    },
    gateway2: {
      id: 'gateway2',
      label: 'Gateway 2 (Cadangan)',
      name: 'Gateway 2 (Cadangan)',
      enabled: Boolean(gw2Token),
      provider: 'fonnte',
      apiUrl: gw2Url,
      apiToken: gw2Token,
      phoneFormat: '08'
    }
  };
}

// Memory fallback store for standalone testing
let localWaConfig: WaConfigData = {
  id: 'main',
  isEnabled: true,
  cooldownMinutes: 15,
  lastSentAt: null,
  activeHoursStart: null,
  activeHoursEnd: null,
  alertOnOutOfStock: true,
  alertOnLowStock: true,
  alertOnEarlyWarning: true,
  globalLowStockThreshold: 3,
  globalEarlyWarningThreshold: 5,
  recipients: ['081290008888'],
  recipientSlots: [
    { slot: 1, label: 'Penerima Utama', number: '081290008888', enabled: true },
    { slot: 2, label: '', number: '', enabled: false },
    { slot: 3, label: '', number: '', enabled: false },
    { slot: 4, label: '', number: '', enabled: false }
  ],
  apiUrl: process.env.WHATSAPP_API_URL || 'https://api.fonnte.com/send',
  apiToken: process.env.WHATSAPP_API_TOKEN || '',
  gatewayMode: 'failover',
  gateways: buildDefaultGateways()
};

const localThresholds = new Map<string, WaThresholdRow>();
const localAlertStatuses = new Map<string, { current: string; lastSent: string | null; pending: boolean }>();
const localLogs: WaDeliveryLogRecord[] = [];
const GATEWAY_OUTAGE_TTL_MS = 5 * 60 * 1000;
let lastGatewayFailure: { atMs: number; details: string } | null = null;

function maskToken(token?: string): string {
  return token ? `${token.slice(0, 4)}••••••••` : 'Belum diisi';
}

function normalizeProviderType(val?: string | null): WaGatewayProviderType {
  if (val === 'wablas' || val === 'webhook') return val;
  return 'fonnte';
}

function normalizeWebhookAuthMode(val?: string | null): WaWebhookAuthMode {
  if (val === 'raw' || val === 'x-api-key' || val === 'none') return val;
  return 'bearer';
}

function normalizeWebhookHeaderName(val?: string | null): string {
  const cleaned = typeof val === 'string' ? val.trim().slice(0, 60) : '';
  return cleaned && /^[A-Za-z0-9-]+$/.test(cleaned) ? cleaned : 'X-API-Key';
}

function normalizeGatewayMode(val?: string | null): WaGatewayMode {
  return val === 'parallel' ? 'parallel' : 'failover';
}

function normalizeGateways(
  rawGateways?: Partial<Record<WaGatewayId, Partial<WaGatewayConfig>>> | null,
  legacyUrl?: string,
  legacyToken?: string
): { gateway1: WaGatewayConfig; gateway2: WaGatewayConfig } {
  const defaults = buildDefaultGateways(legacyUrl, legacyToken);
  const raw1 = rawGateways?.gateway1 || {};
  const raw2 = rawGateways?.gateway2 || {};

  const label1 =
    typeof raw1.label === 'string' && raw1.label.trim()
      ? raw1.label.trim().slice(0, 60)
      : typeof raw1.name === 'string' && raw1.name.trim()
        ? raw1.name.trim().slice(0, 60)
        : defaults.gateway1.label;
  const label2 =
    typeof raw2.label === 'string' && raw2.label.trim()
      ? raw2.label.trim().slice(0, 60)
      : typeof raw2.name === 'string' && raw2.name.trim()
        ? raw2.name.trim().slice(0, 60)
        : defaults.gateway2.label;

  const gw1: WaGatewayConfig = {
    id: 'gateway1',
    label: label1,
    name: label1,
    enabled: raw1.enabled !== undefined ? Boolean(raw1.enabled) : defaults.gateway1.enabled,
    provider: normalizeProviderType(raw1.provider),
    apiUrl: typeof raw1.apiUrl === 'string' && raw1.apiUrl.trim() ? raw1.apiUrl.trim() : defaults.gateway1.apiUrl,
    apiToken: typeof raw1.apiToken === 'string' ? raw1.apiToken.trim() : defaults.gateway1.apiToken,
    phoneFormat: normalizeWaPhoneFormat(raw1.phoneFormat),
    webhookAuthMode: normalizeWebhookAuthMode(raw1.webhookAuthMode),
    webhookHeaderName: normalizeWebhookHeaderName(raw1.webhookHeaderName)
  };

  const gw2: WaGatewayConfig = {
    id: 'gateway2',
    label: label2,
    name: label2,
    enabled: raw2.enabled !== undefined ? Boolean(raw2.enabled) : defaults.gateway2.enabled,
    provider: normalizeProviderType(raw2.provider),
    apiUrl: typeof raw2.apiUrl === 'string' && raw2.apiUrl.trim() ? raw2.apiUrl.trim() : defaults.gateway2.apiUrl,
    apiToken: typeof raw2.apiToken === 'string' ? raw2.apiToken.trim() : defaults.gateway2.apiToken,
    phoneFormat: normalizeWaPhoneFormat(raw2.phoneFormat),
    webhookAuthMode: normalizeWebhookAuthMode(raw2.webhookAuthMode),
    webhookHeaderName: normalizeWebhookHeaderName(raw2.webhookHeaderName)
  };

  return { gateway1: gw1, gateway2: gw2 };
}

function sanitizeConfigForClient(config: WaConfigData, isDeveloper: boolean = true): WaConfigData {
  const gw1 = config.gateways?.gateway1 || buildDefaultGateways(config.apiUrl, config.apiToken).gateway1;
  const gw2 = config.gateways?.gateway2 || buildDefaultGateways(config.apiUrl, config.apiToken).gateway2;

  if (!isDeveloper) {
    return {
      ...config,
      apiUrl: '',
      apiToken: '',
      maskedToken: 'Khusus Developer',
      hasGatewayAccess: false,
      gateways: {
        gateway1: {
          id: 'gateway1',
          label: gw1.label,
          enabled: gw1.enabled,
          provider: gw1.provider,
          apiUrl: '',
          apiToken: '',
          maskedToken: 'Khusus Developer'
        },
        gateway2: {
          id: 'gateway2',
          label: gw2.label,
          enabled: gw2.enabled,
          provider: gw2.provider,
          apiUrl: '',
          apiToken: '',
          maskedToken: 'Khusus Developer'
        }
      }
    };
  }

  return {
    ...config,
    apiToken: '',
    maskedToken: maskToken(gw1.apiToken || config.apiToken),
    hasGatewayAccess: true,
    gateways: {
      gateway1: {
        ...gw1,
        apiToken: '',
        maskedToken: maskToken(gw1.apiToken)
      },
      gateway2: {
        ...gw2,
        apiToken: '',
        maskedToken: maskToken(gw2.apiToken)
      }
    }
  };
}

export class WhatsappAlertService {
  /**
   * 1. Sanitasi & Deduplikasi Daftar Penerima (Grup / Nomor)
   */
  static deduplicateRecipients(recipients: string | string[]): string[] {
    let list: string[] = [];
    if (Array.isArray(recipients)) {
      list = recipients;
    } else if (typeof recipients === 'string') {
      list = recipients.split(/[,;\n]/);
    }

    const uniqueSet = new Set<string>();
    for (const item of list) {
      const clean = item.trim();
      if (clean.length > 0) {
        uniqueSet.add(clean);
      }
    }

    return Array.from(uniqueSet);
  }

  /**
   * Normalisasi 4 slot penerima tetap dengan saklar ON/OFF per nomor
   */
  static normalizeRecipientSlots(
    rawSlots?: Array<Partial<WaRecipientSlot>> | null,
    fallbackRecipients?: string[]
  ): WaRecipientSlot[] {
    const result: WaRecipientSlot[] = [];
    const seenNumbers = new Set<string>();

    if (Array.isArray(rawSlots) && rawSlots.length > 0) {
      for (let i = 0; i < MAX_WA_RECIPIENT_SLOTS; i++) {
        const entry = rawSlots[i];
        const cleanNum = entry && typeof entry.number === 'string' ? entry.number.trim() : '';
        const cleanLabel = entry && typeof entry.label === 'string' ? entry.label.trim().slice(0, 60) : '';
        if (cleanNum && seenNumbers.has(cleanNum)) {
          throw new Error(`Nomor WhatsApp "${cleanNum}" duplikat di lebih dari satu slot.`);
        }
        if (cleanNum) seenNumbers.add(cleanNum);
        result.push({
          slot: i + 1,
          label: cleanLabel,
          number: cleanNum,
          enabled: cleanNum.length > 0 ? (entry?.enabled !== undefined ? Boolean(entry.enabled) : true) : Boolean(entry?.enabled)
        });
      }
      return result;
    }

    const dedupedFallback = this.deduplicateRecipients(fallbackRecipients || []).slice(0, MAX_WA_RECIPIENT_SLOTS);
    for (let i = 0; i < MAX_WA_RECIPIENT_SLOTS; i++) {
      const num = dedupedFallback[i] || '';
      result.push({
        slot: i + 1,
        label: num && i === 0 ? 'Penerima Utama' : '',
        number: num,
        enabled: num.length > 0
      });
    }
    return result;
  }

  static getActiveRecipientsFromSlots(slots: WaRecipientSlot[]): string[] {
    const active: string[] = [];
    const seen = new Set<string>();
    for (const s of slots.slice(0, MAX_WA_RECIPIENT_SLOTS)) {
      const clean = (s.number || '').trim();
      if (s.enabled && clean.length > 0 && !seen.has(clean)) {
        seen.add(clean);
        active.push(clean);
      }
    }
    return active;
  }

  /**
   * Ambil konfigurasi internal lengkap termasuk raw apiToken (Hanya untuk internal server/provider)
   */
  private static async getInternalConfig(): Promise<WaConfigData> {
    try {
      const rows = await executeQuery<WaConfigRow>("SELECT * FROM wa_config WHERE id = 'main' LIMIT 1");
      if (rows && rows.length > 0) {
        const r = rows[0];
        let recs: string[] = [];
        try {
          recs = JSON.parse(r.recipients_json || '[]');
        } catch {
          recs = this.deduplicateRecipients(r.recipients_json || '');
        }

        let parsedSlots: WaRecipientSlot[] | null = null;
        if (r.recipient_slots_json) {
          try {
            const rawParsed = JSON.parse(r.recipient_slots_json);
            if (Array.isArray(rawParsed)) {
              parsedSlots = this.normalizeRecipientSlots(rawParsed, recs);
            }
          } catch {
            parsedSlots = null;
          }
        }
        const slots = parsedSlots || this.normalizeRecipientSlots(null, recs);
        const activeRecipients = this.getActiveRecipientsFromSlots(slots);

        const resolvedUrl = r.api_url || process.env.WHATSAPP_API_URL || 'https://api.fonnte.com/send';
        const resolvedToken = r.api_token || process.env.WHATSAPP_API_TOKEN || '';
        let parsedGateways: Partial<Record<WaGatewayId, Partial<WaGatewayConfig>>> | null = null;
        if (r.gateways_json) {
          try {
            parsedGateways = JSON.parse(r.gateways_json);
          } catch {
            parsedGateways = null;
          }
        }
        const gateways = normalizeGateways(parsedGateways, resolvedUrl, resolvedToken);
        const gatewayMode = normalizeGatewayMode(r.gateway_mode);

        localWaConfig = {
          id: r.id || 'main',
          isEnabled: Boolean(r.is_enabled),
          cooldownMinutes: Math.max(1, parseInt(String(r.cooldown_minutes || '15'), 10)),
          lastSentAt: r.last_sent_at ? new Date(r.last_sent_at).toISOString() : null,
          activeHoursStart: r.active_hours_start || null,
          activeHoursEnd: r.active_hours_end || null,
          alertOnOutOfStock: Boolean(r.alert_on_out_of_stock),
          alertOnLowStock: Boolean(r.alert_on_low_stock),
          alertOnEarlyWarning: Boolean(r.alert_on_early_warning),
          globalLowStockThreshold: parseInt(String(r.global_low_stock_threshold || '3'), 10),
          globalEarlyWarningThreshold: parseInt(String(r.global_early_warning_threshold || '5'), 10),
          recipients: activeRecipients,
          recipientSlots: slots,
          apiUrl: gateways.gateway1.apiUrl,
          apiToken: gateways.gateway1.apiToken,
          maskedToken: maskToken(gateways.gateway1.apiToken),
          gatewayMode,
          gateways
        };
      }
    } catch {
      // Memory fallback
    }

    const gateways = normalizeGateways(localWaConfig.gateways, localWaConfig.apiUrl, localWaConfig.apiToken);
    return {
      ...localWaConfig,
      recipientSlots: this.normalizeRecipientSlots(localWaConfig.recipientSlots, localWaConfig.recipients),
      maskedToken: maskToken(gateways.gateway1.apiToken || localWaConfig.apiToken),
      gatewayMode: normalizeGatewayMode(localWaConfig.gatewayMode),
      gateways
    };
  }

  /**
   * 2. Ambil Konfigurasi WA Alert (Tersanitasi untuk klien; gateway hanya ditampilkan ke Developer)
   */
  static async getConfig(options?: { isDeveloper?: boolean }): Promise<WaConfigData> {
    const internal = await this.getInternalConfig();
    const isDeveloper = options?.isDeveloper !== false;
    return sanitizeConfigForClient(internal, isDeveloper);
  }

  /**
   * Ambil target aktif & kredensial untuk notifikasi internal (mis. pengajuan pembelian barang)
   */
  static async getActiveDeliveryConfig(): Promise<{
    isEnabled: boolean;
    recipients: string[];
    recipientSlots: WaRecipientSlot[];
    apiUrl: string;
    apiToken: string;
    gatewayMode: WaGatewayMode;
    gateways: { gateway1: WaGatewayConfig; gateway2: WaGatewayConfig };
  }> {
    const internal = await this.getInternalConfig();
    return {
      isEnabled: internal.isEnabled,
      recipients: this.getActiveRecipientsFromSlots(internal.recipientSlots),
      recipientSlots: internal.recipientSlots,
      apiUrl: internal.gateways.gateway1.apiUrl || internal.apiUrl,
      apiToken: internal.gateways.gateway1.apiToken || internal.apiToken,
      gatewayMode: internal.gatewayMode,
      gateways: internal.gateways
    };
  }

  /**
   * Reset status gangguan gateway (mis. saat Developer menyimpan konfigurasi baru atau dalam pengujian)
   */
  static clearRecentGatewayFailure(): void {
    lastGatewayFailure = null;
  }

  /**
   * Catat kegagalan atau keberhasilan gateway untuk deteksi gangguan OTP netral tanpa membocorkan username
   */
  private static recordGatewayHealth(success: boolean, details: string): void {
    if (success) {
      lastGatewayFailure = null;
    } else {
      lastGatewayFailure = {
        atMs: Date.now(),
        details: details.slice(0, 350)
      };
    }
  }

  /**
   * Cek kesiapan Gateway WhatsApp aktif sebelum memproses permintaan OTP.
   * Tidak memeriksa data akun agar aman dari enumerasi username.
   */
  static async checkGatewayReadiness(): Promise<{
    ready: boolean;
    reason?: 'NO_ACTIVE_GATEWAY' | 'MISSING_CONFIG' | 'RECENT_OUTAGE';
    technicalDetails?: string;
  }> {
    const internal = await this.getInternalConfig();
    const activeGateways = [internal.gateways.gateway1, internal.gateways.gateway2].filter((g) => g.enabled);

    if (activeGateways.length === 0) {
      return {
        ready: false,
        reason: 'NO_ACTIVE_GATEWAY',
        technicalDetails: 'Kedua Gateway WhatsApp (Gateway 1 & Gateway 2) sedang dimatikan (OFF).'
      };
    }

    const configErrors: string[] = [];
    let hasUsableGateway = false;

    for (const gw of activeGateways) {
      const urlCheck = validateExternalWebhookUrl(gw.apiUrl);
      if (!urlCheck.valid) {
        configErrors.push(`[${gw.label}] ${urlCheck.reason || 'URL endpoint tidak valid.'}`);
        continue;
      }
      if (gw.provider !== 'webhook' && !gw.apiToken) {
        configErrors.push(`[${gw.label}] Token API ${gw.provider.toUpperCase()} belum dikonfigurasi.`);
        continue;
      }
      hasUsableGateway = true;
    }

    if (!hasUsableGateway) {
      return {
        ready: false,
        reason: 'MISSING_CONFIG',
        technicalDetails: configErrors.join(' | ') || 'Tidak ada Gateway WhatsApp aktif dengan konfigurasi valid.'
      };
    }

    if (lastGatewayFailure && Date.now() - lastGatewayFailure.atMs < GATEWAY_OUTAGE_TTL_MS) {
      return {
        ready: false,
        reason: 'RECENT_OUTAGE',
        technicalDetails: `Gangguan gateway terdeteksi sebelumnya: ${lastGatewayFailure.details}`
      };
    }

    return { ready: true };
  }

  private static createProviderForGateway(gw: WaGatewayConfig): FonnteProvider {
    return new FonnteProvider(gw.apiUrl, gw.apiToken, gw.provider, {
      webhookAuthMode: gw.webhookAuthMode,
      webhookHeaderName: gw.webhookHeaderName,
      phoneFormat: normalizeWaPhoneFormat(gw.phoneFormat)
    });
  }

  /**
   * Eksekusi pengiriman via Gateway 1 & Gateway 2 sesuai mode (Failover atau Paralel)
   */
  static async dispatchThroughGateways(
    target: string,
    message: string,
    configOverride?: { gatewayMode: WaGatewayMode; gateways: { gateway1: WaGatewayConfig; gateway2: WaGatewayConfig } },
    customProvider?: WhatsAppProvider,
    sendOptions?: SendMessageOptions & { waitNonNativeTypingMs?: number; sleepFn?: (ms: number) => Promise<void> }
  ): Promise<{ success: boolean; details: string; hasAnyToken: boolean; usedGateway: string | null }> {
    if (customProvider) {
      const res = await customProvider.sendMessage(target, message, sendOptions);
      return {
        success: res.success,
        details: res.details,
        hasAnyToken: true,
        usedGateway: 'custom'
      };
    }

    const internal = configOverride || (await this.getInternalConfig());
    const activeGateways = [internal.gateways.gateway1, internal.gateways.gateway2].filter((g) => g.enabled);

    if (activeGateways.length === 0) {
      const details = 'Kedua Gateway WhatsApp (Gateway 1 & Gateway 2) sedang dimatikan (OFF).';
      this.recordGatewayHealth(false, details);
      return {
        success: false,
        details,
        hasAnyToken: false,
        usedGateway: null
      };
    }

    const hasAnyToken = activeGateways.some((g) => Boolean(g.apiToken) || g.provider === 'webhook');
    const waitMs = Math.max(0, sendOptions?.waitNonNativeTypingMs ?? 0);
    const sleepFn = sendOptions?.sleepFn ?? defaultSleep;

    if (internal.gatewayMode === 'parallel') {
      const hasAnyNonNative = activeGateways.some((g) => g.provider !== 'fonnte');
      if (hasAnyNonNative && waitMs > 0) {
        await sleepFn(waitMs);
      }

      const settled = await Promise.allSettled(
        activeGateways.map(async (gw) => {
          const provider = this.createProviderForGateway(gw);
          const res = await provider.sendMessage(target, message, sendOptions);
          return { gw, res };
        })
      );

      let anySuccess = false;
      const detailsList: string[] = [];
      const succeededGateways: string[] = [];

      for (const item of settled) {
        if (item.status === 'fulfilled') {
          detailsList.push(`[${item.value.gw.label}] ${item.value.res.details}`);
          if (item.value.res.success) {
            anySuccess = true;
            succeededGateways.push(item.value.gw.id);
          }
        } else {
          detailsList.push(`[Gateway Error] ${String(item.reason)}`);
        }
      }

      const finalDetails = detailsList.join(' | ');
      this.recordGatewayHealth(anySuccess, finalDetails);
      return {
        success: anySuccess,
        details: finalDetails,
        hasAnyToken,
        usedGateway: succeededGateways.length > 0 ? succeededGateways.join('+') : null
      };
    }

    // Mode Failover Otomatis: coba Gateway aktif #1, jika gagal lanjut ke #2
    const attemptLogs: string[] = [];
    let waitedForTyping = false;

    for (const gw of activeGateways) {
      // Untuk provider non-Fonnte (Wablas / Webhook), lakukan jeda ketikan di antrean backend sekali saja
      if (!waitedForTyping && gw.provider !== 'fonnte' && waitMs > 0) {
        await sleepFn(waitMs);
        waitedForTyping = true;
      }

      const provider = this.createProviderForGateway(gw);
      try {
        const res = await provider.sendMessage(target, message, sendOptions);
        attemptLogs.push(`[${gw.label}] ${res.details}`);
        if (res.usedNativeTyping) {
          waitedForTyping = true;
        }
        if (res.success) {
          const finalDetails = attemptLogs.join(' -> Failover -> ');
          this.recordGatewayHealth(true, finalDetails);
          return {
            success: true,
            details: finalDetails,
            hasAnyToken,
            usedGateway: gw.id
          };
        }
      } catch (err: unknown) {
        attemptLogs.push(`[${gw.label}] Error: ${getErrorMessage(err)}`);
      }
    }

    const finalDetails = attemptLogs.join(' -> Failover -> ');
    this.recordGatewayHealth(false, finalDetails);
    return {
      success: false,
      details: finalDetails,
      hasAnyToken,
      usedGateway: null
    };
  }

  /**
   * Memasukkan pesan WhatsApp ke antrean FIFO latar belakang dengan simulasi ketikan 60-84 KPM.
   * Langsung menulis log awal berstatus COOLDOWN_QUEUED lalu memperbarui status saat selesai.
   */
  static async enqueueMessageDelivery(params: {
    target: string;
    message: string;
    triggerType: string;
    operatorId?: string;
    isOtp?: boolean;
    forceFailover?: boolean;
    summaryCounts?: Record<string, unknown>;
    configOverride?: { gatewayMode: WaGatewayMode; gateways: { gateway1: WaGatewayConfig; gateway2: WaGatewayConfig } };
    customProvider?: WhatsAppProvider;
    sleepFn?: (ms: number) => Promise<void>;
  }): Promise<{
    logId: string;
    queuePosition: number;
    wpm: number;
    durationSeconds: number;
    log: WaDeliveryLogRecord;
  }> {
    const plan = calculateTypingSimulation(params.message, { isOtp: params.isOtp });
    const safeSnippet = redactOtpInMessage(params.message).slice(0, 180);
    const queuedMeta = {
      ...(params.summaryCounts || {}),
      typingWpm: plan.wpm,
      typingDurationSeconds: plan.durationSeconds,
      wordCount: plan.wordCount
    };

    const logRecord = await this.recordExternalDeliveryLog({
      trigger_type: params.triggerType,
      recipients: params.target,
      message_snippet: safeSnippet,
      summary_counts: JSON.stringify(queuedMeta),
      fonnte_status: 'COOLDOWN_QUEUED',
      fonnte_response: `Diantrekan · simulasi ketik ${plan.wpm} KPM (~${plan.durationSeconds} dtk, ${plan.wordCount} kata)`,
      operator_id: params.operatorId || 'system'
    });

    const queuePosition = whatsappDeliveryQueue.enqueue({
      id: logRecord.id,
      label: `${params.triggerType}:${params.target}`,
      run: async () => {
        const internal = params.configOverride || (await this.getInternalConfig());
        const effectiveConfig = params.forceFailover
          ? { gatewayMode: 'failover' as WaGatewayMode, gateways: internal.gateways }
          : internal;

        const dispatchRes = await this.dispatchThroughGateways(
          params.target,
          params.message,
          effectiveConfig,
          params.customProvider,
          {
            typing: true,
            typingDurationSeconds: plan.durationSeconds,
            typingWpm: plan.wpm,
            isOtp: params.isOtp,
            waitNonNativeTypingMs: plan.durationMs,
            sleepFn: params.sleepFn
          }
        );

        const nextStatus: WaDeliveryLogRecord['fonnte_status'] = dispatchRes.success
          ? 'SUCCESS'
          : dispatchRes.hasAnyToken
            ? 'FAILED'
            : 'SIMULATED';

        await this.updateDeliveryLog(logRecord.id, {
          fonnte_status: nextStatus,
          fonnte_response: `${dispatchRes.details} [Ketik ${plan.wpm} KPM / ${plan.durationSeconds} dtk]`,
          summary_counts: JSON.stringify({
            ...queuedMeta,
            usedGateway: dispatchRes.usedGateway
          })
        });
      }
    });

    return {
      logId: logRecord.id,
      queuePosition,
      wpm: plan.wpm,
      durationSeconds: plan.durationSeconds,
      log: logRecord
    };
  }

  /**
   * Pengiriman pesan langsung satu penerima (mis. OTP / notifikasi keamanan)
   * selalu diantrekan dengan simulasi ketikan 60-84 KPM dan mencoba Gateway 1 lalu failover ke Gateway 2.
   */
  static async sendDirectFailoverMessage(
    target: string,
    message: string,
    options?: {
      triggerType?: string;
      operatorId?: string;
      isOtp?: boolean;
      summaryCounts?: Record<string, unknown>;
    }
  ): Promise<{ success: boolean; details: string; usedGateway: string | null; queued?: boolean; logId?: string }> {
    const queued = await this.enqueueMessageDelivery({
      target,
      message,
      triggerType: options?.triggerType || (options?.isOtp ? 'OTP_RESET_SANDI' : 'SECURITY_NOTIFICATION'),
      operatorId: options?.operatorId || 'system',
      isOtp: options?.isOtp,
      forceFailover: true,
      summaryCounts: options?.summaryCounts
    });

    return {
      success: true,
      queued: true,
      logId: queued.logId,
      details: `Diantrekan (#${queued.queuePosition}) dengan simulasi ketik ${queued.wpm} KPM (~${queued.durationSeconds} dtk).`,
      usedGateway: null
    };
  }

  /**
   * Catat log pengiriman ke memori dan database (dengan penyamaran kode OTP otomatis).
   */
  static async recordExternalDeliveryLog(entry: Omit<WaDeliveryLogRecord, 'id' | 'sent_at'>): Promise<WaDeliveryLogRecord> {
    const logRecord: WaDeliveryLogRecord = {
      id: `walog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sent_at: new Date().toISOString(),
      ...entry,
      message_snippet: redactOtpInMessage(entry.message_snippet)
    };
    localLogs.unshift(logRecord);
    if (localLogs.length > 200) {
      localLogs.length = 200;
    }
    try {
      await executeQuery(
        `INSERT INTO wa_delivery_logs (id, trigger_type, recipients, message_snippet, summary_counts, fonnte_status, fonnte_response, operator_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          logRecord.id,
          logRecord.trigger_type,
          logRecord.recipients,
          logRecord.message_snippet,
          logRecord.summary_counts || null,
          logRecord.fonnte_status,
          logRecord.fonnte_response || null,
          logRecord.operator_id || 'system'
        ]
      );
    } catch (err: unknown) {
      console.warn('[WhatsappAlertService] Gagal menyimpan log ke database wa_delivery_logs (tersimpan di memori):', getErrorMessage(err));
    }
    return logRecord;
  }

  /**
   * Perbarui status log pengiriman saat pekerjaan antrean latar belakang selesai.
   */
  static async updateDeliveryLog(
    id: string,
    patch: Partial<Pick<WaDeliveryLogRecord, 'fonnte_status' | 'fonnte_response' | 'summary_counts'>>
  ): Promise<void> {
    const idx = localLogs.findIndex((item) => item.id === id);
    if (idx !== -1) {
      localLogs[idx] = {
        ...localLogs[idx],
        ...patch
      };
    }

    const fields: string[] = [];
    const values: Array<string | null> = [];
    if (patch.fonnte_status !== undefined) {
      fields.push('fonnte_status = ?');
      values.push(patch.fonnte_status);
    }
    if (patch.fonnte_response !== undefined) {
      fields.push('fonnte_response = ?');
      values.push(patch.fonnte_response || null);
    }
    if (patch.summary_counts !== undefined) {
      fields.push('summary_counts = ?');
      values.push(patch.summary_counts || null);
    }
    if (fields.length === 0) return;

    values.push(id);
    try {
      await executeQuery(`UPDATE wa_delivery_logs SET ${fields.join(', ')} WHERE id = ?`, values);
    } catch (err: unknown) {
      console.warn('[WhatsappAlertService] Gagal memperbarui log wa_delivery_logs di database:', getErrorMessage(err));
    }
  }

  /**
   * 3. Update Konfigurasi WA Alert (Dilarang Jeda 0 Menit! Maksimal 4 slot nomor penerima)
   */
  static async updateConfig(
    payload: Partial<WaConfigData> & {
      gateways?: Partial<Record<WaGatewayId, Partial<WaGatewayConfig>>>;
    },
    operator: { id: string; name: string },
    options?: { allowGatewayEdit?: boolean }
  ): Promise<WaConfigData> {
    if (payload.cooldownMinutes !== undefined) {
      const cd = Number(payload.cooldownMinutes);
      if (isNaN(cd) || cd < 1) {
        throw new Error('Jeda antar alert (cooldown) minimal 1 menit dan tidak boleh 0 menit.');
      }
    }

    const current = await this.getInternalConfig();
    let updatedSlots: WaRecipientSlot[];

    if (Array.isArray(payload.recipientSlots)) {
      const nonEmptySlots = payload.recipientSlots.filter(s => s && String(s.number || '').trim().length > 0);
      if (payload.recipientSlots.length > MAX_WA_RECIPIENT_SLOTS || nonEmptySlots.length > MAX_WA_RECIPIENT_SLOTS) {
        throw new Error(`Maksimal ${MAX_WA_RECIPIENT_SLOTS} nomor penerima WhatsApp yang diperbolehkan.`);
      }
      updatedSlots = this.normalizeRecipientSlots(payload.recipientSlots);
    } else if (payload.recipients !== undefined) {
      const deduped = this.deduplicateRecipients(payload.recipients);
      if (deduped.length > MAX_WA_RECIPIENT_SLOTS) {
        throw new Error(`Maksimal ${MAX_WA_RECIPIENT_SLOTS} nomor penerima WhatsApp yang diperbolehkan.`);
      }
      updatedSlots = this.normalizeRecipientSlots(null, deduped);
    } else {
      updatedSlots = this.normalizeRecipientSlots(current.recipientSlots, current.recipients);
    }

    const updatedRecipients = this.getActiveRecipientsFromSlots(updatedSlots);
    const canEditGateway = options?.allowGatewayEdit !== false;

    const currentGw1 = current.gateways.gateway1;
    const currentGw2 = current.gateways.gateway2;
    let nextGateways = { gateway1: { ...currentGw1 }, gateway2: { ...currentGw2 } };
    let nextGatewayMode = current.gatewayMode;

    if (canEditGateway) {
      if (payload.gatewayMode !== undefined) {
        nextGatewayMode = normalizeGatewayMode(payload.gatewayMode);
      }
      const inGw1 = payload.gateways?.gateway1;
      const inGw2 = payload.gateways?.gateway2;

      const resolvedGw1Url =
        inGw1?.apiUrl && inGw1.apiUrl.trim()
          ? inGw1.apiUrl.trim()
          : payload.apiUrl && payload.apiUrl.trim()
            ? payload.apiUrl.trim()
            : currentGw1.apiUrl;
      const resolvedGw1Token =
        inGw1?.apiToken && inGw1.apiToken.trim()
          ? inGw1.apiToken.trim()
          : payload.apiToken && payload.apiToken.trim()
            ? payload.apiToken.trim()
            : currentGw1.apiToken;

      const label1 =
        inGw1?.label && inGw1.label.trim()
          ? inGw1.label.trim().slice(0, 60)
          : inGw1?.name && inGw1.name.trim()
            ? inGw1.name.trim().slice(0, 60)
            : currentGw1.label;
      const label2 =
        inGw2?.label && inGw2.label.trim()
          ? inGw2.label.trim().slice(0, 60)
          : inGw2?.name && inGw2.name.trim()
            ? inGw2.name.trim().slice(0, 60)
            : currentGw2.label;

      nextGateways = {
        gateway1: {
          id: 'gateway1',
          label: label1,
          name: label1,
          enabled: inGw1?.enabled !== undefined ? Boolean(inGw1.enabled) : currentGw1.enabled,
          provider: inGw1?.provider !== undefined ? normalizeProviderType(inGw1.provider) : currentGw1.provider,
          apiUrl: resolvedGw1Url,
          apiToken: resolvedGw1Token,
          phoneFormat:
            inGw1?.phoneFormat !== undefined
              ? normalizeWaPhoneFormat(inGw1.phoneFormat)
              : normalizeWaPhoneFormat(currentGw1.phoneFormat),
          webhookAuthMode:
            inGw1?.webhookAuthMode !== undefined
              ? normalizeWebhookAuthMode(inGw1.webhookAuthMode)
              : normalizeWebhookAuthMode(currentGw1.webhookAuthMode),
          webhookHeaderName:
            inGw1?.webhookHeaderName !== undefined
              ? normalizeWebhookHeaderName(inGw1.webhookHeaderName)
              : normalizeWebhookHeaderName(currentGw1.webhookHeaderName)
        },
        gateway2: {
          id: 'gateway2',
          label: label2,
          name: label2,
          enabled: inGw2?.enabled !== undefined ? Boolean(inGw2.enabled) : currentGw2.enabled,
          provider: inGw2?.provider !== undefined ? normalizeProviderType(inGw2.provider) : currentGw2.provider,
          apiUrl: inGw2?.apiUrl && inGw2.apiUrl.trim() ? inGw2.apiUrl.trim() : currentGw2.apiUrl,
          apiToken: inGw2?.apiToken && inGw2.apiToken.trim() ? inGw2.apiToken.trim() : currentGw2.apiToken,
          phoneFormat:
            inGw2?.phoneFormat !== undefined
              ? normalizeWaPhoneFormat(inGw2.phoneFormat)
              : normalizeWaPhoneFormat(currentGw2.phoneFormat),
          webhookAuthMode:
            inGw2?.webhookAuthMode !== undefined
              ? normalizeWebhookAuthMode(inGw2.webhookAuthMode)
              : normalizeWebhookAuthMode(currentGw2.webhookAuthMode),
          webhookHeaderName:
            inGw2?.webhookHeaderName !== undefined
              ? normalizeWebhookHeaderName(inGw2.webhookHeaderName)
              : normalizeWebhookHeaderName(currentGw2.webhookHeaderName)
        }
      };

      // Reset flag gangguan saat Developer menyimpan konfigurasi gateway baru
      this.clearRecentGatewayFailure();
    }

    const merged: WaConfigData = {
      ...current,
      isEnabled: payload.isEnabled !== undefined ? Boolean(payload.isEnabled) : current.isEnabled,
      cooldownMinutes: payload.cooldownMinutes !== undefined ? Math.max(1, Number(payload.cooldownMinutes)) : current.cooldownMinutes,
      activeHoursStart: payload.activeHoursStart !== undefined ? payload.activeHoursStart : current.activeHoursStart,
      activeHoursEnd: payload.activeHoursEnd !== undefined ? payload.activeHoursEnd : current.activeHoursEnd,
      alertOnOutOfStock: payload.alertOnOutOfStock !== undefined ? Boolean(payload.alertOnOutOfStock) : current.alertOnOutOfStock,
      alertOnLowStock: payload.alertOnLowStock !== undefined ? Boolean(payload.alertOnLowStock) : current.alertOnLowStock,
      alertOnEarlyWarning: payload.alertOnEarlyWarning !== undefined ? Boolean(payload.alertOnEarlyWarning) : current.alertOnEarlyWarning,
      globalLowStockThreshold: payload.globalLowStockThreshold !== undefined ? Math.max(1, Number(payload.globalLowStockThreshold)) : current.globalLowStockThreshold,
      globalEarlyWarningThreshold: payload.globalEarlyWarningThreshold !== undefined ? Math.max(1, Number(payload.globalEarlyWarningThreshold)) : current.globalEarlyWarningThreshold,
      recipients: updatedRecipients,
      recipientSlots: updatedSlots,
      apiUrl: nextGateways.gateway1.apiUrl,
      apiToken: nextGateways.gateway1.apiToken,
      gatewayMode: nextGatewayMode,
      gateways: nextGateways
    };

    localWaConfig = merged;

    try {
      await executeQuery(
        `UPDATE wa_config SET 
          is_enabled = ?, cooldown_minutes = ?, active_hours_start = ?, active_hours_end = ?,
          alert_on_out_of_stock = ?, alert_on_low_stock = ?, alert_on_early_warning = ?,
          global_low_stock_threshold = ?, global_early_warning_threshold = ?,
          recipients_json = ?, recipient_slots_json = ?, api_url = ?, api_token = ?,
          gateways_json = ?, gateway_mode = ?
        WHERE id = 'main'`,
        [
          Boolean(merged.isEnabled),
          merged.cooldownMinutes,
          merged.activeHoursStart || null,
          merged.activeHoursEnd || null,
          Boolean(merged.alertOnOutOfStock),
          Boolean(merged.alertOnLowStock),
          Boolean(merged.alertOnEarlyWarning),
          merged.globalLowStockThreshold,
          merged.globalEarlyWarningThreshold,
          JSON.stringify(merged.recipients),
          JSON.stringify(merged.recipientSlots),
          merged.apiUrl,
          merged.apiToken,
          JSON.stringify(merged.gateways),
          merged.gatewayMode
        ]
      );

      await executeQuery(
        'INSERT INTO audit_logs (user_id, action, table_name, record_id, after_state) VALUES (?, ?, ?, ?, ?)',
        [
          operator.id,
          'UPDATE_WA_CONFIG',
          'wa_config',
          'main',
          JSON.stringify({
            isEnabled: merged.isEnabled,
            cooldownMinutes: merged.cooldownMinutes,
            recipientsCount: merged.recipients.length,
            slotsConfigured: merged.recipientSlots.filter(s => s.number.length > 0).length,
            gatewayMode: merged.gatewayMode,
            gw1Enabled: merged.gateways.gateway1.enabled,
            gw2Enabled: merged.gateways.gateway2.enabled
          })
        ]
      );
    } catch {
      // Memory store fallback
    }

    return sanitizeConfigForClient(merged, canEditGateway);
  }

  private static async findProdukThresholdRow(produkId: number): Promise<WaThresholdRow | undefined> {
    const cached = localThresholds.get(`produk_${produkId}`);
    if (cached) return cached;

    try {
      const rows = await executeQuery<WaThresholdRow>(
        `SELECT * FROM wa_thresholds WHERE level = 'produk' AND produk_id = ? LIMIT 1`,
        [produkId]
      );
      if (rows && rows.length > 0) return rows[0];
    } catch {
      // Fallback to undefined when threshold table isn't populated
    }
    return undefined;
  }

  /**
   * 4. Resolusi Ambang Produk -> Global
   */
  static async resolveThreshold(produkId?: number): Promise<ThresholdResolution> {
    const config = await this.getInternalConfig();
    let lowStockThreshold = config.globalLowStockThreshold;
    let lowStockSource: 'dari produk' | 'dari global' = 'dari global';
    let earlyWarningThreshold = config.globalEarlyWarningThreshold;
    let earlyWarningSource: 'dari produk' | 'dari global' = 'dari global';
    let isWatchlist = false;

    if (produkId) {
      const prodRow = await this.findProdukThresholdRow(produkId);
      if (prodRow) {
        if (prodRow.low_stock_threshold !== null && prodRow.low_stock_threshold !== undefined) {
          lowStockThreshold = Number(prodRow.low_stock_threshold);
          lowStockSource = 'dari produk';
        }
        if (prodRow.early_warning_threshold !== null && prodRow.early_warning_threshold !== undefined) {
          earlyWarningThreshold = Number(prodRow.early_warning_threshold);
          earlyWarningSource = 'dari produk';
        }
        if (prodRow.is_watchlist) {
          isWatchlist = true;
        }
      }
    }

    return {
      lowStockThreshold,
      lowStockSource,
      earlyWarningThreshold,
      earlyWarningSource,
      isWatchlist
    };
  }

  /**
   * 5. Set Ambang / Watchlist Khusus per Produk
   */
  static async setThreshold(
    payload: {
      level?: 'produk';
      produkId?: number;
      targetId?: number;
      lowStockThreshold?: number | null;
      earlyWarningThreshold?: number | null;
      isWatchlist?: boolean;
    },
    operator: { id: string; name: string }
  ): Promise<WaThresholdRow> {
    const targetId = Number(payload.targetId ?? payload.produkId ?? 0);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      throw new Error('ID produk wajib diisi untuk menyimpan ambang stok.');
    }

    const id = `thresh_produk_${targetId}`;
    const row: WaThresholdRow = {
      id,
      level: 'produk',
      produk_id: targetId,
      low_stock_threshold: payload.lowStockThreshold !== undefined ? payload.lowStockThreshold : null,
      early_warning_threshold: payload.earlyWarningThreshold !== undefined ? payload.earlyWarningThreshold : null,
      is_watchlist: Boolean(payload.isWatchlist)
    };

    localThresholds.set(`produk_${targetId}`, row);

    try {
      await executeQuery(
        `INSERT INTO wa_thresholds (id, level, produk_id, low_stock_threshold, early_warning_threshold, is_watchlist)
         VALUES (?, 'produk', ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE 
           low_stock_threshold = VALUES(low_stock_threshold),
           early_warning_threshold = VALUES(early_warning_threshold),
           is_watchlist = VALUES(is_watchlist),
           updated_at = CURRENT_TIMESTAMP`,
        [
          row.id,
          row.produk_id,
          row.low_stock_threshold,
          row.early_warning_threshold,
          Boolean(row.is_watchlist)
        ]
      );

      await executeQuery(
        'INSERT INTO audit_logs (user_id, action, table_name, record_id, after_state) VALUES (?, ?, ?, ?, ?)',
        [operator.id, 'SET_WA_THRESHOLD', 'wa_thresholds', row.id, JSON.stringify(row)]
      );
    } catch {
      // Memory store fallback
    }

    return row;
  }

  /**
   * 6. Hitung Stok Tersedia per Produk (Item Rusak Dikecualikan, Konsisten dengan Tabel item & stok_jumlah)
   */
  static async getAvailableStockForProduk(produkId: number, modeStok?: 'per_id' | 'jumlah' | 'roll_meter'): Promise<number> {
    const showDemo = await isDemoModeEnabled();
    const demoPred = demoModeSqlPredicate(undefined, showDemo);

    if (modeStok === 'roll_meter') {
      try {
        const cableRows = await executeQuery<{
          total_meter?: number | string;
          roll_utuh?: number | string;
          roll_terbuka?: number | string;
        }>(
          `SELECT
             COALESCE(SUM(length_remaining), 0) as total_meter,
             SUM(CASE WHEN roll_status = 'UTUH' AND length_remaining > 0 THEN 1 ELSE 0 END) as roll_utuh,
             SUM(CASE WHEN roll_status = 'TERBUKA' AND length_remaining > 0 THEN 1 ELSE 0 END) as roll_terbuka
           FROM item
           WHERE produk_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')${demoPred}`,
          [produkId]
        );
        if (cableRows && cableRows.length > 0 && cableRows[0].roll_utuh !== undefined) {
          return Number(cableRows[0].roll_utuh || 0) + Number(cableRows[0].roll_terbuka || 0);
        }
      } catch {
        // Fallback below
      }
      const activeRolls = Array.from(memoryStore.item_v2.values()).filter(
        (it) =>
          Number(it.produk_id) === produkId &&
          it.status === 'aktif' &&
          it.kondisi !== 'Rusak' &&
          (showDemo ? Number(it.is_demo || 0) === 1 : Number(it.is_demo || 0) === 0) &&
          (it.roll_status === 'UTUH' || it.roll_status === 'TERBUKA') &&
          Number(it.length_remaining || 0) > 0
      );
      return activeRolls.length;
    }

    if (modeStok === 'jumlah') {
      try {
        const sjRows = await executeQuery<CountRow>(
          `SELECT COALESCE(SUM(GREATEST(0, jumlah - COALESCE(reserved_qty, 0))), 0) as total FROM stok_jumlah WHERE produk_id = ?${demoPred}`,
          [produkId]
        );
        if (sjRows && sjRows.length > 0 && sjRows[0].total !== undefined) {
          return Number(sjRows[0].total);
        }
      } catch {
        // Fallback below
      }
      return Array.from(memoryStore.stok_jumlah.values())
        .filter((sj) => Number(sj.produk_id) === produkId && (showDemo ? Number(sj.is_demo || 0) === 1 : Number(sj.is_demo || 0) === 0))
        .reduce((acc, sj) => acc + Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0)), 0);
    }

    try {
      const rows = await executeQuery<CountRow>(
        `SELECT COUNT(*) as count FROM item 
         WHERE produk_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')${demoPred}`,
        [produkId]
      );
      if (rows && rows.length > 0) {
        const row = rows[0];
        if (row.count !== undefined && !isNaN(Number(row.count))) {
          return Number(row.count);
        }
        if (row.total !== undefined && row.rusak !== undefined) {
          return Math.max(0, Number(row.total) - Number(row.rusak));
        }
      }
    } catch {
      // Fallback below
    }

    const items = Array.from(memoryStore.item_v2.values()).filter(
      (it) =>
        Number(it.produk_id) === produkId &&
        it.status === 'aktif' &&
        it.kondisi !== 'Rusak' &&
        (showDemo ? Number(it.is_demo || 0) === 1 : Number(it.is_demo || 0) === 0)
    );
    return items.length;
  }

  private static async getCableRollBreakdown(produkId: number): Promise<{
    rollUtuh: number;
    rollTerbuka: number;
    totalMeter: number;
    openRolls: Array<{ kode_id: string; length_remaining: number }>;
  }> {
    const showDemo = await isDemoModeEnabled();
    let rows: Array<{ kode_id: string; roll_status?: string; length_remaining?: number; kondisi?: string }> = [];
    try {
      const dbRows = await executeQuery<any>(
        `SELECT i.*, b.kode as box_kode
         FROM item i
         LEFT JOIN box b ON i.box_id = b.id
         WHERE i.produk_id = ? AND i.status = 'aktif' AND (i.kondisi IS NULL OR i.kondisi != 'Rusak')${demoModeSqlPredicate('i', showDemo)}`,
        [produkId]
      );
      rows = Array.isArray(dbRows) ? dbRows : [];
    } catch {
      rows = Array.from(memoryStore.item_v2.values()).filter(
        (it) =>
          Number(it.produk_id) === produkId &&
          it.status === 'aktif' &&
          it.kondisi !== 'Rusak' &&
          (showDemo ? Number(it.is_demo || 0) === 1 : Number(it.is_demo || 0) === 0)
      );
    }

    let rollUtuh = 0;
    let totalCm = 0;
    const openRolls: Array<{ kode_id: string; length_remaining: number }> = [];
    for (const r of rows) {
      const cm = Math.round(Number(r.length_remaining || 0) * 100);
      const rem = Number((cm / 100).toFixed(2));
      if (r.roll_status === 'UTUH' && rem > 0) {
        rollUtuh++;
        totalCm += cm;
      } else if (r.roll_status === 'TERBUKA' && rem > 0) {
        totalCm += cm;
        openRolls.push({ kode_id: String(r.kode_id), length_remaining: rem });
      }
    }
    return {
      rollUtuh,
      rollTerbuka: openRolls.length,
      totalMeter: Number((totalCm / 100).toFixed(2)),
      openRolls
    };
  }

  private static computeAlertStatus(availableStock: number, res: ThresholdResolution): StockAlertStatus {
    if (availableStock <= 0) return 'HABIS';
    if (availableStock <= res.lowStockThreshold) return 'MENIPIS';
    if (res.isWatchlist && availableStock <= res.earlyWarningThreshold) return 'PERINGATAN_DINI';
    return 'NORMAL';
  }

  private static async buildThresholdMatrixEntry(prod: ProdukSummaryRow): Promise<ThresholdMatrixEntry> {
    const modeStok: 'per_id' | 'jumlah' | 'roll_meter' =
      prod.mode_stok === 'jumlah' || prod.mode_stok === 'roll_meter' ? prod.mode_stok : 'per_id';
    const res = await this.resolveThreshold(prod.id);
    const availableStock = await this.getAvailableStockForProduk(prod.id, modeStok);
    const currentStatus = this.computeAlertStatus(availableStock, res);
    const isCable = modeStok === 'roll_meter';
    const cableBreakdown = isCable ? await this.getCableRollBreakdown(prod.id) : null;

    return {
      produkId: prod.id,
      produkNama: prod.nama,
      kategoriBarang: prod.kategori_barang || 'Barang Habis Pakai',
      jenisNama: prod.jenis_nama || undefined,
      kodeProduk: prod.prefix_id || `PROD-${prod.id}`,
      modeStok,
      availableStock,
      lowStockThreshold: res.lowStockThreshold,
      lowStockSource: res.lowStockSource,
      earlyWarningThreshold: res.earlyWarningThreshold,
      earlyWarningSource: res.earlyWarningSource,
      isWatchlist: res.isWatchlist,
      currentStatus,
      isCable,
      unit: isCable ? 'roll' : (prod.tipe_stok || 'unit'),
      rollUtuh: cableBreakdown?.rollUtuh,
      rollTerbuka: cableBreakdown?.rollTerbuka,
      totalMeter: cableBreakdown?.totalMeter,
      rollLengthDefault: isCable ? (prod.roll_length_default ?? null) : null,
      openRolls: cableBreakdown?.openRolls
    };
  }

  /**
   * 7. Ambil Seluruh Data Resolusi Ambang untuk Seluruh Produk Aktif
   * (Menampilkan sumber: "dari produk" atau "dari global")
   */
  static async getDetailedThresholdMatrix(): Promise<ThresholdMatrixEntry[]> {
    const showDemo = await isDemoModeEnabled();
    const list: ThresholdMatrixEntry[] = [];
    try {
      const prodRows = await executeQuery<ProdukSummaryRow>(
        `SELECT p.*, j.nama as jenis_nama
         FROM produk p
         LEFT JOIN jenis j ON p.jenis_id = j.id
         WHERE p.aktif = 1${demoModeSqlPredicate('p', showDemo)}
         ORDER BY p.nama ASC`
      );
      for (const p of prodRows) {
        list.push(await this.buildThresholdMatrixEntry(p));
      }
      return list;
    } catch {
      const prods = Array.from(memoryStore.produk.values()).filter(
        (p) => (p.aktif === 1 || p.aktif === true) && (showDemo ? Number(p.is_demo || 0) === 1 : Number(p.is_demo || 0) === 0)
      );
      for (const p of prods) {
        const j = memoryStore.jenis.get(p.jenis_id);
        list.push(
          await this.buildThresholdMatrixEntry({
            ...p,
            jenis_nama: j?.nama || ''
          })
        );
      }
    }

    return list;
  }

  /**
   * 8. Evaluasi Status Stok dengan Anti-Duplikat Berbasis Status
   */
  static async evaluateStockAlerts(): Promise<{
    outOfStock: ConsolidatedAlertEntry[];
    lowStock: Array<ConsolidatedAlertEntry & { quantity: number; threshold: number }>;
    earlyWarning: Array<ConsolidatedAlertEntry & { quantity: number; threshold: number }>;
    newAlertsCount: number;
  }> {
    const matrix = await this.getDetailedThresholdMatrix();
    const config = await this.getInternalConfig();

    const outOfStock: ConsolidatedAlertEntry[] = [];
    const lowStock: Array<ConsolidatedAlertEntry & { quantity: number; threshold: number }> = [];
    const earlyWarning: Array<ConsolidatedAlertEntry & { quantity: number; threshold: number }> = [];
    let newAlertsCount = 0;

    for (const item of matrix) {
      const targetId = `produk_${item.produkId}`;
      let statusRecord = localAlertStatuses.get(targetId);
      if (!statusRecord) {
        statusRecord = { current: item.currentStatus, lastSent: null, pending: false };
        localAlertStatuses.set(targetId, statusRecord);
      }

      statusRecord.current = item.currentStatus;

      if (item.currentStatus === 'NORMAL') {
        statusRecord.lastSent = null;
        statusRecord.pending = false;
        continue;
      }

      if (item.currentStatus !== statusRecord.lastSent) {
        statusRecord.pending = true;
        newAlertsCount++;

        const entry: ConsolidatedAlertEntry = {
          sku: item.kodeProduk || `PROD-${item.produkId}`,
          name: item.produkNama,
          quantity: item.availableStock,
          unit: item.unit || 'unit',
          isCable: item.isCable,
          rollUtuh: item.rollUtuh,
          rollTerbukaCount: item.rollTerbuka,
          totalMeter: item.totalMeter,
          rollLengthDefault: item.rollLengthDefault,
          openRolls: item.openRolls
        };

        if (item.currentStatus === 'HABIS' && config.alertOnOutOfStock) {
          outOfStock.push(entry);
        } else if (item.currentStatus === 'MENIPIS' && config.alertOnLowStock) {
          lowStock.push({
            ...entry,
            quantity: item.availableStock,
            threshold: item.lowStockThreshold,
            source: item.lowStockSource
          });
        } else if (item.currentStatus === 'PERINGATAN_DINI' && config.alertOnEarlyWarning) {
          earlyWarning.push({
            ...entry,
            quantity: item.availableStock,
            threshold: item.earlyWarningThreshold,
            source: item.earlyWarningSource
          });
        }
      }
    }

    return { outOfStock, lowStock, earlyWarning, newAlertsCount };
  }

  /**
   * 9. Eksekusi Pengiriman Ringkasan Konsolidasi (Mematuhi Jeda 15 Menit Backend)
   */
  static async dispatchConsolidatedAlert(options?: {
    force?: boolean;
    triggerSource?: string;
    operator?: { id: string; name: string };
    provider?: WhatsAppProvider;
  }): Promise<{
    sent: boolean;
    reason?: string;
    inCooldown?: boolean;
    remainingSeconds?: number;
    message?: string;
    log?: WaDeliveryLogRecord;
  }> {
    const config = await this.getInternalConfig();

    if (!config.isEnabled && !options?.force) {
      return { sent: false, reason: 'ALERT_DISABLED', message: 'Sistem WA Alert sedang dinonaktifkan di konfigurasi.' };
    }

    if (config.activeHoursStart && config.activeHoursEnd && !options?.force) {
      const nowStr = formatWibTimeHHmm(new Date());
      if (nowStr < config.activeHoursStart || nowStr > config.activeHoursEnd) {
        return { sent: false, reason: 'OUTSIDE_ACTIVE_HOURS', message: `Di luar jam aktif pengiriman WIB (${config.activeHoursStart} - ${config.activeHoursEnd}).` };
      }
    }

    const nowMs = Date.now();
    const cooldownMs = config.cooldownMinutes * 60 * 1000;
    if (config.lastSentAt && !options?.force) {
      const lastMs = new Date(config.lastSentAt).getTime();
      const elapsed = nowMs - lastMs;
      if (elapsed < cooldownMs) {
        const remainingSeconds = Math.ceil((cooldownMs - elapsed) / 1000);
        return {
          sent: false,
          inCooldown: true,
          remainingSeconds,
          message: `Jeda pengiriman WhatsApp (${config.cooldownMinutes} menit) masih aktif. Tersisa ${remainingSeconds} detik.`
        };
      }
    }

    const evaluation = await this.evaluateStockAlerts();
    const hasItems = evaluation.outOfStock.length > 0 || evaluation.lowStock.length > 0 || evaluation.earlyWarning.length > 0;

    if (!hasItems && !options?.force) {
      return { sent: false, reason: 'NO_ALERTS', message: 'Tidak ada perubahan status stok yang memerlukan alert.' };
    }

    const formattedMessage = formatConsolidatedStockAlertMessage({
      outOfStock: evaluation.outOfStock,
      lowStock: evaluation.lowStock,
      earlyWarning: evaluation.earlyWarning,
      triggerSource: options?.triggerSource || 'Audit Mutasi Stok FieldOps IT',
      cooldownWindowMinutes: config.cooldownMinutes
    });

    const uniqueRecipients = this.deduplicateRecipients(config.recipients);
    if (uniqueRecipients.length === 0) {
      return { sent: false, reason: 'NO_RECIPIENTS', message: 'Daftar penerima WhatsApp belum diisi.' };
    }

    const targetStr = uniqueRecipients.join(',');
    let logRecord: WaDeliveryLogRecord;
    let responseMessage: string;

    if (options?.provider) {
      const dispatchRes = await this.dispatchThroughGateways(targetStr, formattedMessage, config, options.provider);
      logRecord = await this.recordExternalDeliveryLog({
        trigger_type: options?.triggerSource || 'CONSOLIDATED_ALERT',
        recipients: uniqueRecipients.join(', '),
        message_snippet: formattedMessage.slice(0, 160) + '...',
        summary_counts: JSON.stringify({
          habis: evaluation.outOfStock.length,
          menipis: evaluation.lowStock.length,
          dini: evaluation.earlyWarning.length,
          usedGateway: dispatchRes.usedGateway
        }),
        fonnte_status: dispatchRes.success ? 'SUCCESS' : (dispatchRes.hasAnyToken ? 'FAILED' : 'SIMULATED'),
        fonnte_response: dispatchRes.details,
        operator_id: options?.operator?.id || 'system'
      });
      responseMessage = dispatchRes.success
        ? `Berhasil mengirim pesan ringkasan alert ke ${uniqueRecipients.length} target unik.`
        : `Pengiriman ringkasan alert gagal: ${dispatchRes.details}`;
    } else {
      const queued = await this.enqueueMessageDelivery({
        target: targetStr,
        message: formattedMessage,
        triggerType: options?.triggerSource || 'CONSOLIDATED_ALERT',
        operatorId: options?.operator?.id || 'system',
        configOverride: config,
        summaryCounts: {
          habis: evaluation.outOfStock.length,
          menipis: evaluation.lowStock.length,
          dini: evaluation.earlyWarning.length
        }
      });
      logRecord = queued.log;
      responseMessage = `Ringkasan alert diantrekan (#${queued.queuePosition}) ke ${uniqueRecipients.length} target unik dengan simulasi ketik ${queued.wpm} KPM (~${queued.durationSeconds} dtk).`;
    }

    localWaConfig.lastSentAt = new Date().toISOString();
    try {
      await executeQuery("UPDATE wa_config SET last_sent_at = CURRENT_TIMESTAMP WHERE id = 'main'");
    } catch {
      // Memory store fallback
    }

    for (const record of localAlertStatuses.values()) {
      if (record.pending) {
        record.lastSent = record.current;
        record.pending = false;
      }
    }

    return {
      sent: true,
      message: responseMessage,
      log: logRecord
    };
  }

  static async resetCooldownForTesting(): Promise<void> {
    localWaConfig.lastSentAt = null;
    try {
      await executeQuery("UPDATE wa_config SET last_sent_at = NULL WHERE id = 'main'");
    } catch {
      // Memory fallback
    }
  }

  /**
   * 9b. Evaluasi & Kirim Notifikasi WhatsApp Khusus Kabel (Roll Utuh + Roll Terbuka + Total Meter)
   */
  static async evaluateAndNotifyCable(
    produkId: number,
    opts?: {
      stokMinus?: boolean;
      deficitMeters?: number;
      triggerSource?: string;
      customProvider?: WhatsAppProvider;
      force?: boolean;
    }
  ): Promise<{
    sent: boolean;
    reason?: string;
    inCooldown?: boolean;
    remainingSeconds?: number;
    messageText?: string;
    log?: WaDeliveryLogRecord;
  }> {
    const config = await this.getInternalConfig();
    if (!config.isEnabled && !opts?.force) {
      return { sent: false, reason: 'ALERT_DISABLED' };
    }

    if (config.activeHoursStart && config.activeHoursEnd && !opts?.force) {
      const nowStr = formatWibTimeHHmm(new Date());
      if (nowStr < config.activeHoursStart || nowStr > config.activeHoursEnd) {
        return { sent: false, reason: 'OUTSIDE_ACTIVE_HOURS' };
      }
    }

    const nowMs = Date.now();
    const cooldownMs = config.cooldownMinutes * 60 * 1000;
    if (config.lastSentAt && !opts?.force) {
      const lastMs = new Date(config.lastSentAt).getTime();
      const elapsed = nowMs - lastMs;
      if (elapsed < cooldownMs) {
        const remainingSeconds = Math.ceil((cooldownMs - elapsed) / 1000);
        return { sent: false, inCooldown: true, remainingSeconds };
      }
    }

    const showDemo = await isDemoModeEnabled();
    const prodRows = await executeQuery<ProdukSummaryRow>(
      `SELECT p.*, j.nama as jenis_nama
       FROM produk p
       LEFT JOIN jenis j ON p.jenis_id = j.id
       WHERE p.id = ?${demoModeSqlPredicate('p', showDemo)}`,
      [produkId]
    );
    const prodRow = prodRows?.[0];
    if (!prodRow) {
      return { sent: false, reason: 'PRODUK_NOT_FOUND' };
    }

    const breakdown = await this.getCableRollBreakdown(produkId);
    const availableRolls = breakdown.rollUtuh + breakdown.rollTerbuka;
    const totalMeter = breakdown.totalMeter;
    const threshold = await this.resolveThreshold(produkId);
    const computedStatus = this.computeAlertStatus(availableRolls, threshold);
    const isMinus = Boolean(opts?.stokMinus);

    if (!isMinus && computedStatus === 'NORMAL' && !opts?.force) {
      localAlertStatuses.set(`produk_${produkId}`, { current: 'NORMAL', lastSent: null, pending: false });
      return { sent: false, reason: 'NORMAL' };
    }

    if (!isMinus && !opts?.force) {
      if (computedStatus === 'HABIS' && !config.alertOnOutOfStock) return { sent: false, reason: 'OUT_OF_STOCK_DISABLED' };
      if (computedStatus === 'MENIPIS' && !config.alertOnLowStock) return { sent: false, reason: 'LOW_STOCK_DISABLED' };
      if (computedStatus === 'PERINGATAN_DINI' && !config.alertOnEarlyWarning) {
        return { sent: false, reason: 'EARLY_WARNING_DISABLED' };
      }
      const existingStatus = localAlertStatuses.get(`produk_${produkId}`);
      if (existingStatus && existingStatus.lastSent === computedStatus) {
        return { sent: false, reason: 'DUPLICATE_STATUS' };
      }
    }

    const uniqueRecipients = this.deduplicateRecipients(config.recipients);
    if (uniqueRecipients.length === 0) {
      return { sent: false, reason: 'NO_RECIPIENTS' };
    }

    const statusLabel = isMinus
      ? 'STOK MINUS (DEFISIT)'
      : computedStatus === 'HABIS'
      ? 'STOK KABEL HABIS (0 ROLL)'
      : computedStatus === 'MENIPIS'
      ? 'STOK KABEL MENIPIS'
      : computedStatus === 'PERINGATAN_DINI'
      ? 'PERINGATAN DINI KABEL'
      : 'INFO STOK KABEL';

    const messageText = formatCableStockAlertMessage({
      sku: prodRow.prefix_id || `PROD-${produkId}`,
      name: prodRow.nama || 'Kabel',
      totalMeter,
      rollUtuh: breakdown.rollUtuh,
      rollTerbukaCount: breakdown.rollTerbuka,
      rollLengthDefault: prodRow.roll_length_default ?? null,
      openRolls: breakdown.openRolls,
      threshold:
        computedStatus === 'PERINGATAN_DINI'
          ? threshold.earlyWarningThreshold
          : threshold.lowStockThreshold,
      thresholdSource:
        computedStatus === 'PERINGATAN_DINI'
          ? threshold.earlyWarningSource
          : threshold.lowStockSource,
      statusLabel,
      stokMinus: isMinus,
      deficitMeters: opts?.deficitMeters,
      triggerSource: opts?.triggerSource || 'Mutasi Stok Kabel'
    });

    const targetStr = uniqueRecipients.join(',');
    let logRecord: WaDeliveryLogRecord;

    if (opts?.customProvider) {
      const dispatchRes = await this.dispatchThroughGateways(targetStr, messageText, config, opts.customProvider);
      logRecord = await this.recordExternalDeliveryLog({
        trigger_type: isMinus ? 'CABLE_STOK_MINUS' : 'CABLE_LOW_STOCK',
        recipients: uniqueRecipients.join(', '),
        message_snippet: messageText.slice(0, 180),
        summary_counts: JSON.stringify({
          produkId,
          rollUtuh: breakdown.rollUtuh,
          rollTerbuka: breakdown.rollTerbuka,
          totalMeter,
          stokMinus: isMinus,
          deficitMeters: opts?.deficitMeters || 0,
          usedGateway: dispatchRes.usedGateway
        }),
        fonnte_status: dispatchRes.success ? 'SUCCESS' : (dispatchRes.hasAnyToken ? 'FAILED' : 'SIMULATED'),
        fonnte_response: dispatchRes.details,
        operator_id: 'system'
      });
    } else {
      const queued = await this.enqueueMessageDelivery({
        target: targetStr,
        message: messageText,
        triggerType: isMinus ? 'CABLE_STOK_MINUS' : 'CABLE_LOW_STOCK',
        operatorId: 'system',
        configOverride: config,
        summaryCounts: {
          produkId,
          rollUtuh: breakdown.rollUtuh,
          rollTerbuka: breakdown.rollTerbuka,
          totalMeter,
          stokMinus: isMinus,
          deficitMeters: opts?.deficitMeters || 0
        }
      });
      logRecord = queued.log;
    }

    localWaConfig.lastSentAt = new Date().toISOString();
    localAlertStatuses.set(`produk_${produkId}`, {
      current: isMinus ? 'HABIS' : computedStatus,
      lastSent: isMinus ? 'STOK_MINUS' : computedStatus,
      pending: false
    });

    try {
      await executeQuery("UPDATE wa_config SET last_sent_at = CURRENT_TIMESTAMP WHERE id = 'main'");
    } catch {
      // Memory store fallback
    }

    return {
      sent: true,
      messageText,
      log: logRecord
    };
  }

  /**
   * 10. Pengiriman Pesan Uji Koneksi (Juga Kena Batas 15 Menit)
   */
  static async sendTestMessage(
    targetPhone?: string,
    operator?: { id: string; name: string },
    customProvider?: WhatsAppProvider
  ): Promise<{ success: boolean; message: string; remainingSeconds?: number; details?: string }> {
    const config = await this.getInternalConfig();
    const nowMs = Date.now();
    const cooldownMs = config.cooldownMinutes * 60 * 1000;

    if (config.lastSentAt) {
      const lastMs = new Date(config.lastSentAt).getTime();
      const elapsed = nowMs - lastMs;
      if (elapsed < cooldownMs) {
        const remainingSeconds = Math.ceil((cooldownMs - elapsed) / 1000);
        throw new Error(
          `Batas jeda pengiriman WhatsApp (${config.cooldownMinutes} menit) masih aktif. Mohon tunggu ${remainingSeconds} detik sebelum mengirim pesan uji lagi.`
        );
      }
    }

    const targets = targetPhone
      ? this.deduplicateRecipients([targetPhone])
      : this.deduplicateRecipients(config.recipients);

    if (targets.length === 0) {
      throw new Error('Nomor tujuan atau grup penerima belum diisi.');
    }

    const targetStr = targets.join(',');
    const testMessage = formatTestConnectionMessage(targetStr);
    const typingPlan = calculateTypingSimulation(testMessage, { maxDurationSeconds: 6 });
    const result = await this.dispatchThroughGateways(targetStr, testMessage, config, customProvider, {
      typing: true,
      typingDurationSeconds: typingPlan.durationSeconds,
      typingWpm: typingPlan.wpm
    });

    localWaConfig.lastSentAt = new Date().toISOString();
    try {
      await executeQuery("UPDATE wa_config SET last_sent_at = CURRENT_TIMESTAMP WHERE id = 'main'");
    } catch {
      // Memory store fallback
    }

    await this.recordExternalDeliveryLog({
      trigger_type: 'TEST_MESSAGE',
      recipients: targetStr,
      message_snippet: testMessage.slice(0, 120),
      summary_counts: JSON.stringify({
        usedGateway: result.usedGateway,
        typingWpm: typingPlan.wpm,
        typingDurationSeconds: typingPlan.durationSeconds
      }),
      fonnte_status: result.success ? 'SUCCESS' : (result.hasAnyToken ? 'FAILED' : 'SIMULATED'),
      fonnte_response: result.details,
      operator_id: operator?.id || 'manual'
    });

    return {
      success: result.success,
      message: result.success
        ? `Uji koneksi WhatsApp berhasil dikirim ke ${targets.length} penerima (simulasi ketik ${typingPlan.wpm} KPM)!`
        : result.hasAnyToken
          ? `Uji koneksi WhatsApp gagal: ${result.details}`
          : `Gateway belum dikonfigurasi (${result.details}).`,
      details: result.details
    };
  }

  /**
   * 10b. Pengiriman Uji Khusus Satu Gateway (Khusus Developer - menguji Gateway 1 atau Gateway 2)
   */
  static async sendTestGateway(
    gatewayId: WaGatewayId,
    targetPhone: string | undefined,
    operator: { id: string; name: string },
    customProvider?: WhatsAppProvider
  ): Promise<{ success: boolean; gatewayId: WaGatewayId; message: string; details: string }> {
    const config = await this.getInternalConfig();
    const gw = config.gateways[gatewayId];
    if (!gw) {
      throw new Error(`Gateway "${gatewayId}" tidak ditemukan.`);
    }

    const targets = targetPhone
      ? this.deduplicateRecipients([targetPhone])
      : this.deduplicateRecipients(config.recipients);

    if (targets.length === 0) {
      throw new Error('Isi minimal satu nomor penerima atau masukkan nomor tujuan uji terlebih dahulu.');
    }

    const targetStr = targets.join(',');
    const testMessage = `[UJI ${gw.label.toUpperCase()}] ${formatTestConnectionMessage(targetStr)}`;
    const typingPlan = calculateTypingSimulation(testMessage, { maxDurationSeconds: 6 });
    const provider = customProvider || this.createProviderForGateway(gw);
    const res = await provider.sendMessage(targetStr, testMessage, {
      typing: true,
      typingDurationSeconds: typingPlan.durationSeconds,
      typingWpm: typingPlan.wpm
    });

    if (res.success) {
      this.recordGatewayHealth(true, res.details);
    }

    await this.recordExternalDeliveryLog({
      trigger_type: gatewayId === 'gateway1' ? 'TEST_GATEWAY_1' : 'TEST_GATEWAY_2',
      recipients: targetStr,
      message_snippet: testMessage.slice(0, 140),
      summary_counts: JSON.stringify({
        gatewayId,
        provider: gw.provider,
        typingWpm: typingPlan.wpm,
        typingDurationSeconds: typingPlan.durationSeconds
      }),
      fonnte_status: res.success ? 'SUCCESS' : (gw.apiToken || gw.provider === 'webhook' ? 'FAILED' : 'SIMULATED'),
      fonnte_response: `[${gw.label}] ${res.details}`,
      operator_id: operator.id
    });

    return {
      success: res.success,
      gatewayId,
      message: res.success
        ? `${gw.label} berhasil mengirim pesan uji ke ${targets.length} penerima (simulasi ketik ${typingPlan.wpm} KPM).`
        : `Uji ${gw.label} gagal: ${res.details}`,
      details: res.details
    };
  }

  /**
   * 11. Riwayat Log Pengiriman
   */
  static async getLogs(limit: number = 50): Promise<WaDeliveryLogRecord[]> {
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    const mergedById = new Map<string, WaDeliveryLogRecord>();

    try {
      const rows = await executeQuery<WaDeliveryLogRecord>(
        'SELECT * FROM wa_delivery_logs ORDER BY sent_at DESC LIMIT ?',
        [safeLimit]
      );
      if (Array.isArray(rows)) {
        for (const r of rows) {
          if (r && r.id) {
            mergedById.set(r.id, r);
          }
        }
      }
    } catch (err: unknown) {
      console.warn('[WhatsappAlertService] Gagal membaca wa_delivery_logs dari database (memakai cache memori):', getErrorMessage(err));
    }

    // Gabungkan log memori terbaru agar entri yang gagal tersimpan ke DB tetap terlihat
    for (const local of localLogs) {
      const existing = mergedById.get(local.id);
      if (!existing) {
        mergedById.set(local.id, local);
      } else if (existing.fonnte_status === 'COOLDOWN_QUEUED' && local.fonnte_status !== 'COOLDOWN_QUEUED') {
        mergedById.set(local.id, local);
      }
    }

    return Array.from(mergedById.values())
      .sort((a, b) => {
        const ta = new Date(a.sent_at).getTime();
        const tb = new Date(b.sent_at).getTime();
        return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
      })
      .slice(0, safeLimit);
  }

  /**
   * Ambil satu entri log pengiriman berdasarkan ID (cek memori terlebih dahulu lalu database).
   */
  static async getLogById(id: string): Promise<WaDeliveryLogRecord | null> {
    if (!id) return null;
    const inMem = localLogs.find((item) => item.id === id);
    if (inMem && inMem.fonnte_status !== 'COOLDOWN_QUEUED') {
      return inMem;
    }
    try {
      const rows = await executeQuery<WaDeliveryLogRecord>(
        'SELECT * FROM wa_delivery_logs WHERE id = ? LIMIT 1',
        [id]
      );
      if (Array.isArray(rows) && rows.length > 0) {
        return rows[0];
      }
    } catch {
      // Fallback to memory cache
    }
    return inMem || null;
  }

  /**
   * 12. Metode Penentuan "Segera Menipis" yang Ekstensibel
   */
  static estimateDaysRemaining(stokTersedia: number, rataRataPemakaianHarian: number): number | null {
    if (rataRataPemakaianHarian <= 0) return null;
    return Math.floor(stokTersedia / rataRataPemakaianHarian);
  }
}
