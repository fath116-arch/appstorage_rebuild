/**
 * Client-side WhatsApp Phone Normalization & Formatting Utilities
 */

export function normalizeWhatsAppPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let digits = trimmed.replace(/[\s\-().+]/g, '');
  if (!/^\d+$/.test(digits)) return null;

  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8') && digits.length >= 8 && digits.length <= 13) {
    digits = `62${digits}`;
  }

  if (digits.length < 9 || digits.length > 15) return null;
  return digits;
}

export function formatWhatsAppPhoneDisplay(phone?: string | null): string {
  const normalized = phone ? normalizeWhatsAppPhone(phone) : null;
  if (!normalized) return '';
  return `+${normalized}`;
}
