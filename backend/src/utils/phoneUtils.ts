/**
 * Phone Number Normalization & Validation Utilities (WhatsApp OTP / Notifications)
 */

export function normalizeWhatsAppPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Hapus spasi, tanda hubung, titik, tanda kurung, dan simbol +
  let digits = trimmed.replace(/[\s\-().+]/g, '');
  if (!/^\d+$/.test(digits)) return null;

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
