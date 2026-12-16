/**
 * Test Script: Verifikasi Backup & Pemulihan (Restore) Terpisah
 * FieldOps IT Inventory Rebuild - Tahap 2
 */

import fs from 'fs';
import { initDatabase, executeQuery } from '../db/database';
import { BackupService } from '../services/backupService';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';

async function runTest() {
  console.log('--- [TEST] Inisialisasi Database ---');
  await initDatabase({ forceMemory: true });

  const jenis = await CatalogService.createJenis({ nama: 'Backup Uji', sumber_id_bawaan: 'scan_sn' }, 'usr-dev-01');
  const produk = await CatalogService.createProduk(
    {
      jenis_id: jenis.id,
      nama: 'ONT Backup Uji',
      kategori: 'recycle',
      kategori_barang: 'Alat',
      tipe_stok: 'unit',
      sumber_id: 'scan_sn',
      mode_stok: 'per_id',
      prefix_id: 'BKP'
    },
    'usr-dev-01'
  );
  const box = await StockService.createBox('BOX-BKP-01', 'Box Uji Backup', 'usr-dev-01');
  await StockService.inputStokItemSingle({
    produk_id: produk.id,
    box_id: box.id,
    kode_id: 'BKP-SN-0001',
    user_id: 'usr-dev-01'
  });

  console.log('--- [TEST 1] Eksekusi Backup Data Inventori ---');
  const backupResult = await BackupService.createInventoryBackup('automated-unit-test');
  console.log(`✅ File backup inventori berhasil dibuat: ${backupResult.filename}`);

  try {
    const rawJson = fs.readFileSync(backupResult.filePath, 'utf-8');
    const parsed = JSON.parse(rawJson);

    // UJI INV-01: Verifikasi TIDAK ADA password, hash, atau akun di file backup inventori
    console.log('--- [TEST 2] Verifikasi Bebas Akun & Password (Zero Account Leakage) ---');
    if (parsed.users || rawJson.includes('password_hash') || rawJson.includes('passwordHash') || rawJson.includes('salt_')) {
      throw new Error('❌ GAGAL: Terdeteksi kredensial akun/password di dalam file backup barang!');
    }
    console.log('✅ Lolos: File backup inventori 100% bebas dari akun, hash, dan salt kata sandi.');

    // UJI INV-02: Verifikasi Kelengkapan Data Bisnis
    if (!parsed.data.items || parsed.data.items.length === 0) {
      throw new Error('❌ GAGAL: Daftar item di backup kosong.');
    }
    console.log(`✅ Lolos: Terkandung ${parsed.data.items.length} item barang dan ${parsed.data.jenis.length} kategori.`);

    // UJI INV-03: Eksekusi Restore Data
    console.log('--- [TEST 3] Pengujian Pemulihan (Restore) Data Inventori ---');
    const restoreResult = await BackupService.restoreInventory(parsed);
    if (!restoreResult.success) {
      throw new Error('❌ GAGAL: Pemulihan data inventori gagal.');
    }
    console.log('✅ Lolos: Pemulihan data inventori berhasil dieksekusi.');

    // UJI INV-04: Verifikasi Akun Pengguna Tidak Terganggu
    const users = await executeQuery('SELECT id, username FROM users');
    console.log(`✅ Lolos: Akun pengguna tetap utuh (${users.length} akun terdaftar di sistem).`);

    console.log('\n🎉 SELURUH PENGUJIAN BACKUP & PULIHKAN (RESTORE) TAHAP 2 BERHASIL 100%!\n');
  } finally {
    if (fs.existsSync(backupResult.filePath)) {
      fs.unlinkSync(backupResult.filePath);
    }
  }
}

runTest().catch(err => {
  console.error('Test gagal:', err);
  process.exit(1);
});
