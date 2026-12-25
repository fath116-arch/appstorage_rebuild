/**
 * Test Suite: FieldOps IT v1.2.11 / v1.4.0 - Ticket Integration Enhancements (Produk-Only Model)
 */

import http from 'http';
import express from 'express';
import { initDatabase, executeQuery } from '../db/database';
import { AuthService } from '../services/authService';
import { SessionService } from '../services/sessionService';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';
import { authenticate } from '../middleware/authMiddleware';
import { attachRequestContext } from '../middleware/requestLogger';
import ticketRouter from '../routes/ticketIntegration';
import catalogRouter from '../routes/catalog';
import stockRouter from '../routes/stock';

async function httpReq(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: unknown
): Promise<{ status: number; headers: Headers; data: any }> {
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
  return { status: res.status, headers: res.headers, data };
}

async function runTests() {
  console.log('================================================================');
  console.log('  FIELDOPS IT - TEST PENINGKATAN INTEGRASI TIKET (v1.4.0)');
  console.log('================================================================\n');

  await initDatabase({ forceMemory: true });

  const app = express();
  app.use(attachRequestContext);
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
    const { hash, salt } = AuthService.hashPassword('Dev1211Pass!@#');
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
    const adminBearer = {
      Authorization: `Bearer ${devSess.accessToken}`,
      'X-Device-Id': devSess.deviceId
    };

    // 1. Seed 2 boxes, Non-SN bulk product, and Physical SN product
    console.log('[1] Seed Katalog & 2 Storage Box:');
    const cat = await CatalogService.createJenis(
      { nama: `EnhCat-${suffix}`, sumber_id_bawaan: 'tanpa_id' },
      devId
    );
    const prodBulk = await CatalogService.createProduk(
      {
        jenis_id: cat.id,
        nama: `CableOnt Bulk ${suffix}`,
        kategori: 'fast_moving',
        tipe_stok: 'pcs',
        sumber_id: 'tanpa_id',
        mode_stok: 'jumlah',
        prefix_id: `BLK-${suffix}`,
      },
      devId
    );
    const prodSn = await CatalogService.createProduk(
      {
        jenis_id: cat.id,
        nama: `CableOnt SN ${suffix}`,
        kategori: 'fast_moving',
        tipe_stok: 'unit',
        sumber_id: 'manual',
        mode_stok: 'per_id',
        prefix_id: `SNV-${suffix}`,
      },
      devId
    );
    const boxA = await StockService.createBox(`BX-A-${suffix}`, 'Box A', devId);
    const boxB = await StockService.createBox(`BX-B-${suffix}`, 'Box B', devId);

    await StockService.inputStokJumlah({ produk_id: prodBulk.id, box_id: boxA.id, jumlah: 8, user_id: devId });
    await StockService.inputStokJumlah({ produk_id: prodBulk.id, box_id: boxB.id, jumlah: 4, user_id: devId });

    const sn1 = `SN1-${suffix}`;
    const sn2 = `SN2-${suffix}`;
    const snRusak = `SNR-${suffix}`;
    await StockService.inputStokItemSingle({ produk_id: prodSn.id, box_id: boxA.id, kode_id: sn1, user_id: devId });
    await StockService.inputStokItemSingle({ produk_id: prodSn.id, box_id: boxB.id, kode_id: sn2, user_id: devId });
    await StockService.inputStokItemSingle({
      produk_id: prodSn.id,
      box_id: boxA.id,
      kode_id: snRusak,
      user_id: devId,
      kondisi: 'Rusak',
    });

    assert(true, `Seed 2 Box (${boxA.kode}, ${boxB.kode}), Bulk (8+4), & SN (${sn1}, ${sn2}, ${snRusak} Rusak) berhasil`);

    // 2. Create API Keys
    console.log('\n[2] API Key dengan Scope Lengkap, Expiry, & Rate Limit:');
    const createFull = await httpReq(baseUrl, 'POST', '/api/tickets/keys', adminBearer, {
      name: `FullKey-${suffix}`,
      systemName: 'Jira Production',
      allowedActions: ['tickets.consume', 'tickets.refund', 'inventory.read'],
      rateLimitPerMin: 200,
    });
    assert(
      createFull.status === 201 &&
        createFull.data?.rateLimitPerMin === 200 &&
        createFull.data?.allowedActions?.includes('tickets.refund'),
      'POST /api/tickets/keys menyimpan izin tickets.refund & rateLimitPerMin=200'
    );
    const fullToken = createFull.data.apiKey as string;

    const createNoRefund = await httpReq(baseUrl, 'POST', '/api/tickets/keys', adminBearer, {
      name: `NoRefund-${suffix}`,
      systemName: 'Zendesk Narrow',
      allowedActions: ['tickets.consume', 'inventory.read'],
      rateLimitPerMin: 100,
    });
    assert(createNoRefund.status === 201, 'API Key tanpa scope tickets.refund berhasil dibuat');
    const noRefundToken = createNoRefund.data.apiKey as string;
    const listedKeys = await httpReq(baseUrl, 'GET', '/api/tickets/keys', adminBearer);
    const logsAfterListingKeys = await httpReq(baseUrl, 'GET', '/api/tickets/logs?limit=1000', adminBearer);
    const listingLogs = Array.isArray(logsAfterListingKeys.data?.logs)
      ? logsAfterListingKeys.data.logs as Array<Record<string, unknown>>
      : [];
    assert(
      listedKeys.status === 200 &&
        !listingLogs.some(log => log.method === 'GET' && log.path === '/api/tickets/keys'),
      'GET /api/tickets/keys dari menu internal tidak ditambahkan ke log API'
    );

    // 3. GET /api/tickets/stock?includeSn=true & limit=1000
    console.log('\n[3] GET /api/tickets/stock (?includeSn=true & limit up to 1000):');
    const stockDefault = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?sku=${encodeURIComponent(`SNV-${suffix}`)}&limit=1000`,
      { 'X-API-Key': fullToken }
    );
    assert(
      stockDefault.status === 200 &&
        stockDefault.data?.limit === 1000 &&
        stockDefault.data?.includeSn === false &&
        stockDefault.data?.items?.[0]?.availableSerialNumbers === undefined,
      'GET /api/tickets/stock default (tanpa includeSn) menyembunyikan daftar SN & mendukung limit=1000'
    );

    const stockWithSn = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?sku=${encodeURIComponent(`SNV-${suffix}`)}&includeSn=true&snLimit=10`,
      { 'X-API-Key': fullToken }
    );
    const snList = stockWithSn.data?.items?.[0]?.availableSerialNumbers || [];
    assert(
      stockWithSn.status === 200 &&
        stockWithSn.data?.ok === true &&
        stockWithSn.data?.includeSn === true &&
        stockWithSn.data?.items?.[0]?.availableSerialNumbersTotal === 2 &&
        snList.some((s: any) => s.kodeId === sn1 && s.boxKode === boxA.kode) &&
        snList.some((s: any) => s.kodeId === sn2 && s.boxKode === boxB.kode) &&
        !snList.some((s: any) => s.kodeId === snRusak),
      'GET /api/tickets/stock?includeSn=true mengekspos SN aktif + boxKode dan menyaring item Rusak'
    );

    // 3b. Multi-token Modem/ZTE search regression test
    const modemCat = await CatalogService.createJenis(
      { nama: `Modem-${suffix}`, sumber_id_bawaan: 'manual' },
      devId
    );
    const modemProd = await CatalogService.createProduk(
      {
        jenis_id: modemCat.id,
        nama: `Modem GPON ZTE F670L ${suffix}`,
        kategori: 'fast_moving',
        tipe_stok: 'unit',
        sumber_id: 'manual',
        mode_stok: 'per_id',
        prefix_id: `MDM-ZTE-${suffix}`,
      },
      devId
    );
    const modemSn = `ZTEGD${suffix}99`;
    await StockService.inputStokItemSingle({
      produk_id: modemProd.id,
      box_id: boxA.id,
      kode_id: modemSn,
      user_id: devId,
    });
    const modemSlashSearch = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?search=${encodeURIComponent('modem/zte')}`,
      { 'X-API-Key': fullToken }
    );
    const modemSnSearch = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?q=${encodeURIComponent(modemSn)}`,
      { 'X-API-Key': fullToken }
    );
    assert(
      modemSlashSearch.status === 200 &&
        modemSlashSearch.data?.ok === true &&
        (modemSlashSearch.data?.items || []).some((it: any) => it.sku === `MDM-ZTE-${suffix}` && it.tracking === 'serial' && it.available === 1) &&
        (modemSnSearch.data?.items || []).some((it: any) => it.sku === `MDM-ZTE-${suffix}`),
      'Pencarian ?search=modem/zte dan ?q=<SN> menemukan produk Modem ZTE beserta tracking: serial'
    );

    // 4. Consume with boxKode & Idempotency Replay
    console.log('\n[4] POST /api/tickets/consume dengan boxKode & Idempotent Retry:');
    const wrongBoxRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullToken },
      {
        ticketId: `TCK-WRONGBOX-${suffix}`,
        ticketTitle: 'Salah Box',
        items: [{ sku: sn1, quantity: 1, boxKode: boxB.kode }],
      }
    );
    assert(
      wrongBoxRes.status === 409 && wrongBoxRes.data?.code === 'OUT_OF_STOCK',
      'POST /api/tickets/consume menolak jika SN berada di box lain (HTTP 409 OUT_OF_STOCK)'
    );

    const lowBoxRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullToken },
      {
        ticketId: `TCK-LOWBOX-${suffix}`,
        ticketTitle: 'Stok Box B Kurang',
        items: [{ sku: `BLK-${suffix}`, quantity: 5, boxKode: boxB.kode }],
      }
    );
    assert(
      lowBoxRes.status === 409 && lowBoxRes.data?.code === 'OUT_OF_STOCK',
      'POST /api/tickets/consume menolak jika stok di boxKode tujuan tidak mencukupi (4 < 5, HTTP 409 OUT_OF_STOCK)'
    );

    const ticketIdConsume = `TCK-IDEM-${suffix}`;
    const consumeBoxRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      {
        'X-API-Key': fullToken,
        Cookie: `fieldops_access=${devSess.accessToken}`,
        'X-Device-Id': devSess.deviceId
      },
      {
        ticketId: ticketIdConsume,
        ticketTitle: 'Pakai Kabel dari Box B & SN1 dari Box A',
        technicianName: 'Teknisi Box',
        items: [
          { sku: `BLK-${suffix}`, quantity: 3, boxKode: boxB.kode },
          { sku: sn1, quantity: 1, boxKode: boxA.kode },
        ],
      }
    );
    assert(
      consumeBoxRes.status === 200 &&
        consumeBoxRes.data?.ok === true &&
        consumeBoxRes.data?.duplicate === false &&
        consumeBoxRes.data?.processedItems?.find((p: any) => p.sku === `BLK-${suffix}`)?.boxKode === boxB.kode &&
        consumeBoxRes.data?.processedItems?.find((p: any) => p.sku === `BLK-${suffix}`)?.remainingQty === 9,
      'POST /api/tickets/consume memotong tepat dari Box B (total bulk 12->9) & SN1 di Box A'
    );
    const consumeLogsResponse = await httpReq(baseUrl, 'GET', '/api/tickets/logs?limit=1000', adminBearer);
    const consumeLogs = Array.isArray(consumeLogsResponse.data?.logs)
      ? consumeLogsResponse.data.logs as Array<Record<string, unknown>>
      : [];
    const consumeIntegrationLog = consumeLogs.find(
      log => log.ticketId === ticketIdConsume && log.eventType === 'CONSUME_SUCCESS'
    );
    assert(
      consumeIntegrationLog?.apiKeyName === `FullKey-${suffix}` &&
        consumeIntegrationLog.actorName === `FullKey-${suffix}`,
      'Log konsumsi mencatat nama API Key/aplikasi sebagai aktor, bukan akun pembuat key'
    );

    const checkBoxBStock = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?sku=${encodeURIComponent(`BLK-${suffix}`)}`,
      { 'X-API-Key': fullToken }
    );
    const boxBSebaran = checkBoxBStock.data?.items?.[0]?.boxes?.find((b: any) => b.boxKode === boxB.kode);
    assert(boxBSebaran?.available === 1, 'Sisa stok di Box B tepat 1 pcs (Box A tetap 8 pcs)');

    const replayConsumeRes = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/consume',
      { 'X-API-Key': fullToken },
      {
        ticketId: ticketIdConsume,
        ticketTitle: 'Pakai Kabel dari Box B & SN1 dari Box A',
        items: [
          { sku: `BLK-${suffix}`, quantity: 3, boxKode: boxB.kode },
          { sku: sn1, quantity: 1, boxKode: boxA.kode },
        ],
      }
    );
    assert(
      replayConsumeRes.status === 200 &&
        replayConsumeRes.data?.ok === true &&
        replayConsumeRes.data?.duplicate === true &&
        replayConsumeRes.data?.processedItems?.find((p: any) => p.sku === `BLK-${suffix}`)?.remainingQty === 9,
      'Retry POST /api/tickets/consume dengan ticketId sama mengembalikan duplicate: true tanpa memotong stok ulang'
    );

    const checkStockAfterReplay = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?sku=${encodeURIComponent(`BLK-${suffix}`)}`,
      { 'X-API-Key': fullToken }
    );
    assert(
      checkStockAfterReplay.data?.items?.[0]?.available === 9,
      'Stok tetap 9 pcs setelah idempotent replay'
    );

    // 5. POST /api/tickets/refund & /simulate-refund
    console.log('\n[5] Endpoint Pengembalian Stok POST /api/tickets/refund & /simulate-refund:');
    const refundForbidden = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/refund',
      { 'X-API-Key': noRefundToken },
      {
        ticketId: ticketIdConsume,
        reason: 'Batal',
        items: [{ sku: `BLK-${suffix}`, quantity: 2, boxKode: boxB.kode }],
      }
    );
    assert(refundForbidden.status === 403, 'POST /api/tickets/refund tanpa izin tickets.refund ditolak HTTP 403');

    const refundOk = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/refund',
      { 'X-API-Key': fullToken },
      {
        ticketId: ticketIdConsume,
        reason: 'Pelanggan reschedule pemasangan',
        technicianName: 'Teknisi Box',
        items: [
          { sku: `BLK-${suffix}`, quantity: 2, boxKode: boxB.kode, condition: 'Baik' },
          { sku: sn1, quantity: 1, boxKode: boxB.kode, condition: 'Baru' },
        ],
      }
    );
    assert(
      refundOk.status === 200 &&
        refundOk.data?.ok === true &&
        refundOk.data?.duplicate === false &&
        refundOk.data?.refundedItems?.find((r: any) => r.sku === `BLK-${suffix}`)?.remainingQty === 11 &&
        refundOk.data?.refundedItems?.find((r: any) => r.sku === sn1)?.boxKode === boxB.kode &&
        refundOk.data?.refundedItems?.find((r: any) => r.sku === sn1)?.condition === 'Baru',
      'POST /api/tickets/refund mengembalikan stok bulk (9->11) & SN1 menjadi aktif di Box B dengan kondisi Baru'
    );

    const replayRefund = await httpReq(
      baseUrl,
      'POST',
      '/api/tickets/refund',
      { 'X-API-Key': fullToken },
      {
        ticketId: ticketIdConsume,
        reason: 'Pelanggan reschedule pemasangan',
        items: [
          { sku: `BLK-${suffix}`, quantity: 2, boxKode: boxB.kode, condition: 'Baik' },
        ],
      }
    );
    assert(
      replayRefund.status === 200 &&
        replayRefund.data?.ok === true &&
        replayRefund.data?.duplicate === true,
      'Retry POST /api/tickets/refund mengembalikan duplicate: true tanpa duplikasi stok'
    );

    const simRefundUnauth = await httpReq(baseUrl, 'POST', '/api/tickets/simulate-refund', {}, {
      ticketId: `SIM-REF-${suffix}`,
      items: [{ sku: `BLK-${suffix}`, quantity: 1 }],
    });
    assert(simRefundUnauth.status === 401, 'POST /api/tickets/simulate-refund tanpa sesi login ditolak HTTP 401');

    const simRefundAuth = await httpReq(baseUrl, 'POST', '/api/tickets/simulate-refund', adminBearer, {
      ticketId: `SIM-REF-${suffix}`,
      reason: 'Uji Simulator Refund',
      items: [{ sku: `BLK-${suffix}`, quantity: 1, boxKode: boxA.kode, condition: 'Baik' }],
    });
    assert(
      simRefundAuth.status === 200 &&
        simRefundAuth.data?.source === 'SIMULATOR' &&
        simRefundAuth.data?.refundedItems?.[0]?.remainingQty === 12,
      'POST /api/tickets/simulate-refund mengembalikan stok (11->12) lewat engine server'
    );

    // 6. API Key Expiration & PATCH Update
    console.log('\n[6] Masa Berlaku API Key (expiresAt) & Pembaruan PATCH:');
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const expiredKeyRes = await httpReq(baseUrl, 'POST', '/api/tickets/keys', adminBearer, {
      name: `ExpiredKey-${suffix}`,
      systemName: 'Old System',
      allowedActions: ['inventory.read'],
      expiresAt: pastIso,
      rateLimitPerMin: 30,
    });
    assert(expiredKeyRes.status === 201, 'API Key dengan expiresAt lampau berhasil dibuat untuk uji');
    const expToken = expiredKeyRes.data.apiKey as string;
    const expKeyId = expiredKeyRes.data.keyId as string;

    const expReject = await httpReq(baseUrl, 'GET', '/api/tickets/stock', { 'X-API-Key': expToken });
    assert(expReject.status === 401, 'API Key kedaluwarsa ditolak HTTP 401');

    const futureIso = new Date(Date.now() + 86_400_000).toISOString();
    const patchExp = await httpReq(
      baseUrl,
      'PATCH',
      `/api/tickets/keys/${expKeyId}`,
      adminBearer,
      { expiresAt: futureIso, rateLimitPerMin: 2 }
    );
    assert(
      patchExp.status === 200 && patchExp.data?.key?.rate_limit_per_min === 2,
      'PATCH /api/tickets/keys/:id memperbarui expiresAt & rateLimitPerMin=2'
    );

    // 7. Per-Key Rate Limiting (HTTP 429) & Audit Log Retention
    console.log('\n[7] Per-Key Rate Limit (HTTP 429) & Verifikasi Audit Log:');
    const rl1 = await httpReq(baseUrl, 'GET', '/api/tickets/stock?limit=5', { 'X-API-Key': expToken });
    const rl2 = await httpReq(baseUrl, 'GET', '/api/tickets/stock?limit=5', { 'X-API-Key': expToken });
    const rl3 = await httpReq(baseUrl, 'GET', '/api/tickets/stock?limit=5', { 'X-API-Key': expToken });
    assert(
      rl1.status === 200 &&
        rl2.status === 200 &&
        rl3.status === 429 &&
        Boolean(rl3.headers.get('retry-after')) &&
        rl3.headers.get('x-ratelimit-limit') === '2' &&
        rl3.headers.get('x-ratelimit-remaining') === '0',
      'Permintaan ke-3 dalam 60 detik pada key rateLimitPerMin=2 ditolak HTTP 429 + header Retry-After & X-RateLimit-*'
    );

    const logsRes = await httpReq(baseUrl, 'GET', '/api/tickets/logs?limit=1000', adminBearer);
    const logs = logsRes.data?.logs || [];
    assert(
      logsRes.status === 200 &&
        logs.some((l: any) => l.eventType === 'CONSUME_IDEMPOTENT') &&
        logs.some((l: any) => l.eventType === 'REFUND_SUCCESS') &&
        logs.some((l: any) => l.eventType === 'REFUND_IDEMPOTENT') &&
        logs.some((l: any) => l.eventType === 'API_KEY_UPDATED') &&
        logs.some((l: any) => l.eventType === 'RATE_LIMITED' && l.httpStatus === 429),
      'GET /api/tickets/logs (limit=1000) merekam CONSUME_IDEMPOTENT, REFUND_SUCCESS, REFUND_IDEMPOTENT, API_KEY_UPDATED, & RATE_LIMITED'
    );

    console.log('\n================================================================');
    console.log(`  HASIL TEST v1.2.11/v1.4.0: ${passed} LULUS, ${failed} GAGAL`);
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
