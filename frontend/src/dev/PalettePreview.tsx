/**
 * Halaman pratinjau palet khusus pengembangan (/dev/palette).
 * Hanya dimuat saat import.meta.env.DEV lewat dynamic import() di main.tsx
 * sehingga tidak ikut ke dalam bundel produksi.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Inbox, Info, Package, X } from 'lucide-react';
import { ramps, roles } from '../theme/palette';
import { Button, type ButtonVariant } from '../components/common/Button';
import { Checkbox } from '../components/common/Checkbox';
import { Radio } from '../components/common/Radio';
import { Switch } from '../components/common/Switch';
import { Tabs, type TabOption } from '../components/common/Tabs';
import {
  IconCircle,
  SegmentBar,
  StatusPill,
  type StatusPillTone,
  type Tone,
} from '../components/common/CardKit';
import { Table, TBody, Td, Th, THead, Tr } from '../components/common/Table';
import { FormField } from '../components/common/FormField';
import { Input } from '../components/common/FormControls';
import { EmptyState } from '../components/common/EmptyState';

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
  const mixMatch = trimmed.match(/^color-mix\(\s*in\s+oklch\s*,\s*(oklch\([^)]+\))\s+([\d.]+)%\s*,\s*transparent\s*\)$/i);
  if (mixMatch) {
    const base = parseColor(mixMatch[1]);
    return { ...base, a: clamp01(Number(mixMatch[2]) / 100) };
  }

  const oklchMatch = trimmed.match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/i);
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

  return { r: 0, g: 0, b: 0, a: 1 };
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
  return 0.2126 * srgbToLinear(rgb.r) + 0.7152 * srgbToLinear(rgb.g) + 0.0722 * srgbToLinear(rgb.b);
}

function contrastRatio(fgRaw: string, bgRaw: string, cardFallbackRaw?: string): number {
  const card = cardFallbackRaw ? parseColor(cardFallbackRaw) : { r: 1, g: 1, b: 1, a: 1 };
  const bgParsed = parseColor(bgRaw);
  const bg = bgParsed.a < 1 ? compositeOver(bgParsed, card) : bgParsed;
  const fgParsed = parseColor(fgRaw);
  const fg = fgParsed.a < 1 ? compositeOver(fgParsed, bg) : fgParsed;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

const CONTRAST_PAIRS: ReadonlyArray<{
  label: string;
  fgKey: keyof typeof roles.light;
  bgKey: keyof typeof roles.light;
  alphaOverCard?: boolean;
}> = [
  { label: 'fg / page', fgKey: 'text-main', bgKey: 'bg-page' },
  { label: 'fg-sub / card', fgKey: 'text-sub', bgKey: 'surface-card' },
  { label: 'fg-muted / card', fgKey: 'text-muted', bgKey: 'surface-card' },
  { label: 'on-cta / cta', fgKey: 'on-cta', bgKey: 'cta' },
  { label: 'on-solid / accent-solid', fgKey: 'on-solid', bgKey: 'accent-solid' },
  { label: 'accent-text / card', fgKey: 'accent-text', bgKey: 'surface-card' },
  { label: 'danger / danger-soft', fgKey: 'danger-fg', bgKey: 'danger-bg', alphaOverCard: true },
  { label: 'warning / warning-soft', fgKey: 'warning-fg', bgKey: 'warning-bg', alphaOverCard: true },
  { label: 'success / success-soft', fgKey: 'success-fg', bgKey: 'success-bg', alphaOverCard: true },
  { label: 'info / info-soft', fgKey: 'info-fg', bgKey: 'info-bg', alphaOverCard: true },
];

const BUTTON_VARIANTS: readonly ButtonVariant[] = [
  'primary',
  'emerald',
  'emerald-soft',
  'secondary',
  'outline',
  'ghost',
  'link',
  'danger',
  'danger-soft',
  'amber',
  'amber-soft',
  'warning',
  'info',
  'info-soft',
  'contrast',
];

const ALL_TONES: readonly Tone[] = ['dark', 'emerald', 'amber', 'blue', 'rose', 'slate'];

const ALL_PILL_TONES: readonly StatusPillTone[] = [
  'dark',
  'accent',
  'neutral',
  'emerald',
  'success',
  'amber',
  'warning',
  'rose',
  'danger',
  'info',
  'cyan',
  'blue',
  'indigo',
  'slate',
];

const DEMO_TABS: readonly TabOption<'ringkasan' | 'stok' | 'riwayat'>[] = [
  { value: 'ringkasan', label: 'Ringkasan', count: 12 },
  { value: 'stok', label: 'Stok', count: 4 },
  { value: 'riwayat', label: 'Riwayat' },
];

const ThemeColumn: React.FC<{ mode: 'light' | 'dark' }> = ({ mode }) => {
  const isDark = mode === 'dark';
  const [tabUnderline, setTabUnderline] = useState<'ringkasan' | 'stok' | 'riwayat'>('ringkasan');
  const [tabPill, setTabPill] = useState<'ringkasan' | 'stok' | 'riwayat'>('stok');
  const [tabPillDark, setTabPillDark] = useState<'ringkasan' | 'stok' | 'riwayat'>('ringkasan');
  const [checkVal, setCheckVal] = useState(true);
  const [checkBlue, setCheckBlue] = useState(true);
  const [radioVal, setRadioVal] = useState<'emerald' | 'rose'>('emerald');
  const [switchVal, setSwitchVal] = useState(true);

  const roleEntries = Object.entries(isDark ? roles.dark : roles.light);
  const rampSource: Record<string, Record<string, string>> = isDark ? ramps.dark : ramps.light;

  return (
    <section
      data-theme={mode}
      className={`${isDark ? 'dark' : ''} bg-page text-fg p-5 sm:p-6 space-y-6 rounded-3xl border border-line min-w-0`}
    >
      <div className="flex items-center justify-between border-b border-line pb-3">
        <h2 className="text-lg font-semibold">
          {isDark ? 'Tema Gelap (Slate Charcoal)' : 'Tema Terang (Light)'}
        </h2>
        <span className="font-mono text-xs text-fg-muted">{isDark ? '.dark' : ':root'}</span>
      </div>

      {/* Swatches: Roles */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-fg">Roles ({roleEntries.length})</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {roleEntries.map(([key, value]) => (
            <div key={key} className="flex items-center gap-2.5 p-1.5 rounded-xl bg-inset border border-line/60 min-w-0">
              <span
                className="w-7 h-7 rounded-lg shrink-0 border border-line"
                style={{ backgroundColor: value }}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[11px] font-semibold text-fg truncate">--{key}</div>
                <div className="font-mono text-[10px] text-fg-muted truncate" title={value}>
                  {value}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Swatches: Ramps */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-fg">
          Ramps {isDark ? '(Override Gelap)' : '(Lengkap 50–950)'}
        </h3>
        <div className="space-y-3">
          {Object.entries(rampSource).map(([family, steps]) => (
            <div key={family} className="space-y-1.5">
              <div className="font-mono text-xs font-semibold text-fg-label">{family}</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {Object.entries(steps).map(([step, value]) => (
                  <div key={step} className="flex items-center gap-2 p-1 rounded-lg bg-inset border border-line/60 min-w-0">
                    <span
                      className="w-5 h-5 rounded shrink-0 border border-line"
                      style={{ backgroundColor: value }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[10px] font-semibold text-fg truncate">
                        {family}-{step}
                      </div>
                      <div className="font-mono text-[9px] text-fg-muted truncate" title={value}>
                        {value}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Komponen: Button */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-fg">Button (Semua Varian & State)</h3>
        <div className="flex flex-wrap gap-2">
          {BUTTON_VARIANTS.map((variant) => (
            <Button key={variant} variant={variant} size="sm">
              {variant}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-2 border-t border-line/60">
          <Button variant="primary" size="sm" disabled>
            primary disabled
          </Button>
          <Button variant="emerald" size="sm" loading>
            emerald loading
          </Button>
          <Button variant="danger" size="sm" disabled>
            danger disabled
          </Button>
          <Button variant="secondary" size="sm" disabled>
            secondary disabled
          </Button>
        </div>
      </div>

      {/* Komponen: Checkbox, Radio, Switch */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-4">
        <h3 className="text-sm font-semibold text-fg">Checkbox, Radio, & Switch</h3>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-4">
            <Checkbox
              label="Terpilih (emerald)"
              checked={checkVal}
              onChange={(e) => setCheckVal(e.target.checked)}
            />
            <Checkbox
              label="Nada blue → aksen"
              tone="blue"
              checked={checkBlue}
              onChange={(e) => setCheckBlue(e.target.checked)}
            />
            <Checkbox label="Indeterminate" indeterminate checked={false} onChange={() => undefined} />
            <Checkbox label="Disabled" checked disabled onChange={() => undefined} />
          </div>
          <Checkbox
            label="Checkbox dengan deskripsi"
            description="Menggunakan accent-solid dan on-solid"
            checked
            onChange={() => undefined}
          />
        </div>
        <div className="flex flex-wrap gap-4 pt-2 border-t border-line/60">
          <Radio
            name={`radio-${mode}`}
            label="Emerald aktif"
            checked={radioVal === 'emerald'}
            onChange={() => setRadioVal('emerald')}
          />
          <Radio
            name={`radio-${mode}`}
            label="Rose (error)"
            tone="rose"
            checked={radioVal === 'rose'}
            onChange={() => setRadioVal('rose')}
          />
          <Radio name={`radio-dis-${mode}`} label="Disabled" disabled checked={false} onChange={() => undefined} />
        </div>
        <div className="flex flex-wrap gap-5 pt-2 border-t border-line/60">
          <Switch
            label="Notifikasi WA"
            description="Status memakai fg-muted"
            statusText={switchVal ? 'AKTIF' : 'MATI'}
            checked={switchVal}
            onChange={(e) => setSwitchVal(e.target.checked)}
          />
          <Switch label="Mati (elevated)" checked={false} onChange={() => undefined} />
          <Switch label="Disabled" disabled checked={false} onChange={() => undefined} />
        </div>
      </div>

      {/* Komponen: Tabs */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-4">
        <h3 className="text-sm font-semibold text-fg">Tabs (Underline & Pill)</h3>
        <Tabs
          items={DEMO_TABS}
          value={tabUnderline}
          onChange={setTabUnderline}
          variant="underline"
          tone="emerald"
        />
        <Tabs
          items={DEMO_TABS}
          value={tabPill}
          onChange={setTabPill}
          variant="pill"
          surface="card"
        />
        <Tabs
          items={DEMO_TABS}
          value={tabPillDark}
          onChange={setTabPillDark}
          variant="pill"
          surface="dark"
        />
      </div>

      {/* Komponen: StatusPill, IconCircle, SegmentBar */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-4">
        <h3 className="text-sm font-semibold text-fg">StatusPill, IconCircle, & SegmentBar</h3>
        <div className="flex flex-wrap gap-1.5">
          {ALL_PILL_TONES.map((tone) => (
            <StatusPill key={tone} tone={tone} bordered>
              {tone}
            </StatusPill>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-2 border-t border-line/60">
          {ALL_TONES.map((tone) => (
            <IconCircle key={tone} tone={tone} size="sm">
              <Package className="w-4 h-4" />
            </IconCircle>
          ))}
        </div>
        <div className="space-y-2 pt-2 border-t border-line/60">
          {ALL_TONES.map((tone) => (
            <div key={tone} className="flex items-center gap-3">
              <span className="font-mono text-xs text-fg-muted w-16 shrink-0">{tone}</span>
              <SegmentBar value={6} max={10} tone={tone} className="flex-1" />
            </div>
          ))}
        </div>
      </div>

      {/* Komponen: Table */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-fg">Table (Normal & Baris Terpilih)</h3>
        <Table framed size="sm">
          <THead>
            <Tr hoverable={false}>
              <Th>Kode</Th>
              <Th>Produk</Th>
              <Th align="right">Stok</Th>
            </Tr>
          </THead>
          <TBody>
            <Tr>
              <Td className="font-mono">ONT-001</Td>
              <Td>Router GPON Dual Band</Td>
              <Td align="right" className="font-mono">14</Td>
            </Tr>
            <Tr selected>
              <Td className="font-mono">KBL-002</Td>
              <Td>Kabel Dropcore 1C (Terpilih)</Td>
              <Td align="right" className="font-mono">3 Roll</Td>
            </Tr>
          </TBody>
        </Table>
      </div>

      {/* Komponen: FormField */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-fg">FormField (Normal & Error)</h3>
        <FormField label="Nama Produk" hint="Maksimal 60 karakter" required>
          {(controlProps) => <Input {...controlProps} placeholder="Contoh: Patch Cord LC-LC" />}
        </FormField>
        <FormField label="Nomor Seri (SN)" error="Format SN belum sesuai pola." required>
          {(controlProps) => <Input {...controlProps} invalid defaultValue="ERR-123" />}
        </FormField>
      </div>

      {/* Komponen: EmptyState */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-2">
        <h3 className="text-sm font-semibold text-fg">EmptyState</h3>
        <EmptyState
          size="sm"
          icon={<Inbox className="w-6 h-6" />}
          title="Belum ada data barang"
          description="Tambahkan stok pertama agar daftar mulai terisi."
        />
      </div>

      {/* Komponen: Toast */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-2.5">
        <h3 className="text-sm font-semibold text-fg">Toast (Info, Success, Error)</h3>
        <div className="p-3.5 rounded-2xl ui-shadow-4 border flex items-start gap-2.5 text-xs bg-white dark:bg-[var(--color-surface-toast)] text-fg border-line">
          <Info className="w-4 h-4 text-info shrink-0 mt-0.5" />
          <div className="flex-1 font-medium leading-relaxed">Info: Data siap diperiksa.</div>
          <X className="w-3.5 h-3.5 text-fg-muted shrink-0 mt-0.5" />
        </div>
        <div className="p-3.5 rounded-2xl ui-shadow-4 border flex items-start gap-2.5 text-xs bg-slate-900 dark:bg-[var(--color-surface-toast)] text-white dark:text-slate-100 border-slate-700/70 dark:border-[var(--color-border-default)]">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="flex-1 font-medium leading-relaxed">Berhasil: Perubahan stok tersimpan.</div>
          <X className="w-3.5 h-3.5 text-white/75 shrink-0 mt-0.5" />
        </div>
        <div className="p-3.5 rounded-2xl ui-shadow-4 border flex items-start gap-2.5 text-xs bg-rose-900 dark:bg-rose-950 text-white dark:text-rose-100 border-rose-800 dark:border-[var(--color-danger-border)]">
          <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <div className="flex-1 font-medium leading-relaxed">Gagal: Koneksi ke server terputus.</div>
          <X className="w-3.5 h-3.5 text-white/75 shrink-0 mt-0.5" />
        </div>
      </div>

      {/* Alias Semantik Baru (Fase 2D Batch 2) */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-2.5">
        <h3 className="text-sm font-semibold text-fg">Alias Permukaan &amp; Garis (Batch 2)</h3>
        <div className="grid grid-cols-2 gap-2 text-xs font-mono">
          <div className="p-2.5 rounded-xl bg-modal-elevated border border-line-subtle text-fg-label">
            modal-elevated / line-subtle
          </div>
          <div className="p-2.5 rounded-xl bg-hover border border-line text-fg">
            hover / line
          </div>
          <div className="p-2.5 rounded-xl bg-code border border-line text-slate-100 col-span-2">
            code (permukaan blok terminal/kode)
          </div>
          <div className="p-2 rounded-xl bg-success-soft border border-success-line text-success">
            success-line
          </div>
          <div className="p-2 rounded-xl bg-info-soft border border-info-line text-info">
            info-line
          </div>
          <div className="p-2 rounded-xl bg-warning-soft border border-warning-line text-warning">
            warning-line
          </div>
          <div className="p-2 rounded-xl bg-danger-soft border border-danger-line text-danger">
            danger-line
          </div>
          <div className="p-2 rounded-xl bg-toast border border-line text-fg col-span-2">
            toast (tooltip &amp; toast permukaan)
          </div>
          <div className="p-2 rounded-xl bg-inset border border-line flex items-center gap-2 text-chart-inflow">
            <span className="w-2.5 h-2.5 rounded-full bg-chart-inflow shrink-0" />
            chart-inflow
          </div>
          <div className="p-2 rounded-xl bg-inset border border-line flex items-center gap-2 text-chart-outflow">
            <span className="w-2.5 h-2.5 rounded-full bg-chart-outflow shrink-0" />
            chart-outflow
          </div>
        </div>
      </div>

      {/* Pola Warna Bersama (Fase 2E-1) */}
      <div className="bg-card border border-line rounded-3xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-fg">Pola Warna Bersama (Fase 2E-1)</h3>
        <div className="rounded-2xl border border-line overflow-hidden">
          <div className="ui-modal-header border-b px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg border ui-header-icon flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold truncate">.ui-modal-header</span>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full border ui-header-chip shrink-0">
              .ui-header-chip
            </span>
          </div>
          <div className="p-3 bg-modal-elevated space-y-2.5">
            <div className="p-2.5 rounded-xl border border-line bg-surface-nested text-xs font-mono text-fg">
              bg-surface-nested (di dalam modal sub)
            </div>
            <pre className="p-2.5 rounded-lg border ui-code-block text-xs font-mono overflow-x-auto">
              .ui-code-block — cloudflared tunnel --url http://localhost:3000
            </pre>
            <div className="flex items-center gap-3 text-xs text-fg-sub">
              <div className="w-9 h-9 rounded-full border ui-logo-tile flex items-center justify-center p-1 shrink-0">
                <img src="/logo-128.webp" alt="Logo preview" className="w-full h-full object-contain" />
              </div>
              <span className="font-mono">.ui-logo-tile (tile logo terang/gelap)</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default function PalettePreview(): React.ReactElement {
  useEffect(() => {
    const html = document.documentElement;
    const prevDark = html.classList.contains('dark');
    const prevTheme = html.getAttribute('data-theme');
    html.classList.remove('dark');
    html.setAttribute('data-theme', 'light');
    html.style.colorScheme = 'light';
    return () => {
      if (prevDark) html.classList.add('dark');
      if (prevTheme) html.setAttribute('data-theme', prevTheme);
    };
  }, []);

  const contrastRows = useMemo(
    () =>
      CONTRAST_PAIRS.map((pair) => {
        const lightRatio = contrastRatio(
          roles.light[pair.fgKey],
          roles.light[pair.bgKey],
          pair.alphaOverCard ? roles.light['surface-card'] : undefined
        );
        const darkRatio = contrastRatio(
          roles.dark[pair.fgKey],
          roles.dark[pair.bgKey],
          pair.alphaOverCard ? roles.dark['surface-card'] : undefined
        );
        return {
          ...pair,
          lightRatio,
          darkRatio,
          lightPass: lightRatio >= 4.5,
          darkPass: darkRatio >= 4.5,
        };
      }),
    []
  );

  return (
    <main className="min-h-screen bg-page text-fg p-4 sm:p-6 space-y-6">
      <header className="bg-card border border-line rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Pratinjau Palet & Kontras (Dev Only)</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            Sumber tunggal: <code className="font-mono">frontend/src/theme/palette.ts</code> · Rute{' '}
            <code className="font-mono">/dev/palette</code> tidak masuk bundel produksi.
          </p>
        </div>
        <a
          href="/"
          className="inline-flex items-center justify-center rounded-full px-4 py-2 text-xs font-semibold bg-cta text-on-cta hover:bg-cta-hover"
        >
          Kembali ke Aplikasi
        </a>
      </header>

      {/* Tabel kontras otomatis WCAG */}
      <section className="bg-card border border-line rounded-3xl p-5 space-y-3">
        <h2 className="text-base font-semibold">Tabel Kontras Otomatis (Ambang WCAG AA 4,5:1)</h2>
        <Table framed size="sm">
          <THead>
            <Tr hoverable={false}>
              <Th>Pasangan Token</Th>
              <Th align="right">Terang</Th>
              <Th align="center">Status Terang</Th>
              <Th align="right">Gelap</Th>
              <Th align="center">Status Gelap</Th>
            </Tr>
          </THead>
          <TBody>
            {contrastRows.map((row) => (
              <Tr key={row.label}>
                <Td className="font-mono text-xs">{row.label}</Td>
                <Td align="right" className="font-mono text-xs">
                  {row.lightRatio.toFixed(2)}:1
                </Td>
                <Td align="center">
                  <StatusPill tone={row.lightPass ? 'success' : 'danger'} bordered>
                    {row.lightPass ? 'LULUS' : 'GAGAL < 4,5'}
                  </StatusPill>
                </Td>
                <Td align="right" className="font-mono text-xs">
                  {row.darkRatio.toFixed(2)}:1
                </Td>
                <Td align="center">
                  <StatusPill tone={row.darkPass ? 'success' : 'danger'} bordered>
                    {row.darkPass ? 'LULUS' : 'GAGAL < 4,5'}
                  </StatusPill>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </section>

      {/* Dua kolom berdampingan: terang vs gelap */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <ThemeColumn mode="light" />
        <ThemeColumn mode="dark" />
      </div>
    </main>
  );
}
