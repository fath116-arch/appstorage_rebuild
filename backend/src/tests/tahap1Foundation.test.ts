/**
 * Tahap 1 Foundation & Security Validation Test Suite
 * FieldOps Inventory v2 - Menjamin seluruh kriteria SECURITY_GUIDE.md Bagian 5 lulus
 */

import { initDatabase } from '../db/database';
import { AuthService } from '../services/authService';
import { SessionService } from '../services/sessionService';
import { SettingService } from '../services/settingService';
import { ConfirmationService } from '../services/confirmationService';
import { ActivityLogService } from '../services/activityLogService';
import { TrashService } from '../services/trashService';

let testsPassed = 0;
let testsFailed = 0;

function assert(condition: boolean, testName: string) {
  if (condition) {
    console.log(`  ✅ [PASS] ${testName}`);
    testsPassed++;
  } else {
    console.error(`  ❌ [FAIL] ${testName}`);
    testsFailed++;
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('  FIELDOPS IT V2 - PENGUJIAN OTOMATIS TAHAP 1 (FONDASI & KEAMANAN)');
  console.log('================================================================\n');

  await initDatabase();

  // Test 1: Format ID Aktivitas (AKT-YYYYMMDD-NNNN)
  console.log('[1] Pengujian ID Aktivitas Mutasi:');
  const idAkt1 = await ActivityLogService.generateActivityId();
  assert(/^AKT-\d{8}-\d{4}$/.test(idAkt1), `Format ID Aktivitas sesuai AKT-YYYYMMDD-NNNN (Dihasilkan: ${idAkt1})`);

  const { idAktivitas } = await ActivityLogService.recordActivity({
    aksi: 'uji_sistem',
    pelaku_id: 'usr-dev-01',
    catatan: 'Pengujian pencatatan log transaksi fondasi v2',
    details: [
      {
        nama_snapshot: 'MikroTik RB750Gr3',
        jumlah: 1,
        status_sebelum: 'tersedia',
        status_sesudah: 'uji'
      }
    ]
  });
  assert(idAktivitas.startsWith('AKT-'), `Pencatatan aktivitas menghasilkan ID mutasi (${idAktivitas})`);

  // Test 2: Pengaturan Dinamis Bebas Hardcode
  console.log('\n[2] Pengujian Pengaturan Dinamis (Tabel pengaturan):');
  const accessTtl = await SettingService.getInt('ACCESS_TOKEN_TTL_DETIK');
  assert(accessTtl === 900, `ACCESS_TOKEN_TTL_DETIK terbaca dari konfigurasi: ${accessTtl} detik (15 menit)`);

  const idleMenit = await SettingService.getInt('IDLE_TIMEOUT_MENIT');
  assert(idleMenit === 360, `IDLE_TIMEOUT_MENIT terbaca dari konfigurasi: ${idleMenit} menit (6 jam)`);

  const absoluteJam = await SettingService.getInt('ABSOLUTE_TIMEOUT_JAM');
  assert(absoluteJam === 12, `ABSOLUTE_TIMEOUT_JAM terbaca dari konfigurasi: ${absoluteJam} jam`);

  const maxSesiDefault = await SettingService.getInt('MAX_SESI_PER_AKUN');
  assert(maxSesiDefault === 2, `MAX_SESI_PER_AKUN terbaca dari konfigurasi: ${maxSesiDefault} perangkat`);

  const retensiHari = await SettingService.getInt('RETENSI_SAMPAH_HARI');
  assert(retensiHari === 14, `RETENSI_SAMPAH_HARI terbaca dari konfigurasi: ${retensiHari} hari`);

  // Test 3: Sesi Server-Authoritative, Validasi Hash Penuh, Device Binding Wajib, & Kuota 2 Perangkat
  console.log('\n[3] Pengujian Sesi Server & Penguatan Keamanan (v1.4.2):');
  const userDev = {
    id: 'usr-dev-01',
    username: 'developer',
    name: 'Lead System Developer',
    email: 'developer@fieldops.local',
    role: 'developer' as const,
    department: 'Engineering',
    phone: '0811-0000-1111',
    status: 'ACTIVE'
  };

  // Pastikan kuota 2 perangkat (bawaan baru)
  await SettingService.set('MAX_SESI_PER_AKUN', '2');
  try {
    // Login 1 (Laptop) & Login 2 (HP) -> keduanya aktif
    const sess1 = await SessionService.createSession(userDev, '192.168.1.10', 'Chrome/Windows');
    const sess2 = await SessionService.createSession(userDev, '10.0.0.5', 'Safari/iPhone');
    const checkSess1 = await SessionService.validateSession(sess1.accessToken, sess1.deviceId);
    const checkSess2 = await SessionService.validateSession(sess2.accessToken, sess2.deviceId);
    assert(checkSess1.valid === true && checkSess2.valid === true, 'Dua perangkat (laptop + HP) dapat aktif bersamaan (MAX_SESI_PER_AKUN=2)');

    // Validasi penuh token: ID sesi benar tapi rahasia salah harus DITOLAK
    const forgedToken = `${sess1.sessionId}.0000000000000000deadbeef`;
    const checkForged = await SessionService.validateSession(forgedToken, sess1.deviceId);
    assert(checkForged.valid === false, 'Token dengan ID sesi benar tapi rahasia salah ditolak server');

    // Validasi wajib device ID: tanpa deviceId harus DITOLAK
    const checkMissingDevice = await SessionService.validateSession(sess1.accessToken);
    assert(checkMissingDevice.valid === false, 'Permintaan tanpa deviceId ditolak server');

    // Login 3 -> Sesi paling lama (sess1) otomatis dicabut!
    const sess3 = await SessionService.createSession(userDev, '10.0.0.8', 'Firefox/Linux');
    const checkSess1After3 = await SessionService.validateSession(sess1.accessToken, sess1.deviceId);
    const checkSess3 = await SessionService.validateSession(sess3.accessToken, sess3.deviceId);
    assert(checkSess1After3.valid === false && checkSess3.valid === true, 'Login perangkat ke-3 otomatis mencabut sesi paling lama');

    // Daftar sesi aktif tidak membocorkan hash sensitif & menandai is_current
    const activeList = await SessionService.listActiveSessions(userDev.id, sess3.sessionId);
    assert(
      activeList.length === 2 &&
        activeList.some(s => s.id === sess3.sessionId && s.is_current) &&
        !('refresh_hash' in activeList[0]) &&
        !('access_token_hash' in activeList[0]),
      'Daftar sesi aktif menampilkan 2 perangkat tanpa membocorkan hash token'
    );

    // Ownership check revokeOwnSession
    const wrongOwnerRevoke = await SessionService.revokeOwnSession(sess3.sessionId, 'usr-other-999');
    assert(wrongOwnerRevoke === false, 'Pengguna lain tidak dapat mencabut sesi milik pengguna berbeda');

    const ownRevoke = await SessionService.revokeOwnSession(sess2.sessionId, userDev.id);
    assert(ownRevoke === true, 'Pengguna dapat mencabut sesi perangkat lainnya sendiri');

    // Test 4: Rotasi Refresh Token & Anti-Replay Detection
    console.log('\n[4] Pengujian Rotasi Refresh Token & Deteksi Penyalinan Token (Anti-Replay):');
    const rotate1 = await SessionService.rotateRefreshToken(sess3.refreshToken, sess3.deviceId, '10.0.0.8', 'Firefox/Linux');
    assert(rotate1.success === true && !!rotate1.accessToken, 'Rotasi refresh token berhasil menghasilkan access token dan refresh token baru');

    // Access token lama setelah rotasi tidak boleh lagi berlaku!
    const checkOldAccess = await SessionService.validateSession(sess3.accessToken, sess3.deviceId);
    assert(checkOldAccess.valid === false, 'Access token lama tidak berlaku lagi setelah rotasi token');

    // Upaya memakai ulang refresh token lama yang sudah dirotasi -> Harus ditolak!
    const replayAttempt = await SessionService.rotateRefreshToken(sess3.refreshToken, sess3.deviceId, '10.0.0.99', 'HackerTool');
    assert(replayAttempt.success === false, 'Penggunaan ulang refresh token lama ditolak (Anti-Replay aktif)');
  } finally {
    await SettingService.set('MAX_SESI_PER_AKUN', '2');
  }

  // Test 5: Penegakan Konfirmasi Bertingkat (Tier 2 & 3 Server Enforcement)
  console.log('\n[5] Pengujian Konfirmasi Sensitif Bertingkat (Tier 0-3):');
  const tierBulkOut = await ConfirmationService.getActionTier('bulk_stock_out');
  assert(tierBulkOut === 2, `bulk_stock_out berstatus Tingkat 2 (Ketik "approve")`);

  const tierDeleteProd = await ConfirmationService.getActionTier('delete_product');
  assert(tierDeleteProd === 3, `delete_product berstatus Tingkat 3 (Ketik nama objek + reauth)`);

  // Uji Tier 2 salah ketik
  const reqWrongTier2 = await ConfirmationService.requestConfirmationToken({
    userId: userDev.id,
    actionType: 'bulk_stock_out',
    targetId: 'bulk-101',
    objectNameTyped: 'yes'
  });
  assert(reqWrongTier2.success === false, 'Tier 2 gagal jika teks yang diketik bukan "approve"');

  // Uji Tier 2 benar ketik "approve"
  const reqRightTier2 = await ConfirmationService.requestConfirmationToken({
    userId: userDev.id,
    actionType: 'bulk_stock_out',
    targetId: 'bulk-101',
    objectNameTyped: 'approve'
  });
  assert(reqRightTier2.success === true && !!reqRightTier2.token, 'Tier 2 berhasil menerbitkan token konfirmasi 120s saat ketik "approve"');

  // Uji konsumsi token di server
  const consume1 = await ConfirmationService.consumeConfirmationToken(reqRightTier2.token, userDev.id, 'bulk_stock_out', 'bulk-101');
  assert(consume1.valid === true, 'Token konfirmasi berhasil dikonsumsi di sisi server');

  // Uji token replay (pemakaian kedua)
  const consume2 = await ConfirmationService.consumeConfirmationToken(reqRightTier2.token, userDev.id, 'bulk_stock_out', 'bulk-101');
  assert(consume2.valid === false, 'Pemakaian ulang token konfirmasi yang sudah digunakan ditolak server (Anti-Replay)');

  // Test 6: Tempat Sampah Hapus Permanen (14-Day Retention) & Pemulihan
  console.log('\n[6] Pengujian Sampah Hapus Permanen 14 Hari & Pemulihan:');
  const dummyItemSnapshot = {
    id: `item-test-${Date.now()}`,
    sku: `TEST-SKU-${Date.now()}`,
    name: 'Kabel UTP Cadangan Pengujian',
    category_id: 'cat-cables',
    quantity: 5,
    unit: 'roll',
    location: 'Gudang Uji'
  };

  const { trashId } = await TrashService.moveToTrash({
    jenis_objek: 'item',
    objek_id: dummyItemSnapshot.id,
    snapshot: dummyItemSnapshot,
    dihapus_oleh: userDev.id,
    catatan: 'Pengujian hapus permanen lapis 2'
  });
  assert(trashId.startsWith('trash-'), `Data berhasil dipindahkan ke sampah_hapus (ID: ${trashId})`);

  const trashList = await TrashService.listTrash();
  const foundTrash = trashList.find(t => t.id === trashId);
  assert(!!foundTrash, `Entri sampah ditemukan di daftar tunggu dengan sisa ${foundTrash?.sisa_hari} hari`);

  // Uji Dry-Run Pemulihan
  const dryRunRestore = await TrashService.restoreTrash(trashId, true);
  assert(dryRunRestore.success === true, 'Uji coba pemulihan (Dry-Run) berhasil tanpa konflik data');

  // Uji Pemulihan Penuh
  const fullRestore = await TrashService.restoreTrash(trashId, false);
  assert(fullRestore.success === true, 'Pemulihan data utuh ke sistem aktif berhasil via TrashService');

  // Selesai
  console.log('\n================================================================');
  if (testsFailed === 0) {
    console.log(`🎉 SELURUH PENGUJIAN TAHAP 1 LULUS 100%! (${testsPassed} tes sukses)`);
  } else {
    console.error(`⚠️ PENGUJIAN SELESAI DENGAN ${testsFailed} KEGAGALAN (${testsPassed} sukses)`);
  }
  console.log('================================================================\n');

  process.exit(testsFailed === 0 ? 0 : 1);
}

runTests().catch(err => {
  console.error('Fatal Test Suite Error:', err);
  process.exit(1);
});
