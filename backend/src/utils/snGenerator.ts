/**
 * Template-based Serial Number (SN) generator for Auto Generate SN products.
 *
 * Supports both:
 * 1) Canonical regex patterns stored in `produk.pola_id` / `sn_patterns.pola_regex`
 *    (e.g. `^ALCL[0-9]{8}$`, `^FHTT[0-9A-Z]{8}$`, `^[0-9]{13}$`, `^SN\-[0-9]{4}[A-Z]{2}$`)
 * 2) Simple shorthand patterns (`#` = digit, `A` = uppercase letter, `?` = alphanumeric, `*` = 4-digit seq)
 *
 * Guarantees fixed literal segments are preserved verbatim (including literal `'A'` inside regex prefixes like `ALCL`),
 * while dynamic slots are filled with random/sequential characters unique against the provided `existingSet`.
 */

import crypto from 'node:crypto';

const DIGITS = '0123456789';
const UPPER_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER_LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const ALPHANUMERIC = `${DIGITS}${UPPER_LETTERS}`;

interface CompiledToken {
  kind: 'literal' | 'pool' | 'seq';
  value: string;
  min: number;
  max: number;
}

function randomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  return crypto.randomInt(0, maxExclusive);
}

function pickFromPool(pool: string): string {
  if (!pool) return '0';
  return pool[randomInt(pool.length)] ?? '0';
}

function expandCharClass(rawClass: string): string {
  const result: string[] = [];
  let i = 0;
  const content = rawClass.startsWith('^') ? '' : rawClass;
  if (!content) {
    return ALPHANUMERIC;
  }

  while (i < content.length) {
    const ch = content[i];
    if (ch === '\\' && i + 1 < content.length) {
      const next = content[i + 1];
      if (next === 'd') {
        result.push(...DIGITS.split(''));
      } else if (next === 'w') {
        result.push(...ALPHANUMERIC.split(''));
      } else {
        result.push(next);
      }
      i += 2;
      continue;
    }

    if (i + 2 < content.length && content[i + 1] === '-') {
      const startCode = ch.charCodeAt(0);
      const endCode = content[i + 2].charCodeAt(0);
      if (endCode >= startCode && endCode - startCode <= 128) {
        for (let c = startCode; c <= endCode; c += 1) {
          result.push(String.fromCharCode(c));
        }
        i += 3;
        continue;
      }
    }

    result.push(ch);
    i += 1;
  }

  const deduped = Array.from(new Set(result)).join('');
  return deduped.length > 0 ? deduped : ALPHANUMERIC;
}

function parseQuantifier(source: string, startIndex: number): { min: number; max: number; nextIndex: number } {
  const ch = source[startIndex];
  if (!ch) return { min: 1, max: 1, nextIndex: startIndex };

  if (ch === '?') {
    return { min: 0, max: 1, nextIndex: startIndex + 1 };
  }
  if (ch === '+') {
    return { min: 1, max: 4, nextIndex: startIndex + 1 };
  }
  if (ch === '*') {
    return { min: 0, max: 4, nextIndex: startIndex + 1 };
  }
  if (ch === '{') {
    const closeIdx = source.indexOf('}', startIndex + 1);
    if (closeIdx > startIndex + 1) {
      const body = source.slice(startIndex + 1, closeIdx).trim();
      const exactMatch = /^(\d+)$/.exec(body);
      if (exactMatch) {
        const n = Math.min(Math.max(parseInt(exactMatch[1], 10), 0), 32);
        return { min: n, max: n, nextIndex: closeIdx + 1 };
      }
      const rangeMatch = /^(\d+),(\d*)$/.exec(body);
      if (rangeMatch) {
        const min = Math.min(Math.max(parseInt(rangeMatch[1], 10), 0), 32);
        const rawMax = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : Math.max(min, 8);
        const max = Math.min(Math.max(rawMax, min), 32);
        return { min, max, nextIndex: closeIdx + 1 };
      }
    }
  }
  return { min: 1, max: 1, nextIndex: startIndex };
}

