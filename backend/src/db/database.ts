/**
 * Database Connection & Migration Engine
 * FieldOps IT Inventory - MariaDB 11.x Local Driver with Autonomous Development Fallback
 * Strict UTC session timezone (+00:00)
 */

import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { Client as PgClient, Pool as PgPool, types as pgTypes } from 'pg';

pgTypes.setTypeParser(pgTypes.builtins.INT8, (val: string) => {
  const num = Number(val);
  return Number.isSafeInteger(num) ? num : val;
});
import { getErrorMessage } from '../utils/errorUtils';
import { memoryStore } from './memoryStore';
import { persistUsersToSeed, seedMemoryDb } from './memorySeed';
import { runMigrations, splitSqlStatements } from './migrator';
import { handleLegacyMemoryQuery } from './memoryHandlers/legacyMemory';
import { handleAuthMemoryQuery } from './memoryHandlers/authMemory';
import { handleCatalogMemoryQuery } from './memoryHandlers/catalogMemory';
import { handleStockMemoryQuery } from './memoryHandlers/stockMemory';
import { normalizeDbDateToIso } from '../utils/timezone';
import { isWriteDmlQuery, translateRuntimeSqlToPg } from './postgresCompat';

const __dbFilename = fileURLToPath(import.meta.url);
const __dbDirname = path.dirname(__dbFilename);
export const PROJECT_ROOT_DIR = path.resolve(__dbDirname, '../../../');
export const ROOT_ENV_FILE_PATH = path.resolve(PROJECT_ROOT_DIR, '.env');
export const BACKEND_ENV_FILE_PATH = path.resolve(PROJECT_ROOT_DIR, 'backend/.env');

export function loadLayeredEnv(): void {
  // 1. Utama: .env di root proyek
  dotenv.config({ path: ROOT_ENV_FILE_PATH, quiet: true });
  // 2. Fallback baca: backend/.env (hanya mengisi variabel yang belum ada di root/process.env)
  dotenv.config({ path: BACKEND_ENV_FILE_PATH, quiet: true });
}

loadLayeredEnv();

export type DbClientType = 'mariadb' | 'postgres';

export function normalizeDbClient(raw?: string): DbClientType {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'postgres' || val === 'postgresql' || val === 'pg') {
    return 'postgres';
  }
  return 'mariadb';
}

export interface DbConfig {
  client: DbClientType;
  host: string;
  port: number;
  user: string;
  password?: string;
  database: string;
  connectionLimit: number;
  timezone: string;
}

export function buildDbConfigFromEnv(): DbConfig {
  const client = normalizeDbClient(process.env.DB_CLIENT);
  const defaultPort = client === 'postgres' ? 5432 : 3306;
  const defaultUser = client === 'postgres' ? 'postgres' : 'fieldops_user';
  return {
    client,
    host: process.env.DB_HOST || process.env.MARIADB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || process.env.MARIADB_PORT || String(defaultPort), 10) || defaultPort,
    user: process.env.DB_USER || process.env.MARIADB_USER || defaultUser,
    password: process.env.DB_PASSWORD || process.env.MARIADB_PASSWORD || 'fieldops_secret',
    database: process.env.DB_NAME || process.env.MARIADB_DATABASE || 'fieldops_inventory',
    connectionLimit: 10,
    timezone: '+00:00'
  };
}

export const dbConfig: DbConfig = buildDbConfigFromEnv();

let pool: mysql.Pool | null = null;
let pgPool: PgPool | null = null;
let isSqlDbActive = false;
let activeDriver: DbClientType | 'memory' = 'memory';
let dbWasConfigured = false;
let lastDbFallbackReason: string | null = null;
let dbFallbackOccurredAt: string | null = null;

export interface DbConnectionTestResult {
  connected: boolean;
  client: DbClientType;
  latencyMs: number;
  host: string;
  port: number;
  database: string;
  user: string;
  serverVersion?: string;
  tableCount: number;
  missingCoreTables: string[];
  hasCoreTables: boolean;
  error?: string;
}

const CORE_TABLES = ['users', 'jenis', 'produk', 'item', 'stok_jumlah', 'wa_config', 'pengaturan'];

