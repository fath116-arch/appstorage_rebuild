/**
 * WhatsApp Human Typing Simulation (60-84 WPM), Safe URL Validation,
 * OTP Redaction, and Serialized FIFO Background Delivery Queue.
 */

import { getErrorMessage } from '../../utils/errorUtils';

export const DEFAULT_TYPING_MIN_WPM = 60;
export const DEFAULT_TYPING_MAX_WPM = 84;
export const MIN_TYPING_SECONDS = 2;
export const MAX_OTP_TYPING_SECONDS = 45;
export const MAX_GENERAL_TYPING_SECONDS = 60;
export const DEFAULT_INTER_MESSAGE_MIN_MS = 2000;
export const DEFAULT_INTER_MESSAGE_MAX_MS = 4000;

export interface TypingPlan {
  wordCount: number;
  wpm: number;
  durationSeconds: number;
  durationMs: number;
}

/**
 * Count human-readable words in a WhatsApp message.
 * Falls back to character-based estimate (5 chars/word) if message has very few spaces.
 */
export function countMessageWords(text: string): number {
  const cleaned = String(text || '').trim();
  if (!cleaned) return 0;
  const whitespaceWords = cleaned.split(/\s+/).filter(Boolean).length;
  const charEstimate = Math.ceil(cleaned.length / 5);
  return Math.max(1, Math.min(Math.max(whitespaceWords, Math.round(charEstimate * 0.7)), Math.max(whitespaceWords, charEstimate)));
}

/**
 * Calculate realistic human typing duration at 60-84 words per minute (60-80+ WPM).
 */
export function calculateTypingSimulation(
  text: string,
  options?: {
    isOtp?: boolean;
    minWpm?: number;
    maxWpm?: number;
    maxDurationSeconds?: number;
    randomFn?: () => number;
  }
): TypingPlan {
  const rand = options?.randomFn ?? Math.random;
  const minWpm = options?.minWpm ?? DEFAULT_TYPING_MIN_WPM;
  const maxWpm = options?.maxWpm ?? DEFAULT_TYPING_MAX_WPM;
  const maxSeconds =
    options?.maxDurationSeconds ?? (options?.isOtp ? MAX_OTP_TYPING_SECONDS : MAX_GENERAL_TYPING_SECONDS);

  const wordCount = countMessageWords(text);
  const wpm = Math.round(minWpm + rand() * Math.max(0, maxWpm - minWpm));
  const rawSeconds = wordCount > 0 && wpm > 0 ? (wordCount / wpm) * 60 : MIN_TYPING_SECONDS;

  // Natural +/- 10% rhythm jitter
  const jitterFactor = 0.9 + rand() * 0.2;
  const clampedSeconds = Math.max(
    MIN_TYPING_SECONDS,
    Math.min(maxSeconds, Math.round(rawSeconds * jitterFactor))
  );

  return {
    wordCount,
    wpm,
    durationSeconds: clampedSeconds,
    durationMs: clampedSeconds * 1000
  };
}

/**
 * Redact 6-digit OTP verification codes before storing snippets in delivery logs.
 */
export function redactOtpInMessage(text: string): string {
  return String(text || '')
    .replace(/(Kode verifikasi Anda adalah:\s*\*?)\d{6}(\*?)/gi, '$1******$2')
    .replace(/(OTP[:\s]+\*?)\d{6}(\*?)/gi, '$1******$2');
}

function isPrivateOrLoopbackIpv4(host: string): boolean {
  const parts = host.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

/**
 * Validate outbound WhatsApp / Webhook URL to prevent requests to loopback,
 * private networks, metadata services, or non-HTTP(S) schemes.
 */
export function validateExternalWebhookUrl(rawUrl: string): { valid: boolean; reason?: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, reason: 'URL endpoint gateway belum diisi.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Format URL endpoint gateway tidak valid.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, reason: 'URL endpoint gateway hanya boleh menggunakan protokol http:// atau https://.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) {
    return { valid: false, reason: 'Hostname URL endpoint gateway tidak valid.' };
  }

  if (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname === '::' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.startsWith('fc') ||
    hostname.startsWith('fd') ||
    hostname.startsWith('fe80:') ||
    hostname === 'metadata.google.internal' ||
    isPrivateOrLoopbackIpv4(hostname)
  ) {
    return {
      valid: false,
      reason: 'URL endpoint gateway tidak boleh mengarah ke alamat loopback, jaringan privat, atau metadata internal.'
    };
  }

  return { valid: true };
}

export function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

interface QueuedTask {
  id: string;
  label: string;
  run: () => Promise<void>;
}

/**
 * Serialized FIFO background queue to prevent burst messaging and simulate
 * natural human pacing between outgoing WhatsApp messages.
 */
export class WhatsAppTypingQueue {
  private tasks: QueuedTask[] = [];
  private isProcessing = false;
  private lastFinishedAtMs = 0;
  private sleepFn: (ms: number) => Promise<void>;
  private minGapMs: number;
  private maxGapMs: number;
  private randomFn: () => number;

  constructor(options?: {
    sleepFn?: (ms: number) => Promise<void>;
    minGapMs?: number;
    maxGapMs?: number;
    randomFn?: () => number;
  }) {
    this.sleepFn = options?.sleepFn ?? defaultSleep;
    this.minGapMs = options?.minGapMs ?? DEFAULT_INTER_MESSAGE_MIN_MS;
    this.maxGapMs = options?.maxGapMs ?? DEFAULT_INTER_MESSAGE_MAX_MS;
    this.randomFn = options?.randomFn ?? Math.random;
  }

  getPendingCount(): number {
    return this.tasks.length + (this.isProcessing ? 1 : 0);
  }

  enqueue(task: QueuedTask): number {
    this.tasks.push(task);
    const position = this.tasks.length + (this.isProcessing ? 1 : 0);
    if (!this.isProcessing) {
      void this.drain();
    }
    return position;
  }

  /**
   * Wait until all currently queued tasks finish (useful in tests).
   */
  async waitForIdle(): Promise<void> {
    while (this.isProcessing || this.tasks.length > 0) {
      await defaultSleep(15);
    }
  }

  private async drain(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      while (this.tasks.length > 0) {
        const next = this.tasks.shift();
        if (!next) continue;

        if (this.lastFinishedAtMs > 0 && this.maxGapMs > 0) {
          const gapMs = Math.round(
            this.minGapMs + this.randomFn() * Math.max(0, this.maxGapMs - this.minGapMs)
          );
          const elapsed = Date.now() - this.lastFinishedAtMs;
          if (elapsed < gapMs) {
            await this.sleepFn(gapMs - elapsed);
          }
        }

        try {
          await next.run();
        } catch (err: unknown) {
          console.warn(`[WhatsAppQueue] Gagal memproses tugas "${next.label}":`, getErrorMessage(err));
        } finally {
          this.lastFinishedAtMs = Date.now();
        }
      }
    } finally {
      this.isProcessing = false;
    }
  }
}

export const whatsappDeliveryQueue = new WhatsAppTypingQueue();
