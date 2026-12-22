/**
 * Pemeriksa kontras warna WCAG 2.1 otomatis untuk token theme/palette.ts.
 * Dijalankan manual via: npm run check:contrast
 * (Tidak dimasukkan ke npm run lint.)
 */

import { roles } from '../frontend/src/theme/palette.ts';

type Mode = 'light' | 'dark';
type RoleKey = keyof typeof roles.light;

interface Rgb {
  r: number;
  g: number;
  b: number;
  a: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function linearToSrgb(c: number): number {
  const x = clamp01(c);
  return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
}

function srgbToLinear(c: number): number {
  const x = clamp01(c);
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

function parseColor(raw: string): Rgb {
  const trimmed = raw.trim();
  const mixMatch = trimmed.match(
    /^color-mix\(\s*in\s+oklch\s*,\s*(oklch\([^)]+\))\s+([\d.]+)%\s*,\s*transparent\s*\)$/i
  );
  if (mixMatch) {
    const base = parseColor(mixMatch[1]);
    return { ...base, a: clamp01(Number(mixMatch[2]) / 100) };
  }

  const oklchMatch = trimmed.match(
    /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/i
  );
  if (oklchMatch) {
    const L = Number(oklchMatch[1]);
    const C = Number(oklchMatch[2]);
    const H = (Number(oklchMatch[3]) * Math.PI) / 180;
    const alpha = oklchMatch[4] !== undefined ? Number(oklchMatch[4]) : 1;

    const a = C * Math.cos(H);
    const b = C * Math.sin(H);
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ * l_ * l_;
    const mm = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    return {
      r: linearToSrgb(4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s),
      g: linearToSrgb(-1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s),
      b: linearToSrgb(-0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s),
      a: clamp01(alpha),
    };
  }

  throw new Error(`Format warna tidak dikenali: ${raw}`);
}

function compositeOver(fg: Rgb, bg: Rgb): Rgb {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
    a,
  };
}

function relativeLuminance(rgb: Rgb): number {
  return (
    0.2126 * srgbToLinear(rgb.r) +
    0.7152 * srgbToLinear(rgb.g) +
    0.0722 * srgbToLinear(rgb.b)
  );
}

