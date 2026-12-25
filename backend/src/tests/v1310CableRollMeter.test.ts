/**
 * Test Suite: FieldOps IT v1.4.0 - Cable Roll & Meter (Produk-Only Model)
 * Covers all 13 scenarios directly on Produk (mode_stok = 'roll_meter'):
 *  1. Deduct 80m from intact 1000m roll -> 920m TERBUKA
 *  2. Deduct 80m across 50m open roll + 1000m intact roll -> open 0 HABIS, intact 970m TERBUKA, 2 usage entries
 *  3. Priority ordering: smallest open roll remaining deducted first, then intact FIFO (dibuat_pada ASC)
 *  4. Insufficient stock: transaction stays AKTIF, stok_minus = true, exact deficit_meters, WA alert + 15-min cooldown + Dashboard deficit alert & resolve
 *  5. revertCableUsage: restores meters to origin rolls (HABIS -> TERBUKA -> UTUH), marks tx_status = 'DIBATALKAN' without deleting rows, does not restore deficit
 *  6. Idempotency & upsert on POST /api/integrasi/ticket/pemakaian-kabel + DELETE cancellation + /api/tickets/consume & /api/tickets/refund for roll_meter
 *  7. Concurrent consumes (Promise.all) on same produk never produce negative length_remaining
 *  8. Random ops invariant: total_meter === SUM(length_remaining) over UTUH + TERBUKA rolls
 *  9. RBAC & 2+ simultaneous roll adjustments: technician 403 on adjust, invalid API key 401, nonexistent user 400, batch adjustment of 2+ rolls with Tier-2 'approve'
 * 10. Changing roll_length_default only affects newly added rolls, never mutates existing rolls
 * 11. Decimal precision (0.5m & 85.5m integer-cm math) & removed /api/catalog/cable/migrate returns 404
 * 12. Roll-as-Main-Stock (UTUH + TERBUKA), Box exclusion of HABIS, WA Threshold in Rolls, and Technician Bag in Meters
 * 13. Cable Roll IN/OUT Feed Normalization, Historical Fallback, Whole-Roll UTUH Issue API, TERBUKA Rejection & Weekly Report
 */

