/**
 * Cable Roll-Meter Stock Service
 * FieldOps IT — Sistem Stok Kabel per Roll & Meter
 * - Aritmetika presisi berbasis integer sentimeter (toCm / fromCm) tanpa floating-point drift
 * - Auto-consume multi-roll: TERBUKA terkecil terlebih dahulu -> UTUH FIFO
 * - Pencegahan negative roll length + pencatatan defisit stok_minus
 * - Revert transaksi tanpa menghapus baris (tx_status = 'DIBATALKAN')
 * - Penyesuaian panjang single-roll & multi-roll simultan (2+ roll sekaligus)
 * - Migrasi aman stok kabel legacy
 */

import crypto from 'crypto';
import { DbTxConnection, executeQuery, runTransaction } from '../db/database';
import { ActivityDetailInput, ActivityLogService } from './activityLogService';
import { CatalogService } from './catalogService';
import { StockService } from './stockService';
import { WhatsappAlertService } from './whatsappAlertService';
import { normalizeRole } from '../utils/permissions';
import { toMysqlUtcDatetime } from '../utils/timezone';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../utils/demoMode';

export type RollStatus = 'UTUH' | 'TERBUKA' | 'HABIS';

export interface CableRollRecord {
  id: string;
  kode_id: string;
  tipe_id: number;
  box_id: string;
  box_kode?: string;
  box_keterangan?: string | null;
  status: string;
  kondisi?: string;
  length_initial: number;
  length_remaining: number;
  roll_status: RollStatus;
  opened_at?: string | null;
  dibuat_pada: string;
}

export interface CableSummary {
  tipe_id: number;
  roll_length_default: number | null;
  roll_utuh: number;
  roll_terbuka: number;
  roll_habis: number;
  total_meter: number;
  open_rolls: Array<{
    id: string;
    kode_id: string;
    box_kode?: string;
    length_initial: number;
    length_remaining: number;
    opened_at?: string | null;
  }>;
}

export interface CableRollHistoryEntry {
  id: string;
  transaction_id: string;
  item_id: string;
  meters: number;
  created_at: string;
  id_aktivitas: string;
  aksi: string;
  source?: string | null;
  external_ref?: string | null;
  tx_status: string;
  catatan?: string | null;
  occurred_at: string;
  actor_nama?: string | null;
  on_behalf_nama?: string | null;
}

export interface ConsumeCableDeduction {
  item_id: string;
  kode_id: string;
  box_kode?: string;
  meters: number;
  remaining_after: number;
  status_before: RollStatus;
  status_after: RollStatus;
}

export interface ConsumeCableResult {
  success: boolean;
  transaction_id: string;
  id_aktivitas: string;
  tipe_id: number;
  requested_meters: number;
  meters_deducted: number;
  stok_minus: boolean;
  deficit_meters: number;
  deductions: ConsumeCableDeduction[];
  summary_after: CableSummary;
}

export function toCm(meters: number): number {
  const num = Number(meters);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromCm(cm: number): number {
  return Number((Math.round(cm) / 100).toFixed(2));
}

export function computeRollStatus(remainingCm: number, initialCm: number): RollStatus {
  if (remainingCm <= 0) return 'HABIS';
  if (remainingCm >= initialCm) return 'UTUH';
  return 'TERBUKA';
}

// Per-tipe async mutex queue to serialize concurrent mutations cleanly in-process
const tipeLockQueues = new Map<number, Promise<void>>();

export async function withTipeLock<T>(tipeId: number, fn: () => Promise<T>): Promise<T> {
  const prev = tipeLockQueues.get(tipeId) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current, () => current);
  tipeLockQueues.set(tipeId, chained);

  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (tipeLockQueues.get(tipeId) === chained) {
      tipeLockQueues.delete(tipeId);
    }
  }
}

async function withSortedTipeLocks<T>(tipeIds: number[], fn: () => Promise<T>): Promise<T> {
  const uniqueSorted = Array.from(new Set(tipeIds.filter((id) => Number.isFinite(id) && id > 0))).sort((a, b) => a - b);
  if (uniqueSorted.length === 0) return fn();

  const runAt = (idx: number): Promise<T> => {
    if (idx >= uniqueSorted.length) return fn();
    return withTipeLock(uniqueSorted[idx], () => runAt(idx + 1));
  };
  return runAt(0);
}

export class CableStockService {
  private static normalizeRollRow(row: any): CableRollRecord {
    const initial = Number(row.length_initial || 0);
    const remaining = Number(row.length_remaining ?? initial);
    const status: RollStatus =
      row.roll_status === 'UTUH' || row.roll_status === 'TERBUKA' || row.roll_status === 'HABIS'
        ? row.roll_status
        : computeRollStatus(toCm(remaining), toCm(initial));

    return {
      id: String(row.id),
      kode_id: String(row.kode_id),
      tipe_id: Number(row.tipe_id),
      box_id: String(row.box_id),
      box_kode: row.box_kode || row.kode_box || '',
      box_keterangan: row.box_keterangan || null,
      status: String(row.status || 'aktif'),
      kondisi: row.kondisi || 'Baik',
      length_initial: fromCm(toCm(initial)),
      length_remaining: fromCm(toCm(remaining)),
      roll_status: status,
      opened_at: row.opened_at || null,
      dibuat_pada: String(row.dibuat_pada || new Date().toISOString())
    };
  }

  private static sortRollsForConsume(rolls: CableRollRecord[]): CableRollRecord[] {
    return [...rolls].sort((a, b) => {
      // 1. TERBUKA terlebih dahulu sebelum UTUH
      const statusRankA = a.roll_status === 'TERBUKA' ? 0 : 1;
      const statusRankB = b.roll_status === 'TERBUKA' ? 0 : 1;
      if (statusRankA !== statusRankB) return statusRankA - statusRankB;

      // 2. Untuk sesama TERBUKA: sisa terpendek terlebih dahulu, lalu opened_at terlama
      if (statusRankA === 0) {
        const remDiff = toCm(a.length_remaining) - toCm(b.length_remaining);
        if (remDiff !== 0) return remDiff;
        const openA = new Date(a.opened_at || a.dibuat_pada).getTime();
        const openB = new Date(b.opened_at || b.dibuat_pada).getTime();
        if (openA !== openB) return openA - openB;
      }

      // 3. Untuk UTUH: FIFO berdasarkan dibuat_pada ASC
      const createdA = new Date(a.dibuat_pada).getTime();
      const createdB = new Date(b.dibuat_pada).getTime();
      if (createdA !== createdB) return createdA - createdB;

      return a.id.localeCompare(b.id);
    });
  }

  private static async queryRollRowsByTipe(
    tipeId: number,
    conn?: DbTxConnection,
    forUpdate = false
  ): Promise<CableRollRecord[]> {
    const showDemo = await isDemoModeEnabled();
    const sql = `
      SELECT i.*, b.kode as box_kode, b.keterangan as box_keterangan
      FROM item i
      LEFT JOIN box b ON i.box_id = b.id
      WHERE i.tipe_id = ? AND i.status = 'aktif'${demoModeSqlPredicate('i', showDemo)}
      ORDER BY i.dibuat_pada ASC, i.id ASC
      ${forUpdate ? 'FOR UPDATE' : ''}
    `;
    const rows = conn
      ? await conn.query<any[]>(sql, [tipeId])
      : await executeQuery<any>(sql, [tipeId]);

    return (Array.isArray(rows) ? rows : []).map((r) => this.normalizeRollRow(r));
  }

