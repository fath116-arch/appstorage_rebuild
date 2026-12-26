/**
 * Activity Log & Canonical Transaction Ledger Service (Append-Only)
 * FieldOps IT v1.4.0 Produk-Only Model — Single Unified Ledger
 * Mencatat seluruh mutasi & aktivitas dengan UTC storage, WIB AKT-YYYYMMDD-NNNN ID,
 * pemisahan actor vs recorded_by, occurred_at vs recorded_at, serta koreksi teraudit.
 */

import crypto from 'crypto';
import { DbTxConnection, executeQuery, getDbRuntimeStatus, runTransaction } from '../db/database';
import { demoModeSqlPredicate, getActiveDemoFlag, isDemoModeEnabled } from '../utils/demoMode';
import { canActOnBehalf } from '../utils/permissions';
import {
  getWibCompactDate,
  normalizeDbDateToIso,
  toMysqlUtcDatetime,
  toMysqlUtcSeconds,
  validateOccurredAt
} from '../utils/timezone';

export interface ActivityDetailInput {
  produk_id?: number | null;
  item_id?: string | null;
  kode_id?: string | null;
  nama_snapshot: string;
  jumlah?: number;
  status_sebelum?: string | null;
  status_sesudah?: string | null;
}

export interface CreateActivityInput {
  aksi: string;
  pelaku_id: string;
  actor_id?: string | null;
  actor_nama?: string | null;
  recorded_by_id?: string | null;
  recorded_by_nama?: string | null;
  recorded_by_role?: string | null;
  on_behalf_reason?: string | null;
  occurred_at?: string | Date | null;
  penyetuju_id?: string | null;
  correction_of_id?: string | null;
  reference_type?: string | null;
  reference_number?: string | null;
  recipient_destination?: string | null;
  qty_total?: number;
  tipe_mutasi?: 'MASUK' | 'KELUAR' | 'TRANSFER' | 'SYSTEM' | null;
  box_asal?: string | null;
  box_tujuan?: string | null;
  catatan?: string | null;
  source?: string | null;
  external_ref?: string | null;
  cable_produk_id?: number | null;
  on_behalf_of_user_id?: string | null;
  tx_status?: 'AKTIF' | 'DIBATALKAN';
  stok_minus?: number | boolean;
  deficit_meters?: number;
  requested_meters?: number | null;
  active_ticket_key?: string | null;
  is_demo?: number | boolean;
  details?: ActivityDetailInput[];
}

interface ActivityIdRow {
  id_aktivitas: string;
}

interface UserNameRow {
  id: string;
  name: string;
  role?: string;
}

export const USER_AUTH_ACTIONS = [
  'login',
  'logout'
] as const;

export const USER_SESSION_ACTIONS = [
  'cabut_sesi_otomatis',
  'deteksi_token_reuse',
  'cabut_sesi_mandiri',
  'cabut_seluruh_sesi_mandiri',
  'cabut_sesi_admin',
  'cabut_seluruh_sesi_admin'
] as const;

export const USER_ACCOUNT_ACTIONS = [
  'buat_akun',
  'setujui_akun',
  'tolak_akun',
  'ubah_status_akun',
  'ubah_akses_fitur',
  'reset_sandi',
  'ubah_nomor_wa',
  'hapus_akun'
] as const;

export const USER_ACTIVITY_ACTIONS = [
  ...USER_AUTH_ACTIONS,
  ...USER_SESSION_ACTIONS,
  ...USER_ACCOUNT_ACTIONS
] as const;

export type UserActivityCategory = 'auth' | 'session' | 'account';

export function getUserActivityCategory(aksi: string): UserActivityCategory {
  if ((USER_AUTH_ACTIONS as readonly string[]).includes(aksi)) return 'auth';
  if ((USER_SESSION_ACTIONS as readonly string[]).includes(aksi)) return 'session';
  return 'account';
}

export interface ActivityLogRow {
  id: string;
  id_aktivitas: string;
  aksi: string;
  pelaku_id: string;
  nama_pelaku?: string | null;
  username_pelaku?: string | null;
  role_pelaku?: string | null;
  actor_id?: string | null;
  actor_nama?: string | null;
  recorded_by_id?: string | null;
  recorded_by_nama?: string | null;
  is_on_behalf?: boolean | number;
  on_behalf_reason?: string | null;
  occurred_at?: string | null;
  recorded_at?: string | null;
  penyetuju_id?: string | null;
  nama_penyetuju?: string | null;
  correction_of_id?: string | null;
  reference_type?: string | null;
  reference_number?: string | null;
  recipient_destination?: string | null;
  qty_total?: number;
  tipe_mutasi?: string | null;
  box_asal?: string | null;
  box_tujuan?: string | null;
  catatan?: string | null;
  source?: string | null;
  external_ref?: string | null;
  cable_produk_id?: number | null;
  on_behalf_of_user_id?: string | null;
  tx_status?: string | null;
  stok_minus?: number | boolean;
  deficit_meters?: number | null;
  requested_meters?: number | null;
  active_ticket_key?: string | null;
  waktu: string;
  total_items: number;
}