import http from 'http';
import express from 'express';
import { initDatabase, executeQuery } from '../db/database';
import { AuthService } from '../services/authService';
import { SessionService } from '../services/sessionService';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';
import { CableStockService, toCm } from '../services/cableStockService';
import { BagService } from '../services/bagService';
import { recordIntegrationLog } from '../services/integrationLogService';
import { WhatsappAlertService } from '../services/whatsappAlertService';
import { ActivityLogService } from '../services/activityLogService';
import type { WhatsAppProvider } from '../integrations/whatsapp/provider';
import { authenticate } from '../middleware/authMiddleware';
import authRouter from '../routes/auth';
import catalogRouter from '../routes/catalog';
import stockRouter from '../routes/stock';
import ticketRouter from '../routes/ticketIntegration';
import cableTicketRouter from '../routes/cableTicketIntegration';
import reportsRouter from '../routes/reports';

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
  console.log('  FIELDOPS IT v1.4.0 - TEST SISTEM STOK KABEL ROLL & METER');
  console.log('================================================================\n');

  await initDatabase({ forceMemory: true });

  const app = express();
  app.use(express.json());
  app.use(authenticate);
  app.use('/api/auth', authRouter);
  app.use('/api/catalog', catalogRouter);
  app.use('/api/stock', stockRouter);
  app.use('/api/tickets', ticketRouter);
  app.use('/api/integrasi/ticket', cableTicketRouter);
  app.use('/api/reports', reportsRouter);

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
    const { hash, salt } = AuthService.hashPassword('Cable1310Pass!@#');
    const devId = `usr-dev-cbl-${suffix}`;
    const adminId = `usr-adm-cbl-${suffix}`;
    const techId = `usr-tech-cbl-${suffix}`;

    const seedUsers = [
      { id: devId, username: `dev_cbl_${suffix}`, name: `Dev Cable ${suffix}`, role: 'developer' },
      { id: adminId, username: `adm_cbl_${suffix}`, name: `Admin Cable ${suffix}`, role: 'admin' },
      { id: techId, username: `tech_cbl_${suffix}`, name: `Teknisi Cable ${suffix}`, role: 'technician' },
    ];

    for (const u of seedUsers) {
      await executeQuery(
        `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status)
         VALUES (?, ?, ?, ?, ?, 'IT Ops', '081200001111', ?, ?, 'ACTIVE')`,
        [u.id, u.username, u.name, `${u.username}@test.local`, u.role, hash, salt]
      );
    }

    const makeAuthHeader = async (u: typeof seedUsers[number]) => {
      const sess = await SessionService.createSession(
        {
          id: u.id,
          username: u.username,
          name: u.name,
          email: `${u.username}@test.local`,
          role: u.role as any,
          department: 'IT Ops',
          phone: '',
          status: 'ACTIVE',
        },
        '127.0.0.1',
        'test-agent'
      );
      return {
        Authorization: `Bearer ${sess.accessToken}`,
        'X-Device-Id': sess.deviceId,
        Cookie: `fieldops_access=${sess.accessToken}`
      };
    };

    const devBearer = await makeAuthHeader(seedUsers[0]);
    const adminBearer = await makeAuthHeader(seedUsers[1]);
    const techBearer = await makeAuthHeader(seedUsers[2]);

    // Seed Catalog + Box + API Key
    const cat = await CatalogService.createJenis(
      { nama: `Kabel FO-${suffix}`, sumber_id_bawaan: 'tanpa_id' },
      devId
    );
    const box = await StockService.createBox(`BX-CBL-${suffix}`, 'Gudang Kabel', devId);

    const createKeyRes = await httpReq(baseUrl, 'POST', '/api/tickets/keys', devBearer, {
      name: `CableTicketKey-${suffix}`,
      systemName: 'Ticketing Fiber Web',
      allowedActions: ['tickets.consume', 'tickets.refund', 'inventory.read'],
      rateLimitPerMin: 500,
    });
    const apiKey = String(createKeyRes.data?.apiKey || '');
    const apiHeaders = {
      'X-API-Key': apiKey,
      'X-Device-Id': devBearer['X-Device-Id'],
      Cookie: devBearer.Cookie
    };
    assert(createKeyRes.status === 201 && apiKey.startsWith('fops_'), 'API Key integrasi dibuat oleh Developer');

    // Helper create cable product directly (v1.4.0 Produk-Only)
    const createCableProduk = async (label: string, defaultLen: number, prefix: string) => {
      return await CatalogService.createProduk(
        {
          jenis_id: cat.id,
          nama: `Dropcore ${label}-${suffix}`,
          kategori: 'fast_moving',
          kategori_barang: 'Barang Habis Pakai',
          tipe_stok: 'roll',
          sumber_id: 'otomatis',
          mode_stok: 'roll_meter',
          prefix_id: prefix,
          roll_length_default: defaultLen,
        },
        devId
      );
    };

    // Helper confirm token (Tier 2 'approve')
    const getApproveToken = async (bearer: Record<string, string>, actionType: string, targetId: string) => {
      const tokRes = await httpReq(baseUrl, 'POST', '/api/auth/confirm-token', bearer, {
        actionType,
        targetId,
        objectNameTyped: 'approve',
      });
      return String(tokRes.data?.token || '');
    };

    // =========================================================================
    // SCENARIO 1: Deduct 80m from intact 1000m roll -> 920m TERBUKA
    // =========================================================================
    console.log('\n[1] Potong 80m dari 1 roll utuh 1000m -> 920m TERBUKA:');
    const p1 = await createCableProduk('1Core', 1000, `C1-${suffix}`);
    await CableStockService.addCableRolls({
      produkId: p1.id,
      boxId: box.id,
      rollCount: 1,
      rollLength: 1000,
      kodeIds: [`R1-${suffix}-001`],
      userId: adminId,
      actorName: 'Admin',
    });
    const c1 = await CableStockService.consumeCable({
      produkId: p1.id,
      meters: 80,
      userId: adminId,
      actorName: 'Admin',
      source: 'MANUAL',
      skipWaAlert: true,
    });
    const s1 = await CableStockService.getCableSummaryByProduk(p1.id);
    assert(
      c1.meters_deducted === 80 &&
        c1.stok_minus === false &&
        s1.total_meter === 920 &&
        s1.roll_utuh === 0 &&
        s1.roll_terbuka === 1 &&
        s1.open_rolls[0].length_remaining === 920,
      '80m terpotong dari 1000m roll -> sisa 920m berstatus TERBUKA'
    );

    // =========================================================================
    // SCENARIO 2: 50m open roll + 1000m intact roll, deduct 80m -> 0 HABIS & 970m TERBUKA, 2 rows
    // =========================================================================
    console.log('\n[2] Potong 80m saat ada roll terbuka 50m + roll utuh 1000m -> HABIS + 970m (2 entries):');
    const p2 = await createCableProduk('2Core', 1000, `C2-${suffix}`);
    await CableStockService.addCableRolls({
      produkId: p2.id,
      boxId: box.id,
      rollCount: 2,
      rollLength: 1000,
      kodeIds: [`R2-${suffix}-A`, `R2-${suffix}-B`],
      userId: adminId,
      actorName: 'Admin',
    });
    await CableStockService.consumeCable({
      produkId: p2.id,
      meters: 950,
      userId: adminId,
      skipWaAlert: true,
    });
    const c2 = await CableStockService.consumeCable({
      produkId: p2.id,
      meters: 80,
      userId: adminId,
      skipWaAlert: true,
    });
    const entries2 = await executeQuery<any>(
      'SELECT * FROM cable_usage_entries WHERE transaction_id = ?',
      [c2.transaction_id]
    );
    const s2 = await CableStockService.getCableSummaryByProduk(p2.id);
    assert(
      c2.deductions.length === 2 &&
        entries2.length === 2 &&
        s2.roll_habis === 1 &&
        s2.roll_terbuka === 1 &&
        s2.roll_utuh === 0 &&
        s2.total_meter === 970 &&
        s2.open_rolls[0].length_remaining === 970,
      `Roll terbuka 50m HABIS & roll utuh menjadi 970m TERBUKA (2 baris cable_usage_entries)`
    );

    // =========================================================================
    // SCENARIO 3: Priority ordering — smallest open roll remaining first, then intact FIFO
    // =========================================================================
    console.log('\n[3] Prioritas: roll terbuka sisa terkecil dulu, lalu roll utuh FIFO (dibuat_pada ASC):');
    const p3 = await createCableProduk('4Core', 1000, `C4-${suffix}`);
    const add3 = await CableStockService.addCableRolls({
      produkId: p3.id,
      boxId: box.id,
      rollCount: 4,
      rollLength: 1000,
      kodeIds: [`R3-INTACT1-${suffix}`, `R3-OPEN-BIG-${suffix}`, `R3-OPEN-SMALL-${suffix}`, `R3-INTACT2-${suffix}`],
      userId: adminId,
      skipWaAlert: true,
    } as any);
    await CableStockService.adjustMultipleRolls({
      adjustments: [
        { itemId: add3.rolls[1].id, newRemaining: 200 },
        { itemId: add3.rolls[2].id, newRemaining: 40 },
      ],
      reason: 'Seed test prioritas FIFO roll',
      userId: adminId,
      actorName: 'Admin',
      actorRole: 'admin',
    });
    await executeQuery('UPDATE item SET dibuat_pada = ? WHERE id = ?', ['2026-01-01 00:00:00', add3.rolls[0].id]);
    await executeQuery('UPDATE item SET dibuat_pada = ? WHERE id = ?', ['2026-01-05 00:00:00', add3.rolls[3].id]);

    const c3 = await CableStockService.consumeCable({
      produkId: p3.id,
      meters: 300,
      userId: adminId,
      skipWaAlert: true,
    });
    assert(
      c3.deductions.length === 3 &&
        c3.deductions[0].kode_id === `R3-OPEN-SMALL-${suffix}` &&
        c3.deductions[0].meters === 40 &&
        c3.deductions[1].kode_id === `R3-OPEN-BIG-${suffix}` &&
        c3.deductions[1].meters === 200 &&
        c3.deductions[2].kode_id === `R3-INTACT1-${suffix}` &&
        c3.deductions[2].meters === 60,
      'Urutan potong FIFO tepat: 40m terbuka terkecil -> 200m terbuka besar -> 60m utuh terlama'
    );

    // =========================================================================
    // SCENARIO 4: Insufficient stock -> AKTIF + stok_minus=true + deficit_meters + WA alert + cooldown + resolve
    // =========================================================================
    console.log('\n[4] Stok kurang (defisit): transaksi AKTIF, stok_minus, WA detail roll + cooldown, & Dashboard resolve:');
    const p4 = await createCableProduk('6Core', 100, `C6-${suffix}`);
    await CableStockService.addCableRolls({
      produkId: p4.id,
      boxId: box.id,
      rollCount: 2,
      rollLength: 100,
      kodeIds: [`R4-${suffix}-1`, `R4-${suffix}-2`],
      userId: adminId,
    });
    await CableStockService.consumeCable({
      produkId: p4.id,
      meters: 40,
      userId: adminId,
      skipWaAlert: true,
    });

    await WhatsappAlertService.updateConfig(
      {
        isEnabled: true,
        cooldownMinutes: 15,
        alertOnOutOfStock: true,
        alertOnLowStock: true,
        alertOnEarlyWarning: true,
        globalLowStockThreshold: 120,
        globalEarlyWarningThreshold: 200,
        recipientSlots: [
          { slot: 1, label: 'NOC Cable', number: '081234567899', enabled: true },
          { slot: 2, label: '', number: '', enabled: false },
          { slot: 3, label: '', number: '', enabled: false },
          { slot: 4, label: '', number: '', enabled: false },
        ],
      },
      { id: adminId, name: 'Admin' }
    );
    await WhatsappAlertService.setThreshold(
      {
        level: 'produk',
        targetId: p4.id,
        lowStockThreshold: 120,
        earlyWarningThreshold: 200,
      },
      { id: adminId, name: 'Admin' }
    );
    await executeQuery('UPDATE wa_config SET last_sent_at = NULL WHERE id = "main"').catch(() => {});

    const capturedWaMessages: Array<{ target: string; message: string }> = [];
    const mockProvider: WhatsAppProvider = {
      async sendMessage(target: string, message: string) {
        capturedWaMessages.push({ target, message });
        return { success: true, details: 'Mock sent OK' };
      },
    };

    const c4 = await CableStockService.consumeCable({
      produkId: p4.id,
      meters: 200,
      userId: adminId,
      source: 'MANUAL',
      skipWaAlert: true,
    });
    const waFirst = await WhatsappAlertService.evaluateAndNotifyCable(p4.id, {
      stokMinus: c4.stok_minus,
      deficitMeters: c4.deficit_meters,
      triggerSource: 'Test Defisit Kabel',
      customProvider: mockProvider,
    });
    const waSecondWithinCooldown = await WhatsappAlertService.evaluateAndNotifyCable(p4.id, {
      stokMinus: c4.stok_minus,
      deficitMeters: c4.deficit_meters,
      triggerSource: 'Test Defisit Ulang',
      customProvider: mockProvider,
    });

    const alertsRes = await httpReq(baseUrl, 'GET', `/api/stock/cable/alerts/deficit?produk_id=${p4.id}`, adminBearer);
    const resolveRes = await httpReq(
      baseUrl,
      'POST',
      `/api/stock/cable/alerts/deficit/${encodeURIComponent(c4.transaction_id)}/resolve`,
      adminBearer
    );
    const alertsAfterResolve = await httpReq(
      baseUrl,
      'GET',
      `/api/stock/cable/alerts/deficit?produk_id=${p4.id}`,
      adminBearer
    );

    assert(
      c4.stok_minus === true &&
        c4.deficit_meters === 40 &&
        c4.meters_deducted === 160 &&
        waFirst.sent === true &&
        capturedWaMessages.length === 1 &&
        capturedWaMessages[0].message.includes('Roll utuh:') &&
        capturedWaMessages[0].message.includes('Roll terbuka') &&
        capturedWaMessages[0].message.includes('Total kabel tersisa:') &&
        waSecondWithinCooldown.sent === false &&
        waSecondWithinCooldown.inCooldown === true &&
        alertsRes.data?.alerts?.some((a: any) => a.id === c4.transaction_id) &&
        resolveRes.status === 200 &&
        !alertsAfterResolve.data?.alerts?.some((a: any) => a.id === c4.transaction_id),
      'Defisit tercatat aktif (40m), WA memuat roll utuh/terbuka/total meter & hormati cooldown 15m, Dashboard alert & resolve sukses'
    );

    // =========================================================================
    // SCENARIO 5: revertCableUsage restores origin rolls (HABIS -> TERBUKA -> UTUH), preserves ledger row
    // =========================================================================
    console.log('\n[5] revertCableUsage pulihkan roll asal (HABIS -> TERBUKA -> UTUH) & jaga baris transaksi DIBATALKAN:');
    const p5 = await createCableProduk('8Core', 100, `C8-${suffix}`);
    await CableStockService.addCableRolls({
      produkId: p5.id,
      boxId: box.id,
      rollCount: 2,
      rollLength: 100,
      kodeIds: [`R5-${suffix}-1`, `R5-${suffix}-2`],
      userId: adminId,
    });
    const c5a = await CableStockService.consumeCable({
      produkId: p5.id,
      meters: 150,
      userId: adminId,
      skipWaAlert: true,
    });
    const rev5 = await CableStockService.revertCableUsage(c5a.transaction_id, adminId, {
      reason: 'Batalkan test skenario 5',
    });
    const txRow5 = await executeQuery<any>('SELECT * FROM transaksi WHERE id = ?', [c5a.transaction_id]);
    const s5 = await CableStockService.getCableSummaryByProduk(p5.id);
    const rev5Deficit = await CableStockService.revertCableUsage(c4.transaction_id, adminId, {
      reason: 'Uji revert transaksi defisit',
    });
    assert(
      rev5.meters_restored === 150 &&
        s5.total_meter === 200 &&
        s5.roll_utuh === 2 &&
        s5.roll_terbuka === 0 &&
        s5.roll_habis === 0 &&
        txRow5.length === 1 &&
        txRow5[0].tx_status === 'DIBATALKAN' &&
        rev5Deficit.meters_restored === 160,
      'Meter kembali ke roll asal hingga UTUH, baris transaksi tetap ada berstatus DIBATALKAN, defisit hanya pulihkan meter fisik (160m)'
    );

    // =========================================================================
    // SCENARIO 6: Dual Ticket Routes — /api/integrasi/ticket/* + /api/tickets/* (roll_meter)
    // =========================================================================
    console.log('\n[6] Dual Route Tiket: /api/integrasi/ticket/* & /api/tickets/* (roll_meter):');
    const p6 = await createCableProduk('12Core', 500, `C12-${suffix}`);
    await CableStockService.addCableRolls({
      produkId: p6.id,
      boxId: box.id,
      rollCount: 2,
      rollLength: 500,
      kodeIds: [`R6-${suffix}-1`, `R6-${suffix}-2`],
      userId: adminId,
    });

    const listJenisRes = await httpReq(baseUrl, 'GET', '/api/integrasi/ticket/jenis-kabel', apiHeaders);
    const tckCableId = `TCK-CBL-${suffix}`;
    const postFirst = await httpReq(baseUrl, 'POST', '/api/integrasi/ticket/pemakaian-kabel', apiHeaders, {
      ticket_id: tckCableId,
      jenis_kabel: `C12-${suffix}`,
      meter: 120.5,
      user: seedUsers[2].username,
    });
    const cableLogsResponse = await httpReq(baseUrl, 'GET', '/api/tickets/logs?limit=1000', devBearer);
    const cableLogs = Array.isArray(cableLogsResponse.data?.logs)
      ? cableLogsResponse.data.logs as Array<Record<string, unknown>>
      : [];
    const consumeCableLog = cableLogs.find(
      log => log.ticketId === tckCableId && log.eventType === 'CONSUME_SUCCESS'
    );
    const postDup = await httpReq(baseUrl, 'POST', '/api/integrasi/ticket/pemakaian-kabel', apiHeaders, {
      ticket_id: tckCableId,
      jenis_kabel: `C12-${suffix}`,
      meter: 120.5,
      user: seedUsers[2].username,
    });
    const postUpsert = await httpReq(baseUrl, 'POST', '/api/integrasi/ticket/pemakaian-kabel', apiHeaders, {
      ticket_id: tckCableId,
      jenis_kabel: `C12-${suffix}`,
      meter: 200.25,
      user: seedUsers[2].username,
    });
    const delCable = await httpReq(
      baseUrl,
      'DELETE',
      `/api/integrasi/ticket/pemakaian-kabel/${encodeURIComponent(tckCableId)}`,
      apiHeaders
    );
    const s6AfterDelete = await CableStockService.getCableSummaryByProduk(p6.id);

    const tckV2Id = `TCK-V2-CBL-${suffix}`;
    const stockV2 = await httpReq(
      baseUrl,
      'GET',
      `/api/tickets/stock?search=${encodeURIComponent(`C12-${suffix}`)}`,
      apiHeaders
    );
    const matchedV2 = stockV2.data?.items?.find((it: any) => it.sku === `C12-${suffix}`);
    const consumeV2 = await httpReq(baseUrl, 'POST', '/api/tickets/consume', apiHeaders, {
      ticketId: tckV2Id,
      ticketTitle: 'Uji Kabel via /api/tickets/consume',
      technicianName: seedUsers[2].name,
      items: [{ sku: `C12-${suffix}`, quantity: 75.5 }],
    });
    const refundV2 = await httpReq(baseUrl, 'POST', '/api/tickets/refund', apiHeaders, {
      ticketId: tckV2Id,
      reason: 'Batal pasang ODP',
      technicianName: seedUsers[2].name,
      items: [{ sku: `C12-${suffix}`, quantity: 75.5 }],
    });
    const s6Final = await CableStockService.getCableSummaryByProduk(p6.id);

    assert(
      listJenisRes.status === 200 && listJenisRes.data?.items?.some((x: any) => x.kode === `C12-${suffix}`),
      `GET /api/integrasi/ticket/jenis-kabel status=${listJenisRes.status}`
    );
    assert(
      postFirst.status === 201 && postFirst.data?.meters_recorded === 120.5,
      `POST /api/integrasi/ticket/pemakaian-kabel first status=${postFirst.status}, recorded=${postFirst.data?.meters_recorded}`
    );
    assert(
      consumeCableLog?.apiKeyName === `CableTicketKey-${suffix}` &&
        consumeCableLog.actorName === `CableTicketKey-${suffix}`,
      'Log API kabel memakai nama aplikasi API Key sebagai aktor meski request juga membawa sesi akun'
    );
    const conflictingActorLogId = `ACTOR-OVERRIDE-${suffix}`;
    await recordIntegrationLog({
      eventType: 'API_REQUEST',
      source: 'WEBHOOK',
      httpStatus: 200,
      ticketId: conflictingActorLogId,
      apiKeyName: `CableTicketKey-${suffix}`,
      actorName: seedUsers[0].name,
      message: 'Regression test for API Key actor precedence'
    });
    const logsWithActorOverride = await httpReq(baseUrl, 'GET', '/api/tickets/logs?limit=1000', devBearer);
    const overrideLogs = Array.isArray(logsWithActorOverride.data?.logs)
      ? logsWithActorOverride.data.logs as Array<Record<string, unknown>>
      : [];
    const actorOverrideLog = overrideLogs.find(log => log.ticketId === conflictingActorLogId);
    assert(
      actorOverrideLog?.actorName === `CableTicketKey-${suffix}`,
      'Log Webhook selalu mengutamakan nama aplikasi API Key daripada aktor sesi login'
    );
    assert(
      postDup.status === 200 && postDup.data?.idempotent === true && postDup.data?.duplicate === true,
      `POST /api/integrasi/ticket/pemakaian-kabel duplicate status=${postDup.status}, idempotent=${postDup.data?.idempotent}`
    );
    assert(
      postUpsert.status === 200 &&
        postUpsert.data?.updated === true &&
        postUpsert.data?.summary_after?.total_meter === 799.75,
      `POST /api/integrasi/ticket/pemakaian-kabel upsert status=${postUpsert.status}, updated=${postUpsert.data?.updated}, total=${postUpsert.data?.summary_after?.total_meter}`
    );
    assert(
      delCable.status === 200 && delCable.data?.reverted_count === 1 && s6AfterDelete.total_meter === 1000,
      `DELETE /api/integrasi/ticket/pemakaian-kabel status=${delCable.status}, reverted=${delCable.data?.reverted_count}, total=${s6AfterDelete.total_meter}`
    );
    assert(
      matchedV2?.tracking === 'roll_meter' && Boolean(matchedV2?.cableSummary),
      `GET /api/tickets/stock roll_meter tracking=${matchedV2?.tracking}, hasCableSummary=${Boolean(matchedV2?.cableSummary)}`
    );
    assert(
      consumeV2.status === 200 &&
        consumeV2.data?.processedItems?.[0]?.remainingQty === 924.5 &&
        refundV2.status === 200 &&
        s6Final.total_meter === 1000,
      `/api/tickets/consume (status=${consumeV2.status}, rem=${consumeV2.data?.processedItems?.[0]?.remainingQty}) & /api/tickets/refund (status=${refundV2.status}, final=${s6Final.total_meter})`
    );

    // =========================================================================
    // SCENARIO 7: Concurrent consumes (Promise.all) never drive length_remaining < 0
    // =========================================================================
    console.log('\n[7] Konkurensi paralel (Promise.all) aman dengan withProdukLock:');
    const p7 = await createCableProduk('Concurrent', 300, `CC-${suffix}`);
    await CableStockService.addCableRolls({
      produkId: p7.id,
      boxId: box.id,
      rollCount: 1,
      rollLength: 300,
      kodeIds: [`R7-${suffix}-1`],
      userId: adminId,
    });
    const parallelResults = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        CableStockService.consumeCable({
          produkId: p7.id,
          meters: 80,
          userId: adminId,
          actorName: `Worker ${idx}`,
          skipWaAlert: true,
        })
      )
    );
    const r7List = await CableStockService.listCableRollsByProduk(p7.id);
    const s7 = r7List.summary;
    const totalPhysicalDeducted = parallelResults.reduce((acc, r) => acc + r.meters_deducted, 0);
    const totalDeficit = parallelResults.reduce((acc, r) => acc + r.deficit_meters, 0);
    assert(
      r7List.rolls.every((r) => r.length_remaining >= 0) &&
        s7.total_meter === 0 &&
        totalPhysicalDeducted === 300 &&
        totalDeficit === 100,
      `5 konsumsi paralel x 80m pada 300m: fisik terpotong 300m, defisit 100m, tidak ada length_remaining < 0`
    );

    // =========================================================================
    // SCENARIO 8: Invariant total_meter === SUM(length_remaining) over UTUH + TERBUKA across random ops
    // =========================================================================
    console.log('\n[8] Invarian SUM(length_remaining) pada UTUH + TERBUKA setelah rangkaian operasi acak:');
    const p8 = await createCableProduk('Invariant', 250, `INV-${suffix}`);
    const add8 = await CableStockService.addCableRolls({
      produkId: p8.id,
      boxId: box.id,
      rollCount: 3,
      rollLength: 250,
      kodeIds: [`R8-${suffix}-1`, `R8-${suffix}-2`, `R8-${suffix}-3`],
      userId: adminId,
    });
    const c8a = await CableStockService.consumeCable({ produkId: p8.id, meters: 37.25, userId: adminId, skipWaAlert: true });
    await CableStockService.consumeCable({ produkId: p8.id, meters: 225.5, userId: adminId, skipWaAlert: true });
    await CableStockService.revertCableUsage(c8a.transaction_id, adminId);
    await CableStockService.adjustMultipleRolls({
      adjustments: [
        { itemId: add8.rolls[0].id, newRemaining: 199.75 },
        { itemId: add8.rolls[1].id, newRemaining: 88.25 },
      ],
      reason: 'Audit fisik invarian',
      userId: adminId,
      actorName: 'Admin',
      actorRole: 'admin',
    });
    const rolls8 = await CableStockService.listCableRollsByProduk(p8.id);
    const manualSumCm = rolls8.rolls
      .filter((r) => r.roll_status === 'UTUH' || r.roll_status === 'TERBUKA')
      .reduce((acc, r) => acc + toCm(r.length_remaining), 0);
    assert(
      toCm(rolls8.summary.total_meter) === manualSumCm,
      `Invarian terjaga: summary.total_meter (${rolls8.summary.total_meter} m) === SUM roll UTUH+TERBUKA (${manualSumCm / 100} m)`
    );

    // =========================================================================
    // SCENARIO 9: RBAC & Batch Multi-Roll Adjustment
    // =========================================================================
    console.log('\n[9] RBAC (Teknisi 403, API Key invalid 401, User invalid 400) & Koreksi 2 Roll Simultan:');
    const techSingleAdjust = await httpReq(
      baseUrl,
      'PUT',
      `/api/stock/cable/rolls/${encodeURIComponent(add8.rolls[0].id)}/adjust`,
      techBearer,
      { new_remaining_meters: 10, reason: 'Teknisi coba ubah' }
    );
    const techBatchAdjust = await httpReq(baseUrl, 'POST', '/api/stock/cable/rolls/adjust-batch', techBearer, {
      adjustments: [
        { item_id: add8.rolls[0].id, new_remaining_meters: 10 },
        { item_id: add8.rolls[1].id, new_remaining_meters: 20 },
      ],
      reason: 'Teknisi coba batch ubah',
    });
    const badKeyRes = await httpReq(
      baseUrl,
      'POST',
      '/api/integrasi/ticket/pemakaian-kabel',
      { 'X-API-Key': 'fops_kunci_tidak_valid_sama_sekali' },
      { ticket_id: 'BAD-KEY', jenis_kabel: `C12-${suffix}`, meter: 10, user: seedUsers[2].username }
    );
    const badUserRes = await httpReq(baseUrl, 'POST', '/api/integrasi/ticket/pemakaian-kabel', apiHeaders, {
      ticket_id: `BAD-USR-${suffix}`,
      jenis_kabel: `C12-${suffix}`,
      meter: 10,
      user: '',
    });

    const batchTargetId = `batch:${[add8.rolls[0].id, add8.rolls[2].id].sort().join(',')}`;
    const tier2Token = await getApproveToken(adminBearer, 'cable_bulk_adjust', batchTargetId);
    const adminBatchRes = await httpReq(baseUrl, 'POST', '/api/stock/cable/rolls/adjust-batch', adminBearer, {
      adjustments: [
        { item_id: add8.rolls[0].id, new_remaining_meters: 150.5 },
        { item_id: add8.rolls[2].id, new_remaining_meters: 210.25 },
      ],
      reason: 'Stock opname gudang 2 roll sekaligus',
      confirmation_token: tier2Token,
    });
    assert(
      techSingleAdjust.status === 403 &&
        techBatchAdjust.status === 403 &&
        badKeyRes.status === 401 &&
        badUserRes.status === 400 &&
        badUserRes.data?.code === 'VALIDATION_ERROR' &&
        adminBatchRes.status === 200 &&
        adminBatchRes.data?.adjusted_count === 2,
      'RBAC & validasi lulus (Teknisi 403, Key palsu 401, User kosong 400 VALIDATION_ERROR; user bebas-label tidak divalidasi ke tabel users, Batch 2 roll Admin + Tier-2 lulus)'
    );

    // =========================================================================
    // SCENARIO 10: Changing roll_length_default only affects NEW rolls
    // =========================================================================
    console.log('\n[10] Ubah roll_length_default hanya berlaku untuk roll baru:');
    const p10 = await createCableProduk('DefaultLen', 1000, `DL-${suffix}`);
    const oldBatch = await CableStockService.addCableRolls({
      produkId: p10.id,
      boxId: box.id,
      rollCount: 1,
      rollLength: 1000,
      kodeIds: [`R10-OLD-${suffix}`],
      userId: adminId,
    });
    await CatalogService.updateAturanIdProduk(
      p10.id,
      { sumber_id: 'otomatis', roll_length_default: 500, alasan: 'Ubah default panjang roll ke 500m' },
      devId
    );
    const newBatch = await CableStockService.addCableRolls({
      produkId: p10.id,
      boxId: box.id,
      rollCount: 1,
      kodeIds: [`R10-NEW-${suffix}`],
      userId: adminId,
    });
    const detailOld = await CableStockService.getRollDetailWithHistory(oldBatch.rolls[0].id);
    const detailNew = await CableStockService.getRollDetailWithHistory(newBatch.rolls[0].id);
    assert(
      detailOld.roll.length_initial === 1000 &&
        detailOld.roll.length_remaining === 1000 &&
        detailNew.roll.length_initial === 500 &&
        detailNew.roll.length_remaining === 500,
      'Roll lama tetap 1000m, roll baru otomatis mengikuti default baru 500m'
    );

    // =========================================================================
    // SCENARIO 11: Decimal precision (0.5m / 85.5m) & Removed Legacy Migration Endpoint
    // =========================================================================
    console.log('\n[11] Presisi desimal (integer-cm) & endpoint migrasi kabel lama dinonaktifkan (404):');
    const p11 = await createCableProduk('Decimal', 100, `DEC-${suffix}`);
    await CableStockService.addCableRolls({
      produkId: p11.id,
      boxId: box.id,
      rollCount: 1,
      rollLength: 100,
      kodeIds: [`R11-${suffix}-1`],
      userId: adminId,
    });
    await CableStockService.consumeCable({ produkId: p11.id, meters: 0.1, userId: adminId, skipWaAlert: true });
    await CableStockService.consumeCable({ produkId: p11.id, meters: 0.2, userId: adminId, skipWaAlert: true });
    await CableStockService.consumeCable({ produkId: p11.id, meters: 14.2, userId: adminId, skipWaAlert: true });
    const s11 = await CableStockService.getCableSummaryByProduk(p11.id);

    const migRes = await httpReq(baseUrl, 'POST', '/api/catalog/cable/migrate', adminBearer, {
      produk_id: p11.id,
    });
    assert(
      s11.total_meter === 85.5 && migRes.status === 404,
      `Desimal 100 - 0.1 - 0.2 - 14.2 = ${s11.total_meter} m (bebas drift); POST /api/catalog/cable/migrate mengembalikan 404`
    );

    // =========================================================================
    // SCENARIO 12: Roll-as-Main-Stock (UTUH + TERBUKA), Box exclusion of HABIS,
    //              WA Threshold in Rolls, and Technician Bag in Meters
    // =========================================================================
    console.log('\n[12] Stok Utama Roll (UTUH+TERBUKA), Box eksklusi HABIS, WA Alert Roll, & Bag Meter:');
    const p12 = await CatalogService.createProduk(
      {
        jenis_id: cat.id,
        nama: `Dropcore-RollMain-${suffix}`,
        kategori: 'fast_moving',
        kategori_barang: 'Barang Habis Pakai',
        tipe_stok: 'roll',
        sumber_id: 'otomatis',
        mode_stok: 'roll_meter',
        prefix_id: `RM-${suffix}`,
        roll_length_default: 1000,
      },
      devId
    );
    const boxRoll = await StockService.createBox(`BX-RM-${suffix}`, 'Rak Kabel Utama', devId);
    await CableStockService.addCableRolls({
      produkId: p12.id,
      boxId: boxRoll.id,
      rollCount: 4,
      rollLength: 1000,
      kodeIds: [`RM-${suffix}-1`, `RM-${suffix}-2`, `RM-${suffix}-3`, `RM-${suffix}-4`],
      userId: adminId,
      actorName: 'Admin',
    });
    await CableStockService.consumeCable({
      produkId: p12.id,
      meters: 1600,
      userId: adminId,
      skipWaAlert: true,
    });

    const allProdsAfter = await CatalogService.listProdukWithFullDetails();
    const matchedProd12 = allProdsAfter.find((p) => p.id === p12.id);
    const boxList12 = await StockService.listBoxes();
    const matchedBox12 = boxList12.find((b) => b.id === boxRoll.id);
    const boxContents12 = await StockService.getBoxContents(boxRoll.id);
    const rollStockCount12 = await StockService.getRollStockCount(p12.id);
    const meterStock12 = await StockService.getStock(p12.id);

    assert(
      matchedProd12?.total_stok === 3 &&
        matchedProd12?.stok_tersedia === 3 &&
        matchedProd12?.stok_total === 3 &&
        matchedProd12?.cable_summary?.total_meter === 2400 &&
        matchedProd12?.cable_summary?.roll_utuh === 2 &&
        matchedProd12?.cable_summary?.roll_terbuka === 1 &&
        matchedProd12?.cable_summary?.roll_habis === 1 &&
        matchedProd12?.sebaran_box?.length === 1 &&
        matchedProd12?.sebaran_box[0].jumlah === 3 &&
        matchedProd12?.sebaran_box[0].total_meter === 2400,
      `Katalog stok utama = 3 roll (2 utuh + 1 terbuka, HABIS tidak dihitung), sub-info total_meter = 2400 m`
    );

    assert(
      matchedBox12?.total_item === 3 &&
        boxContents12.total_items === 3 &&
        rollStockCount12 === 3 &&
        meterStock12 === 2400,
      `Box total_item & total_items hanya hitung 3 roll aktif (HABIS dikeluarkan); getRollStockCount=3, getStock(meter)=2400`
    );

    await WhatsappAlertService.setThreshold(
      {
        level: 'produk',
        targetId: p12.id,
        lowStockThreshold: 5,
        earlyWarningThreshold: 8,
      },
      { id: adminId, name: 'Admin' }
    );
    await WhatsappAlertService.resetCooldownForTesting();

    const matrix12 = await WhatsappAlertService.getDetailedThresholdMatrix();
    const matrixEntry12 = matrix12.find((m) => m.produkId === p12.id);
    const evalSummary12 = await WhatsappAlertService.evaluateStockAlerts();
    const evalLowEntry12 = evalSummary12.lowStock.find((e) => e.sku === `RM-${suffix}`);
    const capturedWa12: Array<{ target: string; message: string }> = [];
    const mockProvider12: WhatsAppProvider = {
      async sendMessage(target: string, message: string) {
        capturedWa12.push({ target, message });
        return { success: true, details: 'Mock sent OK' };
      },
    };
    const waNotify12 = await WhatsappAlertService.evaluateAndNotifyCable(p12.id, {
      triggerSource: 'Uji Ambang Roll Kabel',
      customProvider: mockProvider12,
    });

    assert(
      matrixEntry12?.availableStock === 3 &&
        matrixEntry12?.unit === 'roll' &&
        matrixEntry12?.totalMeter === 2400 &&
        matrixEntry12?.rollLengthDefault === 1000 &&
        matrixEntry12?.currentStatus === 'MENIPIS' &&
        evalLowEntry12?.quantity === 3 &&
        evalLowEntry12?.unit === 'roll' &&
        evalLowEntry12?.totalMeter === 2400 &&
        waNotify12.sent === true &&
        capturedWa12[0]?.message.includes('*3 roll*') &&
        capturedWa12[0]?.message.includes('Total kabel tersisa: *2400 meter*') &&
        capturedWa12[0]?.message.includes('Ambang batas: 5 roll'),
      'WA Matrix, Consolidated Alert, & Cable Alert menilai ambang dengan satuan Roll (3 <= 5 -> MENIPIS walau 2400m) serta menampilkan sub-info meter'
    );

    const bag12 = await BagService.createBag({
      namaTas: `Tas Kabel Uji ${suffix}`,
      keterangan: 'Tas kerja instalasi kabel',
      items: [{ produk_id: p12.id, jumlah: 150 }],
      userId: adminId,
      userName: 'Admin',
    });
    const bagCableEntry = bag12.items.find((b) => b.produk_id === p12.id);
    const removedRequestsRes = await httpReq(baseUrl, 'GET', '/api/requests', adminBearer);
    assert(
      bagCableEntry?.stok_tersedia === 2400 &&
        bagCableEntry?.tipe_stok === 'meter' &&
        bagCableEntry?.jumlah === 150 &&
        removedRequestsRes.status === 404,
      'Tas Teknisi tetap menggunakan satuan meter (150m pada stok 3 roll = 2400m) dan endpoint /api/requests nonaktif (404)'
    );

    // =========================================================================
    // SCENARIO 13: Cable Roll IN/OUT Feed Normalization, Historical Fallback,
    //              Whole-Roll UTUH Issue API, TERBUKA Rejection & Weekly Report
    // =========================================================================
    console.log('\n[13] Normalisasi Feed Masuk/Keluar Roll vs Meter, Fallback Riwayat Lama, & Keluar Roll Utuh:');
    const p13 = await CatalogService.createProduk(
      {
        jenis_id: cat.id,
        nama: `Dropcore RollOutFeed-${suffix}`,
        kategori: 'fast_moving',
        kategori_barang: 'Barang Habis Pakai',
        tipe_stok: 'roll',
        sumber_id: 'otomatis',
        mode_stok: 'roll_meter',
        prefix_id: `ROF-${suffix}`,
        roll_length_default: 1000,
      },
      devId
    );
    const box13 = await StockService.createBox(`BX-ROF-${suffix}`, 'Rak Keluar Roll', devId);
    const rollCode1 = `ROF-${suffix}-1`;
    const rollCode2 = `ROF-${suffix}-2`;
    const rollCode3 = `ROF-${suffix}-3`;

    const addRes13 = await httpReq(baseUrl, 'POST', '/api/stock/cable/in', adminBearer, {
      produk_id: p13.id,
      box_id: box13.id,
      roll_count: 3,
      roll_length: 1000,
      kode_ids: [rollCode1, rollCode2, rollCode3],
      catatan: 'Input PO Kabel 3 Roll',
    });
    assert(addRes13.status === 201 && addRes13.data.totalRolls === 3, 'Input 3 roll kabel via POST /api/stock/cable/in berhasil');

    const legacyTxId = `tx-leg-${suffix}`;
    const legacyAktId = `AKT-LEG-${suffix}`;
    await executeQuery(
      `INSERT INTO transaksi (
         id, id_aktivitas, aksi, pelaku_id, actor_id, actor_nama,
         recorded_by_id, recorded_by_nama, is_on_behalf,
         reference_type, reference_number, qty_total, tipe_mutasi,
         cable_produk_id, requested_meters, catatan, waktu, occurred_at, recorded_at
       ) VALUES (?, ?, 'tambah_roll_kabel', ?, ?, 'Admin', ?, 'Admin', 0, 'CABLE_ROLL_IN', ?, 3000, 'MASUK', ?, NULL, ?, NOW(), NOW(), NOW())`,
      [legacyTxId, legacyAktId, adminId, adminId, adminId, `PO-LEG-${suffix}`, p13.id, `Legacy meter-in-qty ${suffix}`]
    );
    for (let i = 1; i <= 3; i++) {
      await executeQuery(
        `INSERT INTO transaksi_detail (transaksi_id, produk_id, item_id, kode_id, nama_snapshot, jumlah, status_sebelum, status_sesudah, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [legacyTxId, p13.id, null, `LEG-R${i}-${suffix}`, `Dropcore Legacy ${suffix}`, 1000, null, 'UTUH (1000 m)', 0]
      );
    }

    await CableStockService.consumeCable({
      produkId: p13.id,
      meters: 200,
      userId: adminId,
      actorName: 'Teknisi Lapangan',
      catatan: `Pemakaian 200m ${suffix}`,
      skipWaAlert: true,
    });

    const rejectOpenRoll = await httpReq(baseUrl, 'POST', '/api/stock/cable/out-rolls', adminBearer, {
      kode_ids: [rollCode1],
      recipient_destination: 'Lokasi Uji',
      catatan: 'Harus ditolak karena terbuka',
    });
    assert(
      rejectOpenRoll.status === 400 && String(rejectOpenRoll.data?.message || '').toLowerCase().includes('terbuka'),
      'POST /api/stock/cable/out-rolls menolak roll berstatus TERBUKA dan mengarahkan ke Meter FIFO'
    );

    const searchOpen13 = await StockService.searchStockItems(rollCode1);
    const searchUtuh13 = await StockService.searchStockItems(rollCode2);
    assert(
      searchOpen13[0]?.selectable === false &&
        searchUtuh13[0]?.selectable === true &&
        searchUtuh13[0]?.roll_status === 'UTUH',
      'searchStockItems menandai roll TERBUKA sebagai non-selectable dan roll UTUH sebagai selectable'
    );

    const issueSpecific13 = await httpReq(baseUrl, 'POST', '/api/stock/cable/out-rolls', adminBearer, {
      kode_ids: [rollCode2],
      recipient_destination: 'ODC Timur',
      catatan: 'Keluar 1 roll utuh spesifik',
    });
    assert(
      issueSpecific13.status === 200 &&
        issueSpecific13.data.totalRolls === 1 &&
        issueSpecific13.data.totalMetersOut === 1000,
      'POST /api/stock/cable/out-rolls berhasil mengeluarkan 1 roll UTUH spesifik (1000 m)'
    );

    const issueAuto13 = await httpReq(baseUrl, 'POST', '/api/stock/cable/out-rolls', adminBearer, {
      produk_id: p13.id,
      box_id: box13.id,
      roll_count: 1,
      recipient_destination: 'ODC Barat',
      catatan: 'Keluar 1 roll utuh FIFO per box',
    });
    assert(
      issueAuto13.status === 200 &&
        issueAuto13.data.totalRolls === 1 &&
        issueAuto13.data.rolls[0]?.kode_id === rollCode3,
      'POST /api/stock/cable/out-rolls per produk/box berhasil mengambil roll UTUH FIFO tersisa (Roll 3)'
    );

    const summary13 = await CableStockService.getCableSummaryByProduk(p13.id);
    assert(
      summary13.roll_utuh === 0 &&
        summary13.roll_terbuka === 1 &&
        summary13.total_meter === 800,
      `Setelah 200m terpakai + 2 roll utuh keluar, sisa stok 1 roll terbuka (800 m)`
    );

    const feed13 = await ActivityLogService.getTransactionsFeed({ limit: 50 });
    const txInNew = feed13.find((x) => x.id_aktivitas === addRes13.data.activityId);
    const txInLegacy = feed13.find((x) => x.id === legacyTxId);
    const txOutRoll = feed13.find((x) => x.id_aktivitas === issueSpecific13.data.activityId);
    const txOutMeter = feed13.find((x) => x.aksi === 'pemakaian_kabel' && x.notes?.includes(suffix));
    const rawLegacyRows = await executeQuery<{ qty_total: number }>('SELECT qty_total FROM transaksi WHERE id = ?', [
      legacyTxId,
    ]);

    assert(
      txInNew?.quantity === 3 &&
        txInNew?.item_unit === 'roll' &&
        txInNew?.meter_total === 3000 &&
        Boolean(txInNew?.sub_info?.includes('3')) &&
        txInLegacy?.quantity === 3 &&
        txInLegacy?.item_unit === 'roll' &&
        txInLegacy?.meter_total === 3000 &&
        Number(rawLegacyRows[0]?.qty_total) === 3000,
      'Feed Barang Masuk kabel terbaca dalam satuan Roll (+3 roll) + sub-info meter; log historis tetap utuh (tidak dimutasi)'
    );

    assert(
      txOutRoll?.type === 'OUT' &&
        txOutRoll?.quantity === 1 &&
        txOutRoll?.item_unit === 'roll' &&
        txOutRoll?.meter_total === 1000 &&
        txOutMeter?.type === 'OUT' &&
        txOutMeter?.quantity === 200 &&
        txOutMeter?.item_unit === 'meter' &&
        Boolean(txOutMeter?.sub_info?.includes('1 roll terdampak')),
      'Feed Barang Keluar kabel membaca keluar roll utuh dalam Roll (-1 roll) dan pemakaian FIFO dalam Meter (-200 meter)'
    );

    const weeklyRes13 = await httpReq(baseUrl, 'GET', '/api/reports/weekly?week=all', adminBearer);
    assert(
      weeklyRes13.status === 200 &&
        Number(weeklyRes13.data?.summary?.totalInMeters || 0) >= 3000 &&
        Number(weeklyRes13.data?.summary?.totalOutMeters || 0) >= 2200,
      'GET /api/reports/weekly memisahkan ringkasan roll/unit dari totalInMeters & totalOutMeters kabel'
    );

    console.log('\n================================================================');
    console.log(`  HASIL TEST v1.4.0 KABEL ROLL & METER: ${passed} LULUS, ${failed} GAGAL`);
    console.log('================================================================');
    if (failed > 0) process.exitCode = 1;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

runTests()
  .then(() => {
    process.exit(process.exitCode || 0);
  })
  .catch((err) => {
    console.error('Fatal test error:', err);
    process.exit(1);
  });