function contrastRatio(fgRaw: string, bgRaw: string, fallbackBgRaw?: string): number {
  const fallback = fallbackBgRaw ? parseColor(fallbackBgRaw) : { r: 1, g: 1, b: 1, a: 1 };
  const bgParsed = parseColor(bgRaw);
  const bg = bgParsed.a < 1 ? compositeOver(bgParsed, fallback) : bgParsed;
  const fgParsed = parseColor(fgRaw);
  const fg = fgParsed.a < 1 ? compositeOver(fgParsed, bg) : fgParsed;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function toHex(rgb: Rgb): string {
  const h = (v: number) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0');
  return `#${h(rgb.r)}${h(rgb.g)}${h(rgb.b)}`;
}

interface PairSpec {
  fgLabel: string;
  fgKey: RoleKey;
  bgLabel: string;
  bgKey: RoleKey;
  fallbackKey?: RoleKey;
  /** Bila true, kegagalan < 4.5 dicatat sebagai referensi (tidak menggagalkan exit code). */
  advisoryOnly?: boolean;
}

const SURFACE_BGS: ReadonlyArray<{ label: string; key: RoleKey }> = [
  { label: 'page', key: 'bg-page' },
  { label: 'card', key: 'surface-card' },
  { label: 'inset', key: 'surface-inset' },
  { label: 'elevated', key: 'elevated' },
  { label: 'track', key: 'track' },
  { label: 'control', key: 'control' },
  { label: 'modal-elevated', key: 'modal-elevated' },
  { label: 'toast', key: 'toast' },
];

const TEXT_TOKENS: ReadonlyArray<{ label: string; key: RoleKey; advisoryOnly?: boolean }> = [
  { label: 'fg', key: 'text-main' },
  { label: 'fg-sub', key: 'text-sub' },
  { label: 'fg-muted', key: 'text-muted' },
  { label: 'fg-label', key: 'fg-label' },
  { label: 'accent-text', key: 'accent-text' },
  { label: 'success', key: 'success-fg' },
  { label: 'warning', key: 'warning-fg' },
  { label: 'danger', key: 'danger-fg' },
  { label: 'info', key: 'info-fg' },
  { label: 'chart-inflow', key: 'chart-inflow', advisoryOnly: true },
  { label: 'chart-outflow', key: 'chart-outflow', advisoryOnly: true },
];

function buildPairs(palette: Record<string, string>): PairSpec[] {
  const pairs: PairSpec[] = [];

  for (const fg of TEXT_TOKENS) {
    for (const bg of SURFACE_BGS) {
      pairs.push({
        fgLabel: fg.label,
        fgKey: fg.key,
        bgLabel: bg.label,
        bgKey: bg.key,
        advisoryOnly: fg.advisoryOnly,
      });
    }
  }

  // Token teks inflow/outflow baru (bila sudah ada di palette.ts)
  for (const [label, key] of [
    ['text-inflow', 'text-inflow'],
    ['text-outflow', 'text-outflow'],
  ] as const) {
    if (key in palette) {
      for (const bg of SURFACE_BGS) {
        pairs.push({
          fgLabel: label,
          fgKey: key as RoleKey,
          bgLabel: bg.label,
          bgKey: bg.key,
        });
      }
    }
  }

  // Pasangan *-soft (dibandingkan di atas card)
  pairs.push(
    { fgLabel: 'accent-text', fgKey: 'accent-text', bgLabel: 'accent-soft', bgKey: 'accent-soft', fallbackKey: 'surface-card' },
    { fgLabel: 'success', fgKey: 'success-fg', bgLabel: 'success-soft', bgKey: 'success-bg', fallbackKey: 'surface-card' },
    { fgLabel: 'warning', fgKey: 'warning-fg', bgLabel: 'warning-soft', bgKey: 'warning-bg', fallbackKey: 'surface-card' },
    { fgLabel: 'danger', fgKey: 'danger-fg', bgLabel: 'danger-soft', bgKey: 'danger-bg', fallbackKey: 'surface-card' },
    { fgLabel: 'info', fgKey: 'info-fg', bgLabel: 'info-soft', bgKey: 'info-bg', fallbackKey: 'surface-card' },
    // Pasangan CTA, solid, inverse, header modal, kode, & sekunder
    { fgLabel: 'on-cta', fgKey: 'on-cta', bgLabel: 'cta', bgKey: 'cta' },
    { fgLabel: 'on-cta', fgKey: 'on-cta', bgLabel: 'cta-hover', bgKey: 'cta-hover' },
    { fgLabel: 'on-solid', fgKey: 'on-solid', bgLabel: 'accent-solid', bgKey: 'accent-solid' },
    { fgLabel: 'on-solid', fgKey: 'on-solid', bgLabel: 'accent-solid-hover', bgKey: 'accent-solid-hover' },
    { fgLabel: 'on-solid', fgKey: 'on-solid', bgLabel: 'danger-solid', bgKey: 'danger-solid' },
    { fgLabel: 'on-solid', fgKey: 'on-solid', bgLabel: 'danger-solid-hover', bgKey: 'danger-solid-hover' },
    { fgLabel: 'on-solid', fgKey: 'on-solid', bgLabel: 'warning-solid', bgKey: 'warning-solid' },
    { fgLabel: 'on-solid', fgKey: 'on-solid', bgLabel: 'warning-solid-hover', bgKey: 'warning-solid-hover' },
    { fgLabel: 'on-solid', fgKey: 'on-solid', bgLabel: 'info-solid', bgKey: 'info-solid' },
    { fgLabel: 'on-solid', fgKey: 'on-solid', bgLabel: 'info-solid-hover', bgKey: 'info-solid-hover' },
    { fgLabel: 'on-inverse', fgKey: 'on-inverse', bgLabel: 'inverse', bgKey: 'inverse' },
    { fgLabel: 'on-modal-header', fgKey: 'on-modal-header', bgLabel: 'modal-header-bg', bgKey: 'modal-header-bg' },
    { fgLabel: 'header-chip-fg', fgKey: 'header-chip-fg', bgLabel: 'header-chip-bg', bgKey: 'header-chip-bg', fallbackKey: 'modal-header-bg' },
    { fgLabel: 'code-fg', fgKey: 'code-fg', bgLabel: 'code-bg', bgKey: 'code-bg' },
    { fgLabel: 'btn-secondary-fg', fgKey: 'btn-secondary-fg', bgLabel: 'btn-secondary-bg', bgKey: 'btn-secondary-bg' }
  );

  return pairs;
}

function pad(text: string, width: number): string {
  return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

function run(): void {
  const showAll = process.argv.includes('--all');
  const modes: Mode[] = ['light', 'dark'];

  let totalChecked = 0;
  let passCount = 0;
  let largeTextOnlyReq = 0;
  let largeTextOnlyAdv = 0;
  let failHard = 0;
  let failAdv = 0;

  const nonPassRows: string[] = [];
  const allRows: string[] = [];

  for (const mode of modes) {
    const palette = roles[mode] as Record<string, string>;
    const pairs = buildPairs(palette);

    for (const pair of pairs) {
      const fgRaw = palette[pair.fgKey];
      const bgRaw = palette[pair.bgKey];
      const fallbackRaw = pair.fallbackKey ? palette[pair.fallbackKey] : undefined;
      const ratio = contrastRatio(fgRaw, bgRaw, fallbackRaw);
      const ratioStr = `${ratio.toFixed(2)}:1`;
      totalChecked++;

      let status: string;
      let isPass = true;
      if (ratio >= 4.5) {
        status = 'LULUS';
        passCount++;
      } else if (ratio >= 3.0) {
        status = pair.advisoryOnly
          ? 'HANYA TEKS BESAR (chart, ≥ 24 px / ≥ 18,66 px tebal)'
          : 'GAGAL — hanya teks besar (≥ 24 px, atau ≥ 18,66 px tebal)';
        if (pair.advisoryOnly) {
          largeTextOnlyAdv++;
        } else {
          largeTextOnlyReq++;
          isPass = false;
        }
      } else {
        status = pair.advisoryOnly ? 'GAGAL < 3,0 (chart)' : 'GAGAL < 3,0';
        if (pair.advisoryOnly) {
          failAdv++;
        } else {
          failHard++;
          isPass = false;
        }
      }

      const line = `| ${pad(pair.fgLabel, 17)} | ${pad(pair.bgLabel, 19)} | ${pad(mode, 5)} | ${pad(ratioStr, 7)} | ${status} |`;
      allRows.push(line);
      if (!isPass || (pair.advisoryOnly && ratio < 4.5)) {
        nonPassRows.push(line);
      }
    }
  }

  console.log('=== check:contrast (WCAG 2.1, ambang teks normal 4,5:1) ===');
  const header = `| ${pad('Token', 17)} | ${pad('Latar', 19)} | ${pad('Mode', 5)} | ${pad('Rasio', 7)} | Status |`;
  const sep = `|-${'-'.repeat(17)}-|-${'-'.repeat(19)}-|-${'-'.repeat(5)}-|-${'-'.repeat(7)}-|--------|`;

  if (showAll) {
    console.log(header);
    console.log(sep);
    for (const r of allRows) console.log(r);
  } else if (nonPassRows.length > 0) {
    console.log(header);
    console.log(sep);
    for (const r of nonPassRows) console.log(r);
  }

  console.log(
    `\nRingkasan: ${totalChecked} pasangan diperiksa — ${passCount} lulus (≥ 4,5:1), ${largeTextOnlyReq} gagal teks wajib (3,0–4,49), ${failHard} gagal teks wajib (< 3,0), ${largeTextOnlyAdv} chart/referensi (3,0–4,49), ${failAdv} chart/referensi (< 3,0).`
  );

  // Tampilkan nilai hex untuk token teks utama bila diminta --hex
  if (process.argv.includes('--hex')) {
    console.log('\n--- Nilai OKLCH & Hex Token ---');
    const keys = [
      'text-main', 'text-sub', 'text-muted', 'fg-label', 'accent-text',
      'success-fg', 'warning-fg', 'danger-fg', 'info-fg',
      'chart-inflow', 'chart-outflow', 'text-inflow', 'text-outflow',
      'accent-solid', 'danger-solid', 'warning-solid', 'info-solid',
    ];
    for (const k of keys) {
      if (!(k in roles.light)) continue;
      const lv = (roles.light as Record<string, string>)[k];
      const dv = (roles.dark as Record<string, string>)[k];
      console.log(`${pad(k, 16)} light: ${toHex(parseColor(lv))}  ${lv}  |  dark: ${toHex(parseColor(dv))}  ${dv}`);
    }
  }

  if (largeTextOnlyReq > 0 || failHard > 0) {
    process.exitCode = 1;
  }
}

run();
