/**
 * SQL Migration Runner & Statement Splitter
 */

import mysql from 'mysql2/promise';
import type { Pool as PgPool } from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getErrorMessage } from '../utils/errorUtils';
import { translateMigrationStatementToPg } from './postgresCompat';
import { syncPostgresSequences } from './database';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const MIGRATION_FILES = [
  '01_auth_schema.sql',
  '02_inventory_schema.sql',
  '03_audit_trail_schema.sql',
  '04_v2_foundation_schema.sql',
  '05_v2_catalog_schema.sql',
  '06_v2_stock_schema.sql',
  '07_v2_request_schema.sql',
  '08_v125_paket4_schema.sql',
  '09_v125_paket6_wa_alert.sql',
  '10_v2_unify_stock_and_sessions.sql',
  '11_drop_transactions_item_id_fk.sql',
  '12_unify_single_model_and_wib.sql',
  '13_purchase_wa4_and_report_config.sql',
  '14_v128_rbac_wa2_and_features.sql',
  '15_v1210_ticket_integration_logs.sql',
  '16_v1211_ticket_integration_enhancements.sql',
  '16_v1211_ticket_idempotency.sql',
  '17_v1310_cable_roll_meter.sql',
  '18_v1315_demo_mode_isolation.sql',
  '19_v140_remove_tipe_variant.sql',
  '20_v142_demo_mode_sandbox_complete.sql',
  '21_v142_integration_pg_parity.sql',
  '22_v142_session_hardening.sql',
  '23_v142_integration_log_upgrade.sql',
  '24_v151_simplify_sn_modes.sql',
  '25_password_reset_otp.sql',
  '26_drop_legacy_sessions_table.sql',
  '27_stock_non_negative_constraints.sql'
];

/**
 * Helper memecah pernyataan SQL dengan aman tanpa merusak semicolon di dalam kutipan string
 */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const prevChar = i > 0 ? sql[i - 1] : '';

    if (char === "'" && !inDoubleQuote && !inBacktick && prevChar !== '\\') {
      inSingleQuote = !inSingleQuote;
    } else if (char === '"' && !inSingleQuote && !inBacktick && prevChar !== '\\') {
      inDoubleQuote = !inDoubleQuote;
    } else if (char === '`' && !inSingleQuote && !inDoubleQuote && prevChar !== '\\') {
      inBacktick = !inBacktick;
    }

    if (char === ';' && !inSingleQuote && !inDoubleQuote && !inBacktick) {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push(trimmed);
      }
      current = '';
    } else {
      current += char;
    }
  }

  const remainder = current.trim();
  if (remainder.length > 0) {
    statements.push(remainder);
  }

  return statements;
}

export type MigrationDbTarget =
  | { client: 'mariadb'; pool: mysql.Pool }
  | { client: 'postgres'; pool: PgPool };

/**
 * Menjalankan migrasi SQL berurutan (idempoten, mencatat histori di _schema_migrations)
 * Mendukung dual-driver MariaDB dan PostgreSQL.
 */
