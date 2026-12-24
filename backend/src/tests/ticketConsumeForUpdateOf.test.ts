/**
 * Regression Test: PostgreSQL `FOR UPDATE OF` pada POST /api/tickets/consume & refund
 * - Kabel roll_meter (175 meter lintas 2 roll)
 * - Barang serial (per_id)
 * - Barang berjumlah (jumlah)
 * - Verifikasi tidak ada `LEFT JOIN ... FOR UPDATE` tanpa `OF` & kompatibilitas dialek PostgreSQL/MariaDB
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { executeQuery, initDatabase, normalizeSqlForMariaDb } from '../db/database';
import { translateRuntimeSqlToPg } from '../db/postgresCompat';
import { authenticate } from '../middleware/authMiddleware';
import ticketRouter from '../routes/ticketIntegration';
import { AuthService } from '../services/authService';
import { CableStockService } from '../services/cableStockService';
import { CatalogService } from '../services/catalogService';
import { SessionService } from '../services/sessionService';
import { StockService } from '../services/stockService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function httpReq(
  baseUrl: string,
  method: string,
  reqPath: string,
  headers: Record<string, string> = {},
  body?: unknown
): Promise<{ status: number; data: Record<string, unknown> }> {
  const finalHeaders: Record<string, string> = { ...headers };
  if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    const json: unknown = JSON.parse(text);
    if (json && typeof json === 'object' && !Array.isArray(json)) {
      parsed = json as Record<string, unknown>;
    }
  } catch {
    parsed = { raw: text };
  }
  return { status: res.status, data: parsed };
}

function assertNoBareOuterJoinForUpdate(filePath: string, label: string): void {
  const content = fs.readFileSync(filePath, 'utf8');
  const bareOuterJoinPattern = /LEFT\s+JOIN[\s\S]{0,400}?\bFOR\s+UPDATE(?!\s+OF\b)/gi;
  const matches = content.match(bareOuterJoinPattern);
  assert.equal(
    matches,
    null,
    `Ditemukan LEFT JOIN ... FOR UPDATE tanpa klausa OF pada ${label}: ${JSON.stringify(matches)}`
  );
}

async function runTests(): Promise<void> {
  // 1. Pemeriksaan statis query & kompatibilitas dialek PostgreSQL vs MariaDB
  assertNoBareOuterJoinForUpdate(
    path.resolve(__dirname, '../services/cableStockService.ts'),
    'cableStockService.ts'
  );
  assertNoBareOuterJoinForUpdate(
    path.resolve(__dirname, '../routes/ticketIntegration.ts'),
    'ticketIntegration.ts'
  );

  const cableLockSql = `SELECT i.*, b.kode as box_kode, b.keterangan as box_keterangan
    FROM item i
    LEFT JOIN box b ON i.box_id = b.id
    WHERE i.produk_id = ? AND i.status = 'aktif'
    ORDER BY i.dibuat_pada ASC, i.id ASC
    FOR UPDATE OF i`;
  const pgCableSql = translateRuntimeSqlToPg(cableLockSql);
  assert.match(pgCableSql, /FOR UPDATE OF i$/i);
  assert.match(pgCableSql, /WHERE i\.produk_id = \$1/i);
  assert.equal(normalizeSqlForMariaDb(cableLockSql).endsWith('FOR UPDATE'), true);

  const sjLockSql = `SELECT sj.*, b.kode AS box_kode
    FROM stok_jumlah sj
    JOIN box b ON sj.box_id = b.id
    WHERE sj.produk_id = ? AND sj.jumlah > 0
    FOR UPDATE OF sj`;
  assert.match(translateRuntimeSqlToPg(sjLockSql), /FOR UPDATE OF sj$/i);
  assert.equal(normalizeSqlForMariaDb(sjLockSql).endsWith('FOR UPDATE'), true);

  // Pastikan MariaDB normalizer tidak merusak query single-table atau multi-alias
  assert.equal(
    normalizeSqlForMariaDb('SELECT * FROM ticket_consumptions WHERE ticket_id = ? LIMIT 1 FOR UPDATE'),
    'SELECT * FROM ticket_consumptions WHERE ticket_id = ? LIMIT 1 FOR UPDATE'
  );
  assert.equal(
    normalizeSqlForMariaDb('SELECT * FROM item i JOIN stok_jumlah sj ON i.produk_id = sj.produk_id FOR UPDATE OF i, sj;'),
    'SELECT * FROM item i JOIN stok_jumlah sj ON i.produk_id = sj.produk_id FOR UPDATE;'
  );

  // 2. Uji alur POST /api/tickets/consume untuk kabel (175 m), serial, dan barang berjumlah
  await initDatabase({ forceMemory: true });
  const app = express();
  app.use(express.json());
  app.use(authenticate);
  app.use('/api/tickets', ticketRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const suffix = Date.now().toString().slice(-6);
    const { hash, salt } = AuthService.hashPassword('TestLockPass!123');
    const devId = `usr-lock-${suffix}`;
    const devUsername = `dev_lock_${suffix}`;
    const deviceId = `device-lock-${suffix}`;

    await executeQuery(
      `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [devId, devUsername, `DevLock_${suffix}`, `${devUsername}@test.local`, 'developer', 'IT Ops', '081234567890', hash, salt, 'ACTIVE']
    );

    const devSess = await SessionService.createSession(
      {
        id: devId,
        username: devUsername,
        name: `DevLock_${suffix}`,
        email: `${devUsername}@test.local`,
        role: 'developer',
        department: 'IT Ops',
        phone: '',
        status: 'ACTIVE'
      },
      '127.0.0.1',
      'test-agent',
      deviceId
    );
    const authHeaders = {
      Authorization: `Bearer ${devSess.accessToken}`,
      'X-Device-Id': deviceId
    };

    const keyRes = await httpReq(baseUrl, 'POST', '/api/tickets/keys', authHeaders, {
      name: `KeyLock-${suffix}`,
      systemName: 'Helpdesk PG Test',
      allowedActions: ['tickets.consume', 'tickets.refund', 'inventory.read'],
      rateLimitPerMin: 200
    });
    assert.equal(keyRes.status, 201, `Create key gagal: ${JSON.stringify(keyRes.data)}`);
    const apiKey = String(keyRes.data.apiKey || keyRes.data.key || '');
    assert.ok(apiKey.length > 0);
    const apiHeaders = { 'X-API-Key': apiKey };

    // Seed katalog: 1 kabel roll_meter, 1 serial (per_id), 1 barang berjumlah (jumlah)
    const cat = await CatalogService.createJenis({ nama: `LockCat-${suffix}`, sumber_id_bawaan: 'tanpa_id' }, devId);
    const boxA = await StockService.createBox(`LBX-A-${suffix}`, 'Box A', devId);
    const boxB = await StockService.createBox(`LBX-B-${suffix}`, 'Box B', devId);

    const kabelSku = `KBL-${suffix}`;
    const prodKabel = await CatalogService.createProduk(
      {
        jenis_id: cat.id,
        nama: `Kabel FO ${suffix}`,
        kategori: 'fast_moving',
        tipe_stok: 'meter',
        sumber_id: 'manual',
        mode_stok: 'roll_meter',
        prefix_id: kabelSku,
        roll_length_default: 100
      },
      devId
    );
    await CableStockService.addCableRolls({
      produkId: prodKabel.id,
      boxId: boxA.id,
      rollCount: 2,
      rollLength: 100,
      userId: devId
    });

    const snSku = `SNK-${suffix}`;
    const prodSn = await CatalogService.createProduk(
      {
        jenis_id: cat.id,
        nama: `ONT Serial ${suffix}`,
        kategori: 'fast_moving',
        tipe_stok: 'unit',
        sumber_id: 'manual',
        mode_stok: 'per_id',
        prefix_id: snSku
      },
      devId
    );
    const sn1 = `ONT-SN1-${suffix}`;
    const sn2 = `ONT-SN2-${suffix}`;
    await StockService.inputStokItemSingle({ produk_id: prodSn.id, box_id: boxA.id, kode_id: sn1, user_id: devId });
    await StockService.inputStokItemSingle({ produk_id: prodSn.id, box_id: boxB.id, kode_id: sn2, user_id: devId });

    const qtySku = `QTY-${suffix}`;
    const prodQty = await CatalogService.createProduk(
      {
        jenis_id: cat.id,
        nama: `Konektor Bulk ${suffix}`,
        kategori: 'fast_moving',
        tipe_stok: 'pcs',
        sumber_id: 'tanpa_id',
        mode_stok: 'jumlah',
        prefix_id: qtySku
      },
      devId
    );
    await StockService.inputStokJumlah({ produk_id: prodQty.id, box_id: boxA.id, jumlah: 10, user_id: devId });
    await StockService.inputStokJumlah({ produk_id: prodQty.id, box_id: boxB.id, jumlah: 5, user_id: devId });

    // A. Consume kabel 175 meter lintas 2 roll (100 m HABIS + 75 m dari roll ke-2 -> sisa 25 m)
    const cableTicketId = `TCK-CBL-${suffix}`;
    const consumeCableRes = await httpReq(baseUrl, 'POST', '/api/tickets/consume', apiHeaders, {
      ticketId: cableTicketId,
      ticketTitle: 'Tarik kabel 175 meter',
      technicianName: 'Teknisi Uji',
      items: [{ sku: kabelSku, quantity: 175 }]
    });
    assert.equal(consumeCableRes.status, 200, `Consume kabel gagal: ${JSON.stringify(consumeCableRes.data)}`);
    const cableSummaryAfter = await CableStockService.getCableSummaryByProduk(prodKabel.id);
    assert.equal(cableSummaryAfter.total_meter, 25);
    assert.equal(cableSummaryAfter.roll_habis, 1);
    assert.equal(cableSummaryAfter.roll_terbuka, 1);

    // Pastikan refund kabel (LEFT JOIN box ... FOR UPDATE OF i) juga berhasil mengembalikan 175 meter
    const refundCableRes = await httpReq(baseUrl, 'POST', '/api/tickets/refund', apiHeaders, {
      ticketId: cableTicketId,
      ticketTitle: 'Batal tarik kabel 175 meter',
      technicianName: 'Teknisi Uji',
      items: [{ sku: kabelSku, quantity: 175 }]
    });
    assert.equal(refundCableRes.status, 200, `Refund kabel gagal: ${JSON.stringify(refundCableRes.data)}`);
    const cableSummaryRefund = await CableStockService.getCableSummaryByProduk(prodKabel.id);
    assert.equal(cableSummaryRefund.total_meter, 200);
    assert.equal(cableSummaryRefund.roll_utuh, 2);

    // B. Consume serial (per_id)
    const snConsumeRes = await httpReq(baseUrl, 'POST', '/api/tickets/consume', apiHeaders, {
      ticketId: `TCK-SN-${suffix}`,
      ticketTitle: 'Pasang ONT serial',
      technicianName: 'Teknisi Uji',
      items: [{ sku: sn1, quantity: 1 }]
    });
    assert.equal(snConsumeRes.status, 200, `Consume serial gagal: ${JSON.stringify(snConsumeRes.data)}`);
    const snRowsAfter = await executeQuery<{ kode_id: string; status: string }>(
      'SELECT kode_id, status FROM item WHERE produk_id = ?',
      [prodSn.id]
    );
    const sn1After = snRowsAfter.find((r) => r.kode_id === sn1);
    const sn2After = snRowsAfter.find((r) => r.kode_id === sn2);
    assert.equal(sn1After?.status, 'keluar');
    assert.equal(sn2After?.status, 'aktif');

    // C. Consume barang berjumlah (jumlah) lintas Box A & Box B
    const qtyConsumeRes = await httpReq(baseUrl, 'POST', '/api/tickets/consume', apiHeaders, {
      ticketId: `TCK-QTY-${suffix}`,
      ticketTitle: 'Pemakaian konektor bulk',
      technicianName: 'Teknisi Uji',
      items: [{ sku: qtySku, quantity: 12 }]
    });
    assert.equal(qtyConsumeRes.status, 200, `Consume jumlah gagal: ${JSON.stringify(qtyConsumeRes.data)}`);
    const qtyProcessed = (qtyConsumeRes.data.processedItems as Array<{ remainingQty?: number }>) || [];
    assert.equal(qtyProcessed[0]?.remainingQty, 3);
    const qtyItemsAfter = await StockService.getItemsByProduk(prodQty.id);
    assert.equal(
      qtyItemsAfter.stokJumlah.reduce((sum, r) => sum + Number(r.jumlah || 0), 0),
      3
    );

    // D. Consume gabungan (kabel + serial + jumlah dalam 1 tiket)
    const mixConsumeRes = await httpReq(baseUrl, 'POST', '/api/tickets/consume', apiHeaders, {
      ticketId: `TCK-MIX-${suffix}`,
      ticketTitle: 'Tiket gabungan kabel 175m + serial + bulk',
      technicianName: 'Teknisi Uji',
      items: [
        { sku: kabelSku, quantity: 175 },
        { sku: sn2, quantity: 1 },
        { sku: qtySku, quantity: 3 }
      ]
    });
    assert.equal(mixConsumeRes.status, 200, `Consume gabungan gagal: ${JSON.stringify(mixConsumeRes.data)}`);
    const cableMixAfter = await CableStockService.getCableSummaryByProduk(prodKabel.id);
    assert.equal(cableMixAfter.total_meter, 25);

    const snMixRows = await executeQuery<{ kode_id: string; status: string }>(
      'SELECT kode_id, status FROM item WHERE produk_id = ?',
      [prodSn.id]
    );
    const sn2MixAfter = snMixRows.find((r) => r.kode_id === sn2);
    assert.equal(sn2MixAfter?.status, 'keluar');

    const qtyMixAfter = await StockService.getItemsByProduk(prodQty.id);
    assert.equal(
      qtyMixAfter.stokJumlah.reduce((sum, r) => sum + Number(r.jumlah || 0), 0),
      0
    );

    console.log('✅ [PASS] ticketConsumeForUpdateOf: semua pemeriksaan dialek SQL, kabel 175m, refund kabel, serial, jumlah, dan tiket gabungan lulus.');
  } finally {
    server.close();
  }
}

runTests().catch((err: unknown) => {
  console.error('❌ [FAIL] ticketConsumeForUpdateOf:', err);
  process.exit(1);
});