export function getDbRuntimeStatus() {
  return {
    isMariaDbActive: isSqlDbActive,
    isSqlDbActive,
    activeDriver,
    isConfiguredFallback: dbWasConfigured && !isSqlDbActive,
    fallbackReason: lastDbFallbackReason,
    fallbackOccurredAt: dbFallbackOccurredAt,
    client: dbConfig.client,
    host: dbConfig.host,
    port: dbConfig.port,
    database: dbConfig.database,
    user: dbConfig.user
  };
}

export async function testDatabaseConnection(override?: Partial<DbConfig>): Promise<DbConnectionTestResult> {
  const base = buildDbConfigFromEnv();
  const effectiveClient = override?.client ? normalizeDbClient(override.client) : base.client;
  const effective: DbConfig = {
    ...base,
    ...(override || {}),
    client: effectiveClient
  };
  const startedAt = Date.now();

  if (effective.client === 'postgres') {
    const pgClient = new PgClient({
      host: effective.host,
      port: effective.port,
      user: effective.user,
      password: effective.password,
      database: effective.database,
      connectionTimeoutMillis: 5000
    });
    try {
      await pgClient.connect();
      await pgClient.query("SET TIME ZONE 'UTC'");
      const verRes = await pgClient.query<{ version: string }>('SELECT version() AS version');
      const serverVersion = verRes.rows[0]?.version ? String(verRes.rows[0].version) : undefined;
      const tableRes = await pgClient.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
      );
      const tableNames = tableRes.rows.map((r) => String(r.tablename || '').toLowerCase());
      const missingCoreTables = CORE_TABLES.filter((t) => !tableNames.includes(t));

      return {
        connected: true,
        client: 'postgres',
        latencyMs: Date.now() - startedAt,
        host: effective.host,
        port: effective.port,
        database: effective.database,
        user: effective.user,
        serverVersion,
        tableCount: tableNames.length,
        missingCoreTables,
        hasCoreTables: missingCoreTables.length === 0
      };
    } catch (err: unknown) {
      return {
        connected: false,
        client: 'postgres',
        latencyMs: Date.now() - startedAt,
        host: effective.host,
        port: effective.port,
        database: effective.database,
        user: effective.user,
        tableCount: 0,
        missingCoreTables: [...CORE_TABLES],
        hasCoreTables: false,
        error: getErrorMessage(err, 'Gagal terhubung ke server PostgreSQL.')
      };
    } finally {
      await pgClient.end().catch(() => {});
    }
  }

  let conn: mysql.Connection | null = null;
  try {
    conn = await mysql.createConnection({
      host: effective.host,
      port: effective.port,
      user: effective.user,
      password: effective.password,
      database: effective.database,
      connectTimeout: 5000,
      timezone: '+00:00'
    });
    await conn.ping();
    const [verRows] = await conn.query('SELECT VERSION() AS version');
    const serverVersion = Array.isArray(verRows) && verRows[0] ? String((verRows[0] as { version?: string }).version || '') : undefined;
    const [tableRows] = await conn.query('SHOW TABLES');
    const tableNames = Array.isArray(tableRows)
      ? tableRows.map((row) => String(Object.values(row as Record<string, unknown>)[0] || '').toLowerCase())
      : [];
    const missingCoreTables = CORE_TABLES.filter((t) => !tableNames.includes(t));

    return {
      connected: true,
      client: 'mariadb',
      latencyMs: Date.now() - startedAt,
      host: effective.host,
      port: effective.port,
      database: effective.database,
      user: effective.user,
      serverVersion,
      tableCount: tableNames.length,
      missingCoreTables,
      hasCoreTables: missingCoreTables.length === 0
    };
  } catch (err: unknown) {
    return {
      connected: false,
      client: 'mariadb',
      latencyMs: Date.now() - startedAt,
      host: effective.host,
      port: effective.port,
      database: effective.database,
      user: effective.user,
      tableCount: 0,
      missingCoreTables: [...CORE_TABLES],
      hasCoreTables: false,
      error: getErrorMessage(err, 'Gagal terhubung ke server MariaDB.')
    };
  } finally {
    if (conn) {
      await conn.end().catch(() => {});
    }
  }
}

export async function testMariaDbConnection(override?: Partial<DbConfig>): Promise<DbConnectionTestResult> {
  return testDatabaseConnection(override);
}