export async function runMigrations(target: MigrationDbTarget | mysql.Pool): Promise<void> {
  const normalizedTarget: MigrationDbTarget =
    'client' in target ? target : { client: 'mariadb', pool: target };
  const migrationsDir = path.join(__dirname, 'migrations');

  if (normalizedTarget.client === 'postgres') {
    await runPostgresMigrations(normalizedTarget.pool, migrationsDir);
    return;
  }

  const dbPool = normalizedTarget.pool;
  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      name VARCHAR(120) PRIMARY KEY,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [appliedRows] = await dbPool.query('SELECT name FROM _schema_migrations');
  const appliedSet = new Set<string>(
    Array.isArray(appliedRows)
      ? appliedRows.map((r) => String((r as { name?: unknown }).name ?? ''))
      : []
  );

  // Deteksi jika DB sudah berada di skema v1.4.0 sebelum _schema_migrations dibuat
  const [tipeTableRows] = await dbPool.query("SHOW TABLES LIKE 'tipe'");
  const hasTipeTable = Array.isArray(tipeTableRows) && tipeTableRows.length > 0;
  let hasProdukModeStok = false;
  try {
    const [colRows] = await dbPool.query("SHOW COLUMNS FROM produk LIKE 'mode_stok'");
    hasProdukModeStok = Array.isArray(colRows) && colRows.length > 0;
  } catch {
    hasProdukModeStok = false;
  }
  const alreadyV140 = !hasTipeTable && hasProdukModeStok;

  for (const file of MIGRATION_FILES) {
    if (appliedSet.has(file)) {
      continue;
    }

    if (alreadyV140 && file <= '19_v140_remove_tipe_variant.sql') {
      await dbPool.query('INSERT IGNORE INTO _schema_migrations (name) VALUES (?)', [file]);
      continue;
    }

    const filePath = path.join(migrationsDir, file);
    if (!fs.existsSync(filePath)) continue;

    const sql = fs.readFileSync(filePath, 'utf-8');
    const statements = splitSqlStatements(sql);

    for (const statement of statements) {
      try {
        await dbPool.query(statement);
      } catch (e: unknown) {
        const message = getErrorMessage(e, '');
        if (
          !message.includes('Duplicate key name') &&
          !message.includes('Duplicate column name') &&
          !message.includes("Can't DROP") &&
          !message.includes('check that column/key exists') &&
          !message.includes('Duplicate foreign key constraint') &&
          !message.includes('Duplicate CHECK constraint') &&
          !message.includes('already exists')
        ) {
          console.warn(`[Migration Warning] ${file}: ${message}`);
        }
      }
    }

    await dbPool.query('INSERT IGNORE INTO _schema_migrations (name) VALUES (?)', [file]);
    console.log(`[FieldOps Migration] Berhasil menjalankan: ${file}`);
  }
}

async function runPostgresMigrations(pgPool: PgPool, migrationsDir: string): Promise<void> {
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      name VARCHAR(120) PRIMARY KEY,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const appliedRes = await pgPool.query<{ name: string }>('SELECT name FROM _schema_migrations');
  const appliedSet = new Set<string>(appliedRes.rows.map((r) => String(r.name)));

  // Jika tabel inti v1.4 belum lengkap (mis. akibat migrasi gagal sebelumnya), izinkan migrasi ulang secara idempoten
  const coreCheckRes = await pgPool.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('produk', 'item', 'stok_jumlah')"
  );
  if (coreCheckRes.rows.length < 3 && appliedSet.size > 0) {
    await pgPool.query('DELETE FROM _schema_migrations');
    appliedSet.clear();
  }

  const tipeRes = await pgPool.query<{ exists: boolean }>(
    `SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'tipe'
    ) AS exists`
  );
  const hasTipeTable = Boolean(tipeRes.rows[0]?.exists);

  const colRes = await pgPool.query<{ exists: boolean }>(
    `SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'produk' AND column_name = 'mode_stok'
    ) AS exists`
  );
  const hasProdukModeStok = Boolean(colRes.rows[0]?.exists);
  const alreadyV140 = !hasTipeTable && hasProdukModeStok;

  for (const file of MIGRATION_FILES) {
    if (appliedSet.has(file)) {
      continue;
    }

    if (alreadyV140 && file <= '19_v140_remove_tipe_variant.sql') {
      await pgPool.query(
        'INSERT INTO _schema_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
        [file]
      );
      continue;
    }

    const filePath = path.join(migrationsDir, file);
    if (!fs.existsSync(filePath)) continue;

    const sql = fs.readFileSync(filePath, 'utf-8');
    const statements = splitSqlStatements(sql);

    for (const statement of statements) {
      const pgStatements = translateMigrationStatementToPg(statement);
      for (const pgStmt of pgStatements) {
        try {
          await pgPool.query(pgStmt);
        } catch (e: unknown) {
          const message = getErrorMessage(e, '');
          if (
            !message.includes('already exists') &&
            !message.includes('does not exist') &&
            !message.includes('duplicate key value')
          ) {
            console.warn(`[Migration Warning PG] ${file}: ${message}`);
          }
        }
      }
    }

    await pgPool.query(
      'INSERT INTO _schema_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
      [file]
    );
    console.log(`[FieldOps Migration PG] Berhasil menjalankan: ${file}`);
  }

  await syncPostgresSequences(pgPool);
}
