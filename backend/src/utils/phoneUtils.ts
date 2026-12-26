/**
 * Phone Number Normalization, Validation & Per-Gateway Format Translation Utilities
 * FieldOps IT (WhatsApp OTP / Notifications / Alerts)
 */

export type WaPhoneFormat = '08' | '62' | '+62';

export function normalizeWaPhoneFormat(raw: unknown): WaPhoneFormat {
  if (raw === '62' || raw === '+62' || raw === '08') return raw;
  return '08';
}

export function normalizeWhatsAppPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Hapus spasi, tanda hubung, titik, tanda kurung, dan simbol +
  let digits = trimmed.replace(/[\s\-().+]/g, '');
  if (!/^\d+$/.test(digits)) return null;

  // Normalisasi awalan internasional 0062 -> 62
  if (digits.startsWith('0062')) {
    digits = digits.slice(2);
  }

  // Normalisasi awalan Indonesia: 08xx -> 628xx, 8xx -> 628xx
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8') && digits.length >= 8 && digits.length <= 13) {
    digits = `62${digits}`;
  }

  // Rentang panjang standar E.164 untuk nomor WhatsApp
  if (digits.length < 9 || digits.length > 15) return null;
  return digits;
}

export function isValidWhatsAppPhone(raw: unknown): boolean {
  return normalizeWhatsAppPhone(raw) !== null;
}

/**
 * Translate a single WhatsApp recipient (or group ID) into the gateway's expected format.
 * Group IDs (e.g. `120363...@g.us`) are preserved untouched.
 */
export function formatSingleRecipientForGateway(rawTarget: string, format: WaPhoneFormat = '08'): string {
  const trimmed = String(rawTarget || '').trim();
  if (!trimmed) return '';

  // Pertahankan ID grup WhatsApp atau JID khusus apa adanya
  if (trimmed.includes('@g.us') || trimmed.includes('@s.whatsapp.net') || trimmed.includes('@newsletter') || trimmed.includes('@lid')) {
    return trimmed;
  }

  const normalized = normalizeWhatsAppPhone(trimmed);
  if (!normalized) {
    return trimmed;
  }

  // Khusus nomor Indonesia (awalan 62) dapat diterjemahkan bebas antar 08 / 62 / +62
  if (normalized.startsWith('62')) {
    const subscriber = normalized.slice(2);
    if (format === '08') return `0${subscriber}`;
    if (format === '+62') return `+62${subscriber}`;
    return `62${subscriber}`;
  }

  // Nomor luar negeri: tambahkan '+' jika format '+62' diminta, jika tidak biarkan digit E.164
  return format === '+62' ? `+${normalized}` : normalized;
}

/**
 * Translate a single target or comma-separated recipient list into the gateway's expected format.
 */
export function formatWhatsAppPhoneForGateway(rawTargets: string, format: WaPhoneFormat = '08'): string {
  const parts = String(rawTargets || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return '';
  return parts.map((p) => formatSingleRecipientForGateway(p, format)).join(',');
}