export async function reloadDatabasePool(
  override?: Partial<DbConfig>
): Promise<{ isMariaDb: boolean; activeDriver: DbClientType | 'memory' }> {
  const refreshed = {
    ...buildDbConfigFromEnv(),
    ...(override || {})
  };
  Object.assign(dbConfig, refreshed);

  if (pool) {
    const oldPool = pool;
    pool = null;
    await oldPool.end().catch(() => {});
  }
  if (pgPool) {
    const oldPgPool = pgPool;
    pgPool = null;
    await oldPgPool.end().catch(() => {});
  }

  return initDatabase();
}

const DATE_COLUMNS = new Set([
  'waktu',
  'occurred_at',
  'recorded_at',
  'created_at',
  'updated_at',
  'dibuat_pada',
  'diproses_pada',
  'taken_at',
  'returned_at',
  'diperbarui_pada',
  'dihapus_pada',
  'purge_setelah',
  'expires_at',
  'used_at',
  'dicabut_pada',
  'aktivitas_terakhir',
  'kedaluwarsa_mutlak',
  'last_used_at',
  'opened_at'
]);

function normalizeRowDates<T>(rows: T): T {
  if (!Array.isArray(rows)) return rows;
  return rows.map((row: unknown) => {
    if (!row || typeof row !== 'object') return row;
    const out: Record<string, unknown> = { ...(row as Record<string, unknown>) };
    for (const key of Object.keys(out)) {
      const val = out[key];
      if (val instanceof Date) {
        out[key] = val.toISOString();
      } else if (DATE_COLUMNS.has(key) && typeof val === 'string' && val.trim() !== '') {
        const iso = normalizeDbDateToIso(val);
        if (iso) out[key] = iso;
      }
    }
    return out;
  }) as unknown as T;
}

function buildPgWriteResult(rows: Array<Record<string, unknown>>, rowCount: number | null): {
  insertId?: number;
  id?: number;
  affectedRows: number;
} {
  const firstId = rows[0]?.id;
  const numericId = firstId !== undefined && firstId !== null ? Number(firstId) : undefined;
  return {
    insertId: Number.isFinite(numericId) ? numericId : undefined,
    id: Number.isFinite(numericId) ? numericId : undefined,
    affectedRows: rowCount ?? 0
  };
}

const PG_SERIAL_TABLES = [
  'jenis',
  'produk',
  'atribut',
  'atribut_opsi',
  'transaksi_detail',
  'transaksi_audit_trail',
  'wa_alert_logs'
] as const;

export async function syncPostgresSequences(overridePool?: PgPool): Promise<void> {
  const targetPool = overridePool ?? (isSqlDbActive && activeDriver === 'postgres' ? pgPool : null);
  if (!targetPool) return;

  for (const table of PG_SERIAL_TABLES) {
    try {
      await targetPool.query(
        `SELECT setval(
           pg_get_serial_sequence($1, 'id'),
           GREATEST(COALESCE((SELECT MAX(id) FROM ${table}), 0), 1),
           EXISTS (SELECT 1 FROM ${table})
         )`,
        [table]
      );
    } catch {
      // Abaikan bila tabel atau sequence tidak ada di instalasi tertentu
    }
  }
}

/**
 * Inisialisasi Database & Eksekusi Migrasi Skema (Dual-Driver: MariaDB / PostgreSQL)
 */
