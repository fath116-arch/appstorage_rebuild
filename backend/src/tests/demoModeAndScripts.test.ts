/**
 * Test Suite: FieldOps IT v1.4.2 - Exclusive Demo Sandbox (DEMO_MODE), Auto-Seed, RBAC, & CLI Scripts
 * Menguji:
 *  0. Database startup awal bersih & default DEMO_MODE = false
 *  1. Pembuatan data operasional nyata (is_demo = 0) saat DEMO_MODE = false
 *  2. RBAC ketat: hanya peran Developer yang diizinkan mengubah POST /api/setup/demo-mode (Admin/Teknisi ditolak 403)
 *  3. Toggle ON saat data demo kosong otomatis mengisi data contoh (autoSeeded = true) & menyembunyikan seluruh data nyata
 *  4. Seluruh data/perubahan baru saat DEMO_MODE = true (katalog, box, item, stok jumlah, kabel, tas, sampah, API key, webhook) otomatis bertanda is_demo = 1
 *  5. Mutasi/pembacaan data nyata saat DEMO_MODE = true diblokir; API key nyata ditolak (401)
 *  6. Toggle OFF menyembunyikan seluruh data demo & perubahan selama demo tanpa menghapusnya, mengembalikan data nyata 100%
 *  7. Toggle ON kembali memulihkan sandbox tanpa re-seed (autoSeeded = false)
 *  8. Dry-run, proteksi produksi, cleanDemoData menghapus seluruh is_demo = 1 (termasuk checklists & sampah_hapus), & CLI demo:seed / demo:clean
 */