export interface ActivityDetailRow {
  id: number;
  transaksi_id: string;
  produk_id?: number | null;
  item_id?: string | null;
  kode_id?: string | null;
  nama_snapshot: string;
  jumlah: number;
  status_sebelum?: string | null;
  status_sesudah?: string | null;
}

export interface CanonicalTransactionView {
  id: string;
  id_aktivitas: string;
  aksi: string;
  type: 'IN' | 'OUT' | 'TRANSFER' | 'SYSTEM';
  tipe_mutasi: 'MASUK' | 'KELUAR' | 'TRANSFER' | 'SYSTEM';
  item_id: string;
  produk_id?: number | null;
  item_name: string;
  item_sku: string;
  item_unit: string;
  nama_barang: string;
  sku: string;
  satuan: string;
  quantity: number;
  qty_total: number;
  sub_info?: string | null;
  meter_total?: number | null;
  is_cable?: boolean;
  detail_unit?: string;
  reference_type: string;
  reference_number: string;
  recipient_destination: string;
  user_id: string;
  performed_by: string;
  pelaku_id: string;
  actor_id: string;
  actor_nama: string;
  recorded_by_id: string;
  recorded_by_nama: string;
  is_on_behalf: boolean;
  on_behalf_reason?: string | null;
  occurred_at: string;
  recorded_at: string;
  created_at: string;
  waktu: string;
  correction_of_id?: string | null;
  box_asal?: string | null;
  box_tujuan?: string | null;
  notes?: string | null;
  catatan?: string | null;
  details: ActivityDetailRow[];
}

const ROLL_CABLE_ACTIONS = new Set([
  'tambah_roll_kabel',
  'keluar_roll_kabel',
  'migrasi_kabel_legacy'
]);

const METER_CABLE_ACTIONS = new Set([
  'pemakaian_kabel',
  'batal_pemakaian_kabel',
  'koreksi_roll_kabel'
]);