export async function initDatabase(options?: {
  forceMemory?: boolean;
}): Promise<{ isMariaDb: boolean; activeDriver: DbClientType | 'memory' }> {
  if (options?.forceMemory) {
    isSqlDbActive = false;
    activeDriver = 'memory';
    dbWasConfigured = false;
    lastDbFallbackReason = null;
    dbFallbackOccurredAt = null;
    await seedMemoryDb();
    try {
      const { DataConsolidationService } = await import('../services/dataConsolidationService');
      await DataConsolidationService.consolidateAll();
      const { SnModeMigrationService } = await import('../services/snModeMigrationService');
      await SnModeMigrationService.migrateLegacyModes();
    } catch (migErr: unknown) {
      console.warn('[FieldOps Database] Warning saat konsolidasi data lokal:', getErrorMessage(migErr));
    }
    return { isMariaDb: false, activeDriver: 'memory' };
  }

  dbWasConfigured = true;

  if (dbConfig.client === 'postgres') {
    try {
      const testPgPool = new PgPool({
        host: dbConfig.host,
        port: dbConfig.port,
        user: dbConfig.user,
        password: dbConfig.password,
        database: dbConfig.database,
        max: dbConfig.connectionLimit,
        connectionTimeoutMillis: 5000
      });
      testPgPool.on('connect', (client) => {
        void client.query("SET TIME ZONE 'UTC'");
      });
      const client = await testPgPool.connect();
      await client.query("SET TIME ZONE 'UTC'");
      await client.query('SELECT 1');
      client.release();

      pgPool = testPgPool;
      pool = null;
      isSqlDbActive = true;
      activeDriver = 'postgres';
      lastDbFallbackReason = null;
      dbFallbackOccurredAt = null;
      console.log(`[FieldOps Database] Terhubung ke PostgreSQL (UTC) di ${dbConfig.host}:${dbConfig.port}/${dbConfig.database}`);

      await runMigrations({ client: 'postgres', pool: pgPool });

      try {
        const { DataConsolidationService } = await import('../services/dataConsolidationService');
        await DataConsolidationService.consolidateAll();
        const { SnModeMigrationService } = await import('../services/snModeMigrationService');
        await SnModeMigrationService.migrateLegacyModes();
      } catch (migErr: unknown) {
        console.warn('[FieldOps Database] Warning saat konsolidasi data:', getErrorMessage(migErr));
      }

      return { isMariaDb: true, activeDriver: 'postgres' };
    } catch (err: unknown) {
      lastDbFallbackReason = getErrorMessage(err, 'Gagal terhubung ke PostgreSQL.');
      dbFallbackOccurredAt = new Date().toISOString();
      console.warn(`[FieldOps Database] PostgreSQL (${dbConfig.host}:${dbConfig.port}) belum terhubung (${lastDbFallbackReason}). Mengaktifkan adapter lokal mandiri (UTC).`);
      isSqlDbActive = false;
      activeDriver = 'memory';
      await seedMemoryDb();

      try {
        const { DataConsolidationService } = await import('../services/dataConsolidationService');
        await DataConsolidationService.consolidateAll();
        const { SnModeMigrationService } = await import('../services/snModeMigrationService');
        await SnModeMigrationService.migrateLegacyModes();
      } catch (migErr: unknown) {
        console.warn('[FieldOps Database] Warning saat konsolidasi data lokal:', getErrorMessage(migErr));
      }

      return { isMariaDb: false, activeDriver: 'memory' };
    }
  }

  try {
    const testPool = mysql.createPool({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
      database: dbConfig.database,
      connectionLimit: dbConfig.connectionLimit,
      timezone: dbConfig.timezone
    });
    testPool.on('connection', (connection) => {
      connection.query("SET time_zone = '+00:00'");
    });
    const conn = await testPool.getConnection();
    await conn.query("SET time_zone = '+00:00'");
    await conn.ping();
    conn.release();
    pool = testPool;
    pgPool = null;
    isSqlDbActive = true;
    activeDriver = 'mariadb';
    lastDbFallbackReason = null;
    dbFallbackOccurredAt = null;
    console.log(`[FieldOps Database] Terhubung ke MariaDB (UTC +00:00, Strict TIMESTAMP SQL Compat v1.2.6) di ${dbConfig.host}:${dbConfig.port}/${dbConfig.database}`);

    // Jalankan migrasi file skema berversi
    await runMigrations({ client: 'mariadb', pool });

    // Konsolidasi & backup data historis ke model tunggal secara idempotent
    try {
      const { DataConsolidationService } = await import('../services/dataConsolidationService');
      await DataConsolidationService.consolidateAll();
      const { SnModeMigrationService } = await import('../services/snModeMigrationService');
      await SnModeMigrationService.migrateLegacyModes();
    } catch (migErr: unknown) {
      console.warn('[FieldOps Database] Warning saat konsolidasi data:', getErrorMessage(migErr));
    }

    return { isMariaDb: true, activeDriver: 'mariadb' };
  } catch (err: unknown) {
    lastDbFallbackReason = getErrorMessage(err, 'Gagal terhubung ke MariaDB.');
    dbFallbackOccurredAt = new Date().toISOString();
    console.warn(`[FieldOps Database] MariaDB (${dbConfig.host}:${dbConfig.port}) belum terhubung (${lastDbFallbackReason}). Mengaktifkan adapter lokal mandiri (UTC).`);
    isSqlDbActive = false;
    activeDriver = 'memory';
    await seedMemoryDb();

    try {
      const { DataConsolidationService } = await import('../services/dataConsolidationService');
      await DataConsolidationService.consolidateAll();
      const { SnModeMigrationService } = await import('../services/snModeMigrationService');
      await SnModeMigrationService.migrateLegacyModes();
    } catch (migErr: unknown) {
      console.warn('[FieldOps Database] Warning saat konsolidasi data lokal:', getErrorMessage(migErr));
    }

    return { isMariaDb: false, activeDriver: 'memory' };
  }
}

