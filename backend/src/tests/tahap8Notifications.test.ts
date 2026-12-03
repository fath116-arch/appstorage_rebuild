/**
 * Unit & Integration Test — Tahap 8: Notifikasi Fonnte, Audit Keamanan, & Sistem Desain (v1.4.0)
 * FieldOps Inventory
 */

import { NotificationService } from '../services/notificationService';
import { CatalogService } from '../services/catalogService';
import { WhatsappAlertService } from '../services/whatsappAlertService';
import { initDatabase } from '../db/database';

async function runTahap8Tests() {
  console.log('=== STARTING TAHAP 8 NOTIFIKASI FONNTE, AUDIT, & DOKUMENTASI SUITE ===\n');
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
    const userTeknisi = { id: 'usr-tech-01', username: 'teknisi', role: 'technician' };
    const userAdmin = { id: 'usr-admin-01', username: 'admin', role: 'admin' };

    // Konfigurasikan slot penerima WA terlebih dahulu (karena startup bersih tidak menyertakan nomor contoh)
    await WhatsappAlertService.updateConfig(
      {
        isEnabled: true,
        cooldownMinutes: 15,
        recipients: ['081290008888']
      },
      { id: userAdmin.id, name: 'Admin Utama' }
    );

    // 1. Uji Pengambilan Nomor Target WhatsApp untuk Admin / Developer
    const targets = await NotificationService.getTargetPhoneNumbers();
    assert(Array.isArray(targets) && targets.length > 0, 'Target nomor WhatsApp untuk notifikasi berhasil diperoleh');

    // 2. Setup Data Katalog Cepat (Model Produk-Only v1.4.0)
    const testJenis = await CatalogService.createJenis({
      nama: `Jenis T8 ${Date.now()}`,
      sumber_id_bawaan: 'manual',
      prefix_id_bawaan: 'T8-',
      atributs: []
    }, userAdmin.id);

    const testProd = await CatalogService.createProduk({
      jenis_id: testJenis.id,
      nama: `ONU Mini T8 XPON ${Date.now()}`,
      kategori: 'fast_moving',
      sumber_id: 'manual',
      prefix_id: 'ONU-T8'
    }, userAdmin.id);

    // 3. Uji Pemanggilan Langsung NotificationService
    const notifyRes = await NotificationService.notifyNewRequest({
      requestId: `req-t8-${Date.now()}`,
      pemohonId: userTeknisi.id,
      produkNama: testProd.nama,
      jumlah: 2,
      alasan: 'Pemasangan mendesak pelanggan VIP'
    });

    assert(notifyRes.attempted === true, 'Pemicuan notifikasi WhatsApp Fonnte berhasil dieksekusi (fire and forget)');
    assert(notifyRes.targetsCount > 0, 'Notifikasi menyasar target pengelola');

    // 4. Uji Non-Fatal: Kegagalan Pengiriman WA Tidak Membatalkan Database
    const invalidNotify = await NotificationService.notifyNewRequest({
      requestId: 'req-fake-999',
      pemohonId: 'user-non-existent',
      produkNama: 'Barang Uji',
      jumlah: 1,
      alasan: 'Uji isolasi kesalahan'
    });
    assert(invalidNotify.attempted === true, 'Sistem tetap stabil dan tidak melempar pengecualian fatal (isolated error handling)');

    console.log(`\n🎉 TAHAP 8 TEST SUITE COMPLETED: ${passed}/${total} TESTS PASSED!`);
  } catch (err: any) {
    console.error('\n❌ TAHAP 8 TEST SUITE FAILED:', err);
    process.exit(1);
  }
}

runTahap8Tests();