function looksLikeRegexPattern(pattern: string): boolean {
  return (
    pattern.startsWith('^') ||
    pattern.endsWith('$') ||
    /\[[^\]]+\]/.test(pattern) ||
    /\{\d+(?:,\d*)?\}/.test(pattern) ||
    /\\[dDwWsS\-\.\[\]\(\)\+\*\?]/.test(pattern) ||
    pattern.includes('|')
  );
}

function pickFirstAlternative(pattern: string): string {
  // Choose first top-level branch if pattern contains alternation `A|B` outside brackets/groups.
  let depthBracket = 0;
  let depthParen = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '[') depthBracket += 1;
    else if (ch === ']' && depthBracket > 0) depthBracket -= 1;
    else if (ch === '(' && depthBracket === 0) depthParen += 1;
    else if (ch === ')' && depthBracket === 0 && depthParen > 0) depthParen -= 1;
    else if (ch === '|' && depthBracket === 0 && depthParen === 0) {
      return pattern.slice(0, i);
    }
  }
  return pattern;
}

function compileRegexTokens(rawPattern: string): CompiledToken[] {
  let source = pickFirstAlternative(rawPattern.trim());
  if (source.startsWith('^')) source = source.slice(1);
  if (source.endsWith('$') && !source.endsWith('\\$')) source = source.slice(0, -1);

  const tokens: CompiledToken[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source[i];

    // Strip non-capturing/capturing group wrappers while keeping inner tokens
    if (ch === '(') {
      let depth = 1;
      let j = i + 1;
      while (j < source.length && depth > 0) {
        if (source[j] === '\\') {
          j += 2;
          continue;
        }
        if (source[j] === '(') depth += 1;
        else if (source[j] === ')') depth -= 1;
        j += 1;
      }
      if (depth === 0) {
        let inner = source.slice(i + 1, j - 1);
        if (inner.startsWith('?:')) inner = inner.slice(2);
        inner = pickFirstAlternative(inner);
        const quant = parseQuantifier(source, j);
        const innerTokens = compileRegexTokens(inner);
        for (let r = 0; r < quant.min; r += 1) {
          tokens.push(...innerTokens);
        }
        i = quant.nextIndex;
        continue;
      }
    }

    if (ch === '\\' && i + 1 < source.length) {
      const next = source[i + 1];
      const quant = parseQuantifier(source, i + 2);
      if (next === 'd') {
        tokens.push({ kind: 'pool', value: DIGITS, min: quant.min, max: quant.max });
      } else if (next === 'w') {
        tokens.push({ kind: 'pool', value: ALPHANUMERIC, min: quant.min, max: quant.max });
      } else if (next === 's') {
        tokens.push({ kind: 'literal', value: '-', min: quant.min, max: quant.max });
      } else {
        tokens.push({ kind: 'literal', value: next, min: quant.min, max: quant.max });
      }
      i = quant.nextIndex;
      continue;
    }

    if (ch === '[') {
      let endIdx = i + 1;
      while (endIdx < source.length) {
        if (source[endIdx] === '\\') {
          endIdx += 2;
          continue;
        }
        if (source[endIdx] === ']') break;
        endIdx += 1;
      }
      if (endIdx < source.length) {
        const pool = expandCharClass(source.slice(i + 1, endIdx));
        const quant = parseQuantifier(source, endIdx + 1);
        tokens.push({ kind: 'pool', value: pool, min: quant.min, max: quant.max });
        i = quant.nextIndex;
        continue;
      }
    }

    if (ch === '.') {
      const quant = parseQuantifier(source, i + 1);
      tokens.push({ kind: 'pool', value: ALPHANUMERIC, min: quant.min, max: quant.max });
      i = quant.nextIndex;
      continue;
    }

    if (ch === '$' || ch === '^') {
      i += 1;
      continue;
    }

    const quant = parseQuantifier(source, i + 1);
    tokens.push({ kind: 'literal', value: ch, min: quant.min, max: quant.max });
    i = quant.nextIndex;
  }

  return tokens;
}

