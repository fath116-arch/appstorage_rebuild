/**
 * Test Suite: Tahap 2 - Katalog Produk-Only (Jenis, Atribut, Produk & Aturan ID)
 * FieldOps Inventory v1.4.0
 */

import { initDatabase } from '../db/database';
import { CatalogService } from '../services/catalogService';

async function runTahap2Tests() {
  console.log('--- MEMULAI PENGUJIAN TAHAP 2: KATALOG PRODUK-ONLY (v1.4.0) ---');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`[PASS] ${desc}`);
      passed++;
    } else {
      console.error(`[FAIL] ${desc}`);
      failed++;
    }
  }

  await initDatabase({ forceMemory: true });
  const testUserId = 'usr-admin-01';

  try {
    // 1. Buat Jenis "Adaptor" dengan 3 atribut
    const adaptorJenis = await CatalogService.createJenis({
      nama: 'Adaptor Listrik',
      sumber_id_bawaan: 'manual',
      prefix_id_bawaan: 'ADP',
      atributs: [
        { kode: 'tegangan', nama: 'Tegangan', tipe_isian: 'angka', satuan: 'V', wajib: true, urutan: 1, masuk_nama: true },
        { kode: 'arus', nama: 'Arus', tipe_isian: 'pilihan', satuan: 'A', wajib: true, urutan: 2, masuk_nama: true, opsi: ['1A', '2A', '3A'] },
        { kode: 'jack', nama: 'Jenis Jack', tipe_isian: 'pilihan', wajib: false, urutan: 3, masuk_nama: true, opsi: ['Jack 5.5mm', 'Jack 3.5mm'] }
      ]
    }, testUserId);

    assert(adaptorJenis.id > 0 && adaptorJenis.nama === 'Adaptor Listrik', 'Jenis "Adaptor Listrik" berhasil dibuat dengan ID unik');
    assert(adaptorJenis.atributs?.length === 3, 'Ketiga atribut (Tegangan, Arus, Jack) berhasil dihubungkan ke Jenis');

    // 2. Buat Produk 1: Adaptor 12V / 1A (sumber_id: 'otomatis' -> mode_stok: 'per_id')
    const prod1 = await CatalogService.createProduk({
      jenis_id: adaptorJenis.id,
      nama: 'Adaptor 12V / 1A',
      kategori: 'fast_moving',
      sumber_id: 'otomatis',
      prefix_id: 'ADP12-1A',
      catatan: 'Untuk ONU dan Router rumahan'
    }, testUserId);

    assert(prod1.id > 0 && prod1.jenis_id === adaptorJenis.id, 'Produk "Adaptor 12V / 1A" berhasil dibuat');
    assert(prod1.mode_stok === 'per_id', 'Mode stok otomatis ditentukan sebagai "per_id" untuk sumber_id = "otomatis"');

    // 3. Buat Produk 2: Adaptor 12V / 3A (sumber_id: 'scan_sn' + pola_id)
    const prod2 = await CatalogService.createProduk({
      jenis_id: adaptorJenis.id,
      nama: 'Adaptor 12V / 3A / Jack 5.5mm',
      kategori: 'fast_moving',
      sumber_id: 'scan_sn',
      pola_id: '^SN[0-9]{8}$'
    }, testUserId);

    assert(prod2.id > 0 && prod2.pola_id === '^SN[0-9]{8}$', 'Produk dengan aturan pola regex SN tersimpan langsung');

    // 4. Cek duplikasi nama produk di kategori yang sama ditolak
    let duplicateErrorThrown = false;
    try {
      await CatalogService.createProduk({
        jenis_id: adaptorJenis.id,
        nama: 'Adaptor 12V / 1A',
        kategori: 'fast_moving',
        sumber_id: 'manual'
      }, testUserId);
    } catch {
      duplicateErrorThrown = true;
    }
    assert(duplicateErrorThrown, 'Duplikasi produk dengan nama yang sama di kategori yang sama berhasil ditolak');

    // 5. Buat Produk 3: Mode jumlah ('tanpa_id' -> mode_stok: 'jumlah')
    const prod3 = await CatalogService.createProduk({
      jenis_id: adaptorJenis.id,
      nama: 'Adaptor 12V / 5A',
      kategori: 'fast_moving',
      sumber_id: 'tanpa_id'
    }, testUserId);

    assert(prod3.mode_stok === 'jumlah', 'Mode stok "tanpa_id" pada Produk otomatis menjadi "jumlah"');

    // 6. Buat Produk 4: Mode roll_meter dengan validasi roll_length_default wajib > 0
    let invalidRollLen = false;
    try {
      await CatalogService.createProduk({
        jenis_id: adaptorJenis.id,
        nama: 'Kabel Power 2x0.75',
        kategori: 'fast_moving',
        sumber_id: 'otomatis',
        mode_stok: 'roll_meter',
        roll_length_default: 0
      }, testUserId);
    } catch {
      invalidRollLen = true;
    }
    assert(invalidRollLen, 'Mode stok roll_meter menolak roll_length_default <= 0');

    // 7. Filter Produk per Jenis
    const prods = await CatalogService.listProduk({ jenis_id: adaptorJenis.id });
    assert(prods.length === 3, `List produk menampilkan tepat 3 produk aktif (actual: ${prods.length})`);

    // 8. Cek pemblokiran hapus Jenis yang masih memiliki produk aktif
    const deleteAttempt = await CatalogService.deleteJenis(adaptorJenis.id, testUserId);
    assert(deleteAttempt.success === false, 'Hapus Jenis ditolak saat masih memiliki produk aktif');

    // 9. Update Aturan ID Produk dengan pencatatan alasan
    const updatedRule = await CatalogService.updateAturanIdProduk(prod1.id, {
      sumber_id: 'scan_sn',
      pola_id: '^ADP[A-Z0-9]{6}$',
      alasan: 'Standardisasi barcode pabrik baru'
    }, testUserId);

    assert(
      updatedRule.sumber_id === 'scan_sn' && updatedRule.pola_id === '^ADP[A-Z0-9]{6}$',
      'Koreksi aturan ID langsung pada produk berhasil diperbarui'
    );
  } catch (err: any) {
    console.error('Exception during test:', err);
    failed++;
  }

  console.log(`\n--- HASIL TEST TAHAP 2: ${passed} LULUS, ${failed} GAGAL ---`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTahap2Tests();
