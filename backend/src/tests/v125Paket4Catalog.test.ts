/**
 * Test Suite: FieldOps Paket 4 Katalog & Kondisi Item (v1.4.0 Produk-Only)
 * Lokasi: backend/src/tests/v125Paket4Catalog.test.ts
 */

import { executeQuery, initDatabase } from '../db/database';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`  ✓ PASS: ${name}`);
  } catch (err: any) {
    results.push({ name, passed: false, error: err.message });
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.stack || err.message}`);
  }
}

async function runTestSuite() {
  console.log('================================================================');
  console.log(' RUNNING TESTS: FieldOps Paket 4 (Katalog Produk & Kondisi v1.4.0)');
  console.log('================================================================\n');

  await test('Inisialisasi database dan skema v1.4.0 berjalan tanpa error', async () => {
    await initDatabase({ forceMemory: true });
  });

  const testUserId = `user-tester-${Date.now()}`;

  await executeQuery(
    `INSERT INTO users (id, username, name, email, role, department, password_hash, salt, status)
     VALUES (?, ?, ?, ?, 'admin', 'IT', 'dummyhash', 'dummysalt', 'ACTIVE')`,
    [testUserId, `admin_${Date.now()}`, 'Admin Test', `adm_${Date.now()}@test.com`]
  );

  const testBox = await StockService.createBox('BOX-PKT4', 'Box Pengujian Paket 4', testUserId);
  const testBoxId = testBox.id;

  const jenis = await CatalogService.createJenis({
    nama: `Jenis P4 ${Date.now()}`,
    sumber_id_bawaan: 'manual',
    atributs: []
  }, testUserId);

  // 2. Test Nilai Default Produk Lama
  await test('Produk memiliki nilai default kategori_barang dan tipe_stok', async () => {
    const legacyProdRes = await executeQuery<any>(
      `INSERT INTO produk (jenis_id, nama, kategori, catatan, aktif, dibuat_oleh)
       VALUES (?, ?, 'fast_moving', 'Legacy product', 1, ?)`,
      [jenis.id, 'Produk Lama Suku Cadang', testUserId]
    );

    const legacyId = (legacyProdRes as any).insertId || (legacyProdRes as any).id;
    const prod = await CatalogService.getProdukById(legacyId);
    if (!prod) throw new Error('Legacy product not found');

    if (prod.kategori_barang !== 'Barang Habis Pakai') {
      throw new Error(`Expected default 'Barang Habis Pakai', got '${prod.kategori_barang}'`);
    }
    if (prod.tipe_stok !== 'unit') {
      throw new Error(`Expected default 'unit', got '${prod.tipe_stok}'`);
    }
  });

  // 3. Test Buat Produk Baru dengan Kategori Barang 'Alat' dan Tipe Stok 'pcs'
  let newProdId = 0;
  await test('Pembuatan produk baru dengan kategori_barang Alat dan sumber_id manual', async () => {
    const prod = await CatalogService.createProduk({
      jenis_id: jenis.id,
      nama: 'Tang Crimping RJ45 Pro',
      kategori: 'fast_moving',
      kategori_barang: 'Alat',
      tipe_stok: 'pcs',
      sumber_id: 'manual',
      mode_stok: 'per_id',
      catatan: 'Toolkit teknisi lapangan'
    }, testUserId);

    newProdId = prod.id;
    if (prod.kategori_barang !== 'Alat') {
      throw new Error(`Expected kategori_barang 'Alat', got '${prod.kategori_barang}'`);
    }
    if (prod.tipe_stok !== 'pcs') {
      throw new Error(`Expected tipe_stok 'pcs', got '${prod.tipe_stok}'`);
    }
  });

  // 4. Test Filter Katalog berdasarkan Kategori Barang
  await test('CatalogService.listProduk dapat memfilter berdasarkan kategori_barang', async () => {
    const prodsAlat = await CatalogService.listProduk({ kategori_barang: 'Alat' });
    const exists = prodsAlat.some(p => p.id === newProdId);
    if (!exists) {
      throw new Error('Produk dengan kategori_barang Alat tidak muncul di hasil filter');
    }

    const prodsHabisPakai = await CatalogService.listProduk({ kategori_barang: 'Barang Habis Pakai' });
    const shouldNotExist = prodsHabisPakai.some(p => p.id === newProdId);
    if (shouldNotExist) {
      throw new Error('Produk kategori_barang Alat keliru muncul di filter Barang Habis Pakai');
    }
  });

  // 5. Test Tipe Stok Suggestions
  await test('CatalogService.getTipeStokSuggestions mengembalikan daftar saran unik', async () => {
    const suggestions = await CatalogService.getTipeStokSuggestions();
    if (!Array.isArray(suggestions) || suggestions.length === 0) {
      throw new Error('Suggestions harus berupa array non-kosong');
    }
    if (!suggestions.includes('pcs')) {
      throw new Error("Suggestions harus memuat 'pcs' yang baru saja digunakan");
    }
  });

  // 6. Test Input Item dengan Kondisi langsung ke Produk
  let itemBaikId = '';
  let itemRusakId = '';

  await test('Input item fisik dengan kondisi Baru dan Baik langsung pada Produk', async () => {
    const kodeItem1 = `SN-PKT4-01-${Date.now()}`;
    await StockService.inputStokItemSingle({
      produk_id: newProdId,
      box_id: testBoxId,
      kode_id: kodeItem1,
      user_id: testUserId,
      kondisi: 'Baru',
      catatan_kondisi: 'Segel pabrik'
    });
    itemBaikId = kodeItem1;

    const kodeItem2 = `SN-PKT4-02-${Date.now()}`;
    await StockService.inputStokItemSingle({
      produk_id: newProdId,
      box_id: testBoxId,
      kode_id: kodeItem2,
      user_id: testUserId,
      kondisi: 'Baik'
    });
    itemRusakId = kodeItem2;

    const check1 = await StockService.checkDuplicateKodeId(kodeItem1);
    if (!check1.exists || check1.item?.kondisi !== 'Baru') {
      throw new Error(`Kondisi item 1 harus 'Baru', didapat: ${check1.item?.kondisi}`);
    }
  });

  // 7. Test Ubah Kondisi Item
  await test('StockService.updateKondisiItem memperbarui kondisi ke Rusak dan mencatat catatan_kondisi', async () => {
    const updateRes = await StockService.updateKondisiItem({
      itemId: itemRusakId,
      kondisi: 'Rusak',
      catatanKondisi: 'Gagang patah saat uji beban',
      userId: testUserId
    });

    if (!updateRes.success || updateRes.item.kondisi !== 'Rusak') {
      throw new Error(`Gagal mengubah kondisi ke Rusak: ${JSON.stringify(updateRes)}`);
    }

    const check = await StockService.checkDuplicateKodeId(itemRusakId);
    if (check.item?.kondisi !== 'Rusak') {
      throw new Error(`Kondisi database belum diperbarui ke Rusak`);
    }
    if (check.item?.catatan_kondisi !== 'Gagang patah saat uji beban') {
      throw new Error(`Catatan kondisi tidak tersimpan`);
    }
  });

  // 8. Test Item Rusak Tidak Dihitung Sebagai Stok Tersedia pada Produk
  await test('Item berstatus Rusak tidak dihitung sebagai stok tersedia dan masuk kelompok stok_rusak', async () => {
    const prodDetail = await CatalogService.getProdukById(newProdId);
    if (!prodDetail) throw new Error('Produk tidak ditemukan');

    if (prodDetail.stok_total !== 2) {
      throw new Error(`Expected stok_total = 2, got ${prodDetail.stok_total}`);
    }
    if (prodDetail.stok_tersedia !== 1) {
      throw new Error(`Expected stok_tersedia = 1 (exclude Rusak), got ${prodDetail.stok_tersedia}`);
    }
    if (prodDetail.stok_baru_normal !== 1) {
      throw new Error(`Expected stok_baru_normal = 1, got ${prodDetail.stok_baru_normal}`);
    }
    if (prodDetail.stok_rusak !== 1) {
      throw new Error(`Expected stok_rusak = 1, got ${prodDetail.stok_rusak}`);
    }
  });

  // 9. Test Barang Keluar & Restore Item dari Arsip dengan Kondisi
  await test('StockService.barangKeluarSingle + restoreItemFromArchive menyimpan kondisi & catatan', async () => {
    const outRes = await StockService.barangKeluarSingle({
      kodeId: itemBaikId,
      userId: testUserId,
      catatan: 'Penggunaan alat uji paket 4'
    });
    if (!outRes.success) {
      throw new Error(`Barang keluar gagal: ${JSON.stringify(outRes)}`);
    }

    const restoreRes = await StockService.restoreItemFromArchive({
      kodeId: itemBaikId,
      targetBoxId: testBoxId,
      userId: testUserId,
      confirmProductMatched: true,
      kondisi: 'Baik',
      catatanKondisi: 'Telah diperiksa kembali setelah selesai pekerjaan'
    });

    if (!restoreRes.success) {
      throw new Error(`Restore gagal: ${JSON.stringify(restoreRes)}`);
    }

    const check = await StockService.checkDuplicateKodeId(itemBaikId);
    if (check.item?.status !== 'aktif') {
      throw new Error(`Item ${itemBaikId} harusnya kembali berstatus 'aktif'`);
    }
    if (check.item?.kondisi !== 'Baik') {
      throw new Error(`Item ${itemBaikId} kondisi harusnya 'Baik', didapat: ${check.item?.kondisi}`);
    }
    if (!check.item?.catatan_kondisi?.includes('diperiksa kembali')) {
      throw new Error(`Catatan kondisi saat restore tidak tersimpan`);
    }
  });

  // 10. Test Isi Storage Box 1-Level per Produk
  await test('StockService.getBoxContents menampilkan daftar produk beserta kondisi itemnya', async () => {
    const contents = await StockService.getBoxContents(testBoxId);
    if (!contents || !contents.contents) {
      throw new Error('Gagal mengambil isi box');
    }

    let foundItem = false;
    for (const [, prodObj] of Object.entries(contents.contents)) {
      for (const it of (prodObj as any).items || []) {
        if (it.kode_id === itemRusakId) {
          foundItem = true;
          if (it.kondisi !== 'Rusak') {
            throw new Error(`Kondisi item di isi box harus 'Rusak', didapat: ${it.kondisi}`);
          }
        }
      }
    }

    if (!foundItem) {
      throw new Error(`Item ${itemRusakId} tidak ditemukan di isi box`);
    }
  });

  console.log('\n================================================================');
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = results.filter(r => !r.passed).length;
  console.log(` TOTAL TESTS: ${results.length} | PASS: ${passedCount} | FAIL: ${failedCount}`);
  console.log('================================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
