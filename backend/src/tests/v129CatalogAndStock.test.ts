/**
 * Test Suite: FieldOps IT v1.2.9 -> v1.4.0 - Catalog Management, Non-SN Delete, Product Rename, Multi-Product Import & Moves
 */

import http from 'http';
import express from 'express';
import { initDatabase, executeQuery } from '../db/database';
import { AuthService } from '../services/authService';
import { SessionService } from '../services/sessionService';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';
import { ConfirmationService } from '../services/confirmationService';
import { authenticate } from '../middleware/authMiddleware';
import catalogRouter from '../routes/catalog';
import stockRouter from '../routes/stock';
import importRouter from '../routes/import';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  token?: string,
  body?: unknown
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data: any = text;
  try {
    data = JSON.parse(text);
  } catch {
    // plain text
  }
  return { status: res.status, data };
}

async function runTests() {
  console.log('================================================================');
  console.log('  FIELDOPS IT - TEST KATALOG PRODUK-ONLY, NON-SN DELETE & PINDAH');
  console.log('================================================================\n');

  await initDatabase({ forceMemory: true });

  const app = express();
  app.use(express.json());
  app.use(authenticate);
  app.use('/api/catalog', catalogRouter);
  app.use('/api/stock', stockRouter);
  app.use('/api/import', importRouter);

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
    const { hash, salt } = AuthService.hashPassword('Dev129Pass!@#');
    const devId = `usr-dev-v129-${suffix}`;
    const devUsername = `dev_v129_${suffix}`;
    await executeQuery(
      `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status)
       VALUES (?, ?, ?, ?, ?, 'IT Ops', '081111222333', ?, ?, 'ACTIVE')`,
      [devId, devUsername, `Dev129_${suffix}`, `${devUsername}@test.local`, 'developer', hash, salt]
    );
    const devSess = await SessionService.createSession(
      { id: devId, username: devUsername, name: `Dev129_${suffix}`, email: `${devUsername}@test.local`, role: 'developer', department: 'IT Ops', phone: '', status: 'ACTIVE' },
      '127.0.0.1',
      'test-agent'
    );
    const token = devSess.accessToken;

    // 1. Create categories and products directly (v1.4.0 Produk-only)
    console.log('[1] Pembuatan Kategori & Produk Langsung Tanpa Tipe Varian:');
    const catA = await CatalogService.createJenis({ nama: `Cat-A-${suffix}`, sumber_id_bawaan: 'tanpa_id' }, devId);
    const catB = await CatalogService.createJenis({ nama: `Cat-B-${suffix}`, sumber_id_bawaan: 'scan_sn' }, devId);

    const createProdARes = await httpJson(baseUrl, 'POST', '/api/catalog/products', token, {
      jenis_id: catA.id,
      nama: `Patchcord 100m ${suffix}`,
      kategori: 'fast_moving',
      sumber_id: 'tanpa_id',
      mode_stok: 'jumlah',
      catatan: 'Produk tanpa atribut varian'
    });
    assert(createProdARes.status === 201 && createProdARes.data?.product?.nama === `Patchcord 100m ${suffix}`, 'Buat Produk mode jumlah langsung via POST /api/catalog/products berhasil');
    const prodAId = createProdARes.data?.product?.id as number;

    const createProdA2Res = await httpJson(baseUrl, 'POST', '/api/catalog/products', token, {
      jenis_id: catA.id,
      nama: `Patchcord 200m ${suffix}`,
      kategori: 'fast_moving',
      sumber_id: 'tanpa_id',
      mode_stok: 'jumlah'
    });
    const prodA2Id = createProdA2Res.data?.product?.id as number;

    // 2. Non-SN (stok_jumlah) input, move, partial delete & bulk delete
    console.log('\n[2] Hapus & Pindah Stok Non-SN (stok_jumlah):');
    const box1 = await StockService.createBox(`B1-${suffix}`, 'Box 1', devId);
    const box2 = await StockService.createBox(`B2-${suffix}`, 'Box 2', devId);
    await StockService.inputStokJumlah({ produk_id: prodAId, box_id: box1.id, jumlah: 25, user_id: devId });

    // Move 10 non-SN units across box and compatible product
    const moveNonSnRes = await httpJson(baseUrl, 'POST', '/api/stock/move', token, {
      produk_asal_id: prodAId,
      box_asal_id: box1.id,
      jumlah: 10,
      box_tujuan_id: box2.id,
      produk_tujuan_id: prodA2Id,
      catatan: 'Pindah sebagian non-SN'
    });
    assert(moveNonSnRes.status === 200 && moveNonSnRes.data?.success === true, 'Pindah 10 unit stok non-SN antar Box & Produk kompatibel berhasil');

    // Partial delete 5 units on remaining 15 in box1
    const delNonSnTargetId = `${prodAId}:${box1.id}`;
    const delNonSnTok = await ConfirmationService.requestConfirmationToken({
      userId: devId,
      actionType: 'delete_stok_jumlah',
      targetId: delNonSnTargetId,
      objectNameTyped: 'delete',
      lastLoginTime: Date.now()
    });
    const delPartialRes = await httpJson(baseUrl, 'DELETE', '/api/stock/quantity', token, {
      produk_id: prodAId,
      box_id: box1.id,
      jumlah: 5,
      confirmation_token: delNonSnTok.token
    });
    assert(delPartialRes.status === 200 && delPartialRes.data?.deletedQty === 5, 'Hapus parsial 5 unit stok non-SN berhasil tanpa transaksi keluar');

    // Bulk delete remaining non-SN on box1 & box2
    const bulkKeys = [`${prodAId}:${box1.id}`, `${prodA2Id}:${box2.id}`].sort();
    const delBulkSjTok = await ConfirmationService.requestConfirmationToken({
      userId: devId,
      actionType: 'delete_stok_jumlah',
      targetId: `bulk:${bulkKeys.join(',')}`,
      objectNameTyped: 'delete',
      lastLoginTime: Date.now()
    });
    const delBulkSjRes = await httpJson(baseUrl, 'DELETE', '/api/stock/quantity/bulk', token, {
      entries: [
        { produk_id: prodAId, box_id: box1.id, jumlah: 10 },
        { produk_id: prodA2Id, box_id: box2.id, jumlah: 10 }
      ],
      confirmation_token: delBulkSjTok.token
    });
    assert(delBulkSjRes.status === 200 && delBulkSjRes.data?.success === true, 'Hapus massal sisa stok non-SN di 2 box berhasil');

    // 3. Rename Produk + Locked Change ID Rule confirmation
    console.log('\n[3] Ubah Nama Produk & Koreksi Aturan ID:');
    const createOpenProdRes = await httpJson(baseUrl, 'POST', '/api/catalog/products', token, {
      jenis_id: catA.id,
      nama: `ONT Open ${suffix}`,
      kategori: 'fast_moving',
      sumber_id: 'tanpa_id',
      mode_stok: 'per_id'
    });
    const prodOpenId = createOpenProdRes.data?.product?.id as number;
    const renameOpenRes = await httpJson(baseUrl, 'PUT', `/api/catalog/products/${prodOpenId}/id-rule`, token, {
      nama: `ONT Open Rev ${suffix}`,
      sumber_id: 'scan_sn',
      mode_stok: 'per_id',
      pola_id: '^ZTEGD[0-9A-Fa-f]{7}$',
      alasan: 'Ubah nama produk dan set pola SN'
    });
    assert(renameOpenRes.status === 200 && renameOpenRes.data?.product?.nama === `ONT Open Rev ${suffix}`, 'Ubah nama produk & aturan ID pada produk terbuka berhasil');

    // Input 1 SN item on prodOpenId so prodOpenId becomes locked (id_dikunci = 1)
    const sn1 = `ZTEGDF${suffix.slice(0, 6)}`;
    await StockService.inputStokItemSingle({ produk_id: prodOpenId, box_id: box1.id, kode_id: sn1, user_id: devId });
    const lockedAttemptNoToken = await httpJson(baseUrl, 'PUT', `/api/catalog/products/${prodOpenId}/id-rule`, token, {
      nama: `ONT Final ${suffix}`,
      sumber_id: 'scan_sn',
      mode_stok: 'per_id',
      pola_id: '^ZTEGD[0-9A-Fa-f]{7}$',
      alasan: 'Coba ubah tanpa token'
    });
    assert(lockedAttemptNoToken.status === 403 && lockedAttemptNoToken.data?.requiresConfirmation === true, 'Produk terkunci (id_dikunci=1) mewajibkan token konfirmasi change_id_rule');

    const changeRuleTok = await ConfirmationService.requestConfirmationToken({
      userId: devId,
      actionType: 'change_id_rule',
      targetId: String(prodOpenId),
      targetName: `ONT Open Rev ${suffix}`,
      objectNameTyped: `ONT Open Rev ${suffix}`,
      lastLoginTime: Date.now()
    });
    const lockedAttemptWithToken = await httpJson(baseUrl, 'PUT', `/api/catalog/products/${prodOpenId}/id-rule`, token, {
      nama: `ONT Final ${suffix}`,
      sumber_id: 'scan_sn',
      mode_stok: 'per_id',
      pola_id: '^ZTEGD[0-9A-Fa-f]{7}$',
      alasan: 'Ubah nama produk terkunci dengan token',
      confirmation_token: changeRuleTok.token
    });
    assert(lockedAttemptWithToken.status === 200 && lockedAttemptWithToken.data?.product?.nama === `ONT Final ${suffix}`, 'Ubah nama produk terkunci berhasil dengan token change_id_rule');

    // Move SN item across boxes
    const snItem = (await StockService.checkDuplicateKodeId(sn1)).item!;
    const moveItemRes = await httpJson(baseUrl, 'POST', '/api/stock/move', token, {
      item_ids: [snItem.id],
      box_tujuan_id: box2.id,
      catatan: 'Pindah box item SN'
    });
    assert(moveItemRes.status === 200 && moveItemRes.data?.success === true, 'Pindah item fisik SN ke Box tujuan berhasil');

    // 4. Move Produk antar Kategori & Delete Produk Kosong
    console.log('\n[4] Pindah Produk antar Kategori & Hapus Produk Kosong:');
    const moveProdRes = await httpJson(baseUrl, 'POST', '/api/catalog/products/move', token, {
      produk_ids: [prodOpenId],
      target_jenis_id: catB.id
    });
    assert(moveProdRes.status === 200 && moveProdRes.data?.success === true, 'Pindah produk prodOpen ke Kategori B berhasil');

    const delProd2Tok = await ConfirmationService.requestConfirmationToken({
      userId: devId,
      actionType: 'delete_product',
      targetId: String(prodA2Id),
      objectNameTyped: 'delete',
      lastLoginTime: Date.now()
    });
    const delProd2Res = await httpJson(baseUrl, 'DELETE', `/api/catalog/products/${prodA2Id}`, token, {
      confirmation_token: delProd2Tok.token
    });
    assert(delProd2Res.status === 200 && delProd2Res.data?.success === true, 'Hapus produk tanpa stok berhasil');

    // 5. Delete Category with active products: move_products vs cascade
    console.log('\n[5] Hapus Kategori dengan Pilihan Pindah Produk vs Cascade:');
    const catC = await CatalogService.createJenis({ nama: `Cat-C-${suffix}`, sumber_id_bawaan: 'manual' }, devId);
    const prodC = await CatalogService.createProduk({ jenis_id: catC.id, nama: `Prod-C-${suffix}`, kategori: 'fast_moving' }, devId);

    // Move prodOpenId into catC, then delete catC with mode move_products -> moves prodOpenId & prodC to catA
    await httpJson(baseUrl, 'POST', '/api/catalog/products/move', token, {
      produk_ids: [prodOpenId],
      target_jenis_id: catC.id
    });
    const delCatMoveTok = await ConfirmationService.requestConfirmationToken({
      userId: devId,
      actionType: 'delete_kind',
      targetId: String(catC.id),
      objectNameTyped: 'delete',
      lastLoginTime: Date.now()
    });
    const delCatMoveRes = await httpJson(baseUrl, 'DELETE', `/api/catalog/jenis/${catC.id}`, token, {
      mode: 'move_products',
      target_jenis_id: catA.id,
      confirmation_token: delCatMoveTok.token
    });
    assert(delCatMoveRes.status === 200 && delCatMoveRes.data?.success === true, 'Hapus Kategori C dengan mode move_products memindahkan produk aktif ke Kategori A');

    // Cascade delete on catA fails when prodOpen inside has active SN item
    const delCatCascadeTokBlocked = await ConfirmationService.requestConfirmationToken({
      userId: devId,
      actionType: 'delete_kind',
      targetId: String(catA.id),
      objectNameTyped: 'delete',
      lastLoginTime: Date.now()
    });
    const delCatCascadeBlockedRes = await httpJson(baseUrl, 'DELETE', `/api/catalog/jenis/${catA.id}`, token, {
      mode: 'cascade',
      confirmation_token: delCatCascadeTokBlocked.token
    });
    assert(delCatCascadeBlockedRes.status === 400, 'Hapus Kategori A mode cascade ditolak (400) karena produk di dalamnya masih punya item aktif');

    // Cascade delete on empty-stock category with empty product succeeds
    const catD = await CatalogService.createJenis({ nama: `Cat-D-${suffix}`, sumber_id_bawaan: 'manual' }, devId);
    await CatalogService.createProduk({ jenis_id: catD.id, nama: `Prod-D-${suffix}`, kategori: 'fast_moving' }, devId);
    const delCatCascadeTok = await ConfirmationService.requestConfirmationToken({
      userId: devId,
      actionType: 'delete_kind',
      targetId: String(catD.id),
      objectNameTyped: 'delete',
      lastLoginTime: Date.now()
    });
    const delCatCascadeOk = await httpJson(baseUrl, 'DELETE', `/api/catalog/jenis/${catD.id}`, token, {
      mode: 'cascade',
      confirmation_token: delCatCascadeTok.token
    });
    assert(delCatCascadeOk.status === 200 && delCatCascadeOk.data?.success === true, 'Hapus Kategori D mode cascade menghapus kategori & produk kosong sekaligus');
    assert(Boolean(prodC), 'Produk dummy terdaftar sebelum pindah kategori');

    // 6. Multi-Product Import with distinct Pola_ID / Mode_Stok per Product row
    console.log('\n[6] Impor Multi-Produk dengan Pola ID & Mode Stok Berbeda per Baris:');
    const csvMulti = [
      'Kategori,Produk,Kategori_Barang,Perputaran,Satuan,Mode_Stok,Panjang_Roll_Meter,Sumber_ID,Prefix_ID,Pola_ID,Kode_Box,Stok_Awal,Daftar_Serial_Number',
      `Modem_${suffix},ZTE F609 V3_${suffix},Barang Habis Pakai,fast_moving,unit,per_id,,scan_sn,,^ZTEGD[0-9A-Fa-f]{7}$,BOX-M-${suffix},1,ZTEGD9988776`,
      `Modem_${suffix},ZTE F609 V9_${suffix},Barang Habis Pakai,fast_moving,unit,per_id,,otomatis,Z9-,,BOX-M-${suffix},2,`
    ].join('\n');

    const prevRes = await httpJson(baseUrl, 'POST', '/api/import/preview', token, {
      sourceType: 'file',
      fileName: 'multi-product.csv',
      fileBase64: Buffer.from(csvMulti, 'utf8').toString('base64'),
      conflictMode: 'add_stock_only'
    });
    assert(
      prevRes.status === 200 &&
      prevRes.data?.preview?.validRows === 2 &&
      prevRes.data?.preview?.rows?.[0]?.polaId === '^ZTEGD[0-9A-Fa-f]{7}$',
      'Preview impor multi-produk membaca 2 produk berbeda & Pola_ID per produk'
    );

    const commitRes = await httpJson(baseUrl, 'POST', '/api/import/commit', token, {
      rows: prevRes.data?.preview?.rows || [],
      conflictMode: 'add_stock_only',
      sourceLabel: 'multi-product.csv'
    });
    assert(
      commitRes.status === 201 &&
      commitRes.data?.createdJenis === 1 &&
      commitRes.data?.createdProduk === 2 &&
      commitRes.data?.addedStockUnits === 3,
      'Commit impor multi-produk membuat 1 kategori dengan 2 produk berbeda & memasukkan total 3 stok awal'
    );
  } catch (err) {
    console.error('Fatal error in v129CatalogAndStock.test.ts:', err);
    failed++;
  } finally {
    server.close();
  }

  console.log('\n================================================================');
  console.log(`  HASIL TEST v1.2.9/v1.4.0: ${passed} LULUS, ${failed} GAGAL`);
  console.log('================================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runTests();
