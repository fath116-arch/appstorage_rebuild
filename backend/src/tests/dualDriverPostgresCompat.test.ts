/**
 * Dual-Driver & PostgreSQL Compatibility Layer Tests
 */

import assert from 'node:assert/strict';
import { buildDbConfigFromEnv, normalizeDbClient } from '../db/database';
import {
  convertPlaceholdersToPg,
  isWriteDmlQuery,
  translateMigrationStatementToPg,
  translateRuntimeSqlToPg
} from '../db/postgresCompat';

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
  assert.equal(isWriteDmlQuery('SELECT * FROM box'), false);

  // 5. Translasi DDL migrasi (CREATE TABLE + KEY + AUTO_INCREMENT + TINYINT(1))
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

  console.log('✅ Semua uji dualDriverPostgresCompat lulus!');
}

runTests().catch((err) => {
  console.error('❌ Uji dualDriverPostgresCompat gagal:', err);
  process.exit(1);
});
