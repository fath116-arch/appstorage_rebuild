/**
 * Regression & concurrency tests for atomic stock protection against race conditions
 * (stockService.ts FOR UPDATE + conditional WHERE + affectedRows === 1 + migration 27 CHECK).
 * Run with: npx tsx backend/src/tests/stockRaceCondition.test.ts
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { executeQuery, initDatabase, PROJECT_ROOT_DIR } from '../db/database';
import { MIGRATION_FILES, splitSqlStatements } from '../db/migrator';
import { translateMigrationStatementToPg } from '../db/postgresCompat';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err: unknown) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.stack || err.message : String(err)}`);
  }
}

async function main(): Promise<void> {
  console.log('=== Tests: Atomic Stock Protection & PG CHECK Constraints ===');
  await initDatabase({ forceMemory: true });

  const jenis = await CatalogService.createJenis({ nama: 'Jenis Uji Race' }, 'dev-test');
  const boxA = await StockService.createBox('RC-BOX-A', 'Box Uji Race A', 'dev-test');
  const boxB = await StockService.createBox('RC-BOX-B', 'Box Uji Race B', 'dev-test');

  const qtyProd = await CatalogService.createProduk(
    { jenis_id: jenis.id, nama: 'Produk Qty Race', kategori: 'fast_moving', mode_stok: 'jumlah' },
    'dev-test'
  );
  // Pastikan mode_stok = jumlah (karena canonicalization v1.5.1 bisa memetakan ke per_id)
  await executeQuery('UPDATE produk SET mode_stok = ?, sumber_id = ? WHERE id = ?', [
    'jumlah',
    'tanpa_id',
    qtyProd.id
  ]);

  const snProd = await CatalogService.createProduk(
    { jenis_id: jenis.id, nama: 'Produk SN Race', kategori: 'recycle', mode_stok: 'per_id', sumber_id: 'scan_sn' },
    'dev-test'
  );

  await runTest('Migration 27 exists, is registered, and translates to valid PG CHECK constraints', () => {
    const migName = '27_stock_non_negative_constraints.sql';
    assert.ok(MIGRATION_FILES.includes(migName), 'Migration 27 must be registered in MIGRATION_FILES');
    const migPath = path.resolve(PROJECT_ROOT_DIR, 'backend/src/db/migrations', migName);
    const sql = fs.readFileSync(migPath, 'utf-8');
    const stmts = splitSqlStatements(sql)
      .flatMap((s) => translateMigrationStatementToPg(s))
      .map((s) => s.trim())
      .filter(Boolean);

    assert.equal(stmts.length, 2, 'Expected 2 ALTER TABLE CHECK statements');
    assert.ok(stmts.some((s) => /ADD\s+CONSTRAINT\s+chk_stok_jumlah_non_negative\s+CHECK\s*\(\s*jumlah\s*>=\s*0\s*\)/i.test(s)));
    assert.ok(stmts.some((s) => /ADD\s+CONSTRAINT\s+chk_stok_reserved_non_negative\s+CHECK\s*\(\s*reserved_qty\s*>=\s*0\s*\)/i.test(s)));
  });

  await runTest('stockService.ts enforces FOR UPDATE and conditional atomic WHERE across all mutation paths', () => {
    const src = fs.readFileSync(path.resolve(PROJECT_ROOT_DIR, 'backend/src/services/stockService.ts'), 'utf-8');
    assert.ok(src.includes('FOR UPDATE OF i'), 'Must lock joined item rows with FOR UPDATE OF i');
    assert.ok(src.includes("WHERE id = ? AND status = 'aktif'"), 'Must guard item updates with AND status = aktif');
    assert.ok(
      src.includes('AND (jumlah - COALESCE(reserved_qty, 0)) >= ?'),
      'Must guard stok_jumlah decrements against negative/reserved overspend'
    );
    assert.ok(src.includes('getAffectedRows('), 'Must verify affectedRows === 1 on atomic mutations');
  });

  await runTest('Concurrent barangKeluarSingle on last 1 stok_jumlah unit allows exactly 1 winner and leaves qty = 0', async () => {
    await executeQuery('INSERT INTO stok_jumlah (produk_id, box_id, jumlah, reserved_qty, is_demo) VALUES (?, ?, ?, 0, 0)', [
      qtyProd.id,
      boxA.id,
      1
    ]);

    const results = await Promise.allSettled([
      StockService.barangKeluarSingle({ produkId: qtyProd.id, boxId: boxA.id, jumlah: 1, userId: 'user-1' }),
      StockService.barangKeluarSingle({ produkId: qtyProd.id, boxId: boxA.id, jumlah: 1, userId: 'user-2' })
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1, 'Exactly one concurrent stock-out must succeed');
    assert.equal(rejected.length, 1, 'Exactly one concurrent stock-out must be rejected');

    const rows = await executeQuery<{ jumlah: number }>(
      'SELECT jumlah FROM stok_jumlah WHERE produk_id = ? AND box_id = ?',
      [qtyProd.id, boxA.id]
    );
    assert.equal(Number(rows[0]?.jumlah ?? -1), 0, 'Final stok_jumlah must be 0, never negative');
  });

  await runTest('Concurrent barangKeluarSingle on single SN item allows exactly 1 winner', async () => {
    await StockService.inputStokItemSingle({
      produk_id: snProd.id,
      box_id: boxA.id,
      kode_id: 'SN-RACE-001',
      user_id: 'dev-test'
    });

    const results = await Promise.allSettled([
      StockService.barangKeluarSingle({ kodeId: 'SN-RACE-001', userId: 'user-1' }),
      StockService.barangKeluarSingle({ kodeId: 'SN-RACE-001', userId: 'user-2' })
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1, 'Exactly one concurrent SN stock-out must succeed');
    assert.equal(rejected.length, 1, 'Exactly one concurrent SN stock-out must fail');

    const rows = await executeQuery<{ status: string }>('SELECT status FROM item WHERE kode_id = ?', ['SN-RACE-001']);
    assert.equal(rows[0]?.status, 'keluar');
  });

  await runTest('Concurrent barangKeluarBulk on last unit allows exactly 1 winner', async () => {
    await executeQuery('UPDATE stok_jumlah SET jumlah = ? WHERE produk_id = ? AND box_id = ?', [1, qtyProd.id, boxA.id]);

    const results = await Promise.allSettled([
      StockService.barangKeluarBulk({
        items: [{ produkId: qtyProd.id, boxId: boxA.id, jumlah: 1 }],
        userId: 'user-1'
      }),
      StockService.barangKeluarBulk({
        items: [{ produkId: qtyProd.id, boxId: boxA.id, jumlah: 1 }],
        userId: 'user-2'
      })
    ]);

    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);

    const rows = await executeQuery<{ jumlah: number }>(
      'SELECT jumlah FROM stok_jumlah WHERE produk_id = ? AND box_id = ?',
      [qtyProd.id, boxA.id]
    );
    assert.equal(Number(rows[0]?.jumlah ?? -1), 0);
  });

  await runTest('Concurrent pindahUnit on last 1 stok_jumlah unit allows exactly 1 winner', async () => {
    await executeQuery('UPDATE stok_jumlah SET jumlah = ? WHERE produk_id = ? AND box_id = ?', [1, qtyProd.id, boxA.id]);

    const results = await Promise.allSettled([
      StockService.pindahUnit({
        produkAsalId: qtyProd.id,
        boxAsalId: boxA.id,
        boxTujuanId: boxB.id,
        jumlah: 1,
        userId: 'user-1'
      }),
      StockService.pindahUnit({
        produkAsalId: qtyProd.id,
        boxAsalId: boxA.id,
        boxTujuanId: boxB.id,
        jumlah: 1,
        userId: 'user-2'
      })
    ]);

    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);

    const destRows = await executeQuery<{ jumlah: number }>(
      'SELECT jumlah FROM stok_jumlah WHERE produk_id = ? AND box_id = ?',
      [qtyProd.id, boxB.id]
    );
    assert.equal(Number(destRows[0]?.jumlah ?? 0), 1, 'Destination box must receive exactly 1 unit');
  });

  await runTest('Concurrent deleteStokJumlah & barangKeluarSingle on last 1 unit allows only 1 winner', async () => {
    await executeQuery('INSERT INTO stok_jumlah (produk_id, box_id, jumlah, reserved_qty, is_demo) VALUES (?, ?, ?, 0, 0)', [
      qtyProd.id,
      boxA.id,
      1
    ]);

    const results = await Promise.allSettled([
      StockService.deleteStokJumlah(qtyProd.id, boxA.id, 'admin-1', 1),
      StockService.barangKeluarSingle({ produkId: qtyProd.id, boxId: boxA.id, jumlah: 1, userId: 'tech-1' })
    ]);

    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
