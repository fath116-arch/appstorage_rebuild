/**
 * verify-dist.mjs — Penjaga build produksi FieldOps IT.
 * Memastikan artefak produksi di frontend/dist tidak memuat halaman dev-only /dev/palette.
 * Keluar dengan kode 1 jika ditemukan salah satu penanda terlarang.
 */

import fs from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.resolve(process.cwd(), 'frontend', 'dist');
const FORBIDDEN_PATTERNS = [
  'PalettePreview',
  'dev/palette',
  'Pratinjau Palet',
];

const TEXT_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.css',
  '.html',
  '.json',
  '.webmanifest',
  '.svg',
  '.txt',
  '.map',
]);

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error(`[verify:dist] GAGAL: Direktori build tidak ditemukan: ${DIST_DIR}`);
  process.exit(1);
}

const files = walkFiles(DIST_DIR);
const findings = [];

for (const filePath of files) {
  const relPath = path.relative(process.cwd(), filePath);
  const fileName = path.basename(filePath);

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (fileName.includes(pattern)) {
      findings.push({ file: relPath, pattern, location: 'nama berkas' });
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  if (!TEXT_EXTENSIONS.has(ext)) continue;

  const content = fs.readFileSync(filePath, 'utf8');
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (content.includes(pattern)) {
      findings.push({ file: relPath, pattern, location: 'isi berkas' });
    }
  }
}

if (findings.length > 0) {
  console.error(`[verify:dist] GAGAL: Ditemukan ${findings.length} kebocoran /dev/palette di frontend/dist:`);
  for (const item of findings) {
    console.error(`  - ${item.file} (${item.location}: "${item.pattern}")`);
  }
  process.exit(1);
}

console.log(
  `[verify:dist] LULUS: ${files.length} berkas di frontend/dist bebas dari ${FORBIDDEN_PATTERNS.join(', ')}.`
);