function formatMetersLabel(meters: number): string {
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(Number(meters || 0))} m`;
}

function inferTipeMutasi(aksi: string): 'MASUK' | 'KELUAR' | 'TRANSFER' | 'SYSTEM' {
  switch (aksi) {
    case 'tambah_item':
    case 'tambah_item_massal':
    case 'tambah_stok_jumlah':
    case 'tambah_roll_kabel':
    case 'migrasi_kabel_legacy':
    case 'restore_item':
    case 'saldo_awal':
    case 'kembali_alat':
      return 'MASUK';
    case 'barang_keluar':
    case 'barang_keluar_jumlah':
    case 'barang_keluar_massal':
    case 'keluar_roll_kabel':
    case 'pemakaian_kabel':
      return 'KELUAR';
    case 'pindah_box':
      return 'TRANSFER';
    default:
      return 'SYSTEM';
  }
}

function mapMutasiToLegacyType(tipeMutasi: string, aksi: string): 'IN' | 'OUT' | 'TRANSFER' | 'SYSTEM' {
  const m = (tipeMutasi || inferTipeMutasi(aksi)).toUpperCase();
  if (m === 'MASUK') return 'IN';
  if (m === 'KELUAR') return 'OUT';
  if (m === 'TRANSFER') return 'TRANSFER';
  return 'SYSTEM';
}

const MAX_ACTIVITY_ID_RETRIES = 10;

function isDuplicateActivityIdError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; errno?: unknown; constraint?: unknown; message?: unknown; detail?: unknown };
  const code = String(e.code || '').toUpperCase();
  const errno = Number(e.errno || 0);
  const constraint = String(e.constraint || '').toLowerCase();
  const message = String(e.message || '').toLowerCase();
  const detail = String(e.detail || '').toLowerCase();

  const isUniqueViolation =
    code === '23505' ||
    code === 'ER_DUP_ENTRY' ||
    errno === 1062 ||
    message.includes('unique constraint') ||
    message.includes('duplicate key') ||
    message.includes('duplicate entry');

  if (!isUniqueViolation) return false;
  return (
    constraint.includes('id_aktivitas') ||
    message.includes('id_aktivitas') ||
    message.includes('transaksi_id_aktivitas_key') ||
    detail.includes('id_aktivitas')
  );
}

function parseActivitySequence(idAktivitas: string): number {
  const parts = idAktivitas.split('-');
  const parsed = parseInt(parts[2] || '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export class ActivityLogService {
  /**
   * Menghasilkan ID Aktivitas unik format AKT-YYYYMMDD-NNNN berdasarkan tanggal kalender WIB.
   * Wajib menerima koneksi transaksi (conn) saat dipanggil dari dalam runTransaction agar
   * baris yang belum di-commit pada transaksi yang sama ikut terbaca (terutama di PostgreSQL).
   */
  static async generateActivityId(conn?: DbTxConnection, minSeq = 1): Promise<string> {
    const wibDate = getWibCompactDate(new Date());
    const prefix = `AKT-${wibDate}-`;
    const dbStatus = getDbRuntimeStatus();

    if (conn && dbStatus.isSqlDbActive && dbStatus.activeDriver === 'postgres') {
      // Serialisasi per tanggal WIB dalam lingkup transaksi; otomatis dilepas saat COMMIT/ROLLBACK.
      await conn.query('SELECT pg_advisory_xact_lock(hashtext(CAST(? AS TEXT)))', [prefix]);
    }

    const sql = `SELECT id_aktivitas FROM transaksi
       WHERE id_aktivitas LIKE ?
       ORDER BY LENGTH(id_aktivitas) DESC, id_aktivitas DESC LIMIT 1`;
    const rows = conn
      ? await conn.query<ActivityIdRow[]>(sql, [`${prefix}%`])
      : await executeQuery<ActivityIdRow>(sql, [`${prefix}%`]);

    let nextSeq = Math.max(1, minSeq);
    if (rows && rows.length > 0 && rows[0].id_aktivitas) {
      const lastSeq = parseActivitySequence(String(rows[0].id_aktivitas));
      if (lastSeq > 0) {
        nextSeq = Math.max(nextSeq, lastSeq + 1);
      }
    }

    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  private static async resolveUserInfo(userId: string): Promise<UserNameRow | null> {
    if (!userId || userId === 'system' || userId === 'terminal' || userId === 'system_cron' || userId === 'api-system') {
      return { id: userId, name: userId === 'api-system' ? 'Integrasi Tiket' : userId };
    }
    const rows = await executeQuery<UserNameRow>('SELECT id, name, role FROM users WHERE id = ?', [userId]);
    return rows && rows.length > 0 ? rows[0] : null;
  }

  /**
   * Mencatat aktivitas transaksi secara atomik (Append-Only) dengan UTC storage & attribution check
   */
  static async recordActivity(input: CreateActivityInput, conn?: DbTxConnection): Promise<{ transaksiId: string; idAktivitas: string; occurredAtIso: string }> {
    const recordedById = (input.recorded_by_id || input.pelaku_id || 'system').trim();
    const actorId = (input.actor_id || input.pelaku_id || recordedById).trim();
    const isOnBehalf = actorId !== recordedById;

    let recordedByRole = input.recorded_by_role || null;
    let recordedByName = input.recorded_by_nama || null;
    let actorName = input.actor_nama || null;

    if (!recordedByRole || !recordedByName) {
      const recUser = await this.resolveUserInfo(recordedById);
      if (recUser) {
        recordedByName = recordedByName || recUser.name;
        recordedByRole = recordedByRole || recUser.role || null;
      }
    }

    if (isOnBehalf) {
      if (recordedByRole && !canActOnBehalf(recordedByRole)) {
        throw new Error('Peran Anda tidak memiliki izin mencatat transaksi atas nama pengguna lain.');
      }
      if (!input.on_behalf_reason || input.on_behalf_reason.trim().length < 3) {
        throw new Error('Alasan pencatatan atas nama pengguna lain (on_behalf_reason) wajib diisi minimal 3 karakter.');
      }
    }

    if (!actorName) {
      if (actorId === recordedById && recordedByName) {
        actorName = recordedByName;
      } else {
        const actorUser = await this.resolveUserInfo(actorId);
        actorName = actorUser?.name || actorId;
      }
    }

    const timeCheck = validateOccurredAt({
      occurredAt: input.occurred_at,
      role: recordedByRole
    });
    if (!timeCheck.valid) {
      throw new Error(timeCheck.message || 'Waktu kejadian tidak valid.');
    }

    const nowUtcSql = toMysqlUtcDatetime(new Date());
    const waktuSql = toMysqlUtcSeconds(timeCheck.utcIso);
    const occurredSql = timeCheck.mysqlDatetimeUtc;
    const tipeMutasi = input.tipe_mutasi || inferTipeMutasi(input.aksi);
    const qtyTotal =
      typeof input.qty_total === 'number'
        ? input.qty_total
        : input.details && input.details.length > 0
          ? input.details.reduce((acc, d) => acc + (Number(d.jumlah) || 1), 0)
          : 0;

    const activeDemoFlag =
      input.is_demo !== undefined
        ? (input.is_demo ? 1 : 0)
        : (USER_ACTIVITY_ACTIONS as readonly string[]).includes(input.aksi)
          ? 0
          : await getActiveDemoFlag();

    const runner = async (c: DbTxConnection) => {
      const dbStatus = getDbRuntimeStatus();
      const useSavepoint = dbStatus.isSqlDbActive && (dbStatus.activeDriver === 'postgres' || dbStatus.activeDriver === 'mariadb');
      const transaksiId = `tx-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

      let idAktivitas = '';
      let minSeq = 1;
      let inserted = false;

      for (let attempt = 0; attempt < MAX_ACTIVITY_ID_RETRIES; attempt += 1) {
        idAktivitas = await this.generateActivityId(c, minSeq);
        const savepointName = `sp_tx_akt_${attempt}`;

        if (useSavepoint) {
          await c.query(`SAVEPOINT ${savepointName}`);
        }

        try {
          await c.query(
            `INSERT INTO transaksi (
               id, id_aktivitas, aksi, pelaku_id, actor_id, actor_nama,
               recorded_by_id, recorded_by_nama, is_on_behalf, on_behalf_reason,
               penyetuju_id, correction_of_id, reference_type, reference_number,
               recipient_destination, qty_total, tipe_mutasi,
               box_asal, box_tujuan, catatan,
               source, external_ref, cable_produk_id, on_behalf_of_user_id,
               tx_status, stok_minus, deficit_meters, requested_meters, active_ticket_key,
               is_demo, waktu, occurred_at, recorded_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              transaksiId,
              idAktivitas,
              input.aksi,
              actorId,
              actorId,
              actorName,
              recordedById,
              recordedByName || recordedById,
              isOnBehalf ? 1 : 0,
              isOnBehalf ? input.on_behalf_reason!.trim() : null,
              input.penyetuju_id || null,
              input.correction_of_id || null,
              input.reference_type || input.aksi.toUpperCase(),
              input.reference_number || idAktivitas,
              input.recipient_destination || input.box_tujuan || input.box_asal || null,
              qtyTotal,
              tipeMutasi,
              input.box_asal || null,
              input.box_tujuan || null,
              input.catatan || null,
              input.source || null,
              input.external_ref || null,
              input.cable_produk_id || null,
              input.on_behalf_of_user_id || null,
              input.tx_status || 'AKTIF',
              input.stok_minus ? 1 : 0,
              Number(input.deficit_meters || 0),
              input.requested_meters !== undefined && input.requested_meters !== null ? Number(input.requested_meters) : null,
              input.active_ticket_key || null,
              activeDemoFlag,
              waktuSql,
              occurredSql,
              nowUtcSql
            ]
          );

          if (useSavepoint) {
            await c.query(`RELEASE SAVEPOINT ${savepointName}`);
          }
          inserted = true;
          break;
        } catch (err: unknown) {
          if (useSavepoint) {
            try {
              await c.query(`ROLLBACK TO SAVEPOINT ${savepointName}`);
              await c.query(`RELEASE SAVEPOINT ${savepointName}`);
            } catch {
              // Abaikan jika koneksi/transaksi sudah terputus agar error asli tetap diteruskan
            }
          }
          if (isDuplicateActivityIdError(err) && attempt + 1 < MAX_ACTIVITY_ID_RETRIES) {
            minSeq = Math.max(minSeq + 1, parseActivitySequence(idAktivitas) + 1);
            continue;
          }
          throw err;
        }
      }

      if (!inserted) {
        throw new Error('Gagal menghasilkan ID Aktivitas unik setelah beberapa percobaan.');
      }

      if (input.details && input.details.length > 0) {
        for (const d of input.details) {
          await c.query(
            `INSERT INTO transaksi_detail (transaksi_id, produk_id, item_id, kode_id, nama_snapshot, jumlah, status_sebelum, status_sesudah, is_demo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              transaksiId,
              d.produk_id || null,
              d.item_id || null,
              d.kode_id || null,
              d.nama_snapshot,
              d.jumlah || 1,
              d.status_sebelum || null,
              d.status_sesudah || null,
              activeDemoFlag
            ]
          );
        }
      }

      return { transaksiId, idAktivitas, occurredAtIso: timeCheck.utcIso };
    };

    if (conn) {
      return await runner(conn);
    }
    return await runTransaction(runner);
  }

  /**
   * Mengambil daftar log aktivitas mentah dengan filter
   */
  static async getLogs(filters: {
    search?: string;
    action?: string;
    actions?: readonly string[];
    excludeActions?: readonly string[];
    actorId?: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
    offset?: number;
    ignoreDemoFilter?: boolean;
  }): Promise<ActivityLogRow[]> {
    const showDemo = await isDemoModeEnabled();
    const limit = filters.limit || 50;
    const offset = filters.offset || 0;

    let sql = `
      SELECT t.id, t.id_aktivitas, t.aksi, t.pelaku_id,
             COALESCE(t.actor_id, t.pelaku_id) as actor_id,
             COALESCE(t.actor_nama, u.name, t.pelaku_id) as actor_nama,
             COALESCE(t.actor_nama, u.name, t.pelaku_id) as nama_pelaku,
             u.username as username_pelaku,
             u.role as role_pelaku,
             COALESCE(t.recorded_by_id, t.pelaku_id) as recorded_by_id,
             COALESCE(t.recorded_by_nama, ur.name, t.pelaku_id) as recorded_by_nama,
             t.is_on_behalf, t.on_behalf_reason,
             t.penyetuju_id, up.name as nama_penyetuju,
             t.correction_of_id,
             t.reference_type, t.reference_number, t.recipient_destination,
             t.qty_total, t.tipe_mutasi,
             t.box_asal, t.box_tujuan, t.catatan,
             t.source, t.external_ref, t.cable_produk_id, t.on_behalf_of_user_id,
             t.tx_status, t.stok_minus, t.deficit_meters, t.requested_meters, t.active_ticket_key,
             COALESCE(t.occurred_at, t.waktu) as occurred_at,
             COALESCE(t.recorded_at, t.waktu) as recorded_at,
             COALESCE(t.occurred_at, t.waktu) as waktu,
             COUNT(td.id) as total_items
      FROM transaksi t
      LEFT JOIN users u ON COALESCE(t.actor_id, t.pelaku_id) = u.id
      LEFT JOIN users ur ON COALESCE(t.recorded_by_id, t.pelaku_id) = ur.id
      LEFT JOIN users up ON t.penyetuju_id = up.id
      LEFT JOIN transaksi_detail td ON t.id = td.transaksi_id
      WHERE 1=1${filters.ignoreDemoFilter ? '' : demoModeSqlPredicate('t', showDemo)}
    `;
    const params: unknown[] = [];

    if (filters.action) {
      sql += ' AND t.aksi = ?';
      params.push(filters.action);
    }

    if (filters.actions && filters.actions.length > 0) {
      const placeholders = filters.actions.map(() => '?').join(', ');
      sql += ` AND t.aksi IN (${placeholders})`;
      params.push(...filters.actions);
    }

    if (filters.excludeActions && filters.excludeActions.length > 0) {
      const placeholders = filters.excludeActions.map(() => '?').join(', ');
      sql += ` AND t.aksi NOT IN (${placeholders})`;
      params.push(...filters.excludeActions);
    }

    if (filters.search && filters.search.trim()) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      sql +=
        " AND (LOWER(t.id_aktivitas) LIKE ? OR LOWER(t.aksi) LIKE ? OR LOWER(COALESCE(t.catatan, '')) LIKE ? OR LOWER(COALESCE(t.actor_nama, u.name, '')) LIKE ? OR LOWER(COALESCE(u.username, '')) LIKE ?)";
      params.push(q, q, q, q, q);
    }

    if (filters.actorId) {
      sql += ' AND (t.pelaku_id = ? OR t.actor_id = ?)';
      params.push(filters.actorId, filters.actorId);
    }

    if (filters.dateFrom) {
      sql += ' AND COALESCE(t.occurred_at, t.waktu) >= ?';
      params.push(toMysqlUtcDatetime(filters.dateFrom));
    }

    if (filters.dateTo) {
      sql += ' AND COALESCE(t.occurred_at, t.waktu) <= ?';
      params.push(toMysqlUtcDatetime(filters.dateTo));
    }

    sql +=
      ' GROUP BY t.id, u.name, u.username, u.role, ur.name, up.name ORDER BY COALESCE(t.occurred_at, t.waktu) DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    return await executeQuery<ActivityLogRow>(sql, params);
  }

  /**
   * Mengambil detail barang dari suatu ID transaksi
   */
  static async getActivityDetails(transaksiId: string): Promise<ActivityDetailRow[]> {
    return await executeQuery<ActivityDetailRow>(
      `SELECT id, transaksi_id, produk_id, item_id, kode_id, nama_snapshot, jumlah, status_sebelum, status_sesudah
       FROM transaksi_detail WHERE transaksi_id = ?`,
      [transaksiId]
    );
  }

  /**
   * Mengambil log aktivitas khusus pengguna (login, logout, sesi, & manajemen akun)
   * Terpisah dari Riwayat Barang Masuk & Barang Keluar.
   */
  static async getUserActivityLogs(filters?: {
    category?: 'all' | UserActivityCategory;
    actorId?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
    offset?: number;
  }): Promise<Array<ActivityLogRow & { category: UserActivityCategory }>> {
    const category = filters?.category || 'all';
    let targetActions: readonly string[] = USER_ACTIVITY_ACTIONS;
    if (category === 'auth') targetActions = USER_AUTH_ACTIONS;
    else if (category === 'session') targetActions = USER_SESSION_ACTIONS;
    else if (category === 'account') targetActions = USER_ACCOUNT_ACTIONS;

    const safeLimit = Math.min(Math.max(Number(filters?.limit) || 100, 1), 500);
    const safeOffset = Math.max(Number(filters?.offset) || 0, 0);

    const rows = await this.getLogs({
      actions: targetActions,
      actorId: filters?.actorId,
      search: filters?.search,
      dateFrom: filters?.dateFrom,
      dateTo: filters?.dateTo,
      limit: safeLimit,
      offset: safeOffset,
      ignoreDemoFilter: true
    });

    return rows.map((row) => {
      const occurredIso = normalizeDbDateToIso(row.occurred_at || row.waktu) || new Date().toISOString();
      const recordedIso = normalizeDbDateToIso(row.recorded_at || row.waktu) || occurredIso;
      return {
        ...row,
        occurred_at: occurredIso,
        recorded_at: recordedIso,
        waktu: occurredIso,
        category: getUserActivityCategory(row.aksi)
      };
    });
  }

  /**
   * Unified Canonical Transaction Feed untuk Riwayat, Dashboard, dan Laporan
   * Secara default mengecualikan aktivitas otentikasi/sesi/manajemen akun user.
   */
  static async getTransactionsFeed(filters?: {
    type?: 'IN' | 'OUT' | 'TRANSFER' | 'SYSTEM';
    actorId?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    limit?: number;
    includeUserLogs?: boolean;
  }): Promise<CanonicalTransactionView[]> {
    const logs = await this.getLogs({
      actorId: filters?.actorId,
      dateFrom: filters?.dateFrom,
      dateTo: filters?.dateTo,
      excludeActions: filters?.includeUserLogs ? undefined : USER_ACTIVITY_ACTIONS,
      limit: filters?.limit || 300
    });

    const result: CanonicalTransactionView[] = [];
    const searchLower = filters?.search ? filters.search.trim().toLowerCase() : '';

    for (const log of logs) {
      const details = await this.getActivityDetails(log.id);
      const tipeMutasi = (log.tipe_mutasi as any) || inferTipeMutasi(log.aksi);
      const txType = mapMutasiToLegacyType(tipeMutasi, log.aksi);

      if (filters?.type && txType !== filters.type) {
        continue;
      }

      const firstDetail = details[0];
      const refProdukId = firstDetail?.produk_id || log.cable_produk_id || null;
      let resolvedTipeStok: string | null = null;
      let resolvedModeStok: string | null = null;
      if (refProdukId) {
        const prodRows = await executeQuery<{ tipe_stok?: string; mode_stok?: string }>(
          `SELECT p.tipe_stok, p.mode_stok FROM produk p WHERE p.id = ?`,
          [refProdukId]
        );
        resolvedTipeStok = prodRows[0]?.tipe_stok || null;
        resolvedModeStok = prodRows[0]?.mode_stok || null;
      }

      const totalDetailQty = details.reduce((acc, d) => acc + (Number(d.jumlah) || 0), 0);
      const hasMeterMetric = log.requested_meters !== null && log.requested_meters !== undefined;
      const isRollCableAction =
        ROLL_CABLE_ACTIONS.has(log.aksi) ||
        (log.aksi === 'restore_item' && resolvedModeStok === 'roll_meter');
      const isMeterCableAction =
        !isRollCableAction &&
        (METER_CABLE_ACTIONS.has(log.aksi) ||
          hasMeterMetric ||
          log.cable_produk_id != null ||
          (resolvedModeStok === 'roll_meter' && log.reference_type === 'TICKET_CABLE'));
      const isCable = isRollCableAction || isMeterCableAction || resolvedModeStok === 'roll_meter';

      let quantity = 0;
      let unit = 'unit';
      let meterTotal: number | null = null;
      let subInfo: string | null = null;
      let detailUnit = 'unit';

      if (isRollCableAction) {
        const fallbackRollCount = details.filter((d) => d.item_id || d.kode_id).length || details.length || 0;
        const rawRollQty = Number(log.qty_total ?? 0);
        if (log.aksi === 'migrasi_kabel_legacy') {
          quantity = rawRollQty > 0 ? rawRollQty : fallbackRollCount;
        } else {
          quantity = fallbackRollCount > 0 ? fallbackRollCount : rawRollQty;
        }

        const totalMetersVal = hasMeterMetric
          ? Number(log.requested_meters)
          : totalDetailQty > 0 && log.aksi !== 'restore_item'
            ? totalDetailQty
            : null;
        meterTotal =
          totalMetersVal !== null && Number.isFinite(totalMetersVal) ? Number(totalMetersVal.toFixed(2)) : null;
        unit = resolvedTipeStok === 'box' ? 'box' : 'roll';
        detailUnit = log.aksi === 'restore_item' ? 'roll' : 'meter';
        if (meterTotal !== null && meterTotal > 0) {
          subInfo = formatMetersLabel(meterTotal);
        }
      } else if (isMeterCableAction) {
        const metersVal = hasMeterMetric
          ? Number(log.requested_meters)
          : Number(log.qty_total || totalDetailQty || 0);
        quantity = Number.isFinite(metersVal) ? Number(metersVal.toFixed(2)) : 0;
        unit = 'meter';
        meterTotal = quantity;
        detailUnit = 'meter';
        const rollDetailCount = details.filter((d) => d.item_id || d.kode_id).length;
        if (rollDetailCount > 0) {
          subInfo = `${rollDetailCount} roll terdampak`;
        } else if (log.stok_minus && Number(log.deficit_meters || 0) > 0) {
          subInfo = `Defisit ${formatMetersLabel(Number(log.deficit_meters))}`;
        }
      } else {
        const fallbackDetailQty = details.reduce((acc, d) => acc + (Number(d.jumlah) || 1), 0);
        quantity = Number(log.qty_total || fallbackDetailQty || 0);
        unit = resolvedTipeStok || 'unit';
        detailUnit = 'unit';
      }

      let itemName = firstDetail?.nama_snapshot || log.catatan || log.aksi;
      if (details.length > 1) {
        itemName = `${firstDetail.nama_snapshot} (+${details.length - 1} ${isCable ? 'roll' : 'item'})`;
      }
      const itemSku = firstDetail?.kode_id || (firstDetail?.produk_id ? `PROD-${firstDetail.produk_id}` : log.id_aktivitas);

      const occurredIso = normalizeDbDateToIso(log.occurred_at || log.waktu) || new Date().toISOString();
      const recordedIso = normalizeDbDateToIso(log.recorded_at || log.waktu) || occurredIso;
      const actorId = log.actor_id || log.pelaku_id;
      const actorNama = log.actor_nama || log.nama_pelaku || actorId;
      const recordedById = log.recorded_by_id || log.pelaku_id;
      const recordedByNama = log.recorded_by_nama || recordedById;
      const isOnBehalf = Boolean(log.is_on_behalf) || actorId !== recordedById;

      const view: CanonicalTransactionView = {
        id: log.id,
        id_aktivitas: log.id_aktivitas,
        aksi: log.aksi,
        type: txType,
        tipe_mutasi: tipeMutasi,
        item_id: firstDetail?.item_id || (firstDetail?.produk_id ? String(firstDetail.produk_id) : log.id),
        produk_id: firstDetail?.produk_id || log.cable_produk_id || null,
        item_name: itemName,
        item_sku: itemSku,
        item_unit: unit,
        nama_barang: itemName,
        sku: itemSku,
        satuan: unit,
        quantity,
        qty_total: quantity,
        sub_info: subInfo,
        meter_total: meterTotal,
        is_cable: isCable,
        detail_unit: detailUnit,
        reference_type: log.reference_type || log.aksi.toUpperCase(),
        reference_number: log.reference_number || log.id_aktivitas,
        recipient_destination: log.recipient_destination || log.box_tujuan || log.box_asal || '-',
        user_id: actorId,
        performed_by: actorNama,
        pelaku_id: actorId,
        actor_id: actorId,
        actor_nama: actorNama,
        recorded_by_id: recordedById,
        recorded_by_nama: recordedByNama,
        is_on_behalf: isOnBehalf,
        on_behalf_reason: log.on_behalf_reason || null,
        occurred_at: occurredIso,
        recorded_at: recordedIso,
        created_at: occurredIso,
        waktu: occurredIso,
        correction_of_id: log.correction_of_id || null,
        box_asal: log.box_asal || null,
        box_tujuan: log.box_tujuan || null,
        notes: log.catatan || null,
        catatan: log.catatan || null,
        details
      };

      if (searchLower) {
        const hay = [
          view.id_aktivitas,
          view.item_name,
          view.item_sku,
          view.actor_nama,
          view.recorded_by_nama,
          view.reference_number,
          view.recipient_destination,
          view.notes || '',
          ...details.map(d => `${d.kode_id || ''} ${d.nama_snapshot}`)
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(searchLower)) continue;
      }

      result.push(view);
    }

    return result;
  }

  /**
   * Membuat entri koreksi eksplisit (immutable ledger — transaksi final tidak pernah di-edit/hapus)
   */
  static async createCorrectionEntry(input: {
    targetTransactionId: string;
    recordedById: string;
    recordedByName: string;
    recordedByRole: string;
    alasanKoreksi: string;
    occurredAt?: string | null;
  }): Promise<{ transaksiId: string; idAktivitas: string }> {
    if (!input.alasanKoreksi || input.alasanKoreksi.trim().length < 5) {
      throw new Error('Alasan koreksi wajib diisi minimal 5 karakter.');
    }

    const showDemo = await isDemoModeEnabled();
    const rows = await executeQuery<ActivityLogRow & { is_demo?: number | boolean }>(
      `SELECT * FROM transaksi WHERE id = ?${demoModeSqlPredicate(undefined, showDemo)}`,
      [input.targetTransactionId]
    );
    if (!rows || rows.length === 0) {
      throw new Error(`Transaksi "${input.targetTransactionId}" tidak ditemukan.`);
    }
    const target = rows[0];
    const targetDetails = await this.getActivityDetails(target.id);

    return await this.recordActivity({
      aksi: 'koreksi_transaksi',
      pelaku_id: input.recordedById,
      actor_id: target.actor_id || target.pelaku_id,
      actor_nama: target.actor_nama || target.nama_pelaku || undefined,
      recorded_by_id: input.recordedById,
      recorded_by_nama: input.recordedByName,
      recorded_by_role: input.recordedByRole,
      on_behalf_reason:
        (target.actor_id || target.pelaku_id) !== input.recordedById
          ? `Koreksi transaksi ${target.id_aktivitas}: ${input.alasanKoreksi.trim()}`
          : null,
      occurred_at: input.occurredAt || target.occurred_at || target.waktu,
      correction_of_id: target.id,
      reference_type: 'KOREKSI_AUDIT',
      reference_number: `KOR-${target.id_aktivitas}`,
      recipient_destination: target.recipient_destination || target.box_tujuan || target.box_asal || null,
      qty_total: 0,
      tipe_mutasi: 'SYSTEM',
      box_asal: target.box_asal || null,
      box_tujuan: target.box_tujuan || null,
      catatan: `Koreksi atas ${target.id_aktivitas}: ${input.alasanKoreksi.trim()}`,
      is_demo: target.is_demo !== undefined ? (Number(target.is_demo || 0) === 1 ? 1 : 0) : (showDemo ? 1 : 0),
      details: targetDetails.map(d => ({
        produk_id: d.produk_id || null,
        item_id: d.item_id || null,
        kode_id: d.kode_id || null,
        nama_snapshot: d.nama_snapshot,
        jumlah: d.jumlah,
        status_sebelum: d.status_sesudah || null,
        status_sesudah: d.status_sesudah || null
      }))
    });
  }
}
