/**
 * Test Suite: FieldOps IT v1.2.10 / v1.2.11 - External Ticket Integration API,
 * Idempotency, Strict SN Enforcement, Semantic Errors, Key CRUD & Persistent Logs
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
  console.log('  FIELDOPS IT v1.2.11 - TEST INTEGRASI TIKET, IDEMPOTENSI & SN');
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
    const devId = `usr-dev-v1211-${suffix}`;
    const devUsername = `dev_v1211_${suffix}`;
    await executeQuery(
      `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status)
       VALUES (?, ?, ?, ?, ?, 'IT Ops', '081234567890', ?, ?, 'ACTIVE')`,
      [devId, devUsername, `Dev1211_${suffix}`, `${devUsername}@test.local`, 'developer', hash, salt]
    );
    const devSess = await SessionService.createSession(
      {
        id: devId,
        username: devUsername,
        name: `Dev1211_${suffix}`,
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

    // 1. Seed catalog + stock (non-SN and physical SN)
    console.log('[1] Seed Katalog (Quantity & Physical Serial Number):');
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
    const snCode2 = `SNTCK${suffix}02`;
    await StockService.inputStokItemSingle({
      tipe_id: tipeSn.id,
      box_id: box.id,
      kode_id: snCode,
      user_id: devId,
    });
    await StockService.inputStokItemSingle({
      tipe_id: tipeSn.id,
      box_id: box.id,
      kode_id: snCode2,
      user_id: devId,
    });
    assert(true, `Seed produk & varian (${tipeBulk.prefix_id}, ${snCode}, ${snCode2}) berhasil`);

    // 2. API Key CRUD + Scope Validation + Strict SHA-256 Enforcement
    console.log('\n[2] Pembuatan API Key, Scope & Penolakan Plaintext Legacy:');
    const createFullKey = await httpReq(baseUrl, 'POST', '/api/tickets/keys', adminBearer, {
      name: `Jira Full ${suffix}`,
      systemName: 'Jira Service Management',
      allowedActions: ['tickets.consume', 'inventory.read'],
    });
    assert(
      createFullKey.status === 201 &&
        createFullKey.data?.ok === true &&
        typeof createFullKey.data?.apiKey === 'string' &&
        createFullKey.data.apiKey.startsWith('fops_'),
      'POST /api/tickets/keys menerbitkan API Key fops_... dengan ok: true'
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

    // Insert non-SHA256 plaintext token directly to verify strict hash-only lookup rejects it
    const legacyPlainToken = `legacy_plain_${suffix}`;
    await executeQuery(
      `INSERT INTO api_keys (id, name, api_key_hash, system_name, allowed_actions, is_active)
       VALUES (?, ?, ?, ?, ?, TRUE)`,
      [`key-plain-${suffix}`, 'Legacy Plaintext', legacyPlainToken, 'Legacy App', JSON.stringify(['inventory.read', 'tickets.consume'])]
    );
    const legacyPlainRes = await httpReq(baseUrl, 'GET', '/api/tickets/stock', {
      'X-API-Key': legacyPlainToken,
    });
    assert(
      legacyPlainRes.status === 401 &&
        legacyPlainRes.data?.ok === false &&
        legacyPlainRes.data?.code === 'INVALID_KEY',
      'Token plaintext non-SHA256 ditolak HTTP 401 INVALID_KEY (tanpa fallback plaintext)'
    );

    const listKeysRes = await httpReq(baseUrl, 'GET', '/api/tickets/keys', adminBearer);
    const listedFull = (listKeysRes.data?.keys || []).find((k: any) => k.id === fullKeyId);
    assert(
      listKeysRes.status === 200 &&
        listKeysRes.data?.ok === true &&
        Boolean(listedFull) &&
        listedFull.api_key_hash === undefined,
      'GET /api/tickets/keys menampilkan daftar key tanpa membocorkan api_key_hash'
    );

    // 3. GET /api/tickets/stock (Clean New Contract + tracking + search + limit)
    console.log('\n[3] Endpoint Eksternal GET /api/tickets/stock:');
    const stockUnauth = await httpReq(baseUrl, 'GET', '/api/tickets/stock');
    assert(
      stockUnauth.status === 401 && stockUnauth.data?.ok === false && stockUnauth.data?.code === 'INVALID_KEY',
      'GET /api/tickets/stock tanpa API Key ditolak HTTP 401 INVALID_KEY'
    );

    const stockForbidden = await httpReq(baseUrl, 'GET', '/api/tickets/stock', {
      'X-API-Key': consumeOnlyToken,
    });
    assert(
      stockForbidden.status === 403 && stockForbidden.data?.ok === false && stockForbidden.data?.code === 'FORBIDDEN',
      'GET /api/tickets/stock tanpa izin inventory.read ditolak HTTP 403 FORBIDDEN'
    );

    const stockBulkOk = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?sku=${encodeURIComponent(`PC3M-${suffix}`)}`,
      { 'X-API-Key': fullKeyToken }
    );
    const bulkItem = stockBulkOk.data?.items?.[0];
    assert(
      stockBulkOk.status === 200 &&
        stockBulkOk.data?.ok === true &&
        stockBulkOk.data.items.length === 1 &&
        bulkItem.available === 10 &&
        bulkItem.tracking === 'quantity' &&
        typeof bulkItem.name === 'string' &&
        typeof bulkItem.stockStatus === 'string' &&
        Array.isArray(bulkItem.boxes),
      'GET /api/tickets/stock?sku=... memakai kontrak baru (ok, available: 10, tracking: quantity, name, boxes)'
    );

    const stockSnSearch = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?search=${encodeURIComponent(`ONT ZTE ${suffix}`)}&limit=1&offset=0`,
      { 'X-API-Key': fullKeyToken }
    );
    assert(
      stockSnSearch.status === 200 &&
        stockSnSearch.data?.ok === true &&
        stockSnSearch.data.items?.length === 1 &&
        stockSnSearch.data.items[0].tracking === 'serial' &&
        stockSnSearch.data.items[0].available === 2,
      'GET /api/tickets/stock?search=...&limit=1 mengenali tracking: serial dengan available: 2'
    );

    // 4. POST /api/tickets/consume (Strict SN Enforcement, Atomicity, Semantic Errors)
    console.log('\n[4] POST /api/tickets/consume (Strict SN, Semantic Errors, Atomicity):');
    const missingSnForSerialRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullKeyToken },
      {
        ticketId: `TCK-NOSN-${suffix}`,
        ticketTitle: 'Minta varian serial tanpa SN fisik',
        items: [{ sku: `ONT-${suffix}`, quantity: 1 }],
      }
    );
    assert(
      missingSnForSerialRes.status === 400 &&
        missingSnForSerialRes.data?.ok === false &&
        missingSnForSerialRes.data?.code === 'SERIAL_REQUIRED' &&
        missingSnForSerialRes.data?.retryable === false,
      'Mengirim SKU varian bertipe serial tanpa SN fisik ditolak HTTP 400 SERIAL_REQUIRED'
    );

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
      badSnQtyRes.status === 400 &&
        badSnQtyRes.data?.ok === false &&
        badSnQtyRes.data?.code === 'SERIAL_QUANTITY_INVALID',
      'POST /api/tickets/consume menolak SN fisik dengan quantity != 1 (HTTP 400 SERIAL_QUANTITY_INVALID)'
    );

    const badQtyZeroRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullKeyToken },
      {
        ticketId: `TCK-ZERO-${suffix}`,
        ticketTitle: 'Qty Zero',
        items: [{ sku: `PC3M-${suffix}`, qty: 0 }],
      }
    );
    assert(
      badQtyZeroRes.status === 400 && badQtyZeroRes.data?.code === 'VALIDATION_ERROR',
      'Kuantitas 0 / non-positif ditolak HTTP 400 VALIDATION_ERROR'
    );

    const unknownSkuAtomicRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullKeyToken },
      {
        ticketId: `TCK-ATOM-${suffix}`,
        ticketTitle: 'Multi-item gagal sebagian',
        items: [
          { sku: `PC3M-${suffix}`, quantity: 2 },
          { sku: `TIDAK-ADA-${suffix}`, quantity: 1 },
        ],
      }
    );
    const bulkStockAfterFailedAtomic = await StockService.getStock(tipeBulk.id);
    assert(
      unknownSkuAtomicRes.status === 404 &&
        unknownSkuAtomicRes.data?.ok === false &&
        unknownSkuAtomicRes.data?.code === 'SKU_NOT_FOUND' &&
        bulkStockAfterFailedAtomic === 10,
      'Multi-item yang mengandung SKU tidak ditemukan ditolak HTTP 404 SKU_NOT_FOUND tanpa potongan parsial (tetap 10)'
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
        consumeOkRes.data?.ok === true &&
        consumeOkRes.data?.duplicate === false &&
        consumeOkRes.data.activityIds?.length >= 2 &&
        consumeOkRes.data.processedItems?.find((p: any) => p.sku === `PC3M-${suffix}`)?.remainingQty === 7 &&
        consumeOkRes.data.processedItems?.find((p: any) => p.sku === snCode)?.remainingQty === 1,
      'POST /api/tickets/consume memotong stok quantity (10->7) & SN fisik (2->1) dengan ok: true, duplicate: false'
    );

    const usedSnRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullKeyToken },
      {
        ticketId: `TCK-USEDSN-${suffix}`,
        ticketTitle: 'Pakai ulang SN keluar',
        items: [{ sku: snCode, quantity: 1 }],
      }
    );
    assert(
      usedSnRes.status === 409 && usedSnRes.data?.code === 'OUT_OF_STOCK',
      'SN fisik yang sudah berstatus keluar ditolak HTTP 409 OUT_OF_STOCK'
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
      insufficientRes.status === 409 &&
        insufficientRes.data?.ok === false &&
        insufficientRes.data?.code === 'OUT_OF_STOCK',
      'POST /api/tickets/consume menolak pemotongan melebihi sisa stok (HTTP 409 OUT_OF_STOCK)'
    );

    // 5. Idempotensi Sequential & Concurrent (ticketId Ganda)
    console.log('\n[5] Idempotensi Sekuensial & Konkuren (ticketId Ganda):');
    const dupSeqRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullKeyToken },
      {
        ticketId: `TCK-OK-${suffix}`,
        ticketTitle: 'Retry Duplikat Tiket',
        items: [{ sku: `PC3M-${suffix}`, quantity: 3 }],
      }
    );
    const stockAfterSeqDup = await StockService.getStock(tipeBulk.id);
    const logsForSeqTicket = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/logs?search=${encodeURIComponent(`TCK-OK-${suffix}`)}&eventType=CONSUME_SUCCESS`,
      adminBearer
    );
    assert(
      dupSeqRes.status === 200 &&
        dupSeqRes.data?.ok === true &&
        dupSeqRes.data?.duplicate === true &&
        JSON.stringify(dupSeqRes.data?.activityIds) === JSON.stringify(consumeOkRes.data?.activityIds) &&
        stockAfterSeqDup === 7 &&
        logsForSeqTicket.data?.logs?.length === 1,
      'Tiket duplikat sekuensial mengembalikan HTTP 200 duplicate: true tanpa potong stok ulang atau log CONSUME_SUCCESS ganda'
    );

    const raceTicketId = `TCK-RACE-${suffix}`;
    const [raceA, raceB] = await Promise.all([
      httpReq(
        baseUrl,
        'POST',
        '/api/tickets/consume',
        { 'X-API-Key': fullKeyToken },
        {
          ticketId: raceTicketId,
          ticketTitle: 'Concurrent Retry Test',
          items: [{ sku: `PC3M-${suffix}`, qty: 2 }],
        }
      ),
      httpReq(
        baseUrl,
        'POST',
        '/api/tickets/consume',
        { 'X-API-Key': fullKeyToken },
        {
          ticketId: raceTicketId,
          ticketTitle: 'Concurrent Retry Test',
          items: [{ sku: `PC3M-${suffix}`, qty: 2 }],
        }
      ),
    ]);
    const stockAfterRace = await StockService.getStock(tipeBulk.id);
    const raceDupFlags = [raceA.data?.duplicate, raceB.data?.duplicate].sort();
    const logsForRace = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/logs?search=${encodeURIComponent(raceTicketId)}&eventType=CONSUME_SUCCESS`,
      adminBearer
    );
    assert(
      raceA.status === 200 &&
        raceB.status === 200 &&
        raceDupFlags[0] === false &&
        raceDupFlags[1] === true &&
        stockAfterRace === 5 &&
        logsForRace.data?.logs?.length === 1,
      'Request paralel ticketId identik (Promise.all) memotong stok tepat 1x (7->5, mendukung alias qty)'
    );

    // 6. PATCH & DELETE /api/tickets/keys/:id
    console.log('\n[6] Toggle & Hapus API Key Persisten (PATCH & DELETE):');
    const toggleOff = await httpReq(
      baseUrl,
      'PATCH',
      `/api/tickets/keys/${fullKeyId}`,
      adminBearer,
      { isActive: false }
    );
    assert(
      toggleOff.status === 200 && toggleOff.data?.ok === true && toggleOff.data?.key?.is_active === false,
      'PATCH /api/tickets/keys/:id menonaktifkan API Key secara persisten'
    );

    const disabledUse = await httpReq(baseUrl, 'GET', '/api/tickets/stock', {
      'X-API-Key': fullKeyToken,
    });
    assert(
      disabledUse.status === 401 && disabledUse.data?.code === 'INVALID_KEY',
      'API Key yang dinonaktifkan ditolak HTTP 401 INVALID_KEY'
    );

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
    assert(deleteKeyRes.status === 200 && deleteKeyRes.data?.ok === true, 'DELETE /api/tickets/keys/:id menghapus key permanen');

    const deletedUseRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': consumeOnlyToken },
      { ticketId: `TCK-DEL-${suffix}`, ticketTitle: 'Deleted Key', items: [{ sku: `PC3M-${suffix}`, quantity: 1 }] }
    );
    assert(
      deletedUseRes.status === 401 && deletedUseRes.data?.code === 'INVALID_KEY',
      'API Key yang sudah dihapus ditolak HTTP 401 INVALID_KEY'
    );

    // 7. POST /api/tickets/simulate (termasuk SN fisik & idempotency simulator)
    console.log('\n[7] Simulator Server POST /api/tickets/simulate:');
    const simUnauth = await httpReq(baseUrl, 'POST', '/api/tickets/simulate', {}, {
      ticketId: `SIM-${suffix}`,
      ticketTitle: 'Unauth Sim',
      items: [{ sku: `PC3M-${suffix}`, quantity: 1 }],
    });
    assert(simUnauth.status === 401, 'POST /api/tickets/simulate tanpa sesi login ditolak HTTP 401');

    const simTicketId = `SIM-OK-${suffix}`;
    const simOk = await httpReq(baseUrl, 'POST', '/api/tickets/simulate', adminBearer, {
      ticketId: simTicketId,
      ticketTitle: 'Simulasi UI Pemakaian Patchcord & SN2',
      systemName: 'Jira Service Management',
      technicianName: 'Teknisi Sim',
      items: [
        { sku: `PC3M-${suffix}`, quantity: 2 },
        { sku: snCode2, quantity: 1 },
      ],
    });
    assert(
      simOk.status === 200 &&
        simOk.data?.ok === true &&
        simOk.data?.duplicate === false &&
        simOk.data?.source === 'SIMULATOR' &&
        simOk.data?.processedItems?.find((p: any) => p.sku === `PC3M-${suffix}`)?.remainingQty === 3 &&
        simOk.data?.processedItems?.find((p: any) => p.sku === snCode2)?.remainingQty === 0,
      'POST /api/tickets/simulate memotong stok (5->3 & SN2 1->0) lewat engine server resmi'
    );

    const simDup = await httpReq(baseUrl, 'POST', '/api/tickets/simulate', adminBearer, {
      ticketId: simTicketId,
      ticketTitle: 'Simulasi UI Duplikat',
      items: [{ sku: `PC3M-${suffix}`, quantity: 2 }],
    });
    assert(
      simDup.status === 200 &&
        simDup.data?.ok === true &&
        simDup.data?.duplicate === true &&
        (await StockService.getStock(tipeBulk.id)) === 3,
      'Simulator dengan ticketId yang sama mengembalikan HTTP 200 duplicate: true tanpa memotong stok lagi'
    );

    // 8. GET /api/tickets/logs (Persistent Log Activity & Filters)
    console.log('\n[8] Log Aktivitas Persisten GET /api/tickets/logs:');
    const logsAll = await httpReq(baseUrl, 'GET', `/api/tickets/logs?limit=100`, adminBearer);
    const logsSim = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/logs?source=SIMULATOR&search=${encodeURIComponent(simTicketId)}`,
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
      logsAll.status === 200 && logsAll.data?.ok === true && Number(logsAll.data?.total || 0) >= 10,
      'GET /api/tickets/logs menyimpan seluruh log webhook, simulator, key CRUD & auth gagal'
    );
    assert(
      logsSim.status === 200 &&
        logsSim.data?.logs?.length === 1 &&
        logsSim.data.logs[0].source === 'SIMULATOR' &&
        Boolean(logsSim.data.logs[0].activityId),
      'Filter source=SIMULATOR & search menemukan tepat 1 entri simulasi beserta activityId AKT-...'
    );
    assert(
      logsFailed.status === 200 &&
        logsFailed.data?.logs?.length >= 4 &&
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
    console.log(`  HASIL TEST v1.2.11: ${passed} LULUS, ${failed} GAGAL`);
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
