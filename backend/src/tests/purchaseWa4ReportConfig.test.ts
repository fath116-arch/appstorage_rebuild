/**
 * Test Suite: Batas 4 Slot Penerima WA dengan Saklar ON/OFF
 *             & Konfigurasi Dinamis Lembar Pengesahan Laporan
 */

import { initDatabase } from '../db/database';
import { NotificationService } from '../services/notificationService';
import { WhatsappAlertService, MAX_WA_RECIPIENT_SLOTS } from '../services/whatsappAlertService';
import { SettingService } from '../services/settingService';

async function runTests() {
  console.log('================================================================');
  console.log('  PENGUJIAN WA 4 SLOT ON/OFF & KONFIGURASI PENGESAHAN LAPORAN');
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

  // ------------------------------------------------------------------
  // 1. Batas Maksimal 4 Slot Penerima WA & Saklar ON/OFF Individual
  // ------------------------------------------------------------------
  console.log('\n--- 1. Batas 4 Slot Penerima WA & Saklar ON/OFF ---');

  let rejectedOver4 = false;
  try {
    await WhatsappAlertService.updateConfig(
      {
        recipientSlots: [
          { slot: 1, label: 'Slot 1', number: '08110001', enabled: true },
          { slot: 2, label: 'Slot 2', number: '08110002', enabled: true },
          { slot: 3, label: 'Slot 3', number: '08110003', enabled: true },
          { slot: 4, label: 'Slot 4', number: '08110004', enabled: true },
          { slot: 5, label: 'Slot 5', number: '08110005', enabled: true },
        ],
      },
      { id: adminUser.id, name: adminUser.name }
    );
  } catch (err: any) {
    rejectedOver4 = String(err?.message || '').includes(String(MAX_WA_RECIPIENT_SLOTS));
  }
  assert(rejectedOver4, 'Menolak konfigurasi > 4 slot nomor penerima WhatsApp');

  const updatedWa = await WhatsappAlertService.updateConfig(
    {
      isEnabled: true,
      recipientSlots: [
        { slot: 1, label: 'Purchasing', number: '0812000001', enabled: true },
        { slot: 2, label: 'Kepala Gudang', number: '0812000002', enabled: false },
        { slot: 3, label: 'Grup IT', number: '12036300003@g.us', enabled: true },
        { slot: 4, label: 'Cadangan', number: '0812000004', enabled: false },
      ],
    },
    { id: adminUser.id, name: adminUser.name }
  );

  assert(updatedWa.recipientSlots.length === 4, 'Konfigurasi menyimpan tepat 4 slot penerima');
  assert(
    updatedWa.recipients.length === 2 &&
      updatedWa.recipients.includes('0812000001') &&
      updatedWa.recipients.includes('12036300003@g.us'),
    'Hanya slot dengan saklar ON yang masuk ke recipients aktif (Slot 1 & Slot 3)'
  );

  const resolvedTargets = await NotificationService.getTargetPhoneNumbers();
  assert(
    resolvedTargets.length === 2 &&
      !resolvedTargets.includes('0812000002') &&
      !resolvedTargets.includes('0812000004'),
    'getTargetPhoneNumbers() mengecualikan nomor yang saklarnya OFF'
  );

  // Nonaktifkan seluruh 4 slot -> tidak ada penerima aktif (jangan fallback env jika slot terisi)
  await WhatsappAlertService.updateConfig(
    {
      recipientSlots: [
        { slot: 1, label: 'Purchasing', number: '0812000001', enabled: false },
        { slot: 2, label: 'Kepala Gudang', number: '0812000002', enabled: false },
        { slot: 3, label: 'Grup IT', number: '12036300003@g.us', enabled: false },
        { slot: 4, label: 'Cadangan', number: '0812000004', enabled: false },
      ],
    },
    { id: adminUser.id, name: adminUser.name }
  );
  const noActiveTargets = await NotificationService.getTargetPhoneNumbers();
  assert(noActiveTargets.length === 0, 'Jika ke-4 slot bersaklar OFF, getTargetPhoneNumbers() mengembalikan array kosong');

  // ------------------------------------------------------------------
  // 2. Konfigurasi Kop & Lembar Pengesahan Dinamis (REPORT_APPROVAL_CONFIG)
  // ------------------------------------------------------------------
  console.log('\n--- 2. Konfigurasi Dinamis Lembar Pengesahan Laporan ---');

  const customReportConfig = {
    companyName: 'PT. JARINGAN NUSANTARA MANDIRI',
    divisionName: 'Divisi Operasional NOC & Field Engineering',
    companyAddress: 'Jl. Merdeka Selatan No. 88, Bandung',
    signers: [
      { roleLabel: 'Dibuat Oleh', name: 'Staff Gudang', title: 'Logistics Officer', useCurrentUser: true },
      { roleLabel: 'Diperiksa Oleh', name: 'Koordinator Lapangan', title: 'Field Lead', useCurrentUser: false },
      { roleLabel: 'Disetujui Oleh', name: 'Kepala Operasional', title: 'Head of Ops', useCurrentUser: false },
    ],
  };

  await SettingService.set(
    'REPORT_APPROVAL_CONFIG',
    JSON.stringify(customReportConfig),
    'Test custom approval config'
  );
  const savedReportCfg = await SettingService.getJSON<typeof customReportConfig>('REPORT_APPROVAL_CONFIG');
  assert(
    savedReportCfg?.companyName === 'PT. JARINGAN NUSANTARA MANDIRI' &&
      savedReportCfg?.signers?.length === 3 &&
      savedReportCfg.signers[2].name === 'Kepala Operasional',
    'Konfigurasi Kop & Penandatangan Lembar Pengesahan tersimpan dan terbaca konsisten'
  );

  console.log('\n================================================================');
  console.log(`  HASIL: ${passed} LULUS, ${failed} GAGAL`);
  console.log('================================================================');
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal error during test:', err);
  process.exit(1);
});
