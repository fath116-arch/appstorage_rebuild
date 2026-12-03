/**
 * Test Suite: Hapus & Modifikasi Katalog (Kategori, Atribut, Produk, Box) — v1.4.0 Produk-Only
 */

import { initDatabase } from '../db/database';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';

async function runTests() {
  console.log('================================================================');
  console.log('  PENGUJIAN HAPUS/EDIT KATALOG & PROTEKSI STOK AKTIF');
  console.log('================================================================');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`  ✅ [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${desc}`);
      failed++;
    }
  }

  await initDatabase({ forceMemory: true });

  const adminUser = { id: 'usr-admin-01', role: 'admin' };
  const suffix = Date.now().toString().slice(-6);

  try {
    // ------------------------------------------------------------------
    // 1. Setup Kategori + Atribut
    // ------------------------------------------------------------------
    const jenisA = await CatalogService.createJenis({
      nama: `Alat Ukur ${suffix}`,
      sumber_id_bawaan: 'manual',
      prefix_id_bawaan: 'ALU',
      atributs: [
        {
          kode: 'merk',
          nama: 'Merk',
          tipe_isian: 'pilihan',
          wajib: true,
          urutan: 1,
          masuk_nama: true,
          opsi: ['Fluke', 'Hioki']
        },
        {
          kode: 'cadangan',
          nama: 'Atribut Cadangan',
          tipe_isian: 'teks',
          wajib: false,
          urutan: 2,
          masuk_nama: false
        }
      ]
    }, adminUser.id);

    const jenisB = await CatalogService.createJenis({
      nama: `Kategori Lain ${suffix}`,
      sumber_id_bawaan: 'tanpa_id',
      atributs: []
    }, adminUser.id);

    const attrMerk = jenisA.atributs!.find(a => a.kode === 'merk')!;
    const attrCadangan = jenisA.atributs!.find(a => a.kode === 'cadangan')!;
    const opsiFluke = attrMerk.opsi!.find(o => o.nilai === 'Fluke')!;

    // ------------------------------------------------------------------
    // 2. Uji Edit Kategori (updateJenis) & Tolak Duplikat
    // ------------------------------------------------------------------
    const updatedJenisA = await CatalogService.updateJenis(jenisA.id, {
      nama: `Alat Ukur Optik ${suffix}`,
      sumber_id_bawaan: 'scan_sn',
      prefix_id_bawaan: 'OPT'
    }, adminUser.id);
    assert(
      updatedJenisA.nama === `Alat Ukur Optik ${suffix}` &&
      updatedJenisA.sumber_id_bawaan === 'scan_sn' &&
      updatedJenisA.prefix_id_bawaan === 'OPT',
      'updateJenis berhasil memperbarui nama dan aturan bawaan kategori'
    );

    let dupJenisError = false;
    try {
      await CatalogService.updateJenis(jenisA.id, { nama: jenisB.nama }, adminUser.id);
    } catch {
      dupJenisError = true;
    }
    assert(dupJenisError, 'updateJenis menolak nama duplikat dengan kategori aktif lain');

    // ------------------------------------------------------------------
    // 3. Buat Produk Langsung (Tanpa Tipe Varian)
    // ------------------------------------------------------------------
    const prod = await CatalogService.createProduk({
      jenis_id: jenisA.id,
      nama: `OTDR Pro Fluke ${suffix}`,
      kategori: 'recycle',
      kategori_barang: 'Alat',
      sumber_id: 'manual',
      mode_stok: 'per_id',
      prefix_id: 'OTDR'
    }, adminUser.id);

    // ------------------------------------------------------------------
    // 4. Uji Edit Atribut (updateAtribut) — Bebas di v1.4.0 tanpa tabel tipe_nilai
    // ------------------------------------------------------------------
    const updatedMerk = await CatalogService.updateAtribut(attrMerk.id, {
      kode: 'merk_alat',
      nama: 'Merk Resmi',
      tipe_isian: 'pilihan',
      wajib: true,
      masuk_nama: true,
      opsi: [
        { id: opsiFluke.id, nilai: 'Fluke Networks' },
        { nilai: 'EXFO' }
      ]
    }, adminUser.id);
    assert(
      updatedMerk.kode === 'merk_alat' &&
      updatedMerk.nama === 'Merk Resmi' &&
      Boolean(updatedMerk.opsi?.some(o => o.nilai === 'Fluke Networks')) &&
      Boolean(updatedMerk.opsi?.some(o => o.nilai === 'EXFO')) &&
      !updatedMerk.opsi?.some(o => o.nilai === 'Hioki'),
      'updateAtribut berhasil mengubah nama/kode, rename opsi, menambah opsi baru, dan menghapus opsi lama'
    );

    // ------------------------------------------------------------------
    // 5. Uji Hapus Atribut (canDeleteAtribut & deleteAtribut)
    // ------------------------------------------------------------------
    const canDelMerk = await CatalogService.canDeleteAtribut(attrMerk.id);
    assert(canDelMerk.canDelete === true, 'canDeleteAtribut mengizinkan hapus atribut setelah penghapusan tipe_nilai di v1.4.0');

    const delCadanganOk = await CatalogService.deleteAtribut(attrCadangan.id, adminUser.id);
    assert(delCadanganOk.success === true, 'deleteAtribut berhasil menghapus atribut kategori');

    // ------------------------------------------------------------------
    // 6. Setup Box & Stok untuk Menguji Proteksi Hapus Box & Produk
    // ------------------------------------------------------------------
    const box1 = await StockService.createBox(`BX1-${suffix}`, 'Rak Uji 1', adminUser.id);
    const box2 = await StockService.createBox(`BX2-${suffix}`, 'Rak Uji 2', adminUser.id);
    const kodeTool = `TOOL-SN-${suffix}`;

    await StockService.inputStokItemSingle({
      produk_id: prod.id,
      box_id: box1.id,
      kode_id: kodeTool,
      user_id: adminUser.id
    });

    // Hapus Box 1 yang masih berisi stok -> DITOLAK
    const canDelBox1 = await StockService.canDeleteBox(box1.id);
    assert(canDelBox1.canDelete === false, 'canDeleteBox menolak penghapusan box yang masih memiliki stok aktif');
    const delBox1Fail = await StockService.deleteBox(box1.id, adminUser.id);
    assert(delBox1Fail.success === false, 'deleteBox menolak penghapusan box berisi');

    // Hapus Produk yang masih memiliki stok aktif -> DITOLAK
    const canDelProdBusy = await CatalogService.canDeleteProduk(prod.id);
    assert(canDelProdBusy.canDelete === false, 'canDeleteProduk menolak penghapusan produk dengan stok aktif');
    const delProdFail = await CatalogService.deleteProduk(prod.id, adminUser.id);
    assert(delProdFail.success === false, 'deleteProduk menolak penghapusan produk dengan stok aktif');

    // ------------------------------------------------------------------
    // 7. Uji Hapus Box Kosong, Hapus Produk Kosong, & Hapus Kategori Kosong
    // ------------------------------------------------------------------
    const delBox2Empty = await StockService.deleteBox(box2.id, adminUser.id);
    assert(delBox2Empty.success === true, 'deleteBox berhasil menghapus Box 2 yang kosong');

    await StockService.updateKondisiItem({
      itemId: kodeTool,
      kondisi: 'Rusak',
      catatanKondisi: 'Kalibrasi sementara',
      userId: adminUser.id
    });
    await StockService.updateKondisiItem({
      itemId: kodeTool,
      kondisi: 'Baik',
      catatanKondisi: 'Selesai perbaikan kalibrasi',
      userId: adminUser.id
    });
    await StockService.barangKeluarSingle({
      kodeId: kodeTool,
      userId: adminUser.id,
      catatan: 'Dipindahkan ke stok proyek luar'
    });
    const delBox1Empty = await StockService.deleteBox(box1.id, adminUser.id);
    assert(delBox1Empty.success === true, 'deleteBox berhasil menghapus Box 1 setelah item dikeluarkan');

    const delProdOk = await CatalogService.deleteProduk(prod.id, adminUser.id);
    assert(delProdOk.success === true, 'deleteProduk berhasil memindahkan produk tanpa stok aktif ke Sampah');

    const delJenisAfter = await CatalogService.deleteJenis(jenisA.id, adminUser.id);
    assert(delJenisAfter.success === true, 'deleteJenis berhasil menghapus kategori setelah tidak ada produk aktif');

    const delJenisBOk = await CatalogService.deleteJenis(jenisB.id, adminUser.id);
    assert(delJenisBOk.success === true, 'deleteJenis berhasil menghapus kategori kosong lain');
  } catch (err) {
    console.error('❌ Exception during test:', err);
    failed++;
  }

  console.log('================================================================');
  console.log(`  HASIL TEST KATALOG DELETE/EDIT: ${passed} LULUS, ${failed} GAGAL`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
