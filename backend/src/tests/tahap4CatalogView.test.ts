/**
 * Unit & Integration Test — Tahap 4: Antarmuka Katalog Produk, 3 Kartu Kondisi, & Filter
 * FieldOps Inventory v1.4.0
 */

import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';
import { initDatabase } from '../db/database';

async function runTahap4Tests() {
  console.log('=== STARTING TAHAP 4 CATALOG VIEW, 3-CONDITION CARDS & FILTER SUITE ===\n');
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

    // 1. Buat Jenis sampel
    const testJenis = await CatalogService.createJenis({
      nama: `Jenis Toko T4 ${Date.now()}`,
      sumber_id_bawaan: 'manual',
      prefix_id_bawaan: 'T4-',
      atributs: [
        { kode: 'tegangan', nama: 'Tegangan', tipe_isian: 'angka', satuan: 'V', wajib: true, urutan: 1, masuk_nama: true }
      ]
    }, user.id);
    assert(!!testJenis.id, 'Jenis untuk pengujian Tahap 4 berhasil dibuat');

    // 2. Buat Produk Fast Moving (per_id), Produk Jumlah (tanpa_id), & Produk Recycle
    const prodFast = await CatalogService.createProduk({
      jenis_id: testJenis.id,
      nama: `Router Fast ${Date.now()}`,
      kategori: 'fast_moving',
      sumber_id: 'manual',
      prefix_id: 'RTR-T4',
      catatan: 'Produk Fast Moving'
    }, user.id);

    const prodBulk = await CatalogService.createProduk({
      jenis_id: testJenis.id,
      nama: `Konektor Fast ${Date.now()}`,
      kategori: 'fast_moving',
      sumber_id: 'tanpa_id',
      catatan: 'Produk Tanpa ID (Stok Jumlah)'
    }, user.id);

    const prodRecycle = await CatalogService.createProduk({
      jenis_id: testJenis.id,
      nama: `Modem Recycle ${Date.now()}`,
      kategori: 'recycle',
      sumber_id: 'manual',
      catatan: 'Produk Recycle'
    }, user.id);

    assert(prodFast.kategori === 'fast_moving', 'Kategori Fast Moving tersimpan dengan benar');
    assert(prodRecycle.kategori === 'recycle', 'Kategori Recycle tersimpan dengan benar');

    // 3. Buat Box & Input Stok dengan variasi kondisi (Baru, Baik, Perlu Perbaikan, Rusak)
    const boxA = await StockService.createBox(`BOX-T4-A-${Date.now().toString().slice(-4)}`, 'Box A', user.id);
    const boxB = await StockService.createBox(`BOX-T4-B-${Date.now().toString().slice(-4)}`, 'Box B', user.id);

    await StockService.inputStokItemSingle({
      produk_id: prodFast.id,
      box_id: boxA.id,
      kode_id: `SN-T4-1001-${Date.now()}`,
      kondisi: 'Baru',
      user_id: user.id
    });
    await StockService.inputStokItemSingle({
      produk_id: prodFast.id,
      box_id: boxB.id,
      kode_id: `SN-T4-1002-${Date.now()}`,
      kondisi: 'Baik',
      user_id: user.id
    });
    await StockService.inputStokItemSingle({
      produk_id: prodFast.id,
      box_id: boxB.id,
      kode_id: `SN-T4-1003-${Date.now()}`,
      kondisi: 'Perlu Perbaikan',
      user_id: user.id
    });
    await StockService.inputStokItemSingle({
      produk_id: prodFast.id,
      box_id: boxB.id,
      kode_id: `SN-T4-1004-${Date.now()}`,
      kondisi: 'Rusak',
      user_id: user.id
    });

    // Input stok jumlah ke prodBulk
    await StockService.inputStokJumlah({
      produk_id: prodBulk.id,
      box_id: boxA.id,
      jumlah: 15,
      user_id: user.id
    });

    // 4. Uji Breakdown 3 Kartu Produk (Total, Baru/Normal strict Baru+Baik, Rusak)
    const fullList = await CatalogService.listProdukWithFullDetails({ jenis_id: testJenis.id });
    const foundFast = fullList.find(p => p.id === prodFast.id);
    const foundBulk = fullList.find(p => p.id === prodBulk.id);

    assert(!!foundFast && !!foundBulk, 'Produk ditemukan dalam daftar katalog lengkap');
    assert(
      foundFast?.stok_total === 4 &&
        foundFast?.stok_baru_normal === 2 &&
        foundFast?.stok_rusak === 1 &&
        foundFast?.stok_tersedia === 3,
      `3 Kartu Kondisi Router: Total=4, Baru/Normal(Baru+Baik)=2, Rusak=1, LayakTersedia=3 (actual: ${JSON.stringify({ total: foundFast?.stok_total, normal: foundFast?.stok_baru_normal, rusak: foundFast?.stok_rusak })})`
    );
    assert(Number(foundBulk?.total_stok) === 15, `Total stok produk jumlah bernilai 15 (actual: ${foundBulk?.total_stok})`);

    // 5. Uji Filter Kategori
    const fastOnly = await CatalogService.listProduk({ jenis_id: testJenis.id, kategori: 'fast_moving' });
    assert(fastOnly.length === 2, 'Filter kategori fast_moving mengembalikan 2 produk fast_moving');

    const recycleOnly = await CatalogService.listProduk({ jenis_id: testJenis.id, kategori: 'recycle' });
    assert(recycleOnly.length === 1 && recycleOnly[0].id === prodRecycle.id, 'Filter kategori recycle hanya mengembalikan produk recycle');

    // 6. Uji Filter Search Nama
    const searchRes = await CatalogService.listProduk({ search: 'Router Fast' });
    assert(searchRes.length >= 1 && searchRes.some(p => p.id === prodFast.id), 'Filter pencarian nama produk berhasil');

    // 7. Uji Sebaran Box & Riwayat Terakhir langsung di Produk
    assert(foundFast?.sebaran_box?.length === 2, 'Sebaran box produk berada di 2 box (BOX A & BOX B)');
    assert((foundFast?.riwayat_terakhir?.length || 0) >= 4, 'Riwayat mutasi terakhir produk mencatat transaksi input stok');

    // 8. Uji Get Items Breakdown 3-Tab per Produk ('all', 'normal', 'rusak')
    const tabAll = await StockService.getItemsByProduk(prodFast.id, { conditionGroup: 'all' });
    const tabNormal = await StockService.getItemsByProduk(prodFast.id, { conditionGroup: 'normal' });
    const tabRusak = await StockService.getItemsByProduk(prodFast.id, { conditionGroup: 'rusak' });

    assert(tabAll.items.length === 4 && tabAll.counts.total === 4, 'Tab Jumlah Total menampilkan seluruh 4 unit');
    assert(
      tabNormal.items.length === 2 &&
        tabNormal.counts.baru_normal === 2 &&
        tabNormal.items.every(i => i.kondisi === 'Baru' || i.kondisi === 'Baik'),
      'Tab Baru/Normal hanya menampilkan kondisi Baru & Baik (mengecualikan Perlu Perbaikan & Rusak)'
    );
    assert(
      tabRusak.items.length === 1 &&
        tabRusak.counts.rusak === 1 &&
        tabRusak.items[0].kondisi === 'Rusak',
      'Tab Rusak hanya menampilkan item berkondisi Rusak'
    );

    console.log(`\n🎉 TAHAP 4 TEST SUITE COMPLETED: ${passed}/${total} TESTS PASSED!`);
  } catch (err: any) {
    console.error('\n❌ TAHAP 4 TEST SUITE FAILED:', err);
    process.exit(1);
  }
}

runTahap4Tests();