  static async getCableSummaryByTipe(tipeId: number, conn?: DbTxConnection): Promise<CableSummary> {
    const tipeRows = conn
      ? await conn.query<any[]>('SELECT t.id, t.roll_length_default FROM tipe t WHERE t.id = ?', [tipeId])
      : await executeQuery<any>('SELECT t.id, t.roll_length_default FROM tipe t WHERE t.id = ?', [tipeId]);

    const rawDefault = tipeRows?.[0]?.roll_length_default;
    const rollLengthDefault =
      rawDefault !== null && rawDefault !== undefined && Number(rawDefault) > 0
        ? fromCm(toCm(Number(rawDefault)))
        : null;

    const allRolls = await this.queryRollRowsByTipe(tipeId, conn, false);
    const usableRolls = allRolls.filter((r) => r.kondisi !== 'Rusak');

    let rollUtuh = 0;
    let rollTerbuka = 0;
    let rollHabis = 0;
    let totalCm = 0;
    const openRolls: CableSummary['open_rolls'] = [];

    for (const r of usableRolls) {
      const remCm = toCm(r.length_remaining);
      if (r.roll_status === 'HABIS' || remCm <= 0) {
        rollHabis++;
      } else if (r.roll_status === 'TERBUKA') {
        rollTerbuka++;
        totalCm += remCm;
        openRolls.push({
          id: r.id,
          kode_id: r.kode_id,
          box_kode: r.box_kode,
          length_initial: r.length_initial,
          length_remaining: r.length_remaining,
          opened_at: r.opened_at || null
        });
      } else {
        rollUtuh++;
        totalCm += remCm;
      }
    }

    openRolls.sort((a, b) => toCm(a.length_remaining) - toCm(b.length_remaining));

    return {
      tipe_id: tipeId,
      roll_length_default: rollLengthDefault,
      roll_utuh: rollUtuh,
      roll_terbuka: rollTerbuka,
      roll_habis: rollHabis,
      total_meter: fromCm(totalCm),
      open_rolls: openRolls
    };
  }

  static async listCableRollsByTipe(
    tipeId: number,
    options?: { includeExhausted?: boolean }
  ): Promise<{
    summary: CableSummary;
    rolls: CableRollRecord[];
  }> {
    const summary = await this.getCableSummaryByTipe(tipeId);
    const rawRolls = await this.queryRollRowsByTipe(tipeId);
    const includeExhausted = options?.includeExhausted !== false;
    const rolls = includeExhausted ? rawRolls : rawRolls.filter((r) => r.roll_status !== 'HABIS');
    rolls.sort((a, b) => {
      const rank = (s: RollStatus) => (s === 'TERBUKA' ? 0 : s === 'UTUH' ? 1 : 2);
      const rDiff = rank(a.roll_status) - rank(b.roll_status);
      if (rDiff !== 0) return rDiff;
      if (a.roll_status === 'TERBUKA') {
        return toCm(a.length_remaining) - toCm(b.length_remaining);
      }
      return new Date(a.dibuat_pada).getTime() - new Date(b.dibuat_pada).getTime();
    });
    return { summary, rolls };
  }

  static async getRollDetailWithHistory(itemIdOrKode: string): Promise<{
    roll: CableRollRecord;
    history: CableRollHistoryEntry[];
  }> {
    const showDemo = await isDemoModeEnabled();
    const clean = String(itemIdOrKode || '').trim();
    const rows = await executeQuery<any>(
      `SELECT i.*, b.kode as box_kode, b.keterangan as box_keterangan
       FROM item i
       LEFT JOIN box b ON i.box_id = b.id
       WHERE (i.id = ? OR UPPER(i.kode_id) = UPPER(?))${demoModeSqlPredicate('i', showDemo)}`,
      [clean, clean]
    );
    if (!rows || rows.length === 0) {
      throw new Error(`Roll kabel "${clean}" tidak ditemukan.`);
    }

    const roll = this.normalizeRollRow(rows[0]);
    const historyRows = await executeQuery<any>(
      `SELECT cue.*,
              t.id_aktivitas, t.aksi, t.source, t.external_ref, t.tx_status,
              t.catatan, COALESCE(t.occurred_at, t.waktu) as occurred_at,
              COALESCE(t.actor_nama, u.name, t.pelaku_id) as actor_nama,
              uo.name as on_behalf_nama
       FROM cable_usage_entries cue
       LEFT JOIN transaksi t ON cue.transaction_id = t.id
       LEFT JOIN users u ON COALESCE(t.actor_id, t.pelaku_id) = u.id
       LEFT JOIN users uo ON t.on_behalf_of_user_id = uo.id
       WHERE cue.item_id = ?${demoModeSqlPredicate('cue', showDemo)}${demoModeSqlPredicate('t', showDemo)}
       ORDER BY cue.created_at DESC`,
      [roll.id]
    );

    const history: CableRollHistoryEntry[] = (Array.isArray(historyRows) ? historyRows : []).map((h) => ({
      id: String(h.id),
      transaction_id: String(h.transaction_id),
      item_id: String(h.item_id),
      meters: fromCm(toCm(Number(h.meters || 0))),
      created_at: String(h.created_at),
      id_aktivitas: String(h.id_aktivitas || ''),
      aksi: String(h.aksi || ''),
      source: h.source || null,
      external_ref: h.external_ref || null,
      tx_status: String(h.tx_status || 'AKTIF'),
      catatan: h.catatan || null,
      occurred_at: String(h.occurred_at || h.created_at),
      actor_nama: h.actor_nama || null,
      on_behalf_nama: h.on_behalf_nama || null
    }));

    return { roll, history };
  }

  private static async generateUniqueRollCodes(
    tipe: { id: number; prefix_id?: string | null; nama_tipe: string },
    count: number,
    conn?: DbTxConnection
  ): Promise<string[]> {
    const rawPrefix = (tipe.prefix_id || `CBL-${tipe.id}`).trim().replace(/-+$/, '');
    const prefixUpper = `${rawPrefix}-`.toUpperCase();

    const existingRows = conn
      ? await conn.query<Array<{ kode_id: string }>>('SELECT kode_id FROM item', [])
      : await executeQuery<{ kode_id: string }>('SELECT kode_id FROM item');

    const usedCodes = new Set(
      (Array.isArray(existingRows) ? existingRows : []).map((r) => String(r.kode_id || '').trim().toUpperCase())
    );

    let maxSeq = 0;
    for (const code of usedCodes) {
      if (code.startsWith(prefixUpper)) {
        const tail = code.slice(prefixUpper.length);
        if (/^\d+$/.test(tail)) {
          const n = parseInt(tail, 10);
          if (n > maxSeq) maxSeq = n;
        }
      }
    }

    const generated: string[] = [];
    let seq = maxSeq + 1;
    while (generated.length < count) {
      const candidate = `${rawPrefix}-${String(seq).padStart(4, '0')}`;
      seq++;
      if (!usedCodes.has(candidate.toUpperCase())) {
        usedCodes.add(candidate.toUpperCase());
        generated.push(candidate);
      }
    }
    return generated;
  }

