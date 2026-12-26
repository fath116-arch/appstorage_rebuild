/**
 * WhatsApp Gateway Provider Implementation (Fonnte, Wablas, & Custom Webhook)
 * FieldOps IT Inventory
 * - Strict JSON response parsing (prevents HTTP 200 status:false false positives)
 * - Native typing indicator & duration for Fonnte
 * - Flexible auth headers & typing metadata for Custom Webhooks
 * - Outbound URL safety validation
 */

import { getErrorMessage } from '../../utils/errorUtils';
import { formatWhatsAppPhoneForGateway, normalizeWaPhoneFormat, WaPhoneFormat } from '../../utils/phoneUtils';
import { SendMessageOptions, SendResult, WaWebhookAuthMode, WhatsAppProvider } from './provider';
import { validateExternalWebhookUrl } from './typingQueue';

export type WaGatewayProviderType = 'fonnte' | 'wablas' | 'webhook';

export interface ProviderExtraConfig {
  webhookAuthMode?: WaWebhookAuthMode;
  webhookHeaderName?: string;
  phoneFormat?: WaPhoneFormat;
}

interface ParsedGatewayBody {
  status?: unknown;
  success?: unknown;
  ok?: unknown;
  reason?: unknown;
  message?: unknown;
  error?: unknown;
}

function tryParseJson(raw: string): ParsedGatewayBody | null {
  const trimmed = raw.trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as ParsedGatewayBody;
    }
  } catch {
    return null;
  }
  return null;
}

function pickDetailReason(parsed: ParsedGatewayBody): string | null {
  for (const candidate of [parsed.reason, parsed.message, parsed.error]) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return null;
}

function evaluateGatewayResponse(
  providerType: WaGatewayProviderType,
  httpOk: boolean,
  httpStatus: number,
  rawText: string
): { success: boolean; reasonSummary?: string } {
  const parsed = tryParseJson(rawText);

  if (!httpOk) {
    return {
      success: false,
      reasonSummary: parsed ? pickDetailReason(parsed) || `HTTP ${httpStatus}` : `HTTP ${httpStatus}`
    };
  }

  if (!parsed) {
    return { success: true };
  }

  if (providerType === 'fonnte' || providerType === 'wablas') {
    if (parsed.status === false || String(parsed.status).toLowerCase() === 'false') {
      return {
        success: false,
        reasonSummary: pickDetailReason(parsed) || `${providerType.toUpperCase()} mengembalikan status: false`
      };
    }
    return { success: true };
  }

  // Custom webhook JSON response evaluation
  if (
    parsed.status === false ||
    String(parsed.status).toLowerCase() === 'false' ||
    parsed.success === false ||
    parsed.ok === false
  ) {
    return {
      success: false,
      reasonSummary: pickDetailReason(parsed) || 'Webhook mengembalikan status gagal'
    };
  }

  if (typeof parsed.error === 'string' && parsed.error.trim() && parsed.success !== true && parsed.status !== true) {
    return {
      success: false,
      reasonSummary: parsed.error.trim()
    };
  }

  return { success: true };
}

function sanitizeHeaderName(raw?: string): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return 'X-API-Key';
  return /^[A-Za-z0-9-]+$/.test(cleaned) ? cleaned : 'X-API-Key';
}

export class FonnteProvider implements WhatsAppProvider {
  private apiUrl: string;
  private apiToken: string;
  private providerType: WaGatewayProviderType;
  private webhookAuthMode: WaWebhookAuthMode;
  private webhookHeaderName: string;
  private phoneFormat: WaPhoneFormat;

  constructor(
    apiUrl?: string,
    apiToken?: string,
    providerType: WaGatewayProviderType = 'fonnte',
    extra?: ProviderExtraConfig
  ) {
    this.apiUrl = (apiUrl || process.env.WHATSAPP_API_URL || 'https://api.fonnte.com/send').trim();
    this.apiToken = (apiToken !== undefined ? apiToken : process.env.WHATSAPP_API_TOKEN || '').trim();
    this.providerType = providerType;
    this.webhookAuthMode = extra?.webhookAuthMode || 'bearer';
    this.webhookHeaderName = sanitizeHeaderName(extra?.webhookHeaderName);
    this.phoneFormat = normalizeWaPhoneFormat(extra?.phoneFormat);
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (!this.apiToken) return headers;

    if (this.providerType === 'webhook') {
      if (this.webhookAuthMode === 'none') {
        return headers;
      }
      if (this.webhookAuthMode === 'raw') {
        headers['Authorization'] = this.apiToken;
      } else if (this.webhookAuthMode === 'x-api-key') {
        headers[this.webhookHeaderName] = this.apiToken;
      } else {
        headers['Authorization'] = this.apiToken.toLowerCase().startsWith('bearer ')
          ? this.apiToken
          : `Bearer ${this.apiToken}`;
      }
      return headers;
    }

    headers['Authorization'] = this.apiToken;
    return headers;
  }

