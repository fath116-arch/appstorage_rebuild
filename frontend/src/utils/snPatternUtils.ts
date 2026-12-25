/**
 * SN Pattern Utility & Converter
 * FieldOps IT Inventory - UPDATE 2
 * Simple Pattern format (#, A, ?, *), Sample Generator, Pattern Validation & Normalizer
 */

export interface SNPattern {
  id: string;
  nama: string;
  pola_sederhana: string;
  contoh_sn: string;
  pola_regex: string;
  is_advanced?: boolean;
  aktif: boolean;
  auto_uppercase?: boolean;
  strip_spaces?: boolean;
  strip_prefixes?: boolean;
  dibuat_pada?: string;
  diperbarui_pada?: string;
}

/**
 * Default initial SN patterns seeded in system
 */
export const DEFAULT_SN_PATTERNS: SNPattern[] = [
  {
    id: 'pat-tplink',
    nama: 'TP-Link Router (EN020-F5)',
    pola_sederhana: '#############',
    contoh_sn: '3213067005147',
    pola_regex: '^[0-9]{13}$',
    is_advanced: false,
    aktif: true,
    auto_uppercase: true,
    strip_spaces: true,
    strip_prefixes: true
  },
  {
    id: 'pat-fiberhome',
    nama: 'FiberHome ONU / Modem',
    pola_sederhana: 'FHTT########',
    contoh_sn: 'FHTT12345678',
    pola_regex: '^FHTT[0-9A-Z]{8}$',
    is_advanced: false,
    aktif: true,
    auto_uppercase: true,
    strip_spaces: true,
    strip_prefixes: true
  },
  {
    id: 'pat-zte',
    nama: 'ZTE Router / ONU',
    pola_sederhana: 'ZTEG########',
    contoh_sn: 'ZTEG12345678',
    pola_regex: '^ZTEG[0-9A-Z]{8}$',
    is_advanced: false,
    aktif: true,
    auto_uppercase: true,
    strip_spaces: true,
    strip_prefixes: true
  },
  {
    id: 'pat-huawei',
    nama: 'Huawei ONU / Router',
    pola_sederhana: '48575443########',
    contoh_sn: '4857544312345678',
    pola_regex: '^48575443[0-9A-Z]{8}$',
    is_advanced: false,
    aktif: true,
    auto_uppercase: true,
    strip_spaces: true,
    strip_prefixes: true
  }
];

/**
 * 1. Convert simple pattern string to regex pattern
 * Symbols:
 * # -> 1 digit [0-9]
 * A -> 1 uppercase letter [A-Z]
 * ? -> 1 letter/digit [a-zA-Z0-9]
 * * -> 0 or more any characters .*
 * others -> literal escaped
 */
export function convertSimplePatternToRegex(simplePattern: string): string {
  if (!simplePattern || !simplePattern.trim()) return '^.*$';

  let regex = '^';
  let i = 0;
  const str = simplePattern.trim();

  while (i < str.length) {
    const char = str[i];

    if (char === '#') {
      let count = 0;
      while (i < str.length && str[i] === '#') {
        count++;
        i++;
      }
      regex += count === 1 ? '[0-9]' : `[0-9]{${count}}`;
      continue;
    }

    if (char === 'A') {
      let count = 0;
      while (i < str.length && str[i] === 'A') {
        count++;
        i++;
      }
      regex += count === 1 ? '[A-Z]' : `[A-Z]{${count}}`;
      continue;
    }

    if (char === '?') {
      let count = 0;
      while (i < str.length && str[i] === '?') {
        count++;
        i++;
      }
      regex += count === 1 ? '[a-zA-Z0-9]' : `[a-zA-Z0-9]{${count}}`;
      continue;
    }

    if (char === '*') {
      regex += '.*';
      i++;
      continue;
    }

    if (/[.*+?^${}()|[\]\\-]/i.test(char)) {
      regex += '\\' + char;
    } else {
      regex += char;
    }
    i++;
  }

  regex += '$';
  return regex;
}

/**
 * 2. Generate simple pattern from sample SN string ("Buat pola dari contoh")
 */
export function generateSimplePatternFromSample(sampleSN: string): string {
  if (!sampleSN) return '';
  const trimmed = sampleSN.trim();
  let pattern = '';

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (/[0-9]/.test(ch)) {
      pattern += '#';
    } else if (/[a-zA-Z]/.test(ch)) {
      pattern += 'A';
    } else {
      pattern += ch;
    }
  }

  return pattern;
}

/**
 * 3. Validate if sample SN matches pattern/regex
 */
export function validatePatternMatch(sampleSN: string, regexStr: string): boolean {
  if (!sampleSN || !regexStr) return false;
  try {
    const reg = new RegExp(regexStr, 'i');
    return reg.test(sampleSN.trim());
  } catch {
    return false;
  }
}

/**
 * 4. Normalisasi SN
 */
