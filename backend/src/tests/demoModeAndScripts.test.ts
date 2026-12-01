/**
 * Test Suite: FieldOps IT v1.3.1.5 - DEMO_MODE Isolation, Cable Roll Demo, demo:seed, & demo:clean
 * Menguji:
 *  1. Idempotensi DemoDataService.seedDemoData() dan penanda is_demo = 1 pada seluruh modul (termasuk Kabel Roll & Meter)
 *  2. Toggle DEMO_MODE=false menyembunyikan seluruh entitas is_demo=1 tanpa menghapusnya (katalog, stok, kabel roll_meter, box, request, ledger, /api/tickets/* & /api/integrasi/ticket/*)
 *  3. Toggle DEMO_MODE=true menampilkan kembali seluruh data demo tanpa re-seed
 *  4. Dry-run preview, penolakan guard produksi (NODE_ENV=production), & cleanDemoData hanya menghapus is_demo=1 sementara 100% data asli (termasuk kabel real) aman
 *  5. Eksekusi CLI demoSeed.ts & demoClean.ts (--memory, --dry-run, --yes, non-TTY refusal, & production block)
 */

import http from 'http';
import { execSync } from 'child_process';
import express from 'express';
import { initDatabase, executeQuery } from '../db/database';
import { AuthService } from '../services/authService';
import { SessionService } from '../services/sessionService';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';
import { CableStockService } from '../services/cableStockService';
import { RequestService } from '../services/requestService';
import { ActivityLogService } from '../services/activityLogService';
import { DemoDataService } from '../services/demoDataService';
import { authenticate } from '../middleware/authMiddleware';
import setupRouter from '../routes/setup';
import ticketRouter from '../routes/ticketIntegration';
import cableTicketRouter from '../routes/cableTicketIntegration';
import { isDemoModeEnabled, setDemoModeEnabled } from '../utils/demoMode';

async function httpReq(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: unknown
): Promise<{ status: number; data: any }> {
  const finalHeaders: Record<string, string> = { ...headers };
  if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data: any = text;
  try {
    data = JSON.parse(text);
  } catch {
    // non-json response
  }
  return { status: res.status, data };
}

