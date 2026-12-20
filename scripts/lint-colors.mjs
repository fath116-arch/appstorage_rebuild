import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SCAN_DIR = path.join(ROOT, 'frontend', 'src');
const ALLOWLIST_PATH = path.join(ROOT, 'scripts', 'lint-colors.allowlist.json');

const SCAN_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css']);

const EXCLUDED_FILES = new Set(['frontend/src/theme/palette.ts']);
const EXCLUDED_PREFIXES = ['frontend/src/dev/'];

// 32 berkas yang sudah dimigrasi (14 Fase 2B + 9 Fase 2C + 4 Batch 1 + 5 Batch 2) tidak boleh masuk allowlist.
const MIGRATED_FILES = new Set([
  // Fase 2B (14)
  'frontend/src/components/common/Button.tsx',
  'frontend/src/components/common/Checkbox.tsx',
  'frontend/src/components/common/Radio.tsx',
  'frontend/src/components/common/Switch.tsx',
  'frontend/src/components/common/Tabs.tsx',
  'frontend/src/components/common/SlidingTabs.tsx',
  'frontend/src/components/common/CardKit.tsx',
  'frontend/src/components/common/Table.tsx',
  'frontend/src/components/common/FormField.tsx',
  'frontend/src/components/common/FormControls.tsx',
  'frontend/src/components/common/EmptyState.tsx',
  'frontend/src/components/common/ConfirmDeleteModal.tsx',
  'frontend/src/components/common/DataSyncStatus.tsx',
  'frontend/src/components/ToastContainer.tsx',
  // Fase 2C (9)
  'frontend/src/components/Navbar.tsx',
  'frontend/src/components/AppSidebar.tsx',
  'frontend/src/components/MobileBottomNav.tsx',
  'frontend/src/components/MobileInputScanSheet.tsx',
  'frontend/src/components/ThemeSelector.tsx',
  'frontend/src/components/PWAInstallButton.tsx',
  'frontend/src/components/UserRoleSwitcher.tsx',
  'frontend/src/App.tsx',
  'frontend/src/components/LoginScreen.tsx',
  // Fase 2D Batch 1 (4)
  'frontend/src/components/GoLiveModal.tsx',
  'frontend/src/components/MobileAccessModal.tsx',
  'frontend/src/components/SecurityReportModal.tsx',
  'frontend/src/components/DownloadModal.tsx',
  // Fase 2D Batch 2 (5)
  'frontend/src/components/catalog/CableRollsModal.tsx',
  'frontend/src/components/catalog/CatalogImportModal.tsx',
  'frontend/src/components/stock/BoxContentModal.tsx',
  'frontend/src/components/StockInOutModal.tsx',
  'frontend/src/components/catalog/ProductStockDetailScreen.tsx',
]);

// Pengecualian literal warna terarah:
// - MobileAccessModal QR: warna hitam-putih kontras tinggi (#0f172a / #ffffff)
//   dipertahankan wajib agar kode QR mudah dibaca oleh kamera scanner ponsel.
const FILE_HEX_EXCEPTIONS = new Map([
  ['frontend/src/components/MobileAccessModal.tsx', new Set(['#0f172a', '#ffffff'])],
]);

const HEX_RE = /(?<![&\w-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const FUNC_COLOR_RE = /\b(?:rgba?|hsla?|oklch)\(/g;
const BANNED_CLASS_RE =
  /\b(?:bg|text|border|ring|from|to|via|divide|placeholder|outline|decoration|fill|stroke|accent|caret)-(?:blue|teal|cyan|indigo|sky|purple|red)-(?:50|100|200|300|400|500|600|700|800|900|950)(?:\/\d+)?\b/g;
const ACCENT_STRONG_TEXT_RE = /\btext-accent-strong\b/g;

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
  }
  return violations;
}

function loadAllowlist() {
  if (!fs.existsSync(ALLOWLIST_PATH)) return [];
  const parsed = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'));
  if (!Array.isArray(parsed)) {
    throw new Error('scripts/lint-colors.allowlist.json harus berupa array string path.');
  }
  return parsed.map((p) => String(p).replace(/\\/g, '/'));
}

function main() {
  const allowlistArr = loadAllowlist();
  const allowlistSet = new Set(allowlistArr);
  const forbiddenInAllowlist = allowlistArr.filter((f) => MIGRATED_FILES.has(f));

  const files = collectFiles(SCAN_DIR).sort((a, b) => toPosixRel(a).localeCompare(toPosixRel(b)));
  const errors = [];
  const warnings = [];
  const writeMode = process.argv.includes('--print-violators');

  for (const file of files) {
    const rel = toPosixRel(file);
    const hits = scanFile(file);
    if (hits.length === 0) continue;

    if (writeMode) {
      console.log(`${rel}\t${hits.length}\t${hits.map((h) => `${h.line}:${h.kind}:${h.token}`).slice(0, 6).join(', ')}`);
      continue;
    }

    if (allowlistSet.has(rel)) {
      warnings.push({ rel, hits });
    } else {
      errors.push({ rel, hits });
    }
  }

  if (writeMode) return;

  console.log('=== lint:colors ===');
  if (forbiddenInAllowlist.length > 0) {
    console.error('\nERROR: Berkas yang sudah dimigrasi tidak boleh ada di allowlist:');
    for (const f of forbiddenInAllowlist) {
      console.error(`  - ${f}`);
    }
  }

  if (warnings.length > 0) {
    console.log(`\nPeringatan (allowlist, ${warnings.length} berkas):`);
    for (const { rel, hits } of warnings) {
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

  const totalWarnHits = warnings.reduce((sum, w) => sum + w.hits.length, 0);
  const totalErrHits = errors.reduce((sum, e) => sum + e.hits.length, 0);
  console.log(
    `\nRingkasan: ${errors.length} berkas gagal (${totalErrHits} temuan), ${warnings.length} berkas peringatan (${totalWarnHits} temuan), ${allowlistArr.length} berkas di allowlist.`
  );

  if (errors.length > 0 || forbiddenInAllowlist.length > 0) {
    process.exitCode = 1;
  }
}

main();