function compileSimpleTokens(simplePattern: string): CompiledToken[] {
  const tokens: CompiledToken[] = [];
  for (let i = 0; i < simplePattern.length; i += 1) {
    const ch = simplePattern[i];
    if (ch === '#') {
      tokens.push({ kind: 'pool', value: DIGITS, min: 1, max: 1 });
    } else if (ch === 'A') {
      tokens.push({ kind: 'pool', value: UPPER_LETTERS, min: 1, max: 1 });
    } else if (ch === '?') {
      tokens.push({ kind: 'pool', value: ALPHANUMERIC, min: 1, max: 1 });
    } else if (ch === '*') {
      tokens.push({ kind: 'seq', value: '4', min: 1, max: 1 });
    } else {
      tokens.push({ kind: 'literal', value: ch, min: 1, max: 1 });
    }
  }
  return tokens;
}

function compileTemplate(rawTemplate: string): CompiledToken[] {
  const trimmed = rawTemplate.trim();
  if (!trimmed) {
    return [
      { kind: 'literal', value: 'SN-', min: 1, max: 1 },
      { kind: 'pool', value: ALPHANUMERIC, min: 8, max: 8 },
    ];
  }
  if (looksLikeRegexPattern(trimmed)) {
    const compiled = compileRegexTokens(trimmed);
    return compiled.length > 0 ? compiled : compileSimpleTokens('SN-########');
  }
  return compileSimpleTokens(trimmed);
}

function renderFromTokens(tokens: CompiledToken[], seqIndex: number): string {
  let out = '';
  for (const token of tokens) {
    if (token.kind === 'seq') {
      const width = Math.max(parseInt(token.value, 10) || 4, 1);
      out += String(Math.max(1, seqIndex)).padStart(width, '0');
      continue;
    }

    const repeatCount =
      token.max > token.min ? token.min + randomInt(token.max - token.min + 1) : token.min;

    if (token.kind === 'literal') {
      out += token.value.repeat(Math.max(0, repeatCount));
    } else {
      for (let k = 0; k < repeatCount; k += 1) {
        out += pickFromPool(token.value);
      }
    }
  }
  return out;
}

function normalizeCandidateCase(candidate: string, tokens: CompiledToken[]): string {
  // Keep lowercase if template explicitly expects lowercase only characters
  const hasLowerPool = tokens.some(
    (t) => t.kind === 'pool' && t.value.split('').some((c) => LOWER_LETTERS.includes(c))
  );
  if (hasLowerPool) return candidate;
  return candidate.toUpperCase();
}

export function generateSNFromTemplate(
  template: string,
  existingSet: Set<string>,
  seqIndex = 1
): string {
  const tokens = compileTemplate(template);
  const maxAttempts = 200;

  let lastCandidate = '';
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const raw = renderFromTokens(tokens, seqIndex + attempt);
    const candidate = normalizeCandidateCase(raw.trim(), tokens);
    if (!candidate) continue;
    lastCandidate = candidate;
    if (!existingSet.has(candidate.toUpperCase())) {
      existingSet.add(candidate.toUpperCase());
      return candidate;
    }
  }

  // Fallback when template space is extremely small or nearly exhausted
  let fallbackCounter = Math.max(1, seqIndex);
  const base = lastCandidate || 'SN';
  while (fallbackCounter < 100000) {
    const fallback = `${base}-${String(fallbackCounter).padStart(4, '0')}`;
    if (!existingSet.has(fallback.toUpperCase())) {
      existingSet.add(fallback.toUpperCase());
      return fallback;
    }
    fallbackCounter += 1;
  }

  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const finalCode = `${base}-${randomSuffix}`;
  existingSet.add(finalCode.toUpperCase());
  return finalCode;
}

export function generateUniqueSNBatch(
  template: string,
  count: number,
  existingSet: Set<string>,
  startSeq = 1
): string[] {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) return [];

  // Normalize existingSet lookup to uppercase so collisions are case-insensitive
  const upperSet = new Set<string>();
  for (const code of existingSet) {
    upperSet.add(String(code).trim().toUpperCase());
  }

  const results: string[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const code = generateSNFromTemplate(template, upperSet, startSeq + i);
    results.push(code);
    existingSet.add(code);
  }
  return results;
}

export function buildRegexPreviewSample(template: string): string {
  const tempSet = new Set<string>();
  return generateSNFromTemplate(template, tempSet, 1);
}