import fs from 'fs';
import http from 'http';
import { execSync } from 'child_process';
import express from 'express';
import { initDatabase, executeQuery, memoryStore } from '../db/database';
import { AuthService } from '../services/authService';
import { SessionService } from '../services/sessionService';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';
import { CableStockService } from '../services/cableStockService';
import { BagService } from '../services/bagService';
import { TrashService } from '../services/trashService';
import { ActivityLogService } from '../services/activityLogService';
import { DemoDataService } from '../services/demoDataService';
import { SystemSetupService } from '../services/systemSetupService';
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
  console.log('  FIELDOPS IT v1.4.2 - TEST EXCLUSIVE DEMO SANDBOX & SCRIPTS');
  console.log('================================================================\n');

  const envFile = SystemSetupService.getEnvFilePath();
  const envExistedBefore = fs.existsSync(envFile);
  const prevEnvContent = envExistedBefore ? fs.readFileSync(envFile, 'utf-8') : null;
  const prevEnvDemoVar = process.env.DEMO_MODE;

  await initDatabase({ forceMemory: true });
  await setDemoModeEnabled(false);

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
    // 0. Clean First-Time Startup Check (0 business data & DEMO_MODE=false)
    console.log('[0] Verifikasi Startup Bersih & Default DEMO_MODE = false:');
    const initialCounts = await DemoDataService.getDemoDataCounts();
    assert((await isDemoModeEnabled()) === false, 'Default DEMO_MODE awal adalah false (Mode Operasional Nyata)');
    assert(
      initialCounts.real.jenis === 0 &&
        initialCounts.real.produk === 0 &&
        initialCounts.real.box === 0 &&
        initialCounts.real.item === 0 &&
        initialCounts.real.stok_jumlah === 0 &&
        initialCounts.real.transaksi === 0 &&
        initialCounts.demo.total === 0,
      'Startup pertama kali database bersih total (0 data sampel katalog/box/stok/transaksi)'
    );

    const suffix = Date.now().toString().slice(-6);
    const { hash, salt } = AuthService.hashPassword('DemoTest123!@#');
    const devId = `usr-demo-dev-${suffix}`;
    const devUsername = `dev_demo_${suffix}`;
    const adminId = `usr-demo-adm-${suffix}`;
    const adminUsername = `adm_demo_${suffix}`;

    await executeQuery(
      `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status)
       VALUES (?, ?, ?, ?, ?, 'IT Ops', '081200001111', ?, ?, 'ACTIVE')`,
      [devId, devUsername, `DevDemo_${suffix}`, `${devUsername}@test.local`, 'developer', hash, salt]
    );
    await executeQuery(
      `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status, feature_permissions)
       VALUES (?, ?, ?, ?, ?, 'IT Ops', '081200002222', ?, ?, 'ACTIVE', ?)`,
      [adminId, adminUsername, `AdmDemo_${suffix}`, `${adminUsername}@test.local`, 'admin', hash, salt, JSON.stringify({ setup_check: true })]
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
    const admSess = await SessionService.createSession(
      {
        id: adminId,
        username: adminUsername,
        name: `AdmDemo_${suffix}`,
        email: `${adminUsername}@test.local`,
        role: 'admin',
        department: 'IT Ops',
        phone: '',
        status: 'ACTIVE',
        feature_permissions: { setup_check: true } as any
      },
      '127.0.0.1',
      'test-agent'
    );

    const devBearer = { Authorization: `Bearer ${devSess.accessToken}` };
    const adminBearer = { Authorization: `Bearer ${admSess.accessToken}` };

    // 1. Create real (is_demo = 0) records while DEMO_MODE = false
    console.log('\n[1] Membuat Data Nyata (is_demo = 0) saat DEMO_MODE = false:');
    const realJenis = await CatalogService.createJenis(
      { nama: `RealJenis-${suffix}`, sumber_id_bawaan: 'scan_sn' },
      devId
    );
    const realProduk = await CatalogService.createProduk(
      {
        jenis_id: realJenis.id,
        nama: `RealRouter-${suffix}`,
        kategori: 'recycle',
        kategori_barang: 'Alat',
        tipe_stok: 'unit',
        sumber_id: 'scan_sn',
        mode_stok: 'per_id',
        prefix_id: `RL-${suffix}`
      },
      devId
    );
    const realKabelProduk = await CatalogService.createProduk(
      {
        jenis_id: realJenis.id,
        nama: `RealKabel-${suffix}`,
        kategori: 'fast_moving',
        kategori_barang: 'Barang Habis Pakai',
        tipe_stok: 'meter',
        sumber_id: 'otomatis',
        mode_stok: 'roll_meter',
        roll_length_default: 500,
        prefix_id: `RK-${suffix}`
      },
      devId
    );
    const realBox = await StockService.createBox(`REAL-BOX-${suffix}`, 'Box Produksi Asli', devId);
    const realCableAdded = await CableStockService.addCableRolls({
      produkId: realKabelProduk.id,
      boxId: realBox.id,
      rollCount: 1,
      rollLength: 500,
      userId: devId,
      actorName: `DevDemo_${suffix}`
    });
    assert(realCableAdded.rolls.length === 1, 'Roll kabel nyata (is_demo = 0) berhasil dibuat');
    const realItem = await StockService.inputStokItemSingle({
      produk_id: realProduk.id,
      box_id: realBox.id,
      kode_id: `REAL-SN-${suffix}`,
      user_id: devId
    });
    const realBag = await BagService.createBag({
      namaTas: `RealTas-${suffix}`,
      keterangan: 'Tas operasional nyata',
      items: [{ produk_id: realProduk.id, jumlah: 1 }],
      userId: devId,
      userName: `DevDemo_${suffix}`
    });
    assert(Boolean(realBag?.id), 'Tas kerja nyata (is_demo = 0) berhasil dibuat');

    const keyCreateRes = await httpReq(baseUrl, 'POST', '/api/tickets/keys', devBearer, {
      name: `RealKey-${suffix}`,
      systemName: 'RealTicketSystem',
      allowedActions: ['inventory.read', 'tickets.consume', 'tickets.refund']
    });
    assert(keyCreateRes.status === 201 && Boolean(keyCreateRes.data?.apiKey), 'API Key nyata berhasil dibuat');
    const realRawKey = String(keyCreateRes.data.apiKey);
    assert(Boolean(realItem.itemId), 'Item nyata berhasil dibuat');

    const realCableUseRes = await httpReq(baseUrl, 'POST', '/api/integrasi/ticket/pemakaian-kabel', { 'X-API-Key': realRawKey }, {
      ticket_id: `REAL-KBL-${suffix}`,
      jenis_kabel: `RK-${suffix}`,
      meter: 20,
      user: devUsername
    });
    assert(
      realCableUseRes.status === 201 && realCableUseRes.data?.summary_after?.total_meter === 480,
      'Pemakaian kabel nyata lewat /api/integrasi/ticket/pemakaian-kabel tercatat (500m -> 480m)'
    );

    // 2. RBAC check: Admin cannot toggle DEMO_MODE
    console.log('\n[2] Verifikasi RBAC Toggle Mode Demo (Hanya Developer):');
    const nonDevToggle = await httpReq(baseUrl, 'POST', '/api/setup/demo-mode', adminBearer, { enabled: true });
    assert(nonDevToggle.status === 403, 'Akun Admin ditolak (HTTP 403) saat mencoba mengubah toggle Mode Demo');

    // 3. Developer toggles ON when demo data empty -> Auto-Seed & Exclusive Isolation
    console.log('\n[3] Developer Mengaktifkan Mode Demo ON (Auto-Seed & Isolasi Eksklusif):');
    const devToggleOn = await httpReq(baseUrl, 'POST', '/api/setup/demo-mode', devBearer, { enabled: true });
    assert(
      devToggleOn.status === 200 && devToggleOn.data.enabled === true && devToggleOn.data.autoSeeded === true,
      'POST /api/setup/demo-mode enabled=true oleh Developer sukses dan otomatis mengisi data contoh demo (autoSeeded=true)'
    );
    assert((await isDemoModeEnabled()) === true, 'isDemoModeEnabled() sekarang bernilai true');

    const jenisOn = await CatalogService.listJenis();
    const produkOn = await CatalogService.listProduk();
    const boxesOn = await StockService.listBoxes();
    const searchRealWhileDemo = await StockService.searchStockItems(`REAL-SN-${suffix}`);
    const bagsOn = await BagService.listBags();
    const logsOn = await ActivityLogService.getLogs({ limit: 100 });
    const ticketKeysOn = await httpReq(baseUrl, 'GET', '/api/tickets/keys', devBearer);
    const ticketLogsOn = await httpReq(baseUrl, 'GET', '/api/tickets/logs', devBearer);
    const realKeyBlockedOnDemo = await httpReq(baseUrl, 'GET', '/api/tickets/stock', { 'X-API-Key': realRawKey });
    const realKeyCableBlockedOnDemo = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/jenis-kabel', { 'X-API-Key': realRawKey });
    const demoKeyStockOn = await httpReq(baseUrl, 'GET', '/api/tickets/stock?q=Patchcord', { 'X-API-Key': 'fops_demo_sandbox_key_v1302' });
    const demoKeyCableOn = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/jenis-kabel', { 'X-API-Key': 'fops_demo_sandbox_key_v1302' });

    const demoAllTicketsStock = await httpReq(baseUrl, 'GET', '/api/tickets/stock?includeSn=true&limit=200', { 'X-API-Key': 'fops_demo_sandbox_key_v1302' });
    const demoAllIntegrasiStock = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/stock?includeSn=true&limit=200', { 'X-API-Key': 'fops_demo_sandbox_key_v1302' });
    const demoAllIntegrasiBarang = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/barang?limit=200', { 'X-API-Key': 'fops_demo_sandbox_key_v1302' });
    const demoAllKabelIncludeAll = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/jenis-kabel?include_all=true', { 'X-API-Key': 'fops_demo_sandbox_key_v1302' });
    const expectedDemoSkus = ['DM-ADP12', 'DM-FHTT', 'DM-MK750', 'DM-TPL8', 'DM-PCAPC', 'DM-UTP6', 'DM-KBL1C'];

    assert(jenisOn.some((j) => j.nama.includes('[DEMO]')) && !jenisOn.some((j) => j.id === realJenis.id), 'Saat DEMO_MODE=true, hanya Jenis demo yang tampil & Jenis nyata disembunyikan');
    assert(produkOn.some((p) => p.nama.includes('[DEMO]')) && !produkOn.some((p) => p.id === realProduk.id), 'Saat DEMO_MODE=true, hanya Produk demo yang tampil & Produk nyata disembunyikan');
    assert(boxesOn.some((b) => b.kode === 'DEMO-BOX-01') && !boxesOn.some((b) => b.id === realBox.id), 'Saat DEMO_MODE=true, hanya Box demo yang tampil & Box nyata disembunyikan');
    assert(searchRealWhileDemo.length === 0, 'Item SN nyata tidak ditemukan melalui pencarian saat DEMO_MODE=true');
    assert(!bagsOn.some((b) => b.id === realBag.id), 'Tas kerja nyata tersembunyi saat DEMO_MODE=true');
    assert(logsOn.some((l) => l.id_aktivitas === 'AKT-DEMO-0001') && !logsOn.some((l) => l.catatan?.includes(`REAL-KBL-${suffix}`)), 'Hanya log aktivitas demo yang tampil saat DEMO_MODE=true');
    assert(ticketKeysOn.data.keys.some((k: any) => k.id === 'demo-key-01') && !ticketKeysOn.data.keys.some((k: any) => k.name === `RealKey-${suffix}`), 'Hanya API Key demo yang tampil saat DEMO_MODE=true');
    assert(ticketLogsOn.data.logs.some((l: any) => l.id === 'demo-tlog-01'), 'Log integrasi tiket demo tampil saat DEMO_MODE=true');
    assert(realKeyBlockedOnDemo.status === 401 && realKeyCableBlockedOnDemo.status === 401, 'API Key nyata ditolak (HTTP 401) saat DEMO_MODE=true');
    assert(demoKeyStockOn.status === 200 && demoKeyStockOn.data.items.some((it: any) => it.sku === 'DM-PCAPC'), 'API Key demo sukses membaca stok demo saat DEMO_MODE=true');
    assert(demoKeyCableOn.status === 200 && demoKeyCableOn.data.items.some((c: any) => c.kode === 'DM-KBL1C') && !demoKeyCableOn.data.items.some((c: any) => c.kode === `RK-${suffix}`), 'Endpoint kabel tiket hanya melihat DM-KBL1C dan menyembunyikan RK-*');
    assert(
      demoAllTicketsStock.status === 200 &&
        expectedDemoSkus.every((sku) => demoAllTicketsStock.data.items.some((it: any) => it.sku === sku)),
      'GET /api/tickets/stock membaca lengkap seluruh produk serial (Adaptor/ONU/MikroTik/Switch), Patchcord, & kabel'
    );
    assert(
      demoAllIntegrasiStock.status === 200 &&
        expectedDemoSkus.every((sku) => demoAllIntegrasiStock.data.items.some((it: any) => it.sku === sku)) &&
        demoAllIntegrasiBarang.status === 200 &&
        expectedDemoSkus.every((sku) => demoAllIntegrasiBarang.data.items.some((it: any) => it.sku === sku)) &&
        demoAllKabelIncludeAll.status === 200 &&
        expectedDemoSkus.every((sku) => demoAllKabelIncludeAll.data.items.some((it: any) => it.kode === sku)),
      'GET /api/integrasi/ticket/stock, /barang, & /jenis-kabel?include_all=true membaca lengkap produk serial + quantity + roll_meter'
    );

    // Attempt to mutate hidden real record while DEMO_MODE=true must fail cleanly
    let realMutateBlocked = false;
    try {
      await CatalogService.updateJenis(realJenis.id, { nama: `HijackReal-${suffix}` }, devId);
    } catch {
      realMutateBlocked = true;
    }
    assert(realMutateBlocked, 'Mutasi data nyata (updateJenis realJenis) diblokir saat DEMO_MODE=true');

    // 4. All new data & mutations created while DEMO_MODE=true must be stamped is_demo = 1
    console.log('\n[4] Seluruh Data & Perubahan Baru Saat DEMO_MODE = true Masuk Sebagai Data Demo (is_demo = 1):');
    const sandboxJenis = await CatalogService.createJenis(
      { nama: `SandboxJenis-${suffix}`, sumber_id_bawaan: 'scan_sn' },
      devId
    );
    const sandboxProduk = await CatalogService.createProduk(
      {
        jenis_id: sandboxJenis.id,
        nama: `SandboxONT-${suffix}`,
        kategori: 'fast_moving',
        kategori_barang: 'Barang Habis Pakai',
        tipe_stok: 'unit',
        sumber_id: 'scan_sn',
        mode_stok: 'per_id',
        prefix_id: `SB-${suffix}`
      },
      devId
    );
    const sandboxProdukJumlah = await CatalogService.createProduk(
      {
        jenis_id: sandboxJenis.id,
        nama: `SandboxPatch-${suffix}`,
        kategori: 'fast_moving',
        kategori_barang: 'Barang Habis Pakai',
        tipe_stok: 'pcs',
        sumber_id: 'tanpa_id',
        mode_stok: 'jumlah'
      },
      devId
    );
    const sandboxBox = await StockService.createBox(`SB-BOX-${suffix}`, 'Box Uji Sandbox', devId);
    const sandboxItem = await StockService.inputStokItemSingle({
      produk_id: sandboxProduk.id,
      box_id: sandboxBox.id,
      kode_id: `SB-SN-${suffix}`,
      user_id: devId
    });
    await StockService.inputStokJumlah({
      produk_id: sandboxProdukJumlah.id,
      box_id: sandboxBox.id,
      jumlah: 15,
      user_id: devId
    });
    const sandboxBag = await BagService.createBag({
      namaTas: `SandboxTas-${suffix}`,
      keterangan: 'Tas uji coba demo',
      items: [{ produk_id: sandboxProduk.id, jumlah: 2 }],
      userId: devId,
      userName: `DevDemo_${suffix}`
    });
    // Move sandbox item to trash while DEMO_MODE=true
    const sandboxTrash = await TrashService.moveToTrash({
      jenis_objek: 'box',
      objek_id: sandboxBox.id,
      snapshot: { box: sandboxBox, alasan: 'Uji sampah demo' },
      dihapus_oleh: devId
    });
    const sandboxKeyRes = await httpReq(baseUrl, 'POST', '/api/tickets/keys', devBearer, {
      name: `SandboxKey-${suffix}`,
      systemName: 'SandboxTicketSys',
      allowedActions: ['inventory.read', 'tickets.consume', 'tickets.refund']
    });
    const demoKeyCableConsumeOn = await httpReq(baseUrl, 'POST', '/api/integrasi/ticket/pemakaian-kabel', { 'X-API-Key': 'fops_demo_sandbox_key_v1302' }, {
      ticket_id: `DEMO-KBL-TST-${suffix}`,
      jenis_kabel: 'DM-KBL1C',
      meter: 50,
      user: devUsername
    });

    const sandboxBagRow = await executeQuery<{ is_demo?: number }>('SELECT is_demo FROM checklists WHERE id = ?', [sandboxBag.id]);
    assert(sandboxJenis.is_demo === 1, 'Jenis baru dibuat saat DEMO_MODE=true bertanda is_demo = 1');
    assert(sandboxProduk.is_demo === 1 && sandboxBox.is_demo === 1, 'Produk & Box baru saat DEMO_MODE=true bertanda is_demo = 1');
    assert(Boolean(sandboxItem.itemId), 'Item SN baru di mode demo berhasil dibuat');
    assert(Boolean(sandboxBag?.id) && Number(sandboxBagRow[0]?.is_demo || 0) === 1, 'Checklist Tas baru saat DEMO_MODE=true bertanda is_demo = 1');
    assert(Boolean(sandboxTrash?.trashId), 'Entri Trash baru saat DEMO_MODE=true berhasil dibuat');
    assert(sandboxKeyRes.status === 201 && sandboxKeyRes.data?.is_demo === true, 'API Key baru saat DEMO_MODE=true otomatis bertanda is_demo = 1');
    assert(
      demoKeyCableConsumeOn.status === 201 && demoKeyCableConsumeOn.data?.summary_after?.total_meter === 1700,
      'Webhook pemakaian kabel demo DM-KBL1C sukses (1750m -> 1700m)'
    );

    const countsAfterSandboxEdits = await DemoDataService.getDemoDataCounts();
    assert(countsAfterSandboxEdits.demo.checklists >= 1 && countsAfterSandboxEdits.demo.sampah_hapus >= 1, 'DemoDataCounts melacak checklists & sampah_hapus demo yang baru dibuat');

    // 5. Developer toggles DEMO_MODE=false -> hides ALL demo + sandbox changes, restores real data
    console.log('\n[5] Toggle DEMO_MODE = false (Hilangkan Data & Perubahan Demo, Kembalikan Data Nyata):');
    const toggleOff = await httpReq(baseUrl, 'POST', '/api/setup/demo-mode', devBearer, { enabled: false });
    assert(toggleOff.status === 200 && toggleOff.data.enabled === false, 'POST /api/setup/demo-mode enabled=false sukses');
    assert((await isDemoModeEnabled()) === false, 'isDemoModeEnabled() kembali bernilai false');

    const jenisOff = await CatalogService.listJenis();
    const produkOff = await CatalogService.listProduk();
    const fullOff = await CatalogService.listProdukWithFullDetails();
    const boxesOff = await StockService.listBoxes();
    const searchDemoOff = await StockService.searchStockItems(`SB-SN-${suffix}`);
    const searchRealOff = await StockService.searchStockItems(`REAL-SN-${suffix}`);
    const bagsOff = await BagService.listBags();
    const trashOff = await TrashService.listTrash();
    const logsOff = await ActivityLogService.getLogs({ limit: 100 });
    const ticketKeysOff = await httpReq(baseUrl, 'GET', '/api/tickets/keys', devBearer);
    const ticketLogsOff = await httpReq(baseUrl, 'GET', '/api/tickets/logs', devBearer);
    const demoKeyStockOff = await httpReq(baseUrl, 'GET', '/api/tickets/stock', { 'X-API-Key': 'fops_demo_sandbox_key_v1302' });
    const sandboxKeyOff = await httpReq(baseUrl, 'GET', '/api/tickets/stock', { 'X-API-Key': String(sandboxKeyRes.data.apiKey) });
    const realKeyStockOff = await httpReq(baseUrl, 'GET', `/api/tickets/stock?q=${encodeURIComponent(`RealRouter-${suffix}`)}`, { 'X-API-Key': realRawKey });
    const realKeyCableOff = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/jenis-kabel', { 'X-API-Key': realRawKey });

    assert(!jenisOff.some((j) => j.nama.includes('[DEMO]') || j.id === sandboxJenis.id) && jenisOff.some((j) => j.id === realJenis.id), 'Jenis demo & SandboxJenis tersembunyi, hanya Jenis nyata tampil');
    assert(!produkOff.some((p) => p.nama.includes('[DEMO]') || p.id === sandboxProduk.id) && produkOff.some((p) => p.id === realProduk.id), 'Produk demo & SandboxProduk tersembunyi, hanya Produk nyata tampil');
    assert(!fullOff.some((p) => p.nama.includes('[DEMO]') || p.id === sandboxProduk.id) && fullOff.some((p) => p.id === realProduk.id), 'Full catalog hanya menampilkan Produk nyata');
    assert(!boxesOff.some((b) => b.kode.startsWith('DEMO-BOX') || b.id === sandboxBox.id) && boxesOff.some((b) => b.id === realBox.id), 'Box demo & SandboxBox tersembunyi, hanya Box nyata tampil');
    assert(searchDemoOff.length === 0 && searchRealOff.some((it) => it.kode_id === `REAL-SN-${suffix}`), 'Item SN demo/sandbox tersembunyi saat OFF, item SN nyata kembali muncul');
    assert(!bagsOff.some((b) => b.id === sandboxBag.id) && bagsOff.some((b) => b.id === realBag.id), 'Tas demo tersembunyi saat OFF, Tas nyata kembali tampil');
    assert(!trashOff.some((t: any) => t.id === sandboxTrash.trashId), 'Sampah yang dibuat di mode demo tersembunyi saat OFF');
    assert(!logsOff.some((l) => l.id_aktivitas.startsWith('AKT-DEMO-')), 'Ledger transaksi demo tersembunyi saat DEMO_MODE=false');
    assert(!ticketKeysOff.data.keys.some((k: any) => k.id === 'demo-key-01' || k.name === `SandboxKey-${suffix}`) && ticketKeysOff.data.keys.some((k: any) => k.name === `RealKey-${suffix}`), 'API Key demo & sandbox tersembunyi, API Key nyata kembali tampil');
    assert(!ticketLogsOff.data.logs.some((l: any) => l.id.startsWith('demo-tlog-')), 'Log integrasi tiket demo tersembunyi saat OFF');
    assert(demoKeyStockOff.status === 401 && sandboxKeyOff.status === 401, 'API Key demo & API Key sandbox ditolak (401) saat DEMO_MODE=false');
    assert(realKeyStockOff.status === 200 && realKeyStockOff.data.items.length >= 1, 'API Key nyata kembali berfungsi normal (200) saat DEMO_MODE=false');
    assert(
      realKeyCableOff.status === 200 &&
        !realKeyCableOff.data.items.some((c: any) => c.kode === 'DM-KBL1C') &&
        realKeyCableOff.data.items.some((c: any) => c.kode === `RK-${suffix}` && c.total_meter === 480),
      'Kabel nyata RK-* kembali tampil (480m) & DM-KBL1C tersembunyi saat DEMO_MODE=false'
    );

    const countsWhileHidden = await DemoDataService.getDemoDataCounts();
    assert(countsWhileHidden.demo.total >= countsAfterSandboxEdits.demo.total, 'Data & perubahan demo tetap ada di DB (siap dihapus demo:clean) dan tidak hilang prematur');

    // 6. Toggle ON again with existing demo data -> resumes without auto-seeding duplicates
    console.log('\n[6] Toggle DEMO_MODE = true Kembali (Resume Tanpa Auto-Seed Ulang):');
    const toggleOnAgain = await httpReq(baseUrl, 'POST', '/api/setup/demo-mode', devBearer, { enabled: true });
    assert(
      toggleOnAgain.status === 200 && toggleOnAgain.data.enabled === true && toggleOnAgain.data.autoSeeded === false,
      'POST /api/setup/demo-mode enabled=true kedua kalinya tidak men-seed ulang (autoSeeded=false)'
    );
    const jenisBack = await CatalogService.listJenis();
    const bagsBack = await BagService.listBags();
    assert(
      jenisBack.some((j) => j.nama.includes('[DEMO]')) &&
        jenisBack.some((j) => j.id === sandboxJenis.id) &&
        bagsBack.some((b) => b.id === sandboxBag.id),
      'Data demo & perubahan Sandbox sebelumnya muncul kembali saat DEMO_MODE=true'
    );

    // 6b. Partial demo dataset self-healing: hapus sementara produk & item serial demo, lalu toggle ON harus memulihkannya otomatis
    console.log('\n[6b] Verifikasi Self-Healing Dataset Demo Parsial (Hanya Patchcord & Kabel -> Pulih Lengkap):');
    const partialProdIds = new Set(
      Array.from(memoryStore.produk.values())
        .filter((p) => Number(p.is_demo || 0) === 1 && ['DM-ADP12', 'DM-FHTT', 'DM-MK750', 'DM-TPL8'].includes(String(p.prefix_id || '')))
        .map((p) => Number(p.id))
    );
    for (const [itemId, it] of Array.from(memoryStore.item_v2.entries())) {
      if (partialProdIds.has(Number(it.produk_id))) {
        memoryStore.item_v2.delete(itemId);
      }
    }
    for (const pid of partialProdIds) {
      memoryStore.produk.delete(pid);
    }
    for (const [jid, j] of Array.from(memoryStore.jenis.entries())) {
      if (Number(j.is_demo || 0) === 1 && ['DM-ADP', 'DM-ONU', 'DM-RTR'].includes(String(j.prefix_id_bawaan || ''))) {
        memoryStore.jenis.delete(jid);
      }
    }

    const toggleHealOn = await httpReq(baseUrl, 'POST', '/api/setup/demo-mode', devBearer, { enabled: true });
    assert(
      toggleHealOn.status === 200 && toggleHealOn.data.enabled === true && toggleHealOn.data.autoSeeded === true,
      'POST /api/setup/demo-mode enabled=true otomatis memulihkan dataset demo parsial (autoSeeded=true)'
    );
    const healedStockRes = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/stock?includeSn=true&limit=200', { 'X-API-Key': 'fops_demo_sandbox_key_v1302' });
    assert(
      healedStockRes.status === 200 &&
        expectedDemoSkus.every((sku) => healedStockRes.data.items.some((it: any) => it.sku === sku)),
      'Setelah self-healing, seluruh produk serial standar (Adaptor/ONU/MikroTik/Switch) kembali terbaca bersama Patchcord & Kabel'
    );

    // 7. Dry-run, Production Guard, & Clean deletes all demo + sandbox changes (leaving real intact)
    console.log('\n[7] Verifikasi Dry-Run, Proteksi Produksi, dan Clean Selektif (is_demo = 1):');
    const dryRes = await DemoDataService.cleanDemoData({ dryRun: true });
    assert(dryRes.dryRun === true && dryRes.deletedTotal === 0, 'cleanDemoData({ dryRun: true }) tidak menghapus data');
    assert(dryRes.afterCounts.demo.total === dryRes.beforeCounts.demo.total, 'Jumlah data demo tetap utuh setelah dry-run');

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
    assert(cleanRes.success && cleanRes.deletedTotal === demoBeforeClean, `cleanDemoData menghapus tepat ${cleanRes.deletedTotal} entitas is_demo=1 (termasuk sandbox checklists & sampah_hapus)`);
    assert(cleanRes.afterCounts.demo.total === 0, 'Seluruh entitas is_demo=1 habis dibersihkan (0 tersisa)');
    assert(cleanRes.afterCounts.real.total === realBefore, `Seluruh data nyata utuh 100% (real sebelum=${realBefore}, sesudah=${cleanRes.afterCounts.real.total})`);

    await setDemoModeEnabled(false);
    const realProdukAfter = await CatalogService.listProduk();
    const realItemAfter = await StockService.searchStockItems(`REAL-SN-${suffix}`);
    const realCableSummaryAfter = await CableStockService.getCableSummaryByProduk(realKabelProduk.id);
    assert(realProdukAfter.some((p) => p.id === realProduk.id) && realProdukAfter.some((p) => p.id === realKabelProduk.id), 'Produk nyata tetap tersedia setelah clean');
    assert(realItemAfter.some((it) => it.kode_id === `REAL-SN-${suffix}`), 'Stok item SN nyata tetap tersedia setelah clean');
    assert(realCableSummaryAfter.total_meter === 480 && cleanRes.afterCounts.real.cable_usage_entries >= 1, 'Roll kabel & cable_usage_entries nyata tetap utuh 480m setelah clean');

    // 8. Standalone CLI script verification
    console.log('\n[8] Verifikasi Skrip CLI demo:seed & demo:clean (--memory):');
    const cliSeed = runCliExpectExit('npx tsx backend/src/scripts/demoSeed.ts --memory --json');
    const cliSeedJson = JSON.parse(cliSeed.stdout);
    assert(cliSeed.code === 0 && cliSeedJson.success === true && cliSeedJson.countsAfter.demo.total > 0, 'CLI demoSeed.ts --memory --json berhasil membuat entitas is_demo=1');

    const cliDry = runCliExpectExit('npx tsx backend/src/scripts/demoClean.ts --memory --dry-run --json');
    const cliDryJson = JSON.parse(cliDry.stdout);
    assert(cliDry.code === 0 && cliDryJson.dryRun === true && cliDryJson.beforeCounts.real.total === 0, 'CLI demoClean.ts --memory --dry-run --json memverifikasi database startup bersih (real=0) sebelum seed');

    const cliProdBlock = runCliExpectExit('npx tsx backend/src/scripts/demoClean.ts --memory --dry-run --json', { NODE_ENV: 'production' });
    assert(cliProdBlock.code === 2 && cliProdBlock.stdout.includes('blockedByProductionGuard'), 'CLI demoClean.ts menolak eksekusi saat NODE_ENV=production tanpa --allow-production');

    const cliProdOverride = runCliExpectExit('npx tsx backend/src/scripts/demoClean.ts --memory --dry-run --allow-production --json', { NODE_ENV: 'production' });
    assert(cliProdOverride.code === 0 && cliProdOverride.stdout.includes('"dryRun": true'), 'CLI demoClean.ts mengizinkan --dry-run di produksi bila disertai --allow-production eksplisit');

    const cliHelp = runCliExpectExit('npx tsx backend/src/scripts/demoClean.ts --help');
    assert(cliHelp.code === 0 && cliHelp.stdout.includes('--dry-run') && cliHelp.stdout.includes('--allow-production'), 'CLI demoClean.ts --help menampilkan opsi keamanan lengkap');

    console.log('\n================================================================');
    console.log(`  HASIL TEST EXCLUSIVE DEMO SANDBOX: ${passed} PASS, ${failed} FAIL`);
    console.log('================================================================\n');
    if (failed > 0) process.exit(1);
  } finally {
    await setDemoModeEnabled(false).catch(() => {});
    if (!envExistedBefore && fs.existsSync(envFile)) {
      fs.unlinkSync(envFile);
    } else if (envExistedBefore && prevEnvContent !== null) {
      fs.writeFileSync(envFile, prevEnvContent, 'utf-8');
    }
    if (prevEnvDemoVar === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = prevEnvDemoVar;
    server.close();
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
