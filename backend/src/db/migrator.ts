/**
 * SQL Migration Runner & Statement Splitter
 */

import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getErrorMessage } from '../utils/errorUtils';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIGRATION_FILES = [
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
  '20_v142_demo_mode_sandbox_complete.sql'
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

/**
 * Menjalankan migrasi SQL berurutan (idempoten, mencatat histori di _schema_migrations)
 */
export async function runMigrations(dbPool: mysql.Pool): Promise<void> {
  const migrationsDir = path.join(__dirname, 'migrations');

  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      name VARCHAR(120) PRIMARY KEY,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [appliedRows] = await dbPool.query('SELECT name FROM _schema_migrations');
  const appliedSet = new Set<string>(
    Array.isArray(appliedRows) ? appliedRows.map((r: any) => String(r.name)) : []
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
          !message.includes('Duplicate foreign key constraint')
        ) {
          console.warn(`[Migration Warning] ${file}: ${message}`);
        }
      }
    }

    await dbPool.query('INSERT IGNORE INTO _schema_migrations (name) VALUES (?)', [file]);
    console.log(`[FieldOps Migration] Berhasil menjalankan: ${file}`);
  }
}
