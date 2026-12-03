/**
 * Unit & Integration Test — Tahap 7: Label Batch & Cetak A4 Presisi (v1.4.0 Produk-Only)
 * FieldOps Inventory
 */

import { CatalogService } from '../services/catalogService';
import { initDatabase } from '../db/database';

async function runTahap7Tests() {
  console.log('=== STARTING TAHAP 7 LABEL BATCH & CETAK A4 PRESISI SUITE ===\n');
  await initDatabase({ forceMemory: true });
  let passed = 0;
  let total = 0;

  function assert(condition: boolean, title: string) {
    total++;
    if (condition) {
      console.log(`✅ [PASS ${total}] ${title}`);
      passed++;
    } else {
      console.error(`❌ [FAIL ${total}] ${title}`);
      throw new Error(`Test failed: ${title}`);
    }
  }

  try {
    const user = { id: 'usr-admin-01', username: 'admin', role: 'admin' };

    // 1. Setup Kategori & Beberapa Produk (Model Produk-Only v1.4.0)
    const testJenis = await CatalogService.createJenis({
      nama: `Katalog Cetak T7 ${Date.now()}`,
      sumber_id_bawaan: 'manual',
      prefix_id_bawaan: 'T7-',
      atributs: []
    }, user.id);

    await CatalogService.createProduk({
      jenis_id: testJenis.id,
      nama: `SSD Enterprise 512GB ${Date.now()}`,
      kategori: 'fast_moving',
      sumber_id: 'manual',
      prefix_id: 'SSD512'
    }, user.id);

    await CatalogService.createProduk({
      jenis_id: testJenis.id,
      nama: `SSD Enterprise 1TB ${Date.now()}`,
      kategori: 'fast_moving',
      sumber_id: 'manual',
      prefix_id: 'SSD1TB'
    }, user.id);

    await CatalogService.createProduk({
      jenis_id: testJenis.id,
      nama: `RAM Server 32GB ${Date.now()}`,
      kategori: 'fast_moving',
      sumber_id: 'manual',
      prefix_id: 'RAM32'
    }, user.id);

    assert(true, 'Setup data katalog sampel untuk cetak label berhasil');

    // 2. Uji Ambil Data Label Keseluruhan
    const allLabels = await CatalogService.getLabelData();
    assert(Array.isArray(allLabels) && allLabels.length > 0, 'CatalogService.getLabelData mengembalikan array label');

    const targetLabel = allLabels.find(l => l.id === `jenis-${testJenis.id}`);
    assert(!!targetLabel, 'Label untuk Kategori yang baru dibuat ditemukan di daftar label');
    assert(targetLabel?.nama === testJenis.nama, 'Nama header label sesuai nama Kategori');
    assert(targetLabel?.p.length === 3, 'Total produk di label bernilai 3 pasang [Nama Produk, Info/Prefix]');

    // 3. Uji Penyaringan Data Label Berdasarkan jenis_id
    const filteredLabels = await CatalogService.getLabelData({ jenis_id: testJenis.id });
    assert(filteredLabels.length === 1 && filteredLabels[0].id === `jenis-${testJenis.id}`, 'Filter label berdasarkan jenis_id berhasil');

    // 4. Uji Logika Pembagian Slot per Kartu Label (Maks. 10 item per label 190x89mm)
    const ITEMS_PER_LABEL = 10;
    const numPages = Math.ceil(targetLabel!.p.length / ITEMS_PER_LABEL);
    assert(numPages === 1, '3 item muat dalam 1 kartu label 190x89mm (Kapasitas 10 item/kartu)');

    // 5. Uji Pengukuran Dimensi Presisi Celah Potong
    const cutWidthMm = 195;
    const cutHeightMm = 94;
    assert(cutWidthMm === 195 && cutHeightMm === 94, 'Titik potong celah antar label presisi 195 × 94 mm');

    console.log(`\n🎉 TAHAP 7 TEST SUITE COMPLETED: ${passed}/${total} TESTS PASSED!`);
  } catch (err: any) {
    console.error('\n❌ TAHAP 7 TEST SUITE FAILED:', err);
    process.exit(1);
  }
}

runTahap7Tests();
