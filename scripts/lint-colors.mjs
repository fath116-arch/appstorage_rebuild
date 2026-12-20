import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SCAN_DIR = path.join(ROOT, 'frontend', 'src');
const ALLOWLIST_PATH = path.join(ROOT, 'scripts', 'lint-colors.allowlist.json');
const ARBITRARY_ALLOWLIST_PATH = path.join(ROOT, 'scripts', 'lint-colors-arbitrary.allowlist.json');

const SCAN_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css']);

const EXCLUDED_FILES = new Set(['frontend/src/theme/palette.ts']);
const EXCLUDED_PREFIXES = ['frontend/src/dev/'];

// Seluruh berkas di frontend/src (kecuali pengecualian di bawah) wajib bebas pelanggaran
// lint:colors setelah Penutup Fase 2D (scripts/lint-colors.allowlist.json kosong).

// Pengecualian literal warna terarah:
// - MobileAccessModal QR: warna hitam-putih kontras tinggi (#0f172a / #ffffff)
//   dipertahankan wajib agar kode QR mudah dibaca oleh kamera scanner ponsel.
// - BatchLabelPrintModal area cetak A4 (.print-sheet / QR SVG / ikon kubus / pratinjau kertas):
//   warna cetak absolut (#000 untuk QR SVG, #fff untuk ikon kubus, #ffffff untuk @page/@media print,
//   #111 untuk teks pratinjau kertas A4) dipertahankan agar hasil cetak A4 konsisten di semua tema.
const FILE_HEX_EXCEPTIONS = new Map([
  ['frontend/src/components/MobileAccessModal.tsx', new Set(['#0f172a', '#ffffff'])],
  ['frontend/src/components/BatchLabelPrintModal.tsx', new Set(['#000', '#fff', '#ffffff', '#111'])],
]);