  /**
   * Menambah N roll kabel baru ke stok (Stock IN untuk tipe mode_stok = 'roll_meter')
   */
  static async addCableRolls(input: {
    tipeId: number;
    boxId: string;
    rollCount?: number;
    rollLength?: number;
    kodeIds?: string[];
    userId: string;
    actorId?: string;
    actorName?: string;
    recordedById?: string;
    recordedByName?: string;
    recordedByRole?: string;
    onBehalfReason?: string;
    occurredAt?: string;
    referenceNumber?: string;
    recipientDestination?: string;
    catatan?: string;
  }) {
    const tipe = await CatalogService.getTipeById(input.tipeId);
    if (!tipe || !tipe.aktif) {
      throw new Error(`Varian tipe #${input.tipeId} tidak ditemukan atau tidak aktif.`);
    }
    if (tipe.mode_stok !== 'roll_meter') {
      throw new Error(`Varian "${tipe.nama_tipe}" tidak menggunakan mode stok Roll (meter).`);
    }

    const box = await StockService.getBoxById(input.boxId);
    if (!box || !box.aktif) {
      throw new Error(`Storage Box "${input.boxId}" tidak ditemukan atau tidak aktif.`);
    }

    const rollLength = fromCm(toCm(Number(input.rollLength ?? tipe.roll_length_default ?? 0)));
    if (toCm(rollLength) <= 0) {
      throw new Error('Panjang per roll (meter) harus lebih besar dari 0.');
    }

    let customCodes: string[] = [];
    if (Array.isArray(input.kodeIds) && input.kodeIds.length > 0) {
      const cleaned = input.kodeIds.map((c) => String(c).trim()).filter(Boolean);
      const seen = new Set<string>();
      for (const code of cleaned) {
        const up = code.toUpperCase();
        if (seen.has(up)) {
          throw new Error(`Kode roll "${code}" duplikat pada daftar input.`);
        }
        seen.add(up);
        const dup = await StockService.checkDuplicateKodeId(code);
        if (dup.exists) {
          throw new Error(`Kode roll "${code}" sudah terdaftar di sistem.`);
        }
        if (tipe.pola_id && tipe.pola_id.trim()) {
          const re = new RegExp(tipe.pola_id.trim());
          if (!re.test(code)) {
            throw new Error(`Kode roll "${code}" tidak cocok dengan pola regex "${tipe.pola_id}".`);
          }
        }
      }
      customCodes = cleaned;
    }

    const rollCount = customCodes.length > 0 ? customCodes.length : Math.floor(Number(input.rollCount || 0));
    if (!Number.isFinite(rollCount) || rollCount < 1) {
      throw new Error('Jumlah roll masuk minimal 1 roll.');
    }
    if (rollCount > 500) {
      throw new Error('Maksimal 500 roll per batch input.');
    }

    return await withTipeLock(tipe.id, async () => {
      return await runTransaction(async (conn) => {
        const finalCodes =
          customCodes.length > 0
            ? customCodes
            : await this.generateUniqueRollCodes(tipe, rollCount, conn);

        const createdRolls: CableRollRecord[] = [];
        const details: ActivityDetailInput[] = [];
        const namaSnapshot = `${tipe.produk_nama} - ${tipe.nama_tipe}`;

        const isDemoTipe = Number(tipe.is_demo || 0) === 1 ? 1 : 0;
        for (const kode of finalCodes) {
          const itemId = `item-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
          await conn.query(
            `INSERT INTO item (id, kode_id, tipe_id, box_id, status, kondisi, catatan_kondisi, length_initial, length_remaining, roll_status, opened_at, is_demo)
             VALUES (?, ?, ?, ?, 'aktif', 'Baik', NULL, ?, ?, 'UTUH', NULL, ?)`,
            [itemId, kode, tipe.id, box.id, rollLength, rollLength, isDemoTipe]
          );

          createdRolls.push({
            id: itemId,
            kode_id: kode,
            tipe_id: tipe.id,
            box_id: box.id,
            box_kode: box.kode,
            status: 'aktif',
            kondisi: 'Baik',
            length_initial: rollLength,
            length_remaining: rollLength,
            roll_status: 'UTUH',
            opened_at: null,
            dibuat_pada: new Date().toISOString()
          });

          details.push({
            tipe_id: tipe.id,
            item_id: itemId,
            kode_id: kode,
            nama_snapshot: namaSnapshot,
            jumlah: rollLength,
            status_sebelum: null,
            status_sesudah: `UTUH (${rollLength} m)`
          });
        }

        await conn.query('UPDATE tipe SET id_dikunci = 1 WHERE id = ?', [tipe.id]);

        const totalMetersAdded = fromCm(rollCount * toCm(rollLength));
        const txLog = await ActivityLogService.recordActivity(
          {
            aksi: 'tambah_roll_kabel',
            pelaku_id: input.actorId || input.userId,
            actor_id: input.actorId || input.userId,
            actor_nama: input.actorName,
            recorded_by_id: input.recordedById || input.userId,
            recorded_by_nama: input.recordedByName,
            recorded_by_role: input.recordedByRole,
            on_behalf_reason: input.onBehalfReason,
            occurred_at: input.occurredAt,
            tipe_mutasi: 'MASUK',
            reference_type: 'CABLE_ROLL_IN',
            reference_number: input.referenceNumber || `ROLL-IN-${rollCount}`,
            recipient_destination: input.recipientDestination || box.kode,
            qty_total: rollCount,
            requested_meters: totalMetersAdded,
            cable_tipe_id: tipe.id,
            tx_status: 'AKTIF',
            box_tujuan: box.kode,
            is_demo: isDemoTipe,
            catatan:
              input.catatan ||
              `Input ${rollCount} roll kabel (${rollLength} m/roll, total ${totalMetersAdded} m) ke ${box.kode}`,
            details
          },
          conn
        );

        const summary = await this.getCableSummaryByTipe(tipe.id, conn);

        return {
          success: true,
          message: `Berhasil menambahkan ${rollCount} roll kabel (${totalMetersAdded} m) ke ${box.kode}.`,
          rolls: createdRolls,
          totalRolls: rollCount,
          totalMetersAdded,
          activityId: txLog.idAktivitas,
          transaksiId: txLog.transaksiId,
          summary
        };
      });
    });
  }

  /**
   * Mengeluarkan N roll kabel UTUH atau roll UTUH spesifik (Stock OUT satuan Roll)
   * Menolak roll TERBUKA (harus via consumeCable FIFO meter) atau HABIS/Rusak.
   */
  static async issueWholeRolls(input: {
    tipeId?: number;
    boxId?: string;
    rollCount?: number;
    itemIds?: string[];
    kodeIds?: string[];
    userId: string;
    actorId?: string;
    actorName?: string;
    recordedById?: string;
    recordedByName?: string;
    recordedByRole?: string;
    onBehalfReason?: string;
    occurredAt?: string;
    requestId?: string | null;
    referenceNumber?: string;
    recipientDestination?: string;
    catatan?: string;
    skipWaAlert?: boolean;
  }): Promise<{
    success: boolean;
    message: string;
    rolls: CableRollRecord[];
    totalRolls: number;
    totalMetersOut: number;
    activityId: string;
    transaction_id: string;
    summary_after?: CableSummary;
  }> {
    const showDemo = await isDemoModeEnabled();
    const explicitIdentifiers = [
      ...(Array.isArray(input.itemIds) ? input.itemIds : []),
      ...(Array.isArray(input.kodeIds) ? input.kodeIds : [])
    ]
      .map((v) => String(v || '').trim())
      .filter(Boolean);

    if (explicitIdentifiers.length > 0) {
      const preloadedRows: Array<{ row: any; roll: CableRollRecord; tipe: any }> = [];
      const seenItemIds = new Set<string>();
      const involvedTipeIds: number[] = [];

      for (const identifier of explicitIdentifiers) {
        const rows = await executeQuery<any>(
          `SELECT i.*, b.kode as box_kode, b.keterangan as box_keterangan
           FROM item i
           LEFT JOIN box b ON i.box_id = b.id
           WHERE (i.id = ? OR UPPER(i.kode_id) = UPPER(?))${demoModeSqlPredicate('i', showDemo)}`,
          [identifier, identifier]
        );
        if (!rows || rows.length === 0) {
          throw new Error(`Roll kabel "${identifier}" tidak ditemukan.`);
        }
        const roll = this.normalizeRollRow(rows[0]);
        if (seenItemIds.has(roll.id)) {
          throw new Error(`Roll "${roll.kode_id}" duplikat pada daftar pengeluaran.`);
        }
        seenItemIds.add(roll.id);

        const tipe = await CatalogService.getTipeById(roll.tipe_id);
        if (!tipe || !tipe.aktif || tipe.mode_stok !== 'roll_meter') {
          throw new Error(`Item "${roll.kode_id}" bukan varian kabel Roll (meter) yang aktif.`);
        }

        preloadedRows.push({ row: rows[0], roll, tipe });
        involvedTipeIds.push(roll.tipe_id);
      }

      const uniqueTipeIds = Array.from(new Set(involvedTipeIds));
      const result = await withSortedTipeLocks(uniqueTipeIds, async () => {
        return await runTransaction(async (conn) => {
          const selectedRolls: CableRollRecord[] = [];
          const details: ActivityDetailInput[] = [];
          const boxAsalSet = new Set<string>();
          let totalMetersOutCm = 0;
          let isDemoFlag = 0;

          for (const item of preloadedRows) {
            const freshRows = await conn.query<any[]>(
              `SELECT i.*, b.kode as box_kode, b.keterangan as box_keterangan
               FROM item i
               LEFT JOIN box b ON i.box_id = b.id
               WHERE (i.id = ? OR UPPER(i.kode_id) = UPPER(?))`,
              [item.roll.id, item.roll.kode_id]
            );
            const raw = freshRows?.[0];
            if (!raw) {
              throw new Error(`Roll kabel "${item.roll.kode_id}" tidak ditemukan.`);
            }
            const roll = this.normalizeRollRow(raw);
            if (Number(raw.is_demo || 0) === 1 || Number(item.tipe.is_demo || 0) === 1) {
              isDemoFlag = 1;
            }

            if (roll.status === 'keluar') {
              throw new Error(`Roll "${roll.kode_id}" sudah berstatus keluar dan tidak tersedia.`);
            }
            if (roll.status === 'dipesan') {
              throw new Error(`Roll "${roll.kode_id}" sedang dipesan dan tidak dapat dikeluarkan sebagai roll utuh.`);
            }
            if (roll.kondisi === 'Rusak') {
              throw new Error(`Roll "${roll.kode_id}" berstatus RUSAK dan tidak boleh dikeluarkan.`);
            }
            if (roll.roll_status === 'HABIS' || toCm(roll.length_remaining) <= 0) {
              throw new Error(`Roll "${roll.kode_id}" sudah HABIS (0 m).`);
            }
            if (roll.roll_status !== 'UTUH') {
              throw new Error(
                `Roll "${roll.kode_id}" berstatus TERBUKA (${roll.length_remaining} m). Gunakan mode Meter FIFO untuk pemakaian roll terbuka.`
              );
            }

            await conn.query('UPDATE item SET status = "keluar" WHERE id = ?', [roll.id]);
            if (roll.box_kode) boxAsalSet.add(roll.box_kode);
            totalMetersOutCm += toCm(roll.length_remaining);

            const namaSnapshot = `${item.tipe.produk_nama} - ${item.tipe.nama_tipe}`;
            selectedRolls.push({ ...roll, status: 'keluar' });
            details.push({
              tipe_id: roll.tipe_id,
              item_id: roll.id,
              kode_id: roll.kode_id,
              nama_snapshot: namaSnapshot,
              jumlah: roll.length_remaining,
              status_sebelum: `UTUH (${roll.length_remaining} m)`,
              status_sesudah: `KELUAR (${roll.length_remaining} m)`
            });
          }

          const totalMetersOut = fromCm(totalMetersOutCm);
          const boxAsal = Array.from(boxAsalSet).join(', ') || null;
          const summaryNote = selectedRolls.map((r) => `${r.kode_id} (${r.length_remaining} m)`).join(', ');
          const txLog = await ActivityLogService.recordActivity(
            {
              aksi: 'keluar_roll_kabel',
              pelaku_id: input.actorId || input.userId,
              actor_id: input.actorId || input.userId,
              actor_nama: input.actorName,
              recorded_by_id: input.recordedById || input.userId,
              recorded_by_nama: input.recordedByName,
              recorded_by_role: input.recordedByRole,
              on_behalf_reason: input.onBehalfReason,
              occurred_at: input.occurredAt,
              request_id: input.requestId || null,
              tipe_mutasi: 'KELUAR',
              reference_type: 'CABLE_ROLL_OUT',
              reference_number: input.referenceNumber || `ROLL-OUT-${selectedRolls.length}`,
              recipient_destination: input.recipientDestination || input.actorName || boxAsal || 'Lapangan',
              qty_total: selectedRolls.length,
              requested_meters: totalMetersOut,
              cable_tipe_id: uniqueTipeIds.length === 1 ? uniqueTipeIds[0] : (input.tipeId || null),
              box_asal: boxAsal,
              source: input.requestId ? 'REQUEST' : 'MANUAL',
              tx_status: 'AKTIF',
              is_demo: isDemoFlag,
              catatan:
                input.catatan ||
                `Pengeluaran ${selectedRolls.length} roll utuh (${totalMetersOut} m): ${summaryNote}`,
              details
            },
            conn
          );

          const summaryAfter =
            uniqueTipeIds.length === 1 ? await this.getCableSummaryByTipe(uniqueTipeIds[0], conn) : undefined;

          return {
            success: true,
            message: `Berhasil mengeluarkan ${selectedRolls.length} roll utuh (${totalMetersOut} m).`,
            rolls: selectedRolls,
            totalRolls: selectedRolls.length,
            totalMetersOut,
            activityId: txLog.idAktivitas,
            transaction_id: txLog.transaksiId,
            summary_after: summaryAfter
          };
        });
      });

      if (!input.skipWaAlert) {
        for (const tid of uniqueTipeIds) {
          WhatsappAlertService.evaluateAndNotifyCable(tid, {
            triggerSource: 'Pengeluaran Roll Utuh Gudang'
          }).catch((err) => {
            console.warn('[CableStockService] Non-fatal WA cable alert error:', err?.message || err);
          });
        }
      }

      return result;
    }

    if (!input.tipeId) {
      throw new Error('Pilih varian kabel atau minimal 1 roll kabel UTUH untuk dikeluarkan.');
    }
    const tipe = await CatalogService.getTipeById(input.tipeId);
    if (!tipe || !tipe.aktif) {
      throw new Error(`Varian kabel #${input.tipeId} tidak ditemukan atau tidak aktif.`);
    }
    if (tipe.mode_stok !== 'roll_meter') {
      throw new Error(`Varian "${tipe.nama_tipe}" bukan bertipe Roll (meter).`);
    }

    const count = Math.floor(Number(input.rollCount || 0));
    if (!Number.isFinite(count) || count < 1) {
      throw new Error('Jumlah roll utuh yang dikeluarkan minimal 1 roll.');
    }
    if (count > 500) {
      throw new Error('Maksimal 500 roll per transaksi keluar.');
    }

    let targetBox: any = null;
    if (input.boxId) {
      targetBox = await StockService.getBoxById(input.boxId);
      if (!targetBox || !targetBox.aktif) {
        throw new Error(`Storage Box "${input.boxId}" tidak ditemukan atau tidak aktif.`);
      }
    }

    const namaSnapshot = `${tipe.produk_nama} - ${tipe.nama_tipe}`;
    const res = await withTipeLock(tipe.id, async () => {
      return await runTransaction(async (conn) => {
        const allRolls = await this.queryRollRowsByTipe(tipe.id, conn, true);
        const utuhCandidates = allRolls.filter(
          (r) =>
            r.status === 'aktif' &&
            r.kondisi !== 'Rusak' &&
            r.roll_status === 'UTUH' &&
            toCm(r.length_remaining) > 0 &&
            (!targetBox || r.box_id === targetBox.id)
        );

        if (utuhCandidates.length < count) {
          throw new Error(
            `Stok roll UTUH untuk "${namaSnapshot}"${targetBox ? ` di Box ${targetBox.kode}` : ''} tidak mencukupi (Tersedia: ${utuhCandidates.length} roll, Diminta: ${count} roll).`
          );
        }

        const chosen = utuhCandidates.slice(0, count);
        const selectedRolls: CableRollRecord[] = [];
        const details: ActivityDetailInput[] = [];
        const boxAsalSet = new Set<string>();
        let totalMetersOutCm = 0;

        for (const roll of chosen) {
          await conn.query('UPDATE item SET status = "keluar" WHERE id = ?', [roll.id]);
          if (roll.box_kode) boxAsalSet.add(roll.box_kode);
          totalMetersOutCm += toCm(roll.length_remaining);
          selectedRolls.push({ ...roll, status: 'keluar' });
          details.push({
            tipe_id: tipe.id,
            item_id: roll.id,
            kode_id: roll.kode_id,
            nama_snapshot: namaSnapshot,
            jumlah: roll.length_remaining,
            status_sebelum: `UTUH (${roll.length_remaining} m)`,
            status_sesudah: `KELUAR (${roll.length_remaining} m)`
          });
        }

        const totalMetersOut = fromCm(totalMetersOutCm);
        const boxAsal = Array.from(boxAsalSet).join(', ') || targetBox?.kode || null;
        const isDemoTipe = Number(tipe.is_demo || 0) === 1 ? 1 : 0;

        const txLog = await ActivityLogService.recordActivity(
          {
            aksi: 'keluar_roll_kabel',
            pelaku_id: input.actorId || input.userId,
            actor_id: input.actorId || input.userId,
            actor_nama: input.actorName,
            recorded_by_id: input.recordedById || input.userId,
            recorded_by_nama: input.recordedByName,
            recorded_by_role: input.recordedByRole,
            on_behalf_reason: input.onBehalfReason,
            occurred_at: input.occurredAt,
            request_id: input.requestId || null,
            tipe_mutasi: 'KELUAR',
            reference_type: 'CABLE_ROLL_OUT',
            reference_number: input.referenceNumber || `ROLL-OUT-${count}`,
            recipient_destination: input.recipientDestination || input.actorName || boxAsal || 'Lapangan',
            qty_total: count,
            requested_meters: totalMetersOut,
            cable_tipe_id: tipe.id,
            box_asal: boxAsal,
            source: input.requestId ? 'REQUEST' : 'MANUAL',
            tx_status: 'AKTIF',
            is_demo: isDemoTipe,
            catatan:
              input.catatan ||
              `Pengeluaran ${count} roll utuh "${namaSnapshot}" (${totalMetersOut} m) dari ${boxAsal || 'Gudang'}`,
            details
          },
          conn
        );

        const summaryAfter = await this.getCableSummaryByTipe(tipe.id, conn);

        return {
          success: true,
          message: `Berhasil mengeluarkan ${count} roll utuh (${totalMetersOut} m) ${namaSnapshot}.`,
          rolls: selectedRolls,
          totalRolls: count,
          totalMetersOut,
          activityId: txLog.idAktivitas,
          transaction_id: txLog.transaksiId,
          summary_after: summaryAfter
        };
      });
    });

    if (!input.skipWaAlert) {
      WhatsappAlertService.evaluateAndNotifyCable(tipe.id, {
        triggerSource: 'Pengeluaran Roll Utuh Gudang'
      }).catch((err) => {
        console.warn('[CableStockService] Non-fatal WA cable alert error:', err?.message || err);
      });
    }

    return res;
  }

  /**
   * Konsumsi kabel otomatis lintas roll:
   * 1. Urutkan roll TERBUKA dengan length_remaining ASC -> opened_at ASC
   * 2. Lanjut ke roll UTUH secara FIFO (dibuat_pada ASC)
   * 3. Jika total stok kurang dari permintaan -> habiskan roll tersisa hingga 0, set stok_minus = true & catat deficit_meters
   */
  static async consumeCable(
    input: {
      tipeId: number;
      meters: number;
      userId: string;
      actorId?: string;
      actorName?: string;
      recordedById?: string;
      recordedByName?: string;
      recordedByRole?: string;
      onBehalfReason?: string;
      occurredAt?: string;
      source?: 'MANUAL' | 'REQUEST' | 'TICKET';
      externalRef?: string | null;
      onBehalfOfUserId?: string | null;
      recipientDestination?: string;
      requestId?: string | null;
      catatan?: string;
      skipWaAlert?: boolean;
    },
    options?: { conn?: DbTxConnection; _skipLock?: boolean }
  ): Promise<ConsumeCableResult> {
    const requestedCm = toCm(Number(input.meters));
    if (requestedCm <= 0) {
      throw new Error('Panjang kabel yang dipakai harus lebih besar dari 0 meter.');
    }

    const tipe = await CatalogService.getTipeById(input.tipeId);
    if (!tipe || !tipe.aktif) {
      throw new Error(`Varian kabel #${input.tipeId} tidak ditemukan atau tidak aktif.`);
    }
    if (tipe.mode_stok !== 'roll_meter') {
      throw new Error(`Varian "${tipe.nama_tipe}" bukan bertipe Roll (meter).`);
    }

    const executeConsume = async () => {
      const inner = async (conn: DbTxConnection): Promise<ConsumeCableResult> => {
        const allRolls = await this.queryRollRowsByTipe(tipe.id, conn, true);
        const candidates = this.sortRollsForConsume(
          allRolls.filter(
            (r) =>
              r.kondisi !== 'Rusak' &&
              (r.roll_status === 'TERBUKA' || r.roll_status === 'UTUH') &&
              toCm(r.length_remaining) > 0
          )
        );

        let needCm = requestedCm;
        const nowUtcSql = toMysqlUtcDatetime(new Date());
        const nowIso = new Date().toISOString();
        const deductions: ConsumeCableDeduction[] = [];
        const details: ActivityDetailInput[] = [];
        const boxAsalSet = new Set<string>();
        const namaSnapshot = `${tipe.produk_nama} - ${tipe.nama_tipe}`;

        for (const roll of candidates) {
          if (needCm <= 0) break;
          const remCm = toCm(roll.length_remaining);
          if (remCm <= 0) continue;

          const takeCm = Math.min(needCm, remCm);
          const newRemCm = remCm - takeCm;
          const newStatus: RollStatus = newRemCm === 0 ? 'HABIS' : 'TERBUKA';
          const openedAtVal = roll.opened_at ? toMysqlUtcDatetime(roll.opened_at) : nowUtcSql;

          await conn.query(
            `UPDATE item SET length_remaining = ?, roll_status = ?, opened_at = ? WHERE id = ?`,
            [fromCm(newRemCm), newStatus, openedAtVal, roll.id]
          );

          if (roll.box_kode) boxAsalSet.add(roll.box_kode);
          const takenMeters = fromCm(takeCm);
          const remainingAfter = fromCm(newRemCm);

          deductions.push({
            item_id: roll.id,
            kode_id: roll.kode_id,
            box_kode: roll.box_kode,
            meters: takenMeters,
            remaining_after: remainingAfter,
            status_before: roll.roll_status,
            status_after: newStatus
          });

          details.push({
            tipe_id: tipe.id,
            item_id: roll.id,
            kode_id: roll.kode_id,
            nama_snapshot: namaSnapshot,
            jumlah: takenMeters,
            status_sebelum: `${roll.roll_status} (${roll.length_remaining} m)`,
            status_sesudah: `${newStatus} (${remainingAfter} m)`
          });

          needCm -= takeCm;
        }

        const deductedCm = requestedCm - needCm;
        const stokMinus = needCm > 0;
        const deficitMeters = stokMinus ? fromCm(needCm) : 0;
        const requestedMeters = fromCm(requestedCm);

        if (details.length === 0) {
          details.push({
            tipe_id: tipe.id,
            item_id: null,
            kode_id: null,
            nama_snapshot: namaSnapshot,
            jumlah: requestedMeters,
            status_sebelum: 'HABIS (0 m)',
            status_sesudah: `STOK_MINUS (-${deficitMeters} m)`
          });
        }

        const cleanExternalRef = input.externalRef ? input.externalRef.trim() : null;
        const activeTicketKey =
          cleanExternalRef && input.source === 'TICKET' ? `${cleanExternalRef}::${tipe.id}` : null;

        const rollSummaryNote =
          deductions.length > 0
            ? deductions.map((d) => `${d.kode_id}: -${d.meters}m (sisa ${d.remaining_after}m)`).join(', ')
            : 'Tidak ada roll tersisa';
        const minusNote = stokMinus ? ` [STOK MINUS: defisit ${deficitMeters} m]` : '';
        const boxAsal = Array.from(boxAsalSet).join(', ') || null;

        const txLog = await ActivityLogService.recordActivity(
          {
            aksi: input.requestId ? 'ambil_request' : 'pemakaian_kabel',
            pelaku_id: input.actorId || input.userId,
            actor_id: input.actorId || input.userId,
            actor_nama: input.actorName,
            recorded_by_id: input.recordedById || input.userId,
            recorded_by_nama: input.recordedByName,
            recorded_by_role: input.recordedByRole,
            on_behalf_reason: input.onBehalfReason,
            occurred_at: input.occurredAt,
            request_id: input.requestId || null,
            tipe_mutasi: 'KELUAR',
            reference_type:
              input.source === 'TICKET'
                ? 'TICKET_CABLE'
                : input.requestId
                  ? 'REQUEST_PICKUP'
                  : 'CABLE_OUT',
            reference_number: cleanExternalRef || `CBL-OUT-${requestedMeters}M`,
            recipient_destination: input.recipientDestination || input.actorName || boxAsal || 'Lapangan',
            qty_total: Math.max(1, Math.round(requestedMeters)),
            box_asal: boxAsal,
            source: input.source || 'MANUAL',
            external_ref: cleanExternalRef,
            cable_tipe_id: tipe.id,
            on_behalf_of_user_id: input.onBehalfOfUserId || null,
            tx_status: 'AKTIF',
            stok_minus: stokMinus ? 1 : 0,
            deficit_meters: deficitMeters,
            requested_meters: requestedMeters,
            active_ticket_key: activeTicketKey,
            is_demo: Number(tipe.is_demo || 0) === 1 ? 1 : 0,
            catatan:
              input.catatan ||
              `Pemakaian kabel ${namaSnapshot}: ${requestedMeters} m (${rollSummaryNote})${minusNote}`,
            details
          },
          conn
        );

        const isDemoFlag = Number(tipe.is_demo || 0) === 1 ? 1 : 0;
        for (const d of deductions) {
          const entryId = `cue-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
          await conn.query(
            `INSERT INTO cable_usage_entries (id, transaction_id, item_id, meters, created_at, is_demo)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [entryId, txLog.transaksiId, d.item_id, d.meters, toMysqlUtcDatetime(nowIso), isDemoFlag]
          );
        }

        const summaryAfter = await this.getCableSummaryByTipe(tipe.id, conn);

        return {
          success: true,
          transaction_id: txLog.transaksiId,
          id_aktivitas: txLog.idAktivitas,
          tipe_id: tipe.id,
          requested_meters: requestedMeters,
          meters_deducted: fromCm(deductedCm),
          stok_minus: stokMinus,
          deficit_meters: deficitMeters,
          deductions,
          summary_after: summaryAfter
        };
      };

      const res = options?.conn ? await inner(options.conn) : await runTransaction(inner);

      if (!input.skipWaAlert && !options?.conn) {
        WhatsappAlertService.evaluateAndNotifyCable(tipe.id, {
          stokMinus: res.stok_minus,
          deficitMeters: res.deficit_meters,
          triggerSource:
            input.source === 'TICKET' ? `Integrasi Tiket (${input.externalRef || ''})` : 'Pemakaian Kabel Gudang'
        }).catch((err) => {
          console.warn('[CableStockService] Non-fatal WA cable alert error:', err?.message || err);
        });
      }

      return res;
    };

    if (options?._skipLock) {
      return await executeConsume();
    }
    return await withTipeLock(tipe.id, executeConsume);
  }

  /**
   * Membatalkan transaksi pemakaian kabel (mengembalikan sisa meter ke setiap roll tanpa menghapus transaksi)
   */
  static async revertCableUsage(
    transactionId: string,
    actorUserId: string,
    options?: { conn?: DbTxConnection; _skipLock?: boolean; reason?: string }
  ): Promise<{
    success: boolean;
    transaction_id: string;
    reverted_rolls: number;
    meters_restored: number;
    cable_tipe_id: number | null;
  }> {
    const txRows = options?.conn
      ? await options.conn.query<any[]>('SELECT * FROM transaksi WHERE id = ?', [transactionId])
      : await executeQuery<any>('SELECT * FROM transaksi WHERE id = ?', [transactionId]);

    if (!txRows || txRows.length === 0) {
      throw new Error(`Transaksi "${transactionId}" tidak ditemukan.`);
    }
    const existingTx = txRows[0];
    if (existingTx.tx_status === 'DIBATALKAN') {
      throw new Error(`Transaksi "${existingTx.id_aktivitas || transactionId}" sudah berstatus DIBATALKAN.`);
    }

    const entries = options?.conn
      ? await options.conn.query<any[]>('SELECT * FROM cable_usage_entries WHERE transaction_id = ?', [transactionId])
      : await executeQuery<any>('SELECT * FROM cable_usage_entries WHERE transaction_id = ?', [transactionId]);

    const inferTipeId = Number(existingTx.cable_tipe_id || 0);

    const runRevert = async () => {
      const inner = async (conn: DbTxConnection) => {
        const currentTxRows = await conn.query<any[]>('SELECT * FROM transaksi WHERE id = ?', [transactionId]);
        const currentTx = currentTxRows?.[0];
        if (!currentTx) throw new Error(`Transaksi "${transactionId}" tidak ditemukan.`);
        if (currentTx.tx_status === 'DIBATALKAN') {
          throw new Error(`Transaksi "${currentTx.id_aktivitas || transactionId}" sudah berstatus DIBATALKAN.`);
        }

        const txEntries = await conn.query<any[]>(
          'SELECT * FROM cable_usage_entries WHERE transaction_id = ?',
          [transactionId]
        );

        let restoredCmTotal = 0;
        const restoredDetails: ActivityDetailInput[] = [];
        const nowUtcSql = toMysqlUtcDatetime(new Date());

        for (const ent of Array.isArray(txEntries) ? txEntries : []) {
          const entryCm = toCm(Number(ent.meters || 0));
          if (entryCm <= 0) continue;

          const itemRows = await conn.query<any[]>('SELECT * FROM item WHERE id = ?', [ent.item_id]);
          if (!itemRows || itemRows.length === 0) continue;
          const roll = this.normalizeRollRow(itemRows[0]);

          const initCm = toCm(roll.length_initial);
          const curCm = toCm(roll.length_remaining);
          const nextCm = Math.min(initCm, Math.max(0, curCm + entryCm));
          const nextStatus = computeRollStatus(nextCm, initCm);
          const nextOpenedAt =
            nextStatus === 'UTUH'
              ? null
              : roll.opened_at
                ? toMysqlUtcDatetime(roll.opened_at)
                : nowUtcSql;

          await conn.query(
            `UPDATE item SET length_remaining = ?, roll_status = ?, opened_at = ? WHERE id = ?`,
            [fromCm(nextCm), nextStatus, nextOpenedAt, roll.id]
          );

          restoredCmTotal += nextCm - curCm;
          restoredDetails.push({
            tipe_id: roll.tipe_id,
            item_id: roll.id,
            kode_id: roll.kode_id,
            nama_snapshot: `Revert ${roll.kode_id}`,
            jumlah: fromCm(entryCm),
            status_sebelum: `${roll.roll_status} (${roll.length_remaining} m)`,
            status_sesudah: `${nextStatus} (${fromCm(nextCm)} m)`
          });
        }

        await conn.query(
          `UPDATE transaksi SET tx_status = 'DIBATALKAN', active_ticket_key = NULL WHERE id = ?`,
          [transactionId]
        );

        await ActivityLogService.recordActivity(
          {
            aksi: 'batal_pemakaian_kabel',
            pelaku_id: actorUserId,
            actor_id: actorUserId,
            recorded_by_id: actorUserId,
            correction_of_id: transactionId,
            tipe_mutasi: 'SYSTEM',
            reference_type: 'CABLE_REVERT',
            reference_number: existingTx.id_aktivitas || transactionId,
            cable_tipe_id: inferTipeId || null,
            requested_meters: fromCm(restoredCmTotal),
            qty_total: Math.max(0, Math.round(fromCm(restoredCmTotal))),
            is_demo: Number(currentTx.is_demo || 0) === 1 ? 1 : 0,
            catatan:
              options?.reason ||
              `Membatalkan pemakaian kabel ${existingTx.id_aktivitas || transactionId} (+${fromCm(restoredCmTotal)} m dikembalikan)`,
            details: restoredDetails
          },
          conn
        );

        return {
          success: true,
          transaction_id: transactionId,
          reverted_rolls: restoredDetails.length,
          meters_restored: fromCm(restoredCmTotal),
          cable_tipe_id: inferTipeId || null
        };
      };

      return options?.conn ? await inner(options.conn) : await runTransaction(inner);
    };

    if (options?._skipLock || !inferTipeId) {
      return await runRevert();
    }
    return await withTipeLock(inferTipeId, runRevert);
  }

  /**
   * Penyesuaian simultan panjang sisa 1 atau 2+ roll sekaligus (misal 2 roll sama-sama terpakai di lapangan)
   */
  static async adjustMultipleRolls(input: {
    adjustments: Array<{ itemId: string; newRemaining: number }>;
    reason: string;
    userId: string;
    actorRole: string;
    actorName?: string;
  }): Promise<{
    success: boolean;
    message: string;
    transaction_id: string;
    id_aktivitas: string;
    adjustedCount: number;
    rolls: CableRollRecord[];
  }> {
    const role = normalizeRole(input.actorRole);
    if (role !== 'admin' && role !== 'developer') {
      const err: any = new Error('Hanya Admin atau Developer yang berwenang menyesuaikan panjang roll kabel.');
      err.status = 403;
      throw err;
    }

    const reason = String(input.reason || '').trim();
    if (reason.length < 3) {
      throw new Error('Alasan koreksi wajib diisi minimal 3 karakter.');
    }

    if (!Array.isArray(input.adjustments) || input.adjustments.length === 0) {
      throw new Error('Pilih minimal 1 roll kabel untuk disesuaikan.');
    }

    const seenIds = new Set<string>();
    const preloadedRolls: Array<{ roll: CableRollRecord; newCm: number }> = [];
    const involvedTipeIds: number[] = [];

    for (const adj of input.adjustments) {
      const cleanId = String(adj.itemId || '').trim();
      if (!cleanId) throw new Error('ID roll kabel tidak valid.');
      if (seenIds.has(cleanId)) {
        throw new Error(`Roll kabel "${cleanId}" duplikat dalam daftar koreksi.`);
      }
      seenIds.add(cleanId);

      const rows = await executeQuery<any>(
        `SELECT i.*, b.kode as box_kode, b.keterangan as box_keterangan
         FROM item i
         LEFT JOIN box b ON i.box_id = b.id
         WHERE i.id = ? OR UPPER(i.kode_id) = UPPER(?)`,
        [cleanId, cleanId]
      );
      if (!rows || rows.length === 0) {
        throw new Error(`Roll kabel "${cleanId}" tidak ditemukan.`);
      }

      const roll = this.normalizeRollRow(rows[0]);
      const tipe = await CatalogService.getTipeById(roll.tipe_id);
      if (!tipe || tipe.mode_stok !== 'roll_meter') {
        throw new Error(`Item "${roll.kode_id}" bukan bagian dari stok kabel Roll (meter).`);
      }

      const newCm = toCm(Number(adj.newRemaining));
      const initCm = toCm(roll.length_initial);
      if (!Number.isFinite(Number(adj.newRemaining)) || newCm < 0 || newCm > initCm) {
        throw new Error(
          `Sisa panjang baru untuk roll "${roll.kode_id}" harus di antara 0 dan ${roll.length_initial} meter.`
        );
      }

      preloadedRolls.push({ roll, newCm });
      involvedTipeIds.push(roll.tipe_id);
    }

    return await withSortedTipeLocks(involvedTipeIds, async () => {
      return await runTransaction(async (conn) => {
        const nowUtcSql = toMysqlUtcDatetime(new Date());
        const nowIso = new Date().toISOString();
        const details: ActivityDetailInput[] = [];
        const updatedRolls: CableRollRecord[] = [];
        const cueToInsert: Array<{ itemId: string; meters: number }> = [];
        let netAbsCm = 0;

        for (const entry of preloadedRolls) {
          const freshRows = await conn.query<any[]>(
            `SELECT i.*, b.kode as box_kode, b.keterangan as box_keterangan
             FROM item i LEFT JOIN box b ON i.box_id = b.id WHERE i.id = ?`,
            [entry.roll.id]
          );
          const roll = this.normalizeRollRow(freshRows[0] || entry.roll);
          const oldCm = toCm(roll.length_remaining);
          const initCm = toCm(roll.length_initial);
          const newCm = entry.newCm;
          const deltaCm = oldCm - newCm; // > 0 = pengurangan stok; < 0 = penambahan kembali
          const newStatus = computeRollStatus(newCm, initCm);
          const newOpenedAt =
            newStatus === 'UTUH'
              ? null
              : roll.opened_at
                ? toMysqlUtcDatetime(roll.opened_at)
                : nowUtcSql;

          await conn.query(
            `UPDATE item SET length_remaining = ?, roll_status = ?, opened_at = ? WHERE id = ?`,
            [fromCm(newCm), newStatus, newOpenedAt, roll.id]
          );

          const updatedRoll: CableRollRecord = {
            ...roll,
            length_remaining: fromCm(newCm),
            roll_status: newStatus,
            opened_at: newStatus === 'UTUH' ? null : (roll.opened_at || nowIso)
          };
          updatedRolls.push(updatedRoll);

          if (deltaCm !== 0) {
            netAbsCm += Math.abs(deltaCm);
            cueToInsert.push({ itemId: roll.id, meters: fromCm(deltaCm) });
          }

          details.push({
            tipe_id: roll.tipe_id,
            item_id: roll.id,
            kode_id: roll.kode_id,
            nama_snapshot: `Koreksi ${roll.kode_id}`,
            jumlah: fromCm(Math.abs(deltaCm)),
            status_sebelum: `${roll.roll_status} (${roll.length_remaining} m)`,
            status_sesudah: `${newStatus} (${fromCm(newCm)} m)`
          });
        }

        const summaryText = updatedRolls
          .map((u, idx) => `${u.kode_id}: ${preloadedRolls[idx].roll.length_remaining}m -> ${u.length_remaining}m`)
          .join('; ');

        const isDemoAdjust = preloadedRolls.some((p) => Number((p.roll as any).is_demo || 0) === 1) ? 1 : 0;
        const txLog = await ActivityLogService.recordActivity(
          {
            aksi: 'koreksi_roll_kabel',
            pelaku_id: input.userId,
            actor_id: input.userId,
            actor_nama: input.actorName,
            recorded_by_id: input.userId,
            recorded_by_nama: input.actorName,
            recorded_by_role: input.actorRole,
            source: 'KOREKSI',
            tipe_mutasi: 'SYSTEM',
            reference_type: updatedRolls.length > 1 ? 'CABLE_BULK_ADJUST' : 'CABLE_ADJUST',
            reference_number: `ADJ-${updatedRolls.length}ROLL`,
            cable_tipe_id: involvedTipeIds[0] || null,
            requested_meters: fromCm(netAbsCm),
            qty_total: updatedRolls.length,
            is_demo: isDemoAdjust,
            catatan: `Koreksi ${updatedRolls.length} roll (${summaryText}) · Alasan: ${reason}`,
            details
          },
          conn
        );

        for (const cue of cueToInsert) {
          const entryId = `cue-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
          await conn.query(
            `INSERT INTO cable_usage_entries (id, transaction_id, item_id, meters, created_at, is_demo)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [entryId, txLog.transaksiId, cue.itemId, cue.meters, nowUtcSql, isDemoAdjust]
          );
        }

        return {
          success: true,
          message: `Berhasil menyesuaikan sisa panjang ${updatedRolls.length} roll kabel.`,
          transaction_id: txLog.transaksiId,
          id_aktivitas: txLog.idAktivitas,
          adjustedCount: updatedRolls.length,
          rolls: updatedRolls
        };
      });
    });
  }

  static async adjustRollRemaining(input: {
    itemId: string;
    newRemaining: number;
    reason: string;
    userId: string;
    actorRole: string;
    actorName?: string;
  }) {
    const res = await this.adjustMultipleRolls({
      adjustments: [{ itemId: input.itemId, newRemaining: input.newRemaining }],
      reason: input.reason,
      userId: input.userId,
      actorRole: input.actorRole,
      actorName: input.actorName
    });
    return {
      ...res,
      roll: res.rolls[0]
    };
  }

  static async findActiveTicketTransaction(ticketId: string, tipeId: number) {
    const showDemo = await isDemoModeEnabled();
    const activeTicketKey = `${ticketId.trim()}::${tipeId}`;
    const rows = await executeQuery<any>(
      `SELECT * FROM transaksi WHERE active_ticket_key = ?${demoModeSqlPredicate(undefined, showDemo)} LIMIT 1`,
      [activeTicketKey]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  static async listDeficitAlerts(tipeId?: number) {
    const showDemo = await isDemoModeEnabled();
    const hasFilter = Number.isFinite(tipeId) && Number(tipeId) > 0;
    const rows = await executeQuery<any>(
      `SELECT t.*, p.nama as cable_produk_nama, tp.nama_tipe as cable_tipe_nama
       FROM transaksi t
       LEFT JOIN tipe tp ON t.cable_tipe_id = tp.id
       LEFT JOIN produk p ON tp.produk_id = p.id
       WHERE t.stok_minus = 1 AND t.tx_status = 'AKTIF'${hasFilter ? ' AND t.cable_tipe_id = ?' : ''}${demoModeSqlPredicate('t', showDemo)}
       ORDER BY COALESCE(t.occurred_at, t.waktu) DESC`,
      hasFilter ? [Number(tipeId)] : []
    );
    return (Array.isArray(rows) ? rows : []).map((r) => ({
      id: r.id,
      id_aktivitas: r.id_aktivitas,
      cable_tipe_id: r.cable_tipe_id ? Number(r.cable_tipe_id) : null,
      cable_produk_nama: r.cable_produk_nama || null,
      cable_tipe_nama: r.cable_tipe_nama || null,
      requested_meters: r.requested_meters !== null && r.requested_meters !== undefined ? Number(r.requested_meters) : 0,
      deficit_meters: r.deficit_meters !== null && r.deficit_meters !== undefined ? Number(r.deficit_meters) : 0,
      external_ref: r.external_ref || null,
      source: r.source || null,
      actor_nama: r.actor_nama || r.nama_pelaku || r.pelaku_id,
      occurred_at: r.occurred_at || r.waktu,
      catatan: r.catatan || null
    }));
  }

  static async resolveDeficitAlert(transactionId: string, userId: string, actorRole: string) {
    const role = normalizeRole(actorRole);
    if (role !== 'admin' && role !== 'developer') {
      const err: any = new Error('Hanya Admin atau Developer yang berwenang menutup alert defisit kabel.');
      err.status = 403;
      throw err;
    }

    const rows = await executeQuery<any>('SELECT * FROM transaksi WHERE id = ?', [transactionId]);
    if (!rows || rows.length === 0) {
      throw new Error(`Transaksi "${transactionId}" tidak ditemukan.`);
    }

    await executeQuery('UPDATE transaksi SET stok_minus = 0 WHERE id = ?', [transactionId]);
    await ActivityLogService.recordActivity({
      aksi: 'koreksi_roll_kabel',
      pelaku_id: userId,
      correction_of_id: transactionId,
      source: 'KOREKSI',
      tipe_mutasi: 'SYSTEM',
      cable_tipe_id: rows[0].cable_tipe_id ? Number(rows[0].cable_tipe_id) : null,
      is_demo: Number(rows[0].is_demo || 0) === 1 ? 1 : 0,
      catatan: `Menandai alert stok minus ${rows[0].id_aktivitas || transactionId} telah diselesaikan`
    });

    return { success: true, message: 'Alert defisit kabel ditandai telah diselesaikan.' };
  }

  /**
   * Migrasi stok kabel legacy (stok_jumlah atau item non-roll) ke mode_stok = 'roll_meter' secara atomik
   */
  static async migrateLegacyCableStock(input: {
    mappings: Array<{
      tipeId: number;
      rollLengthDefault: number;
      inputMode: 'total_meters' | 'roll_count';
      totalMeters?: number;
      rollCount?: number;
      boxId?: string;
      prefixId?: string;
    }>;
    userId: string;
    actorRole: string;
    actorName?: string;
  }) {
    const role = normalizeRole(input.actorRole);
    if (role !== 'admin' && role !== 'developer') {
      const err: any = new Error('Hanya Admin atau Developer yang berwenang melakukan migrasi stok kabel legacy.');
      err.status = 403;
      throw err;
    }

    if (!Array.isArray(input.mappings) || input.mappings.length === 0) {
      throw new Error('Pilih minimal 1 varian kabel untuk dimigrasi.');
    }

    const boxes = await StockService.listBoxes();
    const defaultBox = boxes.find((b) => b.kode === 'BOX-A-01') || boxes[0];
    if (!defaultBox) {
      throw new Error('Belum ada Storage Box aktif untuk menampung roll hasil migrasi.');
    }

    const tipeIds = input.mappings.map((m) => Number(m.tipeId));

    return await withSortedTipeLocks(tipeIds, async () => {
      return await runTransaction(async (conn) => {
        const results: Array<{
          tipe_id: number;
          nama: string;
          rolls_created: number;
          total_meter: number;
        }> = [];

        for (const m of input.mappings) {
          const tipe = await CatalogService.getTipeById(Number(m.tipeId));
          if (!tipe || !tipe.aktif) {
            throw new Error(`Varian tipe #${m.tipeId} tidak ditemukan.`);
          }
          if (tipe.mode_stok === 'roll_meter') {
            throw new Error(`Varian "${tipe.produk_nama} - ${tipe.nama_tipe}" sudah menggunakan mode Roll (meter).`);
          }

          const rollLength = fromCm(toCm(Number(m.rollLengthDefault)));
          const rollCm = toCm(rollLength);
          if (rollCm <= 0) {
            throw new Error(`Panjang standar per roll untuk "${tipe.nama_tipe}" harus lebih besar dari 0.`);
          }

          const targetBoxId = m.boxId || defaultBox.id;
          const targetBox = await StockService.getBoxById(targetBoxId);
          if (!targetBox || !targetBox.aktif) {
            throw new Error(`Storage Box tujuan "${targetBoxId}" tidak valid.`);
          }

          const rollSpecs: Array<{ initial: number; remaining: number; status: RollStatus; openedAt: string | null }> = [];
          const nowUtcSql = toMysqlUtcDatetime(new Date());

          if (m.inputMode === 'roll_count') {
            const count = Math.floor(Number(m.rollCount || 0));
            if (count < 0 || count > 500) {
              throw new Error(`Jumlah roll untuk "${tipe.nama_tipe}" harus di antara 0 dan 500.`);
            }
            for (let i = 0; i < count; i++) {
              rollSpecs.push({ initial: rollLength, remaining: rollLength, status: 'UTUH', openedAt: null });
            }
          } else {
            const totalCm = toCm(Number(m.totalMeters || 0));
            if (totalCm < 0) {
              throw new Error(`Total meter untuk "${tipe.nama_tipe}" tidak boleh negatif.`);
            }
            const fullRolls = Math.floor(totalCm / rollCm);
            const remCm = totalCm % rollCm;
            if (fullRolls + (remCm > 0 ? 1 : 0) > 500) {
              throw new Error(`Hasil konversi roll melebihi batas 500 roll untuk "${tipe.nama_tipe}".`);
            }
            for (let i = 0; i < fullRolls; i++) {
              rollSpecs.push({ initial: rollLength, remaining: rollLength, status: 'UTUH', openedAt: null });
            }
            if (remCm > 0) {
              rollSpecs.push({
                initial: rollLength,
                remaining: fromCm(remCm),
                status: 'TERBUKA',
                openedAt: nowUtcSql
              });
            }
          }

          const nextPrefix = m.prefixId?.trim() || tipe.prefix_id || `CBL-${tipe.id}`;
          const nextSumberId = tipe.sumber_id === 'tanpa_id' ? 'otomatis' : tipe.sumber_id;

          await conn.query(
            `UPDATE tipe SET sumber_id = ?, mode_stok = ?, prefix_id = ?, pola_id = ?, roll_length_default = ? WHERE id = ?`,
            [nextSumberId, 'roll_meter', nextPrefix, tipe.pola_id || null, rollLength, tipe.id]
          );
          await conn.query('UPDATE tipe SET id_dikunci = 1 WHERE id = ?', [tipe.id]);

          const codes =
            rollSpecs.length > 0
              ? await this.generateUniqueRollCodes({ id: tipe.id, prefix_id: nextPrefix, nama_tipe: tipe.nama_tipe }, rollSpecs.length, conn)
              : [];

          const details: ActivityDetailInput[] = [];
          const namaSnapshot = `${tipe.produk_nama} - ${tipe.nama_tipe}`;
          let totalMeterMigratedCm = 0;

          for (let idx = 0; idx < rollSpecs.length; idx++) {
            const spec = rollSpecs[idx];
            const kode = codes[idx];
            const itemId = `item-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
            await conn.query(
              `INSERT INTO item (id, kode_id, tipe_id, box_id, status, kondisi, catatan_kondisi, length_initial, length_remaining, roll_status, opened_at)
               VALUES (?, ?, ?, ?, 'aktif', 'Baik', 'Migrasi legacy kabel', ?, ?, ?, ?)`,
              [itemId, kode, tipe.id, targetBox.id, spec.initial, spec.remaining, spec.status, spec.openedAt]
            );
            totalMeterMigratedCm += toCm(spec.remaining);
            details.push({
              tipe_id: tipe.id,
              item_id: itemId,
              kode_id: kode,
              nama_snapshot: namaSnapshot,
              jumlah: spec.remaining,
              status_sebelum: 'LEGACY',
              status_sesudah: `${spec.status} (${spec.remaining} m)`
            });
          }

          // Nolkan / bersihkan stok_jumlah lama hanya setelah roll baru tersimpan di DB
          await conn.query('DELETE FROM stok_jumlah WHERE tipe_id = ?', [tipe.id]);

          const migratedMeters = fromCm(totalMeterMigratedCm);
          await ActivityLogService.recordActivity(
            {
              aksi: 'migrasi_kabel_legacy',
              pelaku_id: input.userId,
              actor_id: input.userId,
              actor_nama: input.actorName,
              recorded_by_id: input.userId,
              recorded_by_role: input.actorRole,
              tipe_mutasi: 'MASUK',
              reference_type: 'CABLE_LEGACY_MIGRATION',
              reference_number: `MIG-TIPE-${tipe.id}`,
              cable_tipe_id: tipe.id,
              requested_meters: migratedMeters,
              qty_total: rollSpecs.length,
              box_tujuan: targetBox.kode,
              catatan: `Migrasi kabel legacy "${namaSnapshot}" -> ${rollSpecs.length} roll (${migratedMeters} m, default ${rollLength} m/roll)`,
              details
            },
            conn
          );

          results.push({
            tipe_id: tipe.id,
            nama: namaSnapshot,
            rolls_created: rollSpecs.length,
            total_meter: migratedMeters
          });
        }

        return {
          success: true,
          message: `Berhasil memigrasikan ${results.length} varian kabel ke sistem Roll (meter).`,
          migrated: results
        };
      });
    });
  }
}