  private buildPayload(to: string, text: string, options?: SendMessageOptions): Record<string, unknown> {
    const typingEnabled = Boolean(options?.typing);
    const typingSeconds =
      typeof options?.typingDurationSeconds === 'number' && options.typingDurationSeconds > 0
        ? Math.round(options.typingDurationSeconds)
        : 0;
    const typingWpm =
      typeof options?.typingWpm === 'number' && options.typingWpm > 0
        ? Math.round(options.typingWpm)
        : undefined;

    if (this.providerType === 'wablas') {
      return {
        phone: to,
        message: text
      };
    }

    if (this.providerType === 'webhook') {
      return {
        to,
        target: to,
        phone: to,
        message: text,
        text,
        source: 'fieldops-it',
        typing: typingEnabled,
        typingDurationSeconds: typingEnabled ? typingSeconds : 0,
        typingWpm: typingEnabled ? typingWpm : undefined
      };
    }

    // Fonnte official API send payload with native typing indicator & duration
    const payload: Record<string, unknown> = {
      target: to,
      message: text
    };
    if (typingEnabled) {
      payload.typing = true;
      if (typingSeconds > 0) {
        payload.duration = typingSeconds;
      }
    }
    return payload;
  }

  async sendMessage(to: string, text: string, options?: SendMessageOptions): Promise<SendResult> {
    if (!this.apiToken && this.providerType !== 'webhook') {
      return {
        success: false,
        isConfigError: true,
        details: `Token API ${this.providerType.toUpperCase()} belum dikonfigurasi di env/database.`
      };
    }

    const urlCheck = validateExternalWebhookUrl(this.apiUrl);
    if (!urlCheck.valid) {
      return {
        success: false,
        isConfigError: true,
        details: urlCheck.reason || `URL endpoint gateway (${this.providerType}) tidak valid.`
      };
    }

    const controller = new AbortController();
    const typingWaitMs =
      this.providerType === 'fonnte' && options?.typing && options?.typingDurationSeconds
        ? Math.round(options.typingDurationSeconds * 1000)
        : 0;
    const timeoutMs = Math.max(25000, typingWaitMs + 20000);
    const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const formattedTarget = formatWhatsAppPhoneForGateway(to, this.phoneFormat);
      const headers = this.buildHeaders();
      const payload = this.buildPayload(formattedTarget, text, options);

      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      const rawText = await response.text();
      const evaluated = evaluateGatewayResponse(this.providerType, response.ok, response.status, rawText);
      const compactBody = rawText.length > 350 ? `${rawText.slice(0, 350)}...` : rawText;
      const usedNativeTyping = this.providerType === 'fonnte' && Boolean(options?.typing);
      const targetMeta = `target:${formattedTarget} (${this.phoneFormat})`;

      return {
        success: evaluated.success,
        httpStatus: response.status,
        usedNativeTyping,
        details: evaluated.success
          ? `${this.providerType.toUpperCase()} OK (${response.status}, ${targetMeta}): ${compactBody}`
          : `${this.providerType.toUpperCase()} GAGAL (${response.status}, ${targetMeta}${evaluated.reasonSummary ? ` - ${evaluated.reasonSummary}` : ''}): ${compactBody}`
      };
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        success: false,
        details: isTimeout
          ? `Timeout menghubungi ${this.providerType.toUpperCase()} API setelah ${Math.round(timeoutMs / 1000)} detik.`
          : `HTTP Connection Error ke ${this.providerType.toUpperCase()} API: ${msg}`
      };
    } finally {
      clearTimeout(timeoutHandle);
    }
  }
}
