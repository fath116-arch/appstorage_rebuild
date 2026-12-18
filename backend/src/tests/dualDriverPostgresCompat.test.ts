/**
 * Dual-Driver & PostgreSQL Compatibility Layer Tests
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDbConfigFromEnv, normalizeDbClient } from '../db/database';
import {
  convertPlaceholdersToPg,
  isWriteDmlQuery,
  translateMigrationStatementToPg,
  translateRuntimeSqlToPg
} from '../db/postgresCompat';
import { normalizeModeStok } from '../services/catalogService';

async function runTests() {
  // 1. Normalisasi DB_CLIENT
  assert.equal(normalizeDbClient(undefined), 'mariadb');
  assert.equal(normalizeDbClient('mariadb'), 'mariadb');
  assert.equal(normalizeDbClient('postgres'), 'postgres');
  assert.equal(normalizeDbClient('postgresql'), 'postgres');
  assert.equal(normalizeDbClient('pg'), 'postgres');

  // 2. buildDbConfigFromEnv untuk postgres vs mariadb
  const origClient = process.env.DB_CLIENT;
  const origPort = process.env.DB_PORT;
  const origUser = process.env.DB_USER;
  try {
    process.env.DB_CLIENT = 'postgres';
    delete process.env.DB_PORT;
    delete process.env.DB_USER;
    const pgCfg = buildDbConfigFromEnv();
    assert.equal(pgCfg.client, 'postgres');
    assert.equal(pgCfg.port, 5432);
    assert.equal(pgCfg.user, 'postgres');

    process.env.DB_CLIENT = 'mariadb';
    const mariaCfg = buildDbConfigFromEnv();
    assert.equal(mariaCfg.client, 'mariadb');
    assert.equal(mariaCfg.port, 3306);
    assert.equal(mariaCfg.user, 'fieldops_user');
  } finally {
    if (origClient !== undefined) process.env.DB_CLIENT = origClient;
    else delete process.env.DB_CLIENT;
    if (origPort !== undefined) process.env.DB_PORT = origPort;
    else delete process.env.DB_PORT;
    if (origUser !== undefined) process.env.DB_USER = origUser;
    else delete process.env.DB_USER;
  }

  // 3. Konversi placeholder ? -> $1, $2 (mengabaikan string literal)
  const phSql = convertPlaceholdersToPg("SELECT * FROM users WHERE email = ? AND note = 'apa?' AND aktif = ?");
  assert.equal(phSql, "SELECT * FROM users WHERE email = $1 AND note = 'apa?' AND aktif = $2");

  // 4. Translasi DML runtime (INSERT IGNORE, ON DUPLICATE KEY UPDATE, IFNULL, RETURNING *)
  const upsertSql = translateRuntimeSqlToPg(
    `INSERT INTO stok_jumlah (produk_id, box_id, jumlah) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE jumlah = VALUES(jumlah)`
  );
  assert.match(upsertSql, /ON CONFLICT \(produk_id, box_id\) DO UPDATE SET jumlah = EXCLUDED\.jumlah/i);
  assert.match(upsertSql, /RETURNING \*/i);
  assert.match(upsertSql, /VALUES \(\$1, \$2, \$3\)/);

  const ignoreSql = translateRuntimeSqlToPg(
    `INSERT IGNORE INTO pengaturan (kunci, nilai) VALUES (?, IFNULL(?, 'default'))`
  );
  assert.match(ignoreSql, /^INSERT INTO pengaturan/i);
  assert.match(ignoreSql, /COALESCE\(\$2, 'default'\)/i);
  assert.match(ignoreSql, /ON CONFLICT DO NOTHING/i);

  assert.equal(isWriteDmlQuery('  INSERT INTO box (kode) VALUES (?)'), true);
  assert.equal(isWriteDmlQuery('/* cmt */ -- line\nUPDATE pengaturan SET nilai = ? WHERE kunci = ?'), true);
  assert.equal(isWriteDmlQuery('SELECT * FROM box'), false);

  // 4b. Translasi Upsert Pengaturan (DEMO_MODE): kualifikasi kolom RHS agar tidak ambigu dengan EXCLUDED
  const settingUpsertSql = translateRuntimeSqlToPg(
    `INSERT INTO pengaturan (kunci, nilai, keterangan) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE nilai = VALUES(nilai), keterangan = COALESCE(VALUES(keterangan), keterangan)`
  );
  assert.match(
    settingUpsertSql,
    /ON CONFLICT \(kunci\) DO UPDATE SET nilai = EXCLUDED\.nilai, keterangan = COALESCE\(EXCLUDED\.keterangan, pengaturan\.keterangan\)/i
  );

  // 4c. Target konflik dinamis saat INSERT INTO produk tidak menyertakan kolom id
  const trashRestoreProdukSql = translateRuntimeSqlToPg(
    `INSERT INTO produk (jenis_id, nama, kategori, aktif, is_demo) VALUES (?, ?, ?, 1, ?)
     ON DUPLICATE KEY UPDATE aktif = 1`
  );
  assert.match(trashRestoreProdukSql, /ON CONFLICT \(jenis_id, nama\) DO UPDATE SET aktif = 1/i);

  const backupRestoreProdukSql = translateRuntimeSqlToPg(
    `INSERT INTO produk (id, jenis_id, nama, aktif) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE nama = VALUES(nama), aktif = VALUES(aktif)`
  );
  assert.match(backupRestoreProdukSql, /ON CONFLICT \(id\) DO UPDATE SET nama = EXCLUDED\.nama, aktif = EXCLUDED\.aktif/i);

  // 5. Translasi DDL migrasi (CREATE TABLE + KEY + AUTO_INCREMENT + TINYINT(1) + MODIFY COLUMN + RENAME TABLE)
  const ddlStmts = translateMigrationStatementToPg(`
    CREATE TABLE IF NOT EXISTS \`produk\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`nama\` VARCHAR(120) NOT NULL,
      \`aktif\` TINYINT(1) DEFAULT 1,
      \`updated_at\` DATETIME ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_produk_nama (nama)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  assert.equal(ddlStmts.length, 2);
  assert.match(ddlStmts[0], /id SERIAL PRIMARY KEY/);
  assert.match(ddlStmts[0], /aktif SMALLINT DEFAULT 1/);
  assert.match(ddlStmts[0], /updated_at TIMESTAMP/);
  assert.doesNotMatch(ddlStmts[0], /ENGINE=InnoDB/i);
  assert.doesNotMatch(ddlStmts[0], /ON UPDATE CURRENT_TIMESTAMP/i);
  assert.equal(ddlStmts[1], 'CREATE INDEX IF NOT EXISTS idx_produk_nama ON produk (nama)');

  const modifyNullStmts = translateMigrationStatementToPg(
    'ALTER TABLE transactions MODIFY COLUMN item_id VARCHAR(64) NULL'
  );
  assert.deepEqual(modifyNullStmts, [
    'ALTER TABLE transactions ALTER COLUMN item_id TYPE VARCHAR(64)',
    'ALTER TABLE transactions ALTER COLUMN item_id DROP NOT NULL'
  ]);

  const modifyNotNullStmts = translateMigrationStatementToPg(
    'ALTER TABLE transaksi_detail MODIFY COLUMN jumlah DECIMAL(10,2) NOT NULL DEFAULT 1'
  );
  assert.deepEqual(modifyNotNullStmts, [
    'ALTER TABLE transaksi_detail ALTER COLUMN jumlah TYPE DECIMAL(10,2)',
    'ALTER TABLE transaksi_detail ALTER COLUMN jumlah SET NOT NULL',
    'ALTER TABLE transaksi_detail ALTER COLUMN jumlah SET DEFAULT 1'
  ]);

  const renameStokJumlah = translateMigrationStatementToPg(
    'RENAME TABLE stok_jumlah_v140 TO stok_jumlah'
  );
  assert.deepEqual(renameStokJumlah, [
    'ALTER TABLE stok_jumlah_v140 RENAME TO stok_jumlah',
    'CREATE INDEX IF NOT EXISTS idx_stok_jumlah_is_demo ON stok_jumlah (is_demo)'
  ]);

  // 6. Konflik upsert tabel integrasi tiket & komentar di awal query INSERT
  const ticketConsumeUpsert = translateRuntimeSqlToPg(
    `/* idempotent */ INSERT INTO ticket_consumptions (ticket_id, api_key_id, payload_json)
     VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json)`
  );
  assert.match(ticketConsumeUpsert, /ON CONFLICT \(ticket_id\) DO UPDATE SET payload_json = EXCLUDED\.payload_json/i);
  assert.match(ticketConsumeUpsert, /RETURNING \*/i);

  // 7. Translasi migrasi 16_v1211_ticket_idempotency.sql, 19_v140_remove_tipe_variant.sql, 21, & 22 ke PostgreSQL
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const readMigStmts = (filename: string) => {
    const migPath = path.resolve(currentDir, `../db/migrations/${filename}`);
    const migSql = fs.readFileSync(migPath, 'utf8');
    return migSql
      .replace(/--.*$/gm, '')
      .split(/;\s*(?:\r?\n|$)/)
      .map(s => s.trim())
      .filter(Boolean);
  };

  for (const filename of [
    '16_v1211_ticket_idempotency.sql',
    '19_v140_remove_tipe_variant.sql',
    '21_v142_integration_pg_parity.sql',
    '22_v142_pg_catalog_demo_repair.sql'
  ]) {
    const stmts = readMigStmts(filename);
    assert.ok(stmts.length > 0, `Migrasi ${filename} harus terbaca`);
    for (const stmt of stmts) {
      const translated = translateMigrationStatementToPg(stmt);
      assert.ok(translated.length > 0, `Translasi PG gagal pada ${filename}`);
      for (const pgStmt of translated) {
        assert.doesNotMatch(pgStmt, /\bGROUP_CONCAT\s*\(/i, `${filename}: GROUP_CONCAT harus diterjemahkan ke STRING_AGG`);
        assert.doesNotMatch(pgStmt, /\bSUBSTRING_INDEX\s*\(/i, `${filename}: SUBSTRING_INDEX harus diterjemahkan ke SPLIT_PART`);
        assert.doesNotMatch(pgStmt, /\bJSON_(?:ARRAY|QUOTE|VALID)\s*\(/i, `${filename}: fungsi JSON_* MySQL harus diterjemahkan`);
      }
    }
  }

  // Verifikasi khusus UPDATE ... JOIN + STRING_AGG + SPLIT_PART + BOOL_OR pada migrasi 19
  const mig19UpdateJoin = translateMigrationStatementToPg(`
    UPDATE item i
    JOIN tipe t ON i.tipe_id = t.id
    SET i.produk_id = t.produk_id
    WHERE i.produk_id IS NULL
  `);
  assert.equal(mig19UpdateJoin.length, 1);
  assert.match(mig19UpdateJoin[0], /^UPDATE item i SET produk_id = t\.produk_id FROM tipe t WHERE \(i\.tipe_id = t\.id\) AND \(i\.produk_id IS NULL\)$/i);

  const mig19GroupConcat = translateMigrationStatementToPg(`
    UPDATE produk p
    JOIN (
      SELECT produk_id, SUBSTRING_INDEX(GROUP_CONCAT(sumber_id ORDER BY aktif DESC, id ASC SEPARATOR '|||'), '|||', 1) AS agg_sumber_id
      FROM tipe GROUP BY produk_id
    ) t_agg ON p.id = t_agg.produk_id
    SET p.sumber_id = t_agg.agg_sumber_id
  `);
  assert.match(mig19GroupConcat[0], /SPLIT_PART\(STRING_AGG\(CAST\(sumber_id AS TEXT\), '\|\|\|' ORDER BY aktif DESC, id ASC\), '\|\|\|', 1\)/i);
  assert.match(mig19GroupConcat[0], /^UPDATE produk p SET sumber_id = t_agg\.agg_sumber_id FROM \(/i);

  // Verifikasi translasi IF() & JSON_* pada migrasi 16
  const mig16Select = translateRuntimeSqlToPg(
    `SELECT IF(l.activity_id IS NOT NULL, JSON_ARRAY(l.activity_id), '[]'), JSON_QUOTE(l.message), IF(JSON_VALID(l.items_json), l.items_json, '[]') FROM ticket_integration_logs l`
  );
  assert.match(mig16Select, /CASE WHEN l\.activity_id IS NOT NULL THEN json_build_array\(l\.activity_id\)::text ELSE '\[\]' END/i);
  assert.match(mig16Select, /to_json\(CAST\(l\.message AS TEXT\)\)::text/i);
  assert.match(mig16Select, /TRIM\(COALESCE\(CAST\(l\.items_json AS TEXT\), ''\)\) ~/i);

  // 8. Normalisasi canonical mode_stok lintas variasi database/legacy
  assert.equal(normalizeModeStok('per_id', 'manual'), 'per_id');
  assert.equal(normalizeModeStok('SERIAL', 'scan_sn'), 'per_id');
  assert.equal(normalizeModeStok('quantity', 'tanpa_id'), 'jumlah');
  assert.equal(normalizeModeStok('standard', 'tanpa_id'), 'jumlah');
  assert.equal(normalizeModeStok('ROLL_METER', 'otomatis'), 'roll_meter');
  assert.equal(normalizeModeStok('', 'tanpa_id'), 'jumlah');

  console.log('✅ Semua uji dualDriverPostgresCompat lulus!');
}

runTests().catch((err) => {
  console.error('❌ Uji dualDriverPostgresCompat gagal:', err);
  process.exit(1);
});