const HEX_RE = /(?<![&\w-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const FUNC_COLOR_RE = /\b(?:rgba?|hsla?|oklch)\(/g;
const BANNED_CLASS_RE =
  /\b(?:bg|text|border|ring|from|to|via|divide|placeholder|outline|decoration|fill|stroke|accent|caret)-(?:blue|teal|cyan|indigo|sky|purple|red)-(?:50|100|200|300|400|500|600|700|800|900|950)(?:\/\d+)?\b/g;
const ACCENT_STRONG_TEXT_RE = /\btext-accent-strong\b/g;
const ARBITRARY_COLOR_VAR_RE = /\[var\(--color-/g;

function toPosixRel(absPath) {
  return path.relative(ROOT, absPath).split(path.sep).join('/');
}

function collectFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (entry.isFile() && SCAN_EXTS.has(path.extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

function stripCommentsPreserveLines(content, isCss) {
  // Replace block comments /* ... */ keeping newlines so line numbers stay accurate.
  let cleaned = content.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
  if (!isCss) {
    // Strip // line comments except when preceded by ':' (e.g. https://).
    cleaned = cleaned.replace(/(^|[^:\\])\/\/.*$/gm, '$1');
  }
  return cleaned;
}

function getIndexCssSkipLines(rawLines) {
  const skip = new Set();
  let inPrint = false;
  let braceDepth = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (!inPrint && /@media\s+print\b/.test(line)) {
      inPrint = true;
      braceDepth = 0;
    }
    if (inPrint) {
      skip.add(i);
      for (const ch of line) {
        if (ch === '{') braceDepth++;
        else if (ch === '}') braceDepth--;
      }
      if (braceDepth <= 0 && line.includes('}')) {
        inPrint = false;
      }
      continue;
    }
    if (/\bmask-image\s*:/.test(line) || /\b-webkit-mask-image\s*:/.test(line)) {
      skip.add(i);
    }
  }
  return skip;
}

function scanFile(absPath) {
  const rel = toPosixRel(absPath);
  if (EXCLUDED_FILES.has(rel)) return [];
  if (EXCLUDED_PREFIXES.some((prefix) => rel.startsWith(prefix))) return [];

  const isCss = rel.endsWith('.css');
  const raw = fs.readFileSync(absPath, 'utf8');
  const cleaned = stripCommentsPreserveLines(raw, isCss);
  const lines = cleaned.split('\n');
  const skipLines = rel === 'frontend/src/index.css' ? getIndexCssSkipLines(raw.split('\n')) : new Set();

  const allowedHexForFile = FILE_HEX_EXCEPTIONS.get(rel);
  const violations = [];
  for (let i = 0; i < lines.length; i++) {
    if (skipLines.has(i)) continue;
    const line = lines[i];
    if (!line.trim()) continue;

    for (const m of line.matchAll(HEX_RE)) {
      if (allowedHexForFile && allowedHexForFile.has(m[0].toLowerCase())) continue;
      violations.push({ line: i + 1, kind: 'hex', token: m[0] });
    }
    for (const m of line.matchAll(FUNC_COLOR_RE)) {
      violations.push({ line: i + 1, kind: 'func', token: m[0] });
    }
    for (const m of line.matchAll(BANNED_CLASS_RE)) {
      violations.push({ line: i + 1, kind: 'banned-class', token: m[0] });
    }
    for (const m of line.matchAll(ACCENT_STRONG_TEXT_RE)) {
      violations.push({ line: i + 1, kind: 'accent-strong-text', token: m[0] });
    }
    for (const m of line.matchAll(ARBITRARY_COLOR_VAR_RE)) {
      violations.push({ line: i + 1, kind: 'arbitrary-color-var', token: m[0] });
    }
  }
  return violations;
}

function loadAllowlistFile(filePath, label) {
  if (!fs.existsSync(filePath)) return [];
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(parsed)) {
    throw new Error(`${label} harus berupa array string path.`);
  }
  return parsed.map((p) => String(p).replace(/\\/g, '/'));
}

function main() {
  const allowlistArr = loadAllowlistFile(ALLOWLIST_PATH, 'scripts/lint-colors.allowlist.json');
  const allowlistSet = new Set(allowlistArr);
  const arbitraryAllowlistArr = loadAllowlistFile(
    ARBITRARY_ALLOWLIST_PATH,
    'scripts/lint-colors-arbitrary.allowlist.json'
  );
  const arbitraryAllowlistSet = new Set(arbitraryAllowlistArr);

  const files = collectFiles(SCAN_DIR).sort((a, b) => toPosixRel(a).localeCompare(toPosixRel(b)));
  const errors = [];
  const warnings = [];
  const arbitraryErrors = [];
  const arbitraryWarnings = [];
  const writeMode = process.argv.includes('--print-violators');

  for (const file of files) {
    const rel = toPosixRel(file);
    const hits = scanFile(file);
    if (hits.length === 0) continue;

    if (writeMode) {
      console.log(`${rel}\t${hits.length}\t${hits.map((h) => `${h.line}:${h.kind}:${h.token}`).slice(0, 6).join(', ')}`);
      continue;
    }

    const coreHits = hits.filter((h) => h.kind !== 'arbitrary-color-var');
    const arbitraryHits = hits.filter((h) => h.kind === 'arbitrary-color-var');

    if (coreHits.length > 0) {
      if (allowlistSet.has(rel)) {
        warnings.push({ rel, hits: coreHits });
      } else {
        errors.push({ rel, hits: coreHits });
      }
    }

    if (arbitraryHits.length > 0) {
      if (arbitraryAllowlistSet.has(rel)) {
        arbitraryWarnings.push({ rel, hits: arbitraryHits });
      } else {
        arbitraryErrors.push({ rel, hits: arbitraryHits });
      }
    }
  }

  if (writeMode) return;

  console.log('=== lint:colors ===');

  if (warnings.length > 0) {
    console.log(`\nPeringatan (allowlist, ${warnings.length} berkas):`);
    for (const { rel, hits } of warnings) {
      console.log(`  WARN  ${rel}: ${hits.length} temuan`);
    }
  }

  if (arbitraryWarnings.length > 0) {
    console.log(`\nPeringatan [var(--color- (allowlist sementara, ${arbitraryWarnings.length} berkas):`);
    for (const { rel, hits } of arbitraryWarnings) {
      console.log(`  WARN  ${rel}: ${hits.length} temuan`);
    }
  }

  if (errors.length > 0) {
    console.error(`\nGAGAL (${errors.length} berkas di luar allowlist):`);
    for (const { rel, hits } of errors) {
      console.error(`  FAIL  ${rel}: ${hits.length} temuan`);
      for (const h of hits.slice(0, 10)) {
        console.error(`        L${h.line} [${h.kind}] ${h.token}`);
      }
      if (hits.length > 10) {
        console.error(`        ... +${hits.length - 10} lainnya`);
      }
    }
  }

  if (arbitraryErrors.length > 0) {
    console.error(`\nGAGAL [var(--color- (${arbitraryErrors.length} berkas di luar allowlist):`);
    for (const { rel, hits } of arbitraryErrors) {
      console.error(`  FAIL  ${rel}: ${hits.length} temuan`);
      for (const h of hits.slice(0, 10)) {
        console.error(`        L${h.line} [${h.kind}] ${h.token}`);
      }
      if (hits.length > 10) {
        console.error(`        ... +${hits.length - 10} lainnya`);
      }
    }
  }

  const totalWarnHits = warnings.reduce((sum, w) => sum + w.hits.length, 0);
  const totalErrHits = errors.reduce((sum, e) => sum + e.hits.length, 0);
  const totalArbWarnHits = arbitraryWarnings.reduce((sum, w) => sum + w.hits.length, 0);
  const totalArbErrHits = arbitraryErrors.reduce((sum, e) => sum + e.hits.length, 0);
  console.log(
    `\nRingkasan: ${errors.length} berkas gagal (${totalErrHits} temuan), ${warnings.length} berkas peringatan (${totalWarnHits} temuan), ${allowlistArr.length} berkas di allowlist.`
  );
  console.log(
    `Ringkasan [var(--color-: ${arbitraryErrors.length} berkas gagal (${totalArbErrHits} temuan), ${arbitraryWarnings.length} berkas peringatan (${totalArbWarnHits} temuan), ${arbitraryAllowlistArr.length} berkas di allowlist.`
  );

  if (errors.length > 0 || arbitraryErrors.length > 0) {
    process.exitCode = 1;
  }
}

main();
