/**
 * Test Suite: Multi-Tas Kerja Lapangan & Checklist Pengecekan Isi Tas
 */

import { initDatabase, executeQuery } from '../db/database';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';
import { BagService } from '../services/bagService';

async function runTests() {
  console.log('================================================================');
  console.log('  PENGUJIAN MULTI-TAS KERJA & CHECKLIST PENGECEKAN ISI TAS');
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

  await initDatabase();

  const adminUser = { id: 'usr-admin-demo', name: 'Admin Demo', role: 'admin' };
  const warehouseUser = { id: 'usr-wh-demo', name: 'Warehouse Demo', role: 'admin' };
  const techUser = { id: 'usr-tek-demo', name: 'Teknisi Lapangan', role: 'technician' };
  const suffix = Date.now().toString().slice(-6);

  try {
    // ------------------------------------------------------------------
    // 1. Setup Kategori, Produk Alat & Box, dan Stok
    // ------------------------------------------------------------------
    const jenisTest = await CatalogService.createJenis({
      nama: `Uji Tas & Alat ${suffix}`,
      sumber_id_bawaan: 'tanpa_id',
      atributs: [
        {
          kode: 'varian',
          nama: 'Varian',
          tipe_isian: 'pilihan',
          wajib: true,
          urutan: 1,
          masuk_nama: true,
          opsi: ['Standar', 'Pro']
        }
      ]
    }, adminUser.id);

    const attrVarian = jenisTest.atributs![0];
    const opsiStandar = attrVarian.opsi![0];
    const opsiPro = attrVarian.opsi![1];

    const prodAlat = await CatalogService.createProduk({
      jenis_id: jenisTest.id,
      nama: `Cleaver Optik ${suffix}`,
      kategori: 'recycle',
      kategori_barang: 'Alat'
    }, adminUser.id);

    const tipeAlat = await CatalogService.createTipe({
      produk_id: prodAlat.id,
      sumber_id: 'tanpa_id',
      nilai_atribut: [{ atribut_id: attrVarian.id, opsi_id: opsiStandar.id }]
    }, adminUser.id);

    const prodAlat2 = await CatalogService.createProduk({
      jenis_id: jenisTest.id,
      nama: `OTDR Mini ${suffix}`,
      kategori: 'recycle',
      kategori_barang: 'Alat'
    }, adminUser.id);

    const tipeAlat2 = await CatalogService.createTipe({
      produk_id: prodAlat2.id,
      sumber_id: 'tanpa_id',
      nilai_atribut: [{ atribut_id: attrVarian.id, opsi_id: opsiPro.id }]
    }, adminUser.id);

    const box = await StockService.createBox(`BXT-${suffix}`, 'Rak Tas Uji', adminUser.id);

    // Input stok: 2 Cleaver, 1 OTDR
    await StockService.inputStokJumlah({ tipe_id: tipeAlat.id, box_id: box.id, jumlah: 2, user_id: adminUser.id });
    await StockService.inputStokJumlah({ tipe_id: tipeAlat2.id, box_id: box.id, jumlah: 1, user_id: adminUser.id });

    // ------------------------------------------------------------------
    // 2. Uji Multi-Tas Lapangan CRUD (BagService)
    // ------------------------------------------------------------------
    const bag1 = await BagService.createBag({
      namaTas: `Tas Aktivasi 1 ${suffix}`,
      keterangan: 'Set peralatan aktivasi pelanggan baru',
      items: [
        { tipe_id: tipeAlat.id, jumlah: 1 },
        { tipe_id: tipeAlat2.id, jumlah: 1 }
      ],
      userId: warehouseUser.id,
      userName: warehouseUser.name
    });

    const bag2 = await BagService.createBag({
      namaTas: `Tas Maintenance 2 ${suffix}`,
      keterangan: 'Cadangan kantor',
      items: [{ tipe_id: tipeAlat.id, jumlah: 1 }],
      userId: warehouseUser.id,
      userName: warehouseUser.name
    });

    assert(bag1.items.length === 2 && bag1.total_unit === 2, 'BagService.createBag membuat tas pertama dengan 2 alat');
    assert(bag2.nama_tas === `Tas Maintenance 2 ${suffix}`, 'BagService.createBag mendukung pembuatan lebih dari satu tas kantor');

    // Tolak duplikasi nama tas
    let dupBagBlocked = false;
    try {
      await BagService.createBag({
        namaTas: bag1.nama_tas,
        items: [{ tipe_id: tipeAlat.id, jumlah: 1 }],
        userId: warehouseUser.id,
        userName: warehouseUser.name
      });
    } catch {
      dupBagBlocked = true;
    }
    assert(dupBagBlocked, 'BagService.createBag menolak nama tas yang duplikat');

    // Pastikan listBags memperkaya stok live dan GET checklist biasa tidak tercampur BAG_TEMPLATE
    const allBags = await BagService.listBags();
    const loadedBag1 = allBags.find((b) => b.id === bag1.id);
    assert(
      Boolean(loadedBag1 && loadedBag1.items[0].stok_tersedia === 2 && loadedBag1.items[1].stok_tersedia === 1),
      'BagService.listBags memperkaya stok tersedia secara real-time dari Katalog'
    );

    const regularChecklists = await executeQuery<{ id: string }>(
      `SELECT id FROM checklists WHERE inspection_type != 'BAG_TEMPLATE'`
    );
    assert(
      !regularChecklists.some((c) => c.id === bag1.id || c.id === bag2.id),
      'Riwayat checklist inspeksi biasa terisolasi dari template tas (BAG_TEMPLATE)'
    );

    // Update Tas 2 lalu hapus Tas 2
    const updatedBag2 = await BagService.updateBag(bag2.id, {
      namaTas: `Tas Splicing Cadangan ${suffix}`,
      keterangan: 'Berisi 3 cleaver dan 1 OTDR',
      items: [
        { tipe_id: tipeAlat.id, jumlah: 3 },
        { tipe_id: tipeAlat2.id, jumlah: 1 }
      ],
      userId: warehouseUser.id,
      userName: warehouseUser.name
    });
    assert(updatedBag2.total_unit === 4, 'BagService.updateBag berhasil mengubah nama & daftar alat tas');

    const delBag2 = await BagService.deleteBag(bag2.id, warehouseUser.id, warehouseUser.name);
    assert(delBag2.success === true, 'BagService.deleteBag berhasil menghapus tas kerja');

    // ------------------------------------------------------------------
    // 3. Uji Pencatatan Checklist Pengecekan Isi Tas Tanpa Memotong Stok
    // ------------------------------------------------------------------
    const stockBeforeCheck1 = await StockService.getStock(tipeAlat.id);
    const stockBeforeCheck2 = await StockService.getStock(tipeAlat2.id);

    const checkId = `chk-bag-${suffix}`;
    await executeQuery(
      `INSERT INTO checklists (id, technician_id, technician_name, inspection_type, vehicle_or_kit_name, notes, items_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        checkId,
        techUser.id,
        techUser.name,
        'KEBERANGKATAN',
        bag1.nama_tas,
        'Pengecekan isi tas sebelum berangkat ke lokasi',
        JSON.stringify(
          bag1.items.map((item) => ({
            name: `${item.nama_produk} - ${item.nama_tipe}`,
            expected: `${item.jumlah} ${item.tipe_stok || 'unit'}`,
            status: 'LENGKAP',
          }))
        )
      ]
    );

    const savedChecks = await executeQuery<any>(
      `SELECT * FROM checklists WHERE id = ? AND inspection_type != 'BAG_TEMPLATE'`,
      [checkId]
    );
    const stockAfterCheck1 = await StockService.getStock(tipeAlat.id);
    const stockAfterCheck2 = await StockService.getStock(tipeAlat2.id);

    assert(
      savedChecks.length === 1 && savedChecks[0].vehicle_or_kit_name === bag1.nama_tas,
      'Pengecekan isi tas tersimpan sebagai log inspeksi terpisah dari BAG_TEMPLATE'
    );
    assert(
      stockAfterCheck1 === stockBeforeCheck1 && stockAfterCheck2 === stockBeforeCheck2,
      'Pengecekan isi tas tidak memotong ataupun mereservasi stok gudang'
    );
  } catch (err) {
    console.error('❌ Exception during test:', err);
    failed++;
  }

  console.log('================================================================');
  console.log(`  HASIL TEST MULTI-TAS & CHECKLIST: ${passed} LULUS, ${failed} GAGAL`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