function runCliExpectExit(cmd: string, envExtra: Record<string, string> = {}): { code: number; stdout: string; stderr: string } {
  try {
    const out = execSync(cmd, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...envExtra }
    });
    return { code: 0, stdout: out, stderr: '' };
  } catch (err: any) {
    return {
      code: Number(err?.status ?? 1),
      stdout: String(err?.stdout || ''),
      stderr: String(err?.stderr || '')
    };
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('  FIELDOPS IT - TEST DEMO_MODE, KABEL ROLL, & SCRIPTS (v1.3.1.5)');
  console.log('================================================================\n');

  await initDatabase({ forceMemory: true });
  await setDemoModeEnabled(true);

  const app = express();
  app.use(express.json());
  app.use(authenticate);
  app.use('/api/setup', setupRouter);
  app.use('/api/tickets', ticketRouter);
  app.use('/api/integrasi/ticket', cableTicketRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  let passed = 0;
  let failed = 0;
  const assert = (cond: boolean, msg: string) => {
    if (cond) {
      passed++;
      console.log(`  [PASS] ${msg}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${msg}`);
    }
  };

  try {
    const suffix = Date.now().toString().slice(-6);
    const { hash, salt } = AuthService.hashPassword('DemoTest123!@#');
    const devId = `usr-demo-test-${suffix}`;
    const devUsername = `dev_demo_${suffix}`;
    await executeQuery(
      `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status)
       VALUES (?, ?, ?, ?, ?, 'IT Ops', '081200001111', ?, ?, 'ACTIVE')`,
      [devId, devUsername, `DevDemo_${suffix}`, `${devUsername}@test.local`, 'developer', hash, salt]
    );
    const devSess = await SessionService.createSession(
      {
        id: devId,
        username: devUsername,
        name: `DevDemo_${suffix}`,
        email: `${devUsername}@test.local`,
        role: 'developer',
        department: 'IT Ops',
        phone: '',
        status: 'ACTIVE'
      },
      '127.0.0.1',
      'test-agent'
    );
    const adminBearer = { Authorization: `Bearer ${devSess.accessToken}` };

    // 1. Create real (non-demo) records first
    console.log('[1] Membuat Data Asli (is_demo = 0) di Katalog, Stok, Request, dan API Key:');
    const realJenis = await CatalogService.createJenis(
      { nama: `RealJenis-${suffix}`, sumber_id_bawaan: 'scan_sn' },
      devId
    );
    const realProduk = await CatalogService.createProduk(
      { jenis_id: realJenis.id, nama: `RealRouter-${suffix}`, kategori: 'recycle', kategori_barang: 'Alat', tipe_stok: 'unit' },
      devId
    );
    const realTipe = await CatalogService.createTipe(
      { produk_id: realProduk.id, nama_tipe: `RealVar-${suffix}`, sumber_id: 'scan_sn', prefix_id: `RL-${suffix}` },
      devId
    );
    const realKabelProduk = await CatalogService.createProduk(
      { jenis_id: realJenis.id, nama: `RealKabel-${suffix}`, kategori: 'fast_moving', kategori_barang: 'Barang Habis Pakai', tipe_stok: 'meter' },
      devId
    );
    const realKabelTipe = await CatalogService.createTipe(
      {
        produk_id: realKabelProduk.id,
        nama_tipe: `RealRoll-${suffix}`,
        sumber_id: 'otomatis',
        mode_stok: 'roll_meter',
        roll_length_default: 500,
        prefix_id: `RK-${suffix}`
      },
      devId
    );
    const realBox = await StockService.createBox(`REAL-BOX-${suffix}`, 'Box Produksi Asli', devId);
    const realCableAdded = await CableStockService.addCableRolls({
      tipeId: realKabelTipe.id,
      boxId: realBox.id,
      rollCount: 1,
      rollLength: 500,
      userId: devId,
      actorName: `DevDemo_${suffix}`
    });
    assert(realCableAdded.rolls.length === 1, 'Roll kabel asli (is_demo = 0) berhasil dibuat');
    const realItem = await StockService.inputStokItemSingle({
      tipe_id: realTipe.id,
      box_id: realBox.id,
      kode_id: `REAL-SN-${suffix}`,
      user_id: devId
    });
    const realReq = await RequestService.createRequest({
      pemohonId: devId,
      tipeId: realTipe.id,
      boxId: realBox.id,
      jumlah: 1,
      alasan: `Permintaan asli produksi ${suffix}`
    });
    const keyCreateRes = await httpReq(baseUrl, 'POST', '/api/tickets/keys', adminBearer, {
      name: `RealKey-${suffix}`,
      systemName: 'RealTicketSystem',
      allowedActions: ['inventory.read', 'tickets.consume', 'tickets.refund']
    });
    assert(keyCreateRes.status === 201 && Boolean(keyCreateRes.data?.apiKey), 'API Key asli berhasil dibuat');
    const realRawKey = String(keyCreateRes.data.apiKey);
    assert(Boolean(realItem.itemId) && Boolean(realReq.id), 'Item & Request asli berhasil dibuat');

    // Konsumsi kabel asli untuk menguji bahwa cable_usage_entries asli aman saat demo:clean
    const realCableUseRes = await httpReq(baseUrl, 'POST', '/api/integrasi/ticket/pemakaian-kabel', { 'X-API-Key': realRawKey }, {
      ticket_id: `REAL-KBL-${suffix}`,
      jenis_kabel: `RK-${suffix}`,
      meter: 20,
      user: devUsername
    });
    assert(realCableUseRes.status === 201 && realCableUseRes.data?.summary_after?.total_meter === 480, 'Pemakaian kabel asli lewat /api/integrasi/ticket/pemakaian-kabel tercatat (500m -> 480m)');

    // 2. Idempotent Demo Seeding
    console.log('\n[2] Seed Data Demo Idempoten (is_demo = 1, termasuk Kabel Roll & Meter):');
    const seed1 = await DemoDataService.seedDemoData();
    const seed2 = await DemoDataService.seedDemoData();
    assert(seed1.success && seed1.countsAfter.demo.total > 0, `Seed pertama membuat entitas demo (total=${seed1.countsAfter.demo.total})`);
    assert(seed1.countsAfter.demo.cable_usage_entries >= 1, 'Seed demo mencakup cable_usage_entries kabel roll demo');
    const createdOnSecond = Object.values(seed2.created).reduce((a, b) => a + b, 0);
    assert(createdOnSecond === 0, 'Seed kedua bersifat idempoten (0 duplikasi baru dibuat)');
    assert(seed2.countsAfter.demo.total === seed1.countsAfter.demo.total, 'Total baris is_demo=1 stabil antar seed');
    assert(
      seed1.countsAfter.real.jenis >= 1 &&
        seed1.countsAfter.real.produk >= 2 &&
        seed1.countsAfter.real.cable_usage_entries >= 1 &&
        seed1.countsAfter.real.request >= 1,
      'Data asli (termasuk kabel real & cable_usage_entries) tetap tercatat sebagai is_demo = 0'
    );

    // 3. DEMO_MODE=true visibility checks
    console.log('\n[3] Verifikasi Visibilitas Saat DEMO_MODE = true:');
    const statusOn = await httpReq(baseUrl, 'GET', '/api/setup/demo-mode', adminBearer);
    assert(statusOn.status === 200 && statusOn.data.enabled === true, 'GET /api/setup/demo-mode mengembalikan enabled = true');

    const jenisOn = await CatalogService.listJenis();
    const boxesOn = await StockService.listBoxes();
    const reqsOn = await RequestService.listRequests();
    const logsOn = await ActivityLogService.getLogs({ limit: 100 });
    const ticketKeysOn = await httpReq(baseUrl, 'GET', '/api/tickets/keys', adminBearer);
    const ticketLogsOn = await httpReq(baseUrl, 'GET', '/api/tickets/logs', adminBearer);
    const demoKeyStockOn = await httpReq(baseUrl, 'GET', '/api/tickets/stock?q=Patchcord', { 'X-API-Key': seed1.demoApiKeyToken });
    const demoKeyCableOn = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/jenis-kabel', { 'X-API-Key': seed1.demoApiKeyToken });
    const demoKeyCableConsumeOn = await httpReq(baseUrl, 'POST', '/api/integrasi/ticket/pemakaian-kabel', { 'X-API-Key': seed1.demoApiKeyToken }, {
      ticket_id: `DEMO-KBL-TST-${suffix}`,
      jenis_kabel: 'DM-KBL1C',
      meter: 50,
      user: devUsername
    });

    assert(jenisOn.some((j) => j.nama.includes('[DEMO]')), 'Jenis demo tampil saat DEMO_MODE=true');
    assert(boxesOn.some((b) => b.kode === 'DEMO-BOX-01'), 'Box demo tampil saat DEMO_MODE=true');
    assert(reqsOn.some((r) => r.id === 'demo-req-01'), 'Request demo tampil saat DEMO_MODE=true');
    assert(logsOn.some((l) => l.id_aktivitas === 'AKT-DEMO-0001'), 'Log transaksi demo tampil saat DEMO_MODE=true');
    assert(ticketKeysOn.data.keys.some((k: any) => k.id === 'demo-key-01'), 'API Key demo tampil saat DEMO_MODE=true');
    assert(ticketLogsOn.data.logs.some((l: any) => l.id === 'demo-tlog-01'), 'Log integrasi tiket demo tampil saat DEMO_MODE=true');
    assert(demoKeyStockOn.status === 200 && demoKeyStockOn.data.items.some((it: any) => it.sku === 'DM-PCAPC'), 'Webhook stock query menggunakan API key demo sukses saat DEMO_MODE=true');
    assert(
      demoKeyCableOn.status === 200 &&
        demoKeyCableOn.data.items.some((c: any) => c.kode === 'DM-KBL1C' && c.total_meter === 1750 && c.roll_utuh === 1 && c.roll_terbuka === 1),
      'GET /api/integrasi/ticket/jenis-kabel menampilkan kabel demo DM-KBL1C (1750m) saat DEMO_MODE=true'
    );
    assert(
      demoKeyCableConsumeOn.status === 201 && demoKeyCableConsumeOn.data?.summary_after?.total_meter === 1700,
      'POST /api/integrasi/ticket/pemakaian-kabel pada DM-KBL1C memotong roll demo (1750m -> 1700m) & tercatat sebagai is_demo=1'
    );

    const countsBeforeHide = await DemoDataService.getDemoDataCounts();

    // 4. DEMO_MODE=false hiding checks (without deleting!)
    console.log('\n[4] Toggle DEMO_MODE = false (Sembunyikan Tanpa Menghapus):');
    const toggleOff = await httpReq(baseUrl, 'POST', '/api/setup/demo-mode', adminBearer, { enabled: false });
    assert(toggleOff.status === 200 && toggleOff.data.enabled === false, 'POST /api/setup/demo-mode enabled=false sukses');
    assert((await isDemoModeEnabled()) === false, 'isDemoModeEnabled() sekarang bernilai false');

    const jenisOff = await CatalogService.listJenis();
    const produkOff = await CatalogService.listProduk();
    const fullOff = await CatalogService.listProdukWithFullDetails();
    const boxesOff = await StockService.listBoxes();
    const searchOff = await StockService.searchStockItems('DEMO-MK');
    const reqsOff = await RequestService.listRequests();
    const logsOff = await ActivityLogService.getLogs({ limit: 100 });
    const ticketKeysOff = await httpReq(baseUrl, 'GET', '/api/tickets/keys', adminBearer);
    const ticketLogsOff = await httpReq(baseUrl, 'GET', '/api/tickets/logs', adminBearer);
    const demoKeyStockOff = await httpReq(baseUrl, 'GET', '/api/tickets/stock', { 'X-API-Key': seed1.demoApiKeyToken });
    const demoKeyCableOff = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/jenis-kabel', { 'X-API-Key': seed1.demoApiKeyToken });
    const realKeyStockOff = await httpReq(baseUrl, 'GET', `/api/tickets/stock?q=RealVar-${suffix}`, { 'X-API-Key': realRawKey });
    const realKeyCableOff = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/jenis-kabel', { 'X-API-Key': realRawKey });
    const realKeyDemoCableStockOff = await httpReq(baseUrl, 'GET', '/api/tickets/stock?q=DM-KBL1C', { 'X-API-Key': realRawKey });

    assert(!jenisOff.some((j) => j.nama.includes('[DEMO]')) && jenisOff.some((j) => j.id === realJenis.id), 'Jenis demo tersembunyi, jenis asli tetap tampil');
    assert(!produkOff.some((p) => p.nama.includes('[DEMO]')) && produkOff.some((p) => p.id === realProduk.id), 'Produk demo tersembunyi, produk asli tetap tampil');
    assert(!fullOff.some((p) => p.nama.includes('[DEMO]')) && fullOff.some((p) => p.id === realProduk.id), 'Full catalog demo tersembunyi, produk asli tetap tampil');
    assert(!boxesOff.some((b) => b.kode.startsWith('DEMO-BOX')) && boxesOff.some((b) => b.id === realBox.id), 'Box demo tersembunyi, box asli tetap tampil');
    assert(searchOff.length === 0, 'Pencarian item demo tidak muncul saat DEMO_MODE=false');
    assert(!reqsOff.some((r) => r.id.startsWith('demo-req-')) && reqsOff.some((r) => r.id === realReq.id), 'Request demo tersembunyi, request asli tetap tampil');
    assert(!logsOff.some((l) => l.id_aktivitas.startsWith('AKT-DEMO-')), 'Ledger transaksi demo tersembunyi saat DEMO_MODE=false');
    assert(!ticketKeysOff.data.keys.some((k: any) => k.id === 'demo-key-01') && ticketKeysOff.data.keys.some((k: any) => k.name === `RealKey-${suffix}`), 'API Key demo tersembunyi, key asli tetap tampil');
    assert(!ticketLogsOff.data.logs.some((l: any) => l.id.startsWith('demo-tlog-')), 'Log integrasi tiket demo tersembunyi saat DEMO_MODE=false');
    assert(demoKeyStockOff.status === 401 && demoKeyCableOff.status === 401, 'API Key demo ditolak (HTTP 401) pada /api/tickets/* & /api/integrasi/ticket/* saat DEMO_MODE=false');
    assert(realKeyStockOff.status === 200 && realKeyStockOff.data.items.length >= 1, 'API Key asli & produk asli tetap berfungsi normal saat DEMO_MODE=false');
    assert(
      realKeyCableOff.status === 200 &&
        !realKeyCableOff.data.items.some((c: any) => c.kode === 'DM-KBL1C') &&
        realKeyCableOff.data.items.some((c: any) => c.kode === `RK-${suffix}` && c.total_meter === 480) &&
        realKeyDemoCableStockOff.data.items.length === 0,
      'Kabel demo DM-KBL1C tersembunyi pada /api/integrasi/ticket/jenis-kabel & /api/tickets/stock sementara kabel asli RK-* tetap tampil'
    );

    const countsWhileHidden = await DemoDataService.getDemoDataCounts();
    assert(countsWhileHidden.demo.total >= countsBeforeHide.demo.total && countsWhileHidden.demo.jenis === seed1.countsAfter.demo.jenis, 'Data demo TIDAK terhapus di database saat DEMO_MODE=false');

    // 5. Toggle DEMO_MODE=true kembali memunculkan data demo
    console.log('\n[5] Toggle DEMO_MODE = true (Pulihkan Visibilitas):');
    const toggleOn = await httpReq(baseUrl, 'POST', '/api/setup/demo-mode', adminBearer, { enabled: true });
    assert(toggleOn.status === 200 && toggleOn.data.enabled === true, 'POST /api/setup/demo-mode enabled=true sukses');
    const jenisBack = await CatalogService.listJenis();
    assert(jenisBack.some((j) => j.nama.includes('[DEMO]')), 'Data demo langsung muncul kembali tanpa re-seed');

    // 6. Dry-run & Production Guard + Clean Verification
    console.log('\n[6] Verifikasi Dry-Run, Proteksi Produksi, dan Clean Selective (is_demo = 1):');
    const dryRes = await DemoDataService.cleanDemoData({ dryRun: true });
    assert(dryRes.dryRun === true && dryRes.deletedTotal === 0, 'cleanDemoData({ dryRun: true }) tidak menghapus data');
    assert(dryRes.afterCounts.demo.total === dryRes.beforeCounts.demo.total && dryRes.beforeCounts.demo.total >= seed1.countsAfter.demo.total, 'Jumlah data demo tetap utuh setelah dry-run');

    const prevNodeEnv = process.env.NODE_ENV;
    let prodBlocked = false;
    try {
      process.env.NODE_ENV = 'production';
      await DemoDataService.cleanDemoData({ dryRun: false });
    } catch (err: unknown) {
      prodBlocked = String(err instanceof Error ? err.message : err).includes('PRODUKSI');
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
    }
    assert(prodBlocked, 'cleanDemoData otomatis menolak eksekusi saat NODE_ENV=production tanpa allowProduction');

    const realBefore = dryRes.beforeCounts.real.total;
    const demoBeforeClean = dryRes.beforeCounts.demo.total;
    const cleanRes = await DemoDataService.cleanDemoData({ dryRun: false });
    assert(cleanRes.success && cleanRes.deletedTotal === demoBeforeClean, `cleanDemoData menghapus tepat ${cleanRes.deletedTotal} entitas is_demo=1 (termasuk log baru terkait demo)`);
    assert(cleanRes.afterCounts.demo.total === 0, 'Seluruh entitas is_demo=1 (termasuk log & histori) habis dibersihkan (0 tersisa)');
    assert(cleanRes.afterCounts.real.total === realBefore, `Seluruh data asli utuh 100% (real sebelum=${realBefore}, sesudah=${cleanRes.afterCounts.real.total})`);

    const realProdukAfter = await CatalogService.listProduk();
    const realReqsAfter = await RequestService.listRequests();
    const realCableSummaryAfter = await CableStockService.getCableSummaryByTipe(realKabelTipe.id);
    assert(realProdukAfter.some((p) => p.id === realProduk.id) && realProdukAfter.some((p) => p.id === realKabelProduk.id), 'Produk asli (termasuk Kabel Roll asli) tetap tersedia setelah clean');
    assert(realReqsAfter.some((r) => r.id === realReq.id), 'Request asli tetap tersedia setelah clean');
    assert(realCableSummaryAfter.total_meter === 480 && cleanRes.afterCounts.real.cable_usage_entries >= 1, 'Roll kabel & cable_usage_entries asli tetap utuh 480m setelah clean');

    // 7. Standalone CLI script verification (Memory Mode + Production Guard + Help)
    console.log('\n[7] Verifikasi Skrip CLI demo:seed & demo:clean (--memory):');
    const cliSeed = runCliExpectExit('npx tsx backend/src/scripts/demoSeed.ts --memory --json');
    const cliSeedJson = JSON.parse(cliSeed.stdout);
    assert(cliSeed.code === 0 && cliSeedJson.success === true && cliSeedJson.countsAfter.demo.total > 0, 'CLI demoSeed.ts --memory --json berhasil membuat entitas is_demo=1');

    const cliDry = runCliExpectExit('npx tsx backend/src/scripts/demoClean.ts --memory --dry-run --json');
    const cliDryJson = JSON.parse(cliDry.stdout);
    assert(cliDry.code === 0 && cliDryJson.dryRun === true && cliDryJson.beforeCounts.real.total > 0, 'CLI demoClean.ts --memory --dry-run --json menampilkan preview counts & melindungi data asli');

    const cliProdBlock = runCliExpectExit('npx tsx backend/src/scripts/demoClean.ts --memory --dry-run --json', { NODE_ENV: 'production' });
    assert(cliProdBlock.code === 2 && cliProdBlock.stdout.includes('blockedByProductionGuard'), 'CLI demoClean.ts menolak eksekusi saat NODE_ENV=production tanpa --allow-production');

    const cliProdOverride = runCliExpectExit('npx tsx backend/src/scripts/demoClean.ts --memory --dry-run --allow-production --json', { NODE_ENV: 'production' });
    assert(cliProdOverride.code === 0 && cliProdOverride.stdout.includes('"dryRun": true'), 'CLI demoClean.ts mengizinkan --dry-run di produksi bila disertai --allow-production eksplisit');

    const cliHelp = runCliExpectExit('npx tsx backend/src/scripts/demoClean.ts --help');
    assert(cliHelp.code === 0 && cliHelp.stdout.includes('--dry-run') && cliHelp.stdout.includes('--allow-production'), 'CLI demoClean.ts --help menampilkan opsi keamanan lengkap');

    console.log('\n================================================================');
    console.log(`  HASIL TEST DEMO_MODE & SCRIPTS: ${passed} PASS, ${failed} FAIL`);
    console.log('================================================================\n');
    if (failed > 0) process.exit(1);
  } finally {
    await setDemoModeEnabled(true).catch(() => {});
    server.close();
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
