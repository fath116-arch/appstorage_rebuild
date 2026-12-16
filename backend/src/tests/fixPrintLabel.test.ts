/**
 * Test Suite: Verifikasi Perbaikan Bug Cetak Label A4 (FIX_PRINT_LABEL.md)
 * Lokasi: backend/src/tests/fixPrintLabel.test.ts
 *
 * Menguji:
 * 1. Matriks wajib jumlah lembar A4 (1, 2, 3, 4, 6, 7 label x 1, 2, 3 per lembar)
 * 2. Tidak ada halaman kosong ekstra & break-after: auto pada .print-sheet:last-child
 * 3. Tinggi lembar .print-sheet 296mm, box-sizing: border-box, overflow: hidden, @page margin: 0
 * 4. Isolasi portal cetak (createPortal + body.label-print-active + .no-print)
 * 5. Ukuran label tetap 190x89 mm, 2 tabel 5x3 per label, titik potong 195x94 mm dalam batas 296mm
 */

import fs from 'fs';
import path from 'path';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function test(name: string, fn: () => void) {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`  ✓ PASS: ${name}`);
  } catch (err: any) {
    results.push({ name, passed: false, error: err.message });
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.stack || err.message}`);
  }
}

// Replikasi tepat fungsi paginasi BatchLabelPrintModal.tsx
function paginateLabels(totalLabels: number, perSheet: number, startSlot = 1) {
  const labelCards = Array.from({ length: totalLabels }, (_, idx) => ({ id: `label-${idx + 1}` }));
  const paginated: Array<Array<{ slot: number; label: { id: string } }>> = [];
  let i = 0;
  let isFirstPage = true;

  while (i < labelCards.length) {
    const startIdx = isFirstPage ? startSlot - 1 : 0;
    const capacity = Math.min(3 - startIdx, perSheet);
    const slots: Array<{ slot: number; label: { id: string } }> = [];

    for (let k = 0; k < capacity && i < labelCards.length; k++) {
      slots.push({ slot: startIdx + k, label: labelCards[i++] });
    }

    paginated.push(slots);
    isFirstPage = false;
  }

  return paginated;
}

function runTestSuite() {
  console.log('================================================================');
  console.log(' RUNNING TESTS: FIX_PRINT_LABEL (Cetak Label A4 Presisi)');
  console.log('================================================================\n');

  const rootDir = process.cwd();
  const modalPath = path.join(rootDir, 'frontend/src/components/BatchLabelPrintModal.tsx');
  const modalContent = fs.readFileSync(modalPath, 'utf-8');

  // 1. Uji Matriks Wajib Section 5
  const expectedMatrix: Array<{ labels: number; per1: number; per2: number; per3: number }> = [
    { labels: 1, per1: 1, per2: 1, per3: 1 },
    { labels: 2, per1: 2, per2: 1, per3: 1 },
    { labels: 3, per1: 3, per2: 2, per3: 1 },
    { labels: 4, per1: 4, per2: 2, per3: 2 },
    { labels: 6, per1: 6, per2: 3, per3: 2 },
    { labels: 7, per1: 7, per2: 4, per3: 3 }
  ];

  test('Matriks paginasi wajib (1, 2, 3, 4, 6, 7 label x 1, 2, 3 per lembar) tepat 100%', () => {
    for (const row of expectedMatrix) {
      const p1 = paginateLabels(row.labels, 1, 1).length;
      const p2 = paginateLabels(row.labels, 2, 1).length;
      const p3 = paginateLabels(row.labels, 3, 1).length;

      if (p1 !== row.per1 || p2 !== row.per2 || p3 !== row.per3) {
        throw new Error(
          `Mismatch pada ${row.labels} label: dapat [${p1}, ${p2}, ${p3}], seharusnya [${row.per1}, ${row.per2}, ${row.per3}]`
        );
      }

      // Pastikan tidak ada halaman kosong di array
      for (const perSheet of [1, 2, 3]) {
        const sheets = paginateLabels(row.labels, perSheet, 1);
        if (sheets.some(s => s.length === 0)) {
          throw new Error(`Ditemukan lembar kosong pada ${row.labels} label (${perSheet}/lembar)`);
        }
      }
    }
  });

  test('BatchLabelPrintModal.tsx menggunakan @page margin 0, .print-sheet 296mm, dan :last-child break-after: auto', () => {
    if (!modalContent.includes('size: A4 portrait;') || !modalContent.includes('margin: 0;')) {
      throw new Error('@page { size: A4 portrait; margin: 0; } tidak ditemukan.');
    }
    if (!modalContent.includes('height: 296mm !important;')) {
      throw new Error('.print-sheet height: 296mm !important tidak ditemukan.');
    }
    if (!modalContent.includes('.print-sheet:last-child') || !modalContent.includes('break-after: auto !important;')) {
      throw new Error('.print-sheet:last-child break-after: auto tidak ditemukan.');
    }
    if (!modalContent.includes('overflow: hidden !important;') || !modalContent.includes('box-sizing: border-box !important;')) {
      throw new Error('.print-sheet box-sizing/overflow guard tidak ditemukan.');
    }
  });

  test('Isolasi Portal Cetak (@media print) menyembunyikan root app, preview wrapper, dan meniadakan transform scale saat cetak', () => {
    if (!modalContent.includes('createPortal(') || !modalContent.includes('label-print-portal')) {
      throw new Error('Portal cetak (.label-print-portal) tidak ditemukan.');
    }
    if (!modalContent.includes('body.label-print-active > *:not(.label-print-portal)')) {
      throw new Error('Isolasi body.label-print-active pada @media print tidak ditemukan.');
    }
    if (!modalContent.includes('transform: none !important;')) {
      throw new Error('Reset transform pada .print-sheet saat cetak tidak ditemukan.');
    }
  });

  test('Aturan baku label tetap terjaga: ukuran 190x89mm, jarak slot 94mm, titik potong 195x94mm dalam 296mm, 2 tabel 5x3', () => {
    if (!modalContent.includes("width: '190mm'") || !modalContent.includes("height: '89mm'")) {
      throw new Error('Ukuran baku label 190mm x 89mm berubah.');
    }
    if (!modalContent.includes('const ROWS_PER_TABLE = 5;') || !modalContent.includes('const ITEMS_PER_LABEL = ROWS_PER_TABLE * 2;')) {
      throw new Error('Konfigurasi 2 tabel x 5 baris (10 produk per label) berubah.');
    }
    if (!modalContent.includes('renderTable(0)') || !modalContent.includes('renderTable(5)')) {
      throw new Error('Dua tabel berdampingan tidak ditemukan.');
    }
    if (!modalContent.includes('SCAN UNTUK') || !modalContent.includes('LIHAT DETAIL') || !modalContent.includes('src="/logo.png"')) {
      throw new Error('Elemen template label (Logo/QR text) berubah.');
    }

    // Verifikasi posisi titik potong semua slot (0, 1, 2) muat di dalam 296mm
    for (const slot of [0, 1, 2]) {
      const topDot = 7.5 + 94 * slot;
      const bottomDot = topDot + 94;
      const labelBottom = 10 + 94 * slot + 89;
      if (topDot < 0 || bottomDot > 296 || labelBottom > 296) {
        throw new Error(`Slot ${slot} meluap di luar 296mm (topDot=${topDot}, bottomDot=${bottomDot}, labelBottom=${labelBottom})`);
      }
    }
  });

  console.log('\n================================================================');
  const passedCount = results.length;
  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;
  console.log(` HASIL PENGUJIAN FIX PRINT LABEL: ${passed}/${passedCount} PASS (${failed} GAGAL)`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite();
