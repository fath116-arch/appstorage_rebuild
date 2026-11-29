/**
 * Test Suite: FieldOps IT v1.2.10 - External Ticket Integration API, Stock Endpoint, Key CRUD & Persistent Logs
 */

import http from 'http';
import express from 'express';
import { initDatabase, executeQuery } from '../db/database';
import { AuthService } from '../services/authService';
import { SessionService } from '../services/sessionService';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';
import { authenticate } from '../middleware/authMiddleware';
import ticketRouter from '../routes/ticketIntegration';
import catalogRouter from '../routes/catalog';
import stockRouter from '../routes/stock';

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
    body: body !== undefined ? JSON.stringify(body) : undefined,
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

async function runTests() {
  console.log('================================================================');
  console.log('  FIELDOPS IT v1.2.10 - TEST INTEGRASI TIKET & AUDIT LOG');
  console.log('================================================================\n');

  await initDatabase();

  const app = express();
  app.use(express.json());
  app.use(authenticate);
  app.use('/api/tickets', ticketRouter);
  app.use('/api/catalog', catalogRouter);
  app.use('/api/stock', stockRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  let passed = 0;
  let failed = 0;
  const assert = (cond: boolean, msg: string) => {
    if (cond) {
      passed++;
      console.log(`  ✅ [PASS] ${msg}`);
    } else {
      failed++;
      console.error(`  ❌ [FAIL] ${msg}`);
    }
  };

  try {
    const suffix = Date.now().toString().slice(-6);
    const { hash, salt } = AuthService.hashPassword('Dev1210Pass!@#');
    const devId = `usr-dev-v1210-${suffix}`;
    const devUsername = `dev_v1210_${suffix}`;
    await executeQuery(
      `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status)
       VALUES (?, ?, ?, ?, ?, 'IT Ops', '081234567890', ?, ?, 'ACTIVE')`,
      [devId, devUsername, `Dev1210_${suffix}`, `${devUsername}@test.local`, 'developer', hash, salt]
    );
    const devSess = await SessionService.createSession(
      {
        id: devId,
        username: devUsername,
        name: `Dev1210_${suffix}`,
        email: `${devUsername}@test.local`,
        role: 'developer',
        department: 'IT Ops',
        phone: '',
        status: 'ACTIVE',
      },
      '127.0.0.1',
      'test-agent'
    );
    const adminBearer = { Authorization: `Bearer ${devSess.accessToken}` };

    // Seed catalog + stock (non-SN and physical SN)
    console.log('[1] Seed Katalog (Non-SN & Physical SN):');
    const cat = await CatalogService.createJenis(
      { nama: `TicketCat-${suffix}`, sumber_id_bawaan: 'tanpa_id' },
      devId
    );
    const prod = await CatalogService.createProduk(
      { jenis_id: cat.id, nama: `Patchcord-${suffix}`, kategori: 'fast_moving', tipe_stok: 'pcs' },
      devId
    );
    const tipeBulk = await CatalogService.createTipe(
      {
        produk_id: prod.id,
        nama_tipe: `LC-UPC 3M ${suffix}`,
        sumber_id: 'tanpa_id',
        prefix_id: `PC3M-${suffix}`,
      },
      devId
    );
    const tipeSn = await CatalogService.createTipe(
      {
        produk_id: prod.id,
        nama_tipe: `ONT ZTE ${suffix}`,
        sumber_id: 'manual',
        prefix_id: `ONT-${suffix}`,
      },
      devId
    );
    const box = await StockService.createBox(`BX-TCK-${suffix}`, 'Box Ticket Test', devId);
    await StockService.inputStokJumlah({
      tipe_id: tipeBulk.id,
      box_id: box.id,
      jumlah: 10,
      user_id: devId,
    });
    const snCode = `SNTCK${suffix}01`;
    await StockService.inputStokItemSingle({
      tipe_id: tipeSn.id,
      box_id: box.id,
      kode_id: snCode,
      user_id: devId,
    });
    assert(true, `Seed produk & varian (${tipeBulk.prefix_id}, ${snCode}) berhasil`);

    // 2. API Key CRUD + Scope Validation
    console.log('\n[2] Pembuatan API Key & Scope Hak Akses:');
    const createFullKey = await httpReq(baseUrl, 'POST', '/api/tickets/keys', adminBearer, {
      name: `Jira Full ${suffix}`,
      systemName: 'Jira Service Management',
      allowedActions: ['tickets.consume', 'inventory.read'],
    });
    assert(
      createFullKey.status === 201 &&
        typeof createFullKey.data?.apiKey === 'string' &&
        createFullKey.data.apiKey.startsWith('fops_'),
      'POST /api/tickets/keys menerbitkan API Key fops_...'
    );
    const fullKeyToken = createFullKey.data.apiKey as string;
    const fullKeyId = createFullKey.data.keyId as string;

    const createConsumeOnlyKey = await httpReq(baseUrl, 'POST', '/api/tickets/keys', adminBearer, {
      name: `Consume Only ${suffix}`,
      systemName: 'Webhook Narrow',
      allowedActions: ['tickets.consume'],
    });
    assert(createConsumeOnlyKey.status === 201, 'POST /api/tickets/keys mendukung scope terbatas tickets.consume');
    const consumeOnlyToken = createConsumeOnlyKey.data.apiKey as string;
    const consumeOnlyId = createConsumeOnlyKey.data.keyId as string;

    const listKeysRes = await httpReq(baseUrl, 'GET', '/api/tickets/keys', adminBearer);
    const listedFull = (listKeysRes.data?.keys || []).find((k: any) => k.id === fullKeyId);
    assert(
      listKeysRes.status === 200 &&
        Boolean(listedFull) &&
        listedFull.api_key_hash === undefined,
      'GET /api/tickets/keys menampilkan daftar key tanpa membocorkan api_key_hash'
    );

    // 3. GET /api/tickets/stock
    console.log('\n[3] Endpoint Eksternal GET /api/tickets/stock:');
    const stockUnauth = await httpReq(baseUrl, 'GET', '/api/tickets/stock');
    assert(stockUnauth.status === 401, 'GET /api/tickets/stock tanpa API Key ditolak HTTP 401');

    const stockForbidden = await httpReq(baseUrl, 'GET', '/api/tickets/stock', {
      'X-API-Key': consumeOnlyToken,
    });
    assert(
      stockForbidden.status === 403,
      'GET /api/tickets/stock dengan key tanpa izin inventory.read ditolak HTTP 403'
    );

    const stockOk = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?sku=${encodeURIComponent(`PC3M-${suffix}`)}`,
      { 'X-API-Key': fullKeyToken }
    );
    assert(
      stockOk.status === 200 &&
        stockOk.data?.success === true &&
        Array.isArray(stockOk.data?.items) &&
        stockOk.data.items.length === 1 &&
        stockOk.data.items[0].stokTersedia === 10,
      'GET /api/tickets/stock?sku=... mengembalikan stok tersedia akurat (10 pcs)'
    );

    // 4. POST /api/tickets/consume (Non-SN + Physical SN)
    console.log('\n[4] Endpoint Eksternal POST /api/tickets/consume:');
    const badSnQtyRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { Authorization: `Bearer ${fullKeyToken}` },
      {
        ticketId: `TCK-ERR-${suffix}`,
        ticketTitle: 'Invalid SN Qty 2',
        items: [{ sku: snCode, quantity: 2 }],
      }
    );
    assert(
      badSnQtyRes.status === 400,
      'POST /api/tickets/consume menolak SN fisik dengan quantity != 1 (HTTP 400)'
    );

    const consumeOkRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullKeyToken },
      {
        ticketId: `TCK-OK-${suffix}`,
        ticketTitle: 'Pemasangan ONT & Patchcord Pelanggan',
        technicianName: 'Teknisi Lapangan Alpha',
        items: [
          { sku: `PC3M-${suffix}`, quantity: 3 },
          { sku: snCode, quantity: 1 },
        ],
      }
    );
    assert(
      consumeOkRes.status === 200 &&
        consumeOkRes.data?.success === true &&
        consumeOkRes.data.activityIds?.length >= 2 &&
        consumeOkRes.data.processedItems?.find((p: any) => p.sku === `PC3M-${suffix}`)?.remainingQty === 7 &&
        consumeOkRes.data.processedItems?.find((p: any) => p.sku === snCode)?.remainingQty === 0,
      'POST /api/tickets/consume memotong stok Non-SN (10->7) & SN fisik (1->0) atomik dan mencatat activityIds'
    );

    const insufficientRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullKeyToken },
      {
        ticketId: `TCK-LOW-${suffix}`,
        ticketTitle: 'Stok Kurang',
        items: [{ sku: `PC3M-${suffix}`, quantity: 50 }],
      }
    );
    assert(
      insufficientRes.status === 400,
      'POST /api/tickets/consume menolak pemotongan melebihi sisa stok (HTTP 400)'
    );

    // 5. PATCH & DELETE /api/tickets/keys/:id
    console.log('\n[5] Toggle & Hapus API Key Persisten (PATCH & DELETE):');
    const toggleOff = await httpReq(
      baseUrl,
      'PATCH',
      `/api/tickets/keys/${fullKeyId}`,
      adminBearer,
      { isActive: false }
    );
    assert(
      toggleOff.status === 200 && toggleOff.data?.key?.is_active === false,
      'PATCH /api/tickets/keys/:id menonaktifkan API Key secara persisten'
    );

    const disabledUse = await httpReq(baseUrl, 'GET', '/api/tickets/stock', {
      'X-API-Key': fullKeyToken,
    });
    assert(disabledUse.status === 401, 'API Key yang dinonaktifkan ditolak HTTP 401');

    const toggleOn = await httpReq(
      baseUrl,
      'PATCH',
      `/api/tickets/keys/${fullKeyId}`,
      adminBearer,
      { isActive: true }
    );
    assert(toggleOn.status === 200 && toggleOn.data?.key?.is_active === true, 'API Key dapat diaktifkan kembali');

    const deleteKeyRes = await httpReq(
      baseUrl,
      'DELETE',
      `/api/tickets/keys/${consumeOnlyId}`,
      adminBearer
    );
    assert(deleteKeyRes.status === 200, 'DELETE /api/tickets/keys/:id menghapus key permanen');

    const deletedUseRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': consumeOnlyToken },
      { ticketId: `TCK-DEL-${suffix}`, ticketTitle: 'Deleted Key', items: [{ sku: `PC3M-${suffix}`, quantity: 1 }] }
    );
    assert(deletedUseRes.status === 401, 'API Key yang sudah dihapus ditolak HTTP 401');

    // 6. POST /api/tickets/simulate
    console.log('\n[6] Simulator Server POST /api/tickets/simulate:');
    const simUnauth = await httpReq(baseUrl, 'POST', '/api/tickets/simulate', {}, {
      ticketId: `SIM-${suffix}`,
      ticketTitle: 'Unauth Sim',
      items: [{ sku: `PC3M-${suffix}`, quantity: 1 }],
    });
    assert(simUnauth.status === 401, 'POST /api/tickets/simulate tanpa sesi login ditolak HTTP 401');

    const simOk = await httpReq(baseUrl, 'POST', '/api/tickets/simulate', adminBearer, {
      ticketId: `SIM-OK-${suffix}`,
      ticketTitle: 'Simulasi UI Pemakaian Patchcord',
      systemName: 'Jira Service Management',
      technicianName: 'Teknisi Sim',
      items: [{ sku: `PC3M-${suffix}`, quantity: 2 }],
    });
    assert(
      simOk.status === 200 &&
        simOk.data?.source === 'SIMULATOR' &&
        simOk.data?.processedItems?.[0]?.remainingQty === 5,
      'POST /api/tickets/simulate memotong stok (7->5) lewat engine server resmi'
    );

    // 7. GET /api/tickets/logs (Persistent Log Activity & Filters)
    console.log('\n[7] Log Aktivitas Persisten GET /api/tickets/logs:');
    const logsAll = await httpReq(baseUrl, 'GET', `/api/tickets/logs?limit=100`, adminBearer);
    const logsSim = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/logs?source=SIMULATOR&search=${encodeURIComponent(`SIM-OK-${suffix}`)}`,
      adminBearer
    );
    const logsFailed = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/logs?source=WEBHOOK&status=failed`,
      adminBearer
    );
    const logsAdmin = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/logs?source=ADMIN_UI`,
      adminBearer
    );

    assert(
      logsAll.status === 200 && Number(logsAll.data?.total || 0) >= 8,
      'GET /api/tickets/logs menyimpan seluruh log webhook, simulator, key CRUD & auth gagal'
    );
    assert(
      logsSim.status === 200 &&
        logsSim.data?.logs?.length === 1 &&
        logsSim.data.logs[0].source === 'SIMULATOR' &&
        Boolean(logsSim.data.logs[0].activityId),
      'Filter source=SIMULATOR & search menemukan entri simulasi beserta activityId AKT-...'
    );
    assert(
      logsFailed.status === 200 &&
        logsFailed.data?.logs?.length >= 3 &&
        logsFailed.data.logs.every((l: any) => l.source === 'WEBHOOK' && l.httpStatus >= 400),
      'Filter source=WEBHOOK & status=failed hanya mengembalikan panggilan eksternal yang gagal'
    );
    assert(
      logsAdmin.status === 200 &&
        logsAdmin.data?.logs?.some((l: any) => l.eventType === 'API_KEY_CREATED') &&
        logsAdmin.data?.logs?.some((l: any) => l.eventType === 'API_KEY_TOGGLED') &&
        logsAdmin.data?.logs?.some((l: any) => l.eventType === 'API_KEY_DELETED'),
      'Log ADMIN_UI mencatat siklus lengkap API_KEY_CREATED, API_KEY_TOGGLED, & API_KEY_DELETED'
    );

    console.log('\n================================================================');
    console.log(`  HASIL TEST v1.2.10: ${passed} LULUS, ${failed} GAGAL`);
    console.log('================================================================');
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