/**
 * MariaDB tidak mendukung sintaks `FOR UPDATE OF <alias>`.
 * Saat driver aktif adalah MariaDB, konversi ke `FOR UPDATE` standar tanpa mengubah query PostgreSQL.
 */
export function normalizeSqlForMariaDb(sql: string): string {
  return sql.replace(
    /\bFOR\s+UPDATE\s+OF\s+[a-zA-Z_][a-zA-Z0-9_.]*(?:\s*,\s*[a-zA-Z_][a-zA-Z0-9_.]*)*(?=\s*(?:;|$))/gi,
    'FOR UPDATE'
  );
}

/**
 * Unified Query Executor
 */
export async function executeQuery<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (isSqlDbActive && activeDriver === 'postgres' && pgPool) {
    const pgSql = translateRuntimeSqlToPg(sql);
    const res = await pgPool.query<Record<string, unknown>>(pgSql, params);
    if (isWriteDmlQuery(sql)) {
      return buildPgWriteResult(res.rows, res.rowCount) as unknown as T[];
    }
    return normalizeRowDates(res.rows) as T[];
  }

  if (isSqlDbActive && activeDriver === 'mariadb' && pool) {
    const mariaSql = normalizeSqlForMariaDb(sql);
    const [rows] = await pool.query(mariaSql, params);
    return normalizeRowDates(rows) as T[];
  }

  return runMemoryQuery(sql, params);
}

export interface DbTxConnection {
  query: <T = any>(sql: string, params?: unknown[]) => Promise<T>;
}

/**
 * Transaksi Atomik Database Wrapper
 */
export async function runTransaction<T>(
  callback: (conn: DbTxConnection) => Promise<T>
): Promise<T> {
  if (isSqlDbActive && activeDriver === 'postgres' && pgPool) {
    const client = await pgPool.connect();
    await client.query("SET TIME ZONE 'UTC'");
    await client.query('BEGIN');
    try {
      const result = await callback({
        query: async <R = any>(sql: string, params: unknown[] = []): Promise<R> => {
          const pgSql = translateRuntimeSqlToPg(sql);
          const res = await client.query<Record<string, unknown>>(pgSql, params);
          if (isWriteDmlQuery(sql)) {
            return buildPgWriteResult(res.rows, res.rowCount) as unknown as R;
          }
          return normalizeRowDates(res.rows) as unknown as R;
        }
      });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  if (isSqlDbActive && activeDriver === 'mariadb' && pool) {
    const conn = await pool.getConnection();
    await conn.query("SET time_zone = '+00:00'");
    await conn.beginTransaction();
    try {
      const result = await callback({
        query: async <R = any>(sql: string, params?: unknown[]): Promise<R> => {
          const mariaSql = normalizeSqlForMariaDb(sql);
          const [res] = await conn.query(mariaSql, params);
          return normalizeRowDates(res) as R;
        }
      });
      await conn.commit();
      return result;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  }

  // In-memory atomic block
  return await callback({
    query: async (sql, params) => runMemoryQuery(sql, params || [])
  });
}

const MEMORY_HANDLERS = [
  handleAuthMemoryQuery,
  handleCatalogMemoryQuery,
  handleStockMemoryQuery,
  handleLegacyMemoryQuery
];

/**
 * Memory query router for preview development
 */
function runMemoryQuery(sql: string, params: unknown[]): any {
  if (memoryStore.users.size === 0) {
    seedMemoryDb();
  }
  const cleanSql = sql.trim();
  const upper = cleanSql.replace(/\s+/g, ' ').toUpperCase();

  for (const handler of MEMORY_HANDLERS) {
    const result = handler(cleanSql, upper, params);
    if (result !== undefined) {
      return result;
    }
  }

  return [];
}

export { memoryStore, persistUsersToSeed, splitSqlStatements };