export function normalizeSNString(
  rawSN: string,
  options?: { auto_uppercase?: boolean; strip_spaces?: boolean; strip_prefixes?: boolean }
): string {
  if (!rawSN) return '';
  let result = rawSN.replace(/[\x00-\x1F\x7F]/g, '').trim();

  if (options?.strip_prefixes ?? true) {
    result = result.replace(/^(?:S\/N|SN|SERIAL\s*NO|SERIAL)[:\s-]*/i, '').trim();
  }

  if (options?.strip_spaces ?? true) {
    result = result.replace(/\s+/g, '');
  }

  if (options?.auto_uppercase ?? true) {
    result = result.toUpperCase();
  }

  return result;
}

export type PatternTokenMode = 'fixed' | 'digit' | 'upper' | 'alnum';

export interface PatternToken {
  char: string;
  mode: PatternTokenMode;
}

const SIMPLE_SPECIAL_CHARS = new Set(['#', 'A', '?', '*']);

function escapeRegexLiteral(char: string): string {
  return /[.*+?^${}()|[\]\\-]/.test(char) ? `\\${char}` : char;
}

/**
 * 5. Bangun token per karakter dari contoh SN dengan panjang awalan tetap opsional
 */
export function buildPatternTokensFromSample(
  sampleSN: string,
  fixedPrefixLength: number = 0,
  dynamicAlnum: boolean = false
): PatternToken[] {
  const chars = Array.from(sampleSN.trim());
  const clampedPrefix = Math.max(0, Math.min(chars.length, Math.floor(fixedPrefixLength)));

  return chars.map((char, index) => {
    if (index < clampedPrefix) {
      return { char, mode: 'fixed' };
    }
    if (/[0-9]/.test(char)) {
      return { char, mode: dynamicAlnum ? 'alnum' : 'digit' };
    }
    if (/[a-zA-Z]/.test(char)) {
      return { char, mode: dynamicAlnum ? 'alnum' : 'upper' };
    }
    return { char, mode: 'fixed' };
  });
}

/**
 * 6. Deteksi apakah token tetap bentrok dengan simbol format sederhana (#, A, ?, *)
 *    Contoh: awalan "ALCL" memakai huruf kapital 'A' yang akan berubah menjadi [A-Z] di format sederhana.
 */
export function tokensRequireAdvancedRegex(tokens: PatternToken[]): boolean {
  return tokens.some((token) => token.mode === 'fixed' && SIMPLE_SPECIAL_CHARS.has(token.char));
}

/**
 * 7. Ubah daftar token menjadi string format sederhana (#, A, ?, atau karakter tetap)
 */
export function tokensToSimplePattern(tokens: PatternToken[]): string {
  return tokens
    .map((token) => {
      if (token.mode === 'digit') return '#';
      if (token.mode === 'upper') return 'A';
      if (token.mode === 'alnum') return '?';
      return token.char;
    })
    .join('');
}

/**
 * 8. Ubah daftar token menjadi regex presisi (mengunci karakter tetap secara literal termasuk 'A')
 */
export function tokensToRegex(tokens: PatternToken[]): string {
  if (tokens.length === 0) return '^.*$';

  const parts: Array<{ expr: string; count: number; compressible: boolean }> = [];
  for (const token of tokens) {
    let expr: string;
    let compressible = true;
    if (token.mode === 'digit') {
      expr = '[0-9]';
    } else if (token.mode === 'upper') {
      expr = '[A-Z]';
    } else if (token.mode === 'alnum') {
      expr = '[a-zA-Z0-9]';
    } else {
      expr = escapeRegexLiteral(token.char);
      compressible = false;
    }

    const last = parts[parts.length - 1];
    if (compressible && last && last.compressible && last.expr === expr) {
      last.count += 1;
    } else {
      parts.push({ expr, count: 1, compressible });
    }
  }

  return `^${parts.map((p) => (p.count > 1 ? `${p.expr}{${p.count}}` : p.expr)).join('')}$`;
}

/**
 * 9. Ganti mode aturan satu karakter saat pengguna mengklik ubin karakter
 */
export function cycleTokenMode(token: PatternToken): PatternToken {
  const isDigit = /[0-9]/.test(token.char);
  const isLetter = /[a-zA-Z]/.test(token.char);

  if (isDigit) {
    const order: PatternTokenMode[] = ['fixed', 'digit', 'alnum'];
    const nextIdx = (order.indexOf(token.mode) + 1) % order.length;
    return { ...token, mode: order[nextIdx] };
  }

  if (isLetter) {
    const order: PatternTokenMode[] = ['fixed', 'upper', 'alnum'];
    const nextIdx = (order.indexOf(token.mode) + 1) % order.length;
    return { ...token, mode: order[nextIdx] };
  }

  return { ...token, mode: token.mode === 'fixed' ? 'alnum' : 'fixed' };
}

