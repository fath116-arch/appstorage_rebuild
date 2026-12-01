/**
 * Demo Data Management Service (MariaDB + Memory Mode)
 * - Idempotent demo seeding across Catalog, Stock, Requests, Ledger, and Ticket Integration (is_demo = 1)
 * - Safe demo cleanup (deletes ONLY is_demo = 1 records & linked logs, never touches is_demo = 0 real data)
 * - Production environment detection guard
 */

import crypto from 'crypto';
import { executeQuery, getDbRuntimeStatus, memoryStore, runTransaction } from '../db/database';
import { toMysqlUtcDatetime, toMysqlUtcSeconds } from '../utils/timezone';

export interface DemoEntityCounts {
  jenis: number;
  atribut: number;
  atribut_opsi: number;
  produk: number;
  tipe: number;
  tipe_nilai: number;
  box: number;
  item: number;
  stok_jumlah: number;
  request: number;
  transaksi: number;
  transaksi_detail: number;
  cable_usage_entries: number;
  api_keys: number;
  ticket_consumptions: number;
  ticket_idempotency: number;
  ticket_integration_logs: number;
  total: number;
}

export interface DemoDataCountSummary {
  runtimeMode: 'mariadb' | 'memory';
  demo: DemoEntityCounts;
  real: DemoEntityCounts;
}

export interface ProductionAssessment {
  isProduction: boolean;
  reasons: string[];
  runtimeMode: 'mariadb' | 'memory';
  targetDatabase: string;
  targetHost: string;
}

export interface SeedDemoResult {
  success: boolean;
  runtimeMode: 'mariadb' | 'memory';
  created: Record<string, number>;
  countsAfter: DemoDataCountSummary;
  demoApiKeyToken: string;
}

export interface CleanDemoResult {
  success: boolean;
  dryRun: boolean;
  runtimeMode: 'mariadb' | 'memory';
  productionAssessment: ProductionAssessment;
  deleted: DemoEntityCounts;
  deletedTotal: number;
  beforeCounts: DemoDataCountSummary;
  afterCounts: DemoDataCountSummary;
}

const DEMO_API_KEY_RAW = 'fops_demo_sandbox_key_v1302';
const DEMO_API_KEY_HASH = crypto.createHash('sha256').update(DEMO_API_KEY_RAW).digest('hex');

const LOCAL_HOSTS = new Set(['', 'localhost', '127.0.0.1', '::1', 'mariadb', 'db', 'mysql']);

function emptyCounts(): DemoEntityCounts {
  return {
    jenis: 0,
    atribut: 0,
    atribut_opsi: 0,
    produk: 0,
    tipe: 0,
    tipe_nilai: 0,
    box: 0,
    item: 0,
    stok_jumlah: 0,
    request: 0,
    transaksi: 0,
    transaksi_detail: 0,
    cable_usage_entries: 0,
    api_keys: 0,
    ticket_consumptions: 0,
    ticket_idempotency: 0,
    ticket_integration_logs: 0,
    total: 0
  };
}

function sumCounts(c: Omit<DemoEntityCounts, 'total'>): DemoEntityCounts {
  const total =
    c.jenis +
    c.atribut +
    c.atribut_opsi +
    c.produk +
    c.tipe +
    c.tipe_nilai +
    c.box +
    c.item +
    c.stok_jumlah +
    c.request +
    c.transaksi +
    c.transaksi_detail +
    c.cable_usage_entries +
    c.api_keys +
    c.ticket_consumptions +
    c.ticket_idempotency +
    c.ticket_integration_logs;
  return { ...c, total };
}

function nextNumericId(map: Map<number, any>): number {
  let maxId = 0;
  for (const key of map.keys()) {
    const n = Number(key);
    if (Number.isFinite(n) && n > maxId) maxId = n;
  }
  return maxId + 1;
}

export class DemoDataService {
  static assessProductionEnvironment(): ProductionAssessment {
    const runtime = getDbRuntimeStatus();
    const runtimeMode: 'mariadb' | 'memory' = runtime.isMariaDbActive ? 'mariadb' : 'memory';
    const nodeEnv = String(process.env.NODE_ENV || '').trim().toLowerCase();
    const targetDatabase = runtime.database || process.env.DB_NAME || process.env.MARIADB_DATABASE || '';
    const targetHost = runtime.host || process.env.DB_HOST || process.env.MARIADB_HOST || 'localhost';
    const reasons: string[] = [];

    if (nodeEnv === 'production') {
      reasons.push('NODE_ENV bernilai "production"');
    }

    if (runtime.isMariaDbActive) {
      if (/(^|[-_])(prod|production|live)([-_]|$)/i.test(targetDatabase)) {
        reasons.push(`Nama database MariaDB (${targetDatabase}) terdeteksi berpola produksi`);
      }
      const hostLower = targetHost.trim().toLowerCase();
      if (!LOCAL_HOSTS.has(hostLower)) {
        reasons.push(`Host MariaDB (${targetHost}) terdeteksi sebagai server eksternal/remote`);
      }
    }

    return {
      isProduction: reasons.length > 0,
      reasons,
      runtimeMode,
      targetDatabase,
      targetHost
    };
  }

  private static async resolveDemoActor(): Promise<{ id: string; name: string }> {
    const runtime = getDbRuntimeStatus();
    if (!runtime.isMariaDbActive) {
      const users = Array.from(memoryStore.users.values());
      const preferred =
        users.find((u) => u.status === 'ACTIVE' && u.role === 'technician') ||
        users.find((u) => u.status === 'ACTIVE') ||
        users[0];
      if (!preferred) {
        throw new Error('Tidak ada akun pengguna di memory store untuk menautkan data demo.');
      }
      return { id: preferred.id, name: preferred.name };
    }

    const rows = await executeQuery<{ id: string; name: string }>(
      `SELECT id, name FROM users
       WHERE status = 'ACTIVE'
       ORDER BY CASE WHEN role = 'technician' THEN 0 WHEN role = 'admin' THEN 1 ELSE 2 END, created_at ASC
       LIMIT 1`
    );
    if (rows && rows.length > 0) {
      return rows[0];
    }
    const anyUser = await executeQuery<{ id: string; name: string }>('SELECT id, name FROM users LIMIT 1');
    if (anyUser && anyUser.length > 0) {
      return anyUser[0];
    }
    throw new Error('Belum ada akun pengguna di tabel users. Jalankan "npm run setup:admin" terlebih dahulu sebelum seed data demo.');
  }

  static async getDemoDataCounts(): Promise<DemoDataCountSummary> {
    const runtime = getDbRuntimeStatus();
    if (!runtime.isMariaDbActive) {
      return this.getMemoryCounts();
    }
    return this.getMariaDbCounts();
  }

  private static getMemoryCounts(): DemoDataCountSummary {
    const demoJenisIds = new Set<number>();
    const demoTipeIds = new Set<number>();
    const demoAttrIds = new Set<number>();
    const demoItemIds = new Set<string>();
    const demoTxIds = new Set<string>();
    const demoApiKeyIds = new Set<string>();

    const isDemo = (row: any) => Number(row?.is_demo || 0) === 1;

    for (const j of memoryStore.jenis.values()) {
      if (isDemo(j)) demoJenisIds.add(Number(j.id));
    }
    for (const a of memoryStore.atribut.values()) {
      if (demoJenisIds.has(Number(a.jenis_id))) demoAttrIds.add(Number(a.id));
    }
    for (const t of memoryStore.tipe.values()) {
      if (isDemo(t)) demoTipeIds.add(Number(t.id));
    }
    for (const it of memoryStore.item_v2.values()) {
      if (isDemo(it)) demoItemIds.add(String(it.id));
    }
    for (const tx of memoryStore.transaksi_v2.values()) {
      if (isDemo(tx)) demoTxIds.add(String(tx.id));
    }
    for (const k of memoryStore.api_keys.values()) {
      if (isDemo(k)) demoApiKeyIds.add(String(k.id));
    }

    const splitCount = <T>(
      items: Iterable<T>,
      pred: (item: T) => boolean
    ): { demo: number; real: number } => {
      let d = 0;
      let r = 0;
      for (const item of items) {
        if (pred(item)) d++;
        else r++;
      }
      return { demo: d, real: r };
    };

    const jenisC = splitCount(memoryStore.jenis.values(), isDemo);
    const attrC = splitCount(memoryStore.atribut.values(), (a) => demoJenisIds.has(Number(a.jenis_id)));
    const attrOpsiC = splitCount(memoryStore.atribut_opsi.values(), (o) => demoAttrIds.has(Number(o.atribut_id)));
    const produkC = splitCount(memoryStore.produk.values(), isDemo);
    const tipeC = splitCount(memoryStore.tipe.values(), isDemo);
    const tipeNilaiC = splitCount(memoryStore.tipe_nilai.values(), (tn) => demoTipeIds.has(Number(tn.tipe_id)));
    const boxC = splitCount(memoryStore.box.values(), isDemo);
    const itemC = splitCount(memoryStore.item_v2.values(), isDemo);
    const sjC = splitCount(memoryStore.stok_jumlah.values(), isDemo);
    const reqC = splitCount(memoryStore.request.values(), isDemo);
    const txC = splitCount(memoryStore.transaksi_v2.values(), isDemo);
    const tdC = splitCount(
      memoryStore.transaksi_detail_v2,
      (td) => isDemo(td) || demoTxIds.has(String(td.transaksi_id))
    );
    const cueC = splitCount(
      memoryStore.cable_usage_entries,
      (c) => isDemo(c) || demoTxIds.has(String(c.transaction_id)) || demoItemIds.has(String(c.item_id))
    );
    const keysC = splitCount(memoryStore.api_keys.values(), isDemo);
    const consC = splitCount(memoryStore.ticket_consumptions.values(), isDemo);
    const idemC = splitCount(memoryStore.ticket_idempotency.values(), isDemo);
    const logsC = splitCount(
      memoryStore.ticket_integration_logs,
      (l) => isDemo(l) || (l.api_key_id && demoApiKeyIds.has(String(l.api_key_id)))
    );

    return {
      runtimeMode: 'memory',
      demo: sumCounts({
        jenis: jenisC.demo,
        atribut: attrC.demo,
        atribut_opsi: attrOpsiC.demo,
        produk: produkC.demo,
        tipe: tipeC.demo,
        tipe_nilai: tipeNilaiC.demo,
        box: boxC.demo,
        item: itemC.demo,
        stok_jumlah: sjC.demo,
        request: reqC.demo,
        transaksi: txC.demo,
        transaksi_detail: tdC.demo,
        cable_usage_entries: cueC.demo,
        api_keys: keysC.demo,
        ticket_consumptions: consC.demo,
        ticket_idempotency: idemC.demo,
        ticket_integration_logs: logsC.demo
      }),
      real: sumCounts({
        jenis: jenisC.real,
        atribut: attrC.real,
        atribut_opsi: attrOpsiC.real,
        produk: produkC.real,
        tipe: tipeC.real,
        tipe_nilai: tipeNilaiC.real,
        box: boxC.real,
        item: itemC.real,
        stok_jumlah: sjC.real,
        request: reqC.real,
        transaksi: txC.real,
        transaksi_detail: tdC.real,
        cable_usage_entries: cueC.real,
        api_keys: keysC.real,
        ticket_consumptions: consC.real,
        ticket_idempotency: idemC.real,
        ticket_integration_logs: logsC.real
      })
    };
  }

  private static async getMariaDbCounts(): Promise<DemoDataCountSummary> {
    const countSplit = async (sql: string): Promise<{ demo: number; real: number }> => {
      const rows = await executeQuery<{ demo_cnt?: number | string; real_cnt?: number | string }>(sql);
      return {
        demo: Number(rows?.[0]?.demo_cnt || 0),
        real: Number(rows?.[0]?.real_cnt || 0)
      };
    };

    const [
      jenisC,
      attrC,
      attrOpsiC,
      produkC,
      tipeC,
      tipeNilaiC,
      boxC,
      itemC,
      sjC,
      reqC,
      txC,
      tdC,
      cueC,
      keysC,
      consC,
      idemC,
      logsC
    ] = await Promise.all([
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM jenis'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(j.is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(j.is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM atribut a JOIN jenis j ON a.jenis_id = j.id'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(j.is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(j.is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM atribut_opsi ao JOIN atribut a ON ao.atribut_id = a.id JOIN jenis j ON a.jenis_id = j.id'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM produk'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM tipe'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(t.is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(t.is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM tipe_nilai tn JOIN tipe t ON tn.tipe_id = t.id'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM box'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM item'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM stok_jumlah'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM request'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM transaksi'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(td.is_demo,0)=1 OR COALESCE(tr.is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(td.is_demo,0)=0 AND COALESCE(tr.is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM transaksi_detail td LEFT JOIN transaksi tr ON td.transaksi_id = tr.id'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(c.is_demo,0)=1 OR COALESCE(t.is_demo,0)=1 OR COALESCE(i.is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(c.is_demo,0)=0 AND COALESCE(t.is_demo,0)=0 AND COALESCE(i.is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM cable_usage_entries c LEFT JOIN transaksi t ON c.transaction_id = t.id LEFT JOIN item i ON c.item_id = i.id'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM api_keys'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM ticket_consumptions'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM ticket_idempotency'),
      countSplit('SELECT SUM(CASE WHEN COALESCE(l.is_demo,0)=1 OR COALESCE(k.is_demo,0)=1 THEN 1 ELSE 0 END) AS demo_cnt, SUM(CASE WHEN COALESCE(l.is_demo,0)=0 AND COALESCE(k.is_demo,0)=0 THEN 1 ELSE 0 END) AS real_cnt FROM ticket_integration_logs l LEFT JOIN api_keys k ON l.api_key_id = k.id')
    ]);

    return {
      runtimeMode: 'mariadb',
      demo: sumCounts({
        jenis: jenisC.demo,
        atribut: attrC.demo,
        atribut_opsi: attrOpsiC.demo,
        produk: produkC.demo,
        tipe: tipeC.demo,
        tipe_nilai: tipeNilaiC.demo,
        box: boxC.demo,
        item: itemC.demo,
        stok_jumlah: sjC.demo,
        request: reqC.demo,
        transaksi: txC.demo,
        transaksi_detail: tdC.demo,
        cable_usage_entries: cueC.demo,
        api_keys: keysC.demo,
        ticket_consumptions: consC.demo,
        ticket_idempotency: idemC.demo,
        ticket_integration_logs: logsC.demo
      }),
      real: sumCounts({
        jenis: jenisC.real,
        atribut: attrC.real,
        atribut_opsi: attrOpsiC.real,
        produk: produkC.real,
        tipe: tipeC.real,
        tipe_nilai: tipeNilaiC.real,
        box: boxC.real,
        item: itemC.real,
        stok_jumlah: sjC.real,
        request: reqC.real,
        transaksi: txC.real,
        transaksi_detail: tdC.real,
        cable_usage_entries: cueC.real,
        api_keys: keysC.real,
        ticket_consumptions: consC.real,
        ticket_idempotency: idemC.real,
        ticket_integration_logs: logsC.real
      })
    };
  }

  static async seedDemoData(): Promise<SeedDemoResult> {
    const actor = await this.resolveDemoActor();
    const runtime = getDbRuntimeStatus();

    const created: Record<string, number> = {
      jenis: 0,
      atribut: 0,
      atribut_opsi: 0,
      produk: 0,
      tipe: 0,
      box: 0,
      item: 0,
      stok_jumlah: 0,
      request: 0,
      transaksi: 0,
      cable_usage_entries: 0,
      api_keys: 0,
      ticket_consumptions: 0,
      ticket_idempotency: 0,
      ticket_integration_logs: 0
    };

    if (!runtime.isMariaDbActive) {
      this.seedMemoryDemo(actor, created);
    } else {
      await this.seedMariaDbDemo(actor, created);
    }

    const countsAfter = await this.getDemoDataCounts();
    return {
      success: true,
      runtimeMode: runtime.isMariaDbActive ? 'mariadb' : 'memory',
      created,
      countsAfter,
      demoApiKeyToken: DEMO_API_KEY_RAW
    };
  }

  private static seedMemoryDemo(actor: { id: string; name: string }, created: Record<string, number>): void {
    const nowIso = new Date().toISOString();
    const earlierIso = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    const oneHourAgoIso = new Date(Date.now() - 3600 * 1000).toISOString();

    const ensureJenis = (nama: string, sumber: string, prefix: string): number => {
      const existing = Array.from(memoryStore.jenis.values()).find((j) => j.nama === nama);
      if (existing) {
        existing.is_demo = 1;
        existing.aktif = 1;
        return existing.id;
      }
      const id = nextNumericId(memoryStore.jenis);
      memoryStore.jenis.set(id, {
        id,
        nama,
        sumber_id_bawaan: sumber,
        prefix_id_bawaan: prefix,
        aktif: 1,
        is_demo: 1,
        dibuat_pada: nowIso
      });
      created.jenis++;
      return id;
    };

    const ensureAtribut = (
      jenisId: number,
      kode: string,
      nama: string,
      tipeIsian: 'angka' | 'pilihan' | 'teks',
      satuan: string | null,
      urutan: number
    ): number => {
      const existing = Array.from(memoryStore.atribut.values()).find(
        (a) => a.jenis_id === jenisId && a.kode === kode
      );
      if (existing) return existing.id;
      const id = nextNumericId(memoryStore.atribut);
      memoryStore.atribut.set(id, {
        id,
        jenis_id: jenisId,
        kode,
        nama,
        tipe_isian: tipeIsian,
        satuan,
        wajib: 1,
        urutan,
        masuk_nama: 1,
        dibuat_pada: nowIso
      });
      created.atribut++;
      return id;
    };

    const ensureOpsi = (atributId: number, nilai: string, urutan: number): number => {
      const existing = Array.from(memoryStore.atribut_opsi.values()).find(
        (o) => o.atribut_id === atributId && o.nilai === nilai
      );
      if (existing) return existing.id;
      const id = nextNumericId(memoryStore.atribut_opsi);
      memoryStore.atribut_opsi.set(id, { id, atribut_id: atributId, nilai, urutan });
      created.atribut_opsi++;
      return id;
    };

    const ensureProduk = (
      jenisId: number,
      nama: string,
      kategori: 'fast_moving' | 'recycle',
      kategoriBarang: 'Alat' | 'Barang Habis Pakai',
      tipeStok: string,
      catatan: string
    ): number => {
      const existing = Array.from(memoryStore.produk.values()).find(
        (p) => p.jenis_id === jenisId && p.nama === nama
      );
      if (existing) {
        existing.is_demo = 1;
        existing.aktif = 1;
        return existing.id;
      }
      const id = nextNumericId(memoryStore.produk);
      memoryStore.produk.set(id, {
        id,
        jenis_id: jenisId,
        nama,
        kategori,
        kategori_barang: kategoriBarang,
        tipe_stok: tipeStok,
        catatan,
        aktif: 1,
        is_demo: 1,
        dibuat_oleh: actor.id,
        dibuat_pada: nowIso
      });
      created.produk++;
      return id;
    };

    const ensureTipe = (
      produkId: number,
      namaTipe: string,
      sumberId: string,
      modeStok: string,
      prefixId: string,
      catatan: string,
      options?: { rollLengthDefault?: number | null; idDikunci?: number }
    ): number => {
      const existing = Array.from(memoryStore.tipe.values()).find(
        (t) => t.produk_id === produkId && t.nama_tipe === namaTipe
      );
      if (existing) {
        existing.is_demo = 1;
        existing.aktif = 1;
        if (options?.rollLengthDefault !== undefined) existing.roll_length_default = options.rollLengthDefault;
        if (options?.idDikunci !== undefined) existing.id_dikunci = options.idDikunci;
        return existing.id;
      }
      const id = nextNumericId(memoryStore.tipe);
      memoryStore.tipe.set(id, {
        id,
        produk_id: produkId,
        nama_tipe: namaTipe,
        catatan,
        sumber_id: sumberId,
        mode_stok: modeStok,
        prefix_id: prefixId,
        pola_id: null,
        roll_length_default: options?.rollLengthDefault ?? null,
        id_dikunci: options?.idDikunci ?? 0,
        aktif: 1,
        is_demo: 1,
        dibuat_pada: nowIso
      });
      created.tipe++;
      return id;
    };

    // 1. Katalog
    const jenisRouter = ensureJenis('[DEMO] Router & Switch', 'scan_sn', 'DM-RTR');
    const attrSpeed = ensureAtribut(jenisRouter, 'port_speed', 'Kecepatan Port', 'pilihan', null, 1);
    const attrPort = ensureAtribut(jenisRouter, 'jumlah_port', 'Jumlah Port', 'angka', 'Port', 2);
    const opsiGigabit = ensureOpsi(attrSpeed, 'Gigabit', 0);
    ensureOpsi(attrSpeed, '10G SFP+', 1);

    const jenisFiber = ensureJenis('[DEMO] Perangkat & Aksesoris Fiber', 'tanpa_id', 'DM-FO');
    const attrKonektor = ensureAtribut(jenisFiber, 'konektor', 'Tipe Konektor', 'pilihan', null, 1);
    const opsiScApc = ensureOpsi(attrKonektor, 'SC/APC', 0);
    ensureOpsi(attrKonektor, 'SC/UPC', 1);

    const prodMikrotik = ensureProduk(
      jenisRouter,
      'MikroTik RB750Gr3 [DEMO]',
      'recycle',
      'Alat',
      'unit',
      '[DEMO] Router hEX Gigabit untuk simulasi alur peminjaman alat'
    );
    const prodSwitch = ensureProduk(
      jenisRouter,
      'Switch TP-Link TL-SG108 [DEMO]',
      'fast_moving',
      'Barang Habis Pakai',
      'unit',
      '[DEMO] Switch 8-port unmanaged untuk simulasi stok unit'
    );
    const prodPatchcord = ensureProduk(
      jenisFiber,
      'Patchcord Fiber Optik [DEMO]',
      'fast_moving',
      'Barang Habis Pakai',
      'pcs',
      '[DEMO] Patchcord simplex 3m untuk simulasi stok jumlah & tiket'
    );
    const prodDropcore = ensureProduk(
      jenisFiber,
      'Dropcore FTTH 1 Core [DEMO]',
      'fast_moving',
      'Barang Habis Pakai',
      'meter',
      '[DEMO] Kabel Dropcore 1 Core roll 1000m untuk simulasi Cable Roll & Meter'
    );

    const tipeMk = ensureTipe(prodMikrotik, 'Gigabit / 5Port', 'scan_sn', 'per_id', 'DM-MK750', '[DEMO] Varian 5 Port Gigabit');
    memoryStore.tipe_nilai.set(`${tipeMk}_${attrSpeed}`, { tipe_id: tipeMk, atribut_id: attrSpeed, nilai_angka: null, opsi_id: opsiGigabit, nilai_teks: null });
    memoryStore.tipe_nilai.set(`${tipeMk}_${attrPort}`, { tipe_id: tipeMk, atribut_id: attrPort, nilai_angka: 5, opsi_id: null, nilai_teks: null });

    const tipeSw = ensureTipe(prodSwitch, 'Gigabit / 8Port', 'otomatis', 'per_id', 'DM-TPL8', '[DEMO] Varian 8 Port Gigabit');
    memoryStore.tipe_nilai.set(`${tipeSw}_${attrSpeed}`, { tipe_id: tipeSw, atribut_id: attrSpeed, nilai_angka: null, opsi_id: opsiGigabit, nilai_teks: null });
    memoryStore.tipe_nilai.set(`${tipeSw}_${attrPort}`, { tipe_id: tipeSw, atribut_id: attrPort, nilai_angka: 8, opsi_id: null, nilai_teks: null });

    const tipePc = ensureTipe(prodPatchcord, 'SC/APC 3m', 'tanpa_id', 'jumlah', 'DM-PCAPC', '[DEMO] Varian SC/APC 3 Meter');
    memoryStore.tipe_nilai.set(`${tipePc}_${attrKonektor}`, { tipe_id: tipePc, atribut_id: attrKonektor, nilai_angka: null, opsi_id: opsiScApc, nilai_teks: null });

    const tipeKbl = ensureTipe(
      prodDropcore,
      'Precon / Roll 1000m [DEMO]',
      'otomatis',
      'roll_meter',
      'DM-KBL1C',
      '[DEMO] Varian Kabel Roll & Meter 1000m',
      { rollLengthDefault: 1000, idDikunci: 1 }
    );
    memoryStore.tipe_nilai.set(`${tipeKbl}_${attrKonektor}`, { tipe_id: tipeKbl, atribut_id: attrKonektor, nilai_angka: null, opsi_id: opsiScApc, nilai_teks: null });

    // 2. Box & Stok
    const boxes = [
      { id: 'demo-box-01', kode: 'DEMO-BOX-01', keterangan: '[DEMO] Rak Khusus Simulasi & Pelatihan' },
      { id: 'demo-box-02', kode: 'DEMO-BOX-02', keterangan: '[DEMO] Box Cadangan Data Demo' }
    ];
    for (const b of boxes) {
      if (!memoryStore.box.has(b.id)) {
        memoryStore.box.set(b.id, { ...b, aktif: 1, is_demo: 1, dibuat_pada: nowIso });
        created.box++;
      } else {
        const cur = memoryStore.box.get(b.id);
        cur.is_demo = 1;
        cur.aktif = 1;
      }
    }

    const demoItems = [
      { id: 'demo-item-01', kode_id: 'DEMO-MK-0001', tipe_id: tipeMk, box_id: 'demo-box-01', status: 'aktif', kondisi: 'Baru', catatan_kondisi: null, reserved_for_request_id: null, reserved_for_user_id: null, length_initial: null, length_remaining: null, roll_status: null, opened_at: null },
      { id: 'demo-item-02', kode_id: 'DEMO-MK-0002', tipe_id: tipeMk, box_id: 'demo-box-01', status: 'dipesan', kondisi: 'Baik', catatan_kondisi: null, reserved_for_request_id: 'demo-req-02', reserved_for_user_id: actor.id, length_initial: null, length_remaining: null, roll_status: null, opened_at: null },
      { id: 'demo-item-03', kode_id: 'DEMO-MK-0003', tipe_id: tipeMk, box_id: 'demo-box-01', status: 'keluar', kondisi: 'Baik', catatan_kondisi: null, reserved_for_request_id: null, reserved_for_user_id: null, length_initial: null, length_remaining: null, roll_status: null, opened_at: null },
      { id: 'demo-item-04', kode_id: 'DEMO-TP-0001', tipe_id: tipeSw, box_id: 'demo-box-02', status: 'aktif', kondisi: 'Baik', catatan_kondisi: null, reserved_for_request_id: null, reserved_for_user_id: null, length_initial: null, length_remaining: null, roll_status: null, opened_at: null },
      { id: 'demo-item-05', kode_id: 'DEMO-TP-0002', tipe_id: tipeSw, box_id: 'demo-box-02', status: 'aktif', kondisi: 'Rusak', catatan_kondisi: '[DEMO] Port 3 mati saat uji', reserved_for_request_id: null, reserved_for_user_id: null, length_initial: null, length_remaining: null, roll_status: null, opened_at: null },
      { id: 'demo-item-kbl-01', kode_id: 'DM-KBL1C-0001', tipe_id: tipeKbl, box_id: 'demo-box-01', status: 'aktif', kondisi: 'Baik', catatan_kondisi: null, reserved_for_request_id: null, reserved_for_user_id: null, length_initial: 1000, length_remaining: 1000, roll_status: 'UTUH', opened_at: null },
      { id: 'demo-item-kbl-02', kode_id: 'DM-KBL1C-0002', tipe_id: tipeKbl, box_id: 'demo-box-01', status: 'aktif', kondisi: 'Baik', catatan_kondisi: null, reserved_for_request_id: null, reserved_for_user_id: null, length_initial: 1000, length_remaining: 750, roll_status: 'TERBUKA', opened_at: oneHourAgoIso }
    ];
    for (const it of demoItems) {
      if (!memoryStore.item_v2.has(it.id)) {
        memoryStore.item_v2.set(it.id, { ...it, is_demo: 1, dibuat_pada: nowIso });
        created.item++;
      } else {
        memoryStore.item_v2.get(it.id).is_demo = 1;
      }
    }

    const sjKey = `${tipePc}_demo-box-02`;
    if (!memoryStore.stok_jumlah.has(sjKey)) {
      memoryStore.stok_jumlah.set(sjKey, {
        tipe_id: tipePc,
        box_id: 'demo-box-02',
        jumlah: 25,
        reserved_qty: 5,
        is_demo: 1
      });
      created.stok_jumlah++;
    } else {
      memoryStore.stok_jumlah.get(sjKey).is_demo = 1;
    }

    // 3. Requests (dengan komentar/catatan terkait)
    const demoRequests = [
      {
        id: 'demo-req-01',
        pemohon_id: actor.id,
        actor_id: actor.id,
        recorded_by_id: actor.id,
        penyetuju_id: null,
        tipe_id: tipeMk,
        box_id: 'demo-box-01',
        kode_id: 'DEMO-MK-0001',
        jumlah: 1,
        alasan: '[DEMO] Tiket #DEMO-201 - Pemasangan router kantor cabang',
        status: 'diajukan',
        request_type: 'ambil',
        dibuat_pada: oneHourAgoIso
      },
      {
        id: 'demo-req-02',
        pemohon_id: actor.id,
        actor_id: actor.id,
        recorded_by_id: actor.id,
        penyetuju_id: actor.id,
        tipe_id: tipeMk,
        box_id: 'demo-box-01',
        kode_id: 'DEMO-MK-0002',
        jumlah: 1,
        alasan: '[DEMO] Penggantian router pelanggan VIP (Menunggu Pickup)',
        status: 'disetujui',
        request_type: 'ambil',
        allocated_item_ids: JSON.stringify(['demo-item-02']),
        dibuat_pada: earlierIso,
        diproses_pada: oneHourAgoIso
      },
      {
        id: 'demo-req-03',
        pemohon_id: actor.id,
        actor_id: actor.id,
        recorded_by_id: actor.id,
        penyetuju_id: actor.id,
        tipe_id: tipeMk,
        box_id: 'demo-box-01',
        kode_id: 'DEMO-MK-0003',
        jumlah: 1,
        alasan: '[DEMO] Peminjaman alat troubleshoot jaringan lapangan',
        status: 'diambil',
        request_type: 'ambil',
        allocated_item_ids: JSON.stringify(['demo-item-03']),
        transaction_out_id: 'demo-tx-03',
        dibuat_pada: earlierIso,
        diproses_pada: earlierIso,
        taken_at: oneHourAgoIso
      },
      {
        id: 'demo-req-04',
        pemohon_id: actor.id,
        actor_id: actor.id,
        recorded_by_id: actor.id,
        penyetuju_id: null,
        tipe_id: tipeMk,
        box_id: 'demo-box-01',
        kode_id: 'DEMO-MK-0003',
        jumlah: 1,
        alasan: '[DEMO] Pengajuan pengembalian router setelah selesai pekerjaan',
        status: 'diajukan',
        request_type: 'kembalikan',
        return_condition: 'Baik',
        return_notes: '[DEMO] Komentar teknisi: unit normal lengkap adaptor',
        return_box_id: 'demo-box-01',
        allocated_item_ids: JSON.stringify(['demo-item-03']),
        transaction_out_id: 'demo-req-03',
        dibuat_pada: nowIso
      },
      {
        id: 'demo-req-05',
        pemohon_id: actor.id,
        actor_id: actor.id,
        recorded_by_id: actor.id,
        penyetuju_id: actor.id,
        tipe_id: null,
        box_id: null,
        kode_id: null,
        jumlah: 2,
        alasan: '[DEMO] Pengajuan pembelian tool cadangan tim lapangan',
        status: 'selesai',
        request_type: 'beli',
        purchase_item_name: '[DEMO] Crimping Tool RJ45 Pro',
        purchase_estimated_price: 250000,
        return_condition: 'Dibeli',
        return_notes: '[DEMO] Sudah dibeli & diterima gudang',
        dibuat_pada: earlierIso,
        diproses_pada: oneHourAgoIso,
        returned_at: nowIso
      }
    ];
    for (const r of demoRequests) {
      if (!memoryStore.request.has(r.id)) {
        memoryStore.request.set(r.id, { ...r, is_demo: 1 });
        created.request++;
      } else {
        memoryStore.request.get(r.id).is_demo = 1;
      }
    }

    // 4. Transaksi & Detail
    const demoTxs = [
      {
        id: 'demo-tx-01',
        id_aktivitas: 'AKT-DEMO-0001',
        aksi: 'tambah_item',
        pelaku_id: actor.id,
        actor_id: actor.id,
        actor_nama: actor.name,
        recorded_by_id: actor.id,
        recorded_by_nama: actor.name,
        is_on_behalf: 0,
        reference_type: 'DEMO_SEED',
        reference_number: 'DEMO-INIT-01',
        recipient_destination: 'DEMO-BOX-01',
        qty_total: 5,
        tipe_mutasi: 'MASUK',
        box_tujuan: 'DEMO-BOX-01',
        catatan: '[DEMO] Input stok awal simulasi MikroTik & Switch',
        waktu: earlierIso,
        occurred_at: earlierIso,
        recorded_at: earlierIso,
        is_demo: 1,
        details: [
          { tipe_id: tipeMk, item_id: 'demo-item-01', kode_id: 'DEMO-MK-0001', nama_snapshot: 'MikroTik RB750Gr3 [DEMO] - Gigabit / 5Port', jumlah: 1, status_sebelum: null, status_sesudah: 'aktif' },
          { tipe_id: tipeSw, item_id: 'demo-item-04', kode_id: 'DEMO-TP-0001', nama_snapshot: 'Switch TP-Link TL-SG108 [DEMO] - Gigabit / 8Port', jumlah: 1, status_sebelum: null, status_sesudah: 'aktif' }
        ]
      },
      {
        id: 'demo-tx-02',
        id_aktivitas: 'AKT-DEMO-0002',
        aksi: 'setujui_request',
        pelaku_id: actor.id,
        actor_id: actor.id,
        actor_nama: actor.name,
        recorded_by_id: actor.id,
        recorded_by_nama: actor.name,
        is_on_behalf: 0,
        request_id: 'demo-req-02',
        reference_type: 'REQUEST_APPROVE',
        reference_number: 'demo-req-02',
        recipient_destination: 'DEMO-BOX-01',
        qty_total: 1,
        tipe_mutasi: 'SYSTEM',
        catatan: '[DEMO] Persetujuan & reservasi DEMO-MK-0002 untuk Request demo',
        waktu: oneHourAgoIso,
        occurred_at: oneHourAgoIso,
        recorded_at: oneHourAgoIso,
        is_demo: 1,
        details: [
          { tipe_id: tipeMk, item_id: 'demo-item-02', kode_id: 'DEMO-MK-0002', nama_snapshot: 'MikroTik RB750Gr3 [DEMO] - Gigabit / 5Port', jumlah: 1, status_sebelum: 'aktif', status_sesudah: 'dipesan' }
        ]
      },
      {
        id: 'demo-tx-03',
        id_aktivitas: 'AKT-DEMO-0003',
        aksi: 'ambil_request',
        pelaku_id: actor.id,
        actor_id: actor.id,
        actor_nama: actor.name,
        recorded_by_id: actor.id,
        recorded_by_nama: actor.name,
        is_on_behalf: 0,
        request_id: 'demo-req-03',
        reference_type: 'REQUEST_PICKUP',
        reference_number: 'demo-req-03',
        recipient_destination: actor.name,
        qty_total: 1,
        tipe_mutasi: 'KELUAR',
        box_asal: 'DEMO-BOX-01',
        catatan: '[DEMO] Penyerahan alat DEMO-MK-0003 ke teknisi lapangan',
        waktu: oneHourAgoIso,
        occurred_at: oneHourAgoIso,
        recorded_at: oneHourAgoIso,
        is_demo: 1,
        details: [
          { tipe_id: tipeMk, item_id: 'demo-item-03', kode_id: 'DEMO-MK-0003', nama_snapshot: 'MikroTik RB750Gr3 [DEMO] - Gigabit / 5Port', jumlah: 1, status_sebelum: 'dipesan', status_sesudah: 'keluar' }
        ]
      },
      {
        id: 'demo-tx-04',
        id_aktivitas: 'AKT-DEMO-0004',
        aksi: 'barang_keluar_jumlah',
        pelaku_id: actor.id,
        actor_id: actor.id,
        actor_nama: actor.name,
        recorded_by_id: actor.id,
        recorded_by_nama: actor.name,
        is_on_behalf: 0,
        reference_type: 'TICKET_CONSUME',
        reference_number: 'DEMO-TIKET-001',
        recipient_destination: 'DEMO-BOX-02',
        qty_total: 2,
        tipe_mutasi: 'KELUAR',
        box_asal: 'DEMO-BOX-02',
        catatan: '[DEMO] Auto-deduct Tiket DEMO-TIKET-001 (Patchcord Fiber Optik SC/APC)',
        waktu: nowIso,
        occurred_at: nowIso,
        recorded_at: nowIso,
        is_demo: 1,
        details: [
          { tipe_id: tipePc, item_id: null, kode_id: 'DM-PCAPC', nama_snapshot: 'Patchcord Fiber Optik [DEMO] - SC/APC 3m', jumlah: 2, status_sebelum: 'aktif', status_sesudah: 'keluar' }
        ]
      },
      {
        id: 'demo-tx-05',
        id_aktivitas: 'AKT-DEMO-0005',
        aksi: 'pemakaian_kabel',
        pelaku_id: actor.id,
        actor_id: actor.id,
        actor_nama: actor.name,
        recorded_by_id: actor.id,
        recorded_by_nama: actor.name,
        is_on_behalf: 0,
        source: 'TICKET',
        external_ref: 'DEMO-KBL-001',
        cable_tipe_id: tipeKbl,
        requested_meters: 250,
        deficit_meters: 0,
        stok_minus: 0,
        tx_status: 'AKTIF',
        active_ticket_key: `DEMO-KBL-001::${tipeKbl}`,
        reference_type: 'CABLE_TICKET_CONSUME',
        reference_number: 'DEMO-KBL-001',
        recipient_destination: actor.name,
        qty_total: 250,
        tipe_mutasi: 'KELUAR',
        box_asal: 'DEMO-BOX-01',
        catatan: '[DEMO] Pemakaian kabel roll DM-KBL1C-0002 via tiket DEMO-KBL-001 (250 m)',
        waktu: oneHourAgoIso,
        occurred_at: oneHourAgoIso,
        recorded_at: oneHourAgoIso,
        is_demo: 1,
        details: [
          {
            tipe_id: tipeKbl,
            item_id: 'demo-item-kbl-02',
            kode_id: 'DM-KBL1C-0002',
            nama_snapshot: 'Dropcore FTTH 1 Core [DEMO] - Precon / Roll 1000m [DEMO]',
            jumlah: 250,
            status_sebelum: 'UTUH (1000 m)',
            status_sesudah: 'TERBUKA (750 m)'
          }
        ]
      }
    ];

    for (const tx of demoTxs) {
      const { details, ...header } = tx;
      if (!memoryStore.transaksi_v2.has(header.id)) {
        memoryStore.transaksi_v2.set(header.id, header);
        created.transaksi++;
        for (const d of details) {
          memoryStore.transaksi_detail_v2.push({
            id: memoryStore.transaksi_detail_v2.length + 1,
            transaksi_id: header.id,
            ...d,
            is_demo: 1
          });
        }
      } else {
        memoryStore.transaksi_v2.get(header.id).is_demo = 1;
      }
    }

    const existingCue = memoryStore.cable_usage_entries.find((c) => c.id === 'demo-cue-01');
    if (!existingCue) {
      memoryStore.cable_usage_entries.push({
        id: 'demo-cue-01',
        transaction_id: 'demo-tx-05',
        item_id: 'demo-item-kbl-02',
        meters: 250,
        is_demo: 1,
        created_at: oneHourAgoIso
      });
      created.cable_usage_entries++;
    } else {
      existingCue.is_demo = 1;
    }

    // 5. Ticket Integration (API Key, Consumptions, Idempotency, Logs)
    if (!memoryStore.api_keys.has('demo-key-01')) {
      memoryStore.api_keys.set('demo-key-01', {
        id: 'demo-key-01',
        name: 'Demo Helpdesk Sandbox [DEMO]',
        api_key_hash: DEMO_API_KEY_HASH,
        system_name: 'DemoServiceDesk',
        allowed_actions: JSON.stringify(['tickets.consume', 'tickets.refund', 'inventory.read']),
        expires_at: null,
        rate_limit_per_min: 120,
        is_active: true,
        is_demo: 1,
        created_at: nowIso,
        last_used_at: nowIso
      });
      created.api_keys++;
    } else {
      memoryStore.api_keys.get('demo-key-01').is_demo = 1;
    }

    const demoResponseJson = JSON.stringify({
      ok: true,
      ticketId: 'DEMO-TIKET-001',
      ticketTitle: '[DEMO] Tarikan Ulang Dropcore & Patchcord Pelanggan Uji',
      systemName: 'DemoServiceDesk',
      technicianName: actor.name,
      source: 'SIMULATOR',
      activityIds: ['AKT-DEMO-0004'],
      processedItems: [
        { sku: 'DM-PCAPC', name: 'Patchcord Fiber Optik [DEMO] - SC/APC 3m', deductedQty: 2, remainingQty: 20, unit: 'pcs', boxKode: 'DEMO-BOX-02' }
      ],
      message: '[DEMO] Stok tiket DEMO-TIKET-001 berhasil dipotong otomatis.'
    });

    if (!memoryStore.ticket_consumptions.has('DEMO-TIKET-001')) {
      memoryStore.ticket_consumptions.set('DEMO-TIKET-001', {
        ticket_id: 'DEMO-TIKET-001',
        source: 'SIMULATOR',
        system_name: 'DemoServiceDesk',
        technician_name: actor.name,
        activity_ids_json: JSON.stringify(['AKT-DEMO-0004']),
        response_json: demoResponseJson,
        is_demo: 1,
        created_at: nowIso
      });
      created.ticket_consumptions++;
    } else {
      memoryStore.ticket_consumptions.get('DEMO-TIKET-001').is_demo = 1;
    }

    const idemKey = 'CONSUME::DEMO-TIKET-001';
    if (!memoryStore.ticket_idempotency.has(idemKey)) {
      memoryStore.ticket_idempotency.set(idemKey, {
        id: 'demo-idem-01',
        action_type: 'CONSUME',
        ticket_id: 'DEMO-TIKET-001',
        system_name: 'DemoServiceDesk',
        api_key_id: 'demo-key-01',
        activity_ids_json: JSON.stringify(['AKT-DEMO-0004']),
        response_json: demoResponseJson,
        is_demo: 1,
        created_at: nowIso
      });
      created.ticket_idempotency++;
    } else {
      memoryStore.ticket_idempotency.get(idemKey).is_demo = 1;
    }

    const demoLogs = [
      {
        id: 'demo-tlog-01',
        event_type: 'STOCK_READ',
        source: 'WEBHOOK',
        http_status: 200,
        ticket_id: null,
        ticket_title: null,
        system_name: 'DemoServiceDesk',
        technician_name: null,
        api_key_id: 'demo-key-01',
        api_key_name: 'Demo Helpdesk Sandbox [DEMO]',
        actor_name: null,
        activity_id: null,
        items_json: null,
        message: '[DEMO] Query stok katalog untuk sinkronisasi awal DemoServiceDesk',
        is_demo: 1,
        created_at: earlierIso
      },
      {
        id: 'demo-tlog-02',
        event_type: 'CONSUME_SUCCESS',
        source: 'SIMULATOR',
        http_status: 200,
        ticket_id: 'DEMO-TIKET-001',
        ticket_title: '[DEMO] Tarikan Ulang Dropcore & Patchcord Pelanggan Uji',
        system_name: 'DemoServiceDesk',
        technician_name: actor.name,
        api_key_id: null,
        api_key_name: null,
        actor_name: actor.name,
        activity_id: 'AKT-DEMO-0004',
        items_json: JSON.stringify([{ sku: 'DM-PCAPC', name: 'Patchcord Fiber Optik [DEMO] - SC/APC 3m', quantity: 2, remainingQty: 20, unit: 'pcs', boxKode: 'DEMO-BOX-02' }]),
        message: '[DEMO] Auto-deduct simulasi tiket DEMO-TIKET-001 berhasil.',
        is_demo: 1,
        created_at: oneHourAgoIso
      },
      {
        id: 'demo-tlog-03',
        event_type: 'CONSUME_IDEMPOTENT',
        source: 'WEBHOOK',
        http_status: 200,
        ticket_id: 'DEMO-TIKET-001',
        ticket_title: '[DEMO] Tarikan Ulang Dropcore & Patchcord Pelanggan Uji',
        system_name: 'DemoServiceDesk',
        technician_name: actor.name,
        api_key_id: 'demo-key-01',
        api_key_name: 'Demo Helpdesk Sandbox [DEMO]',
        actor_name: null,
        activity_id: 'AKT-DEMO-0004',
        items_json: JSON.stringify([{ sku: 'DM-PCAPC', name: 'Patchcord Fiber Optik [DEMO] - SC/APC 3m', quantity: 2, remainingQty: 20, unit: 'pcs', boxKode: 'DEMO-BOX-02' }]),
        message: '[DEMO] Replay idempoten terdeteksi; stok tidak dipotong dua kali.',
        is_demo: 1,
        created_at: nowIso
      },
      {
        id: 'demo-tlog-04',
        event_type: 'CONSUME_SUCCESS',
        source: 'WEBHOOK',
        http_status: 200,
        ticket_id: 'DEMO-KBL-001',
        ticket_title: null,
        system_name: 'DemoServiceDesk',
        technician_name: actor.name,
        api_key_id: 'demo-key-01',
        api_key_name: 'Demo Helpdesk Sandbox [DEMO]',
        actor_name: actor.name,
        activity_id: 'AKT-DEMO-0005',
        items_json: JSON.stringify([{ sku: 'DM-KBL1C', name: 'Dropcore FTTH 1 Core [DEMO] - Precon / Roll 1000m [DEMO]', quantity: 250, remainingQty: 1750, unit: 'meter' }]),
        message: '[DEMO] Pemakaian kabel tiket "DEMO-KBL-001" (250 m) berhasil dicatat.',
        is_demo: 1,
        created_at: oneHourAgoIso
      }
    ];

    for (const log of demoLogs) {
      const exists = memoryStore.ticket_integration_logs.some((l) => l.id === log.id);
      if (!exists) {
        memoryStore.ticket_integration_logs.unshift(log);
        created.ticket_integration_logs++;
      }
    }
  }

  private static async seedMariaDbDemo(actor: { id: string; name: string }, created: Record<string, number>): Promise<void> {
    const nowDt = toMysqlUtcDatetime(new Date());
    const earlierDt = toMysqlUtcDatetime(new Date(Date.now() - 2 * 3600 * 1000));
    const oneHourAgoDt = toMysqlUtcDatetime(new Date(Date.now() - 3600 * 1000));
    const nowSec = toMysqlUtcSeconds(new Date());
    const earlierSec = toMysqlUtcSeconds(new Date(Date.now() - 2 * 3600 * 1000));
    const oneHourAgoSec = toMysqlUtcSeconds(new Date(Date.now() - 3600 * 1000));

    await runTransaction(async (conn) => {
      const ensureJenis = async (nama: string, sumber: string, prefix: string): Promise<number> => {
        const rows = (await conn.query('SELECT id FROM jenis WHERE nama = ? LIMIT 1', [nama])) as Array<{ id: number }>;
        if (rows && rows.length > 0) {
          await conn.query('UPDATE jenis SET is_demo = 1, aktif = 1 WHERE id = ?', [rows[0].id]);
          return Number(rows[0].id);
        }
        const res = (await conn.query(
          'INSERT INTO jenis (nama, sumber_id_bawaan, prefix_id_bawaan, aktif, is_demo) VALUES (?, ?, ?, 1, 1)',
          [nama, sumber, prefix]
        )) as { insertId?: number };
        created.jenis++;
        return Number(res.insertId);
      };

      const ensureAtribut = async (
        jenisId: number,
        kode: string,
        nama: string,
        tipeIsian: 'angka' | 'pilihan' | 'teks',
        satuan: string | null,
        urutan: number
      ): Promise<number> => {
        const rows = (await conn.query('SELECT id FROM atribut WHERE jenis_id = ? AND kode = ? LIMIT 1', [
          jenisId,
          kode
        ])) as Array<{ id: number }>;
        if (rows && rows.length > 0) return Number(rows[0].id);
        const res = (await conn.query(
          'INSERT INTO atribut (jenis_id, kode, nama, tipe_isian, satuan, wajib, urutan, masuk_nama) VALUES (?, ?, ?, ?, ?, 1, ?, 1)',
          [jenisId, kode, nama, tipeIsian, satuan, urutan]
        )) as { insertId?: number };
        created.atribut++;
        return Number(res.insertId);
      };

      const ensureOpsi = async (atributId: number, nilai: string, urutan: number): Promise<number> => {
        const rows = (await conn.query('SELECT id FROM atribut_opsi WHERE atribut_id = ? AND nilai = ? LIMIT 1', [
          atributId,
          nilai
        ])) as Array<{ id: number }>;
        if (rows && rows.length > 0) return Number(rows[0].id);
        const res = (await conn.query('INSERT INTO atribut_opsi (atribut_id, nilai, urutan) VALUES (?, ?, ?)', [
          atributId,
          nilai,
          urutan
        ])) as { insertId?: number };
        created.atribut_opsi++;
        return Number(res.insertId);
      };

      const ensureProduk = async (
        jenisId: number,
        nama: string,
        kategori: 'fast_moving' | 'recycle',
        kategoriBarang: 'Alat' | 'Barang Habis Pakai',
        tipeStok: string,
        catatan: string
      ): Promise<number> => {
        const rows = (await conn.query('SELECT id FROM produk WHERE jenis_id = ? AND nama = ? LIMIT 1', [
          jenisId,
          nama
        ])) as Array<{ id: number }>;
        if (rows && rows.length > 0) {
          await conn.query('UPDATE produk SET is_demo = 1, aktif = 1 WHERE id = ?', [rows[0].id]);
          return Number(rows[0].id);
        }
        const res = (await conn.query(
          'INSERT INTO produk (jenis_id, nama, kategori, kategori_barang, tipe_stok, catatan, aktif, dibuat_oleh, is_demo) VALUES (?, ?, ?, ?, ?, ?, 1, ?, 1)',
          [jenisId, nama, kategori, kategoriBarang, tipeStok, catatan, actor.id]
        )) as { insertId?: number };
        created.produk++;
        return Number(res.insertId);
      };

      const ensureTipe = async (
        produkId: number,
        namaTipe: string,
        sumberId: string,
        modeStok: string,
        prefixId: string,
        catatan: string,
        options?: { rollLengthDefault?: number | null; idDikunci?: number }
      ): Promise<number> => {
        const rows = (await conn.query('SELECT id FROM tipe WHERE produk_id = ? AND nama_tipe = ? LIMIT 1', [
          produkId,
          namaTipe
        ])) as Array<{ id: number }>;
        if (rows && rows.length > 0) {
          await conn.query(
            'UPDATE tipe SET is_demo = 1, aktif = 1, roll_length_default = COALESCE(?, roll_length_default), id_dikunci = ? WHERE id = ?',
            [options?.rollLengthDefault ?? null, options?.idDikunci ?? 0, rows[0].id]
          );
          return Number(rows[0].id);
        }
        const res = (await conn.query(
          'INSERT INTO tipe (produk_id, nama_tipe, catatan, sumber_id, mode_stok, prefix_id, pola_id, roll_length_default, id_dikunci, aktif, is_demo) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, 1)',
          [produkId, namaTipe, catatan, sumberId, modeStok, prefixId, options?.rollLengthDefault ?? null, options?.idDikunci ?? 0]
        )) as { insertId?: number };
        created.tipe++;
        return Number(res.insertId);
      };

      const jenisRouter = await ensureJenis('[DEMO] Router & Switch', 'scan_sn', 'DM-RTR');
      const attrSpeed = await ensureAtribut(jenisRouter, 'port_speed', 'Kecepatan Port', 'pilihan', null, 1);
      const attrPort = await ensureAtribut(jenisRouter, 'jumlah_port', 'Jumlah Port', 'angka', 'Port', 2);
      const opsiGigabit = await ensureOpsi(attrSpeed, 'Gigabit', 0);
      await ensureOpsi(attrSpeed, '10G SFP+', 1);

      const jenisFiber = await ensureJenis('[DEMO] Perangkat & Aksesoris Fiber', 'tanpa_id', 'DM-FO');
      const attrKonektor = await ensureAtribut(jenisFiber, 'konektor', 'Tipe Konektor', 'pilihan', null, 1);
      const opsiScApc = await ensureOpsi(attrKonektor, 'SC/APC', 0);
      await ensureOpsi(attrKonektor, 'SC/UPC', 1);

      const prodMikrotik = await ensureProduk(
        jenisRouter,
        'MikroTik RB750Gr3 [DEMO]',
        'recycle',
        'Alat',
        'unit',
        '[DEMO] Router hEX Gigabit untuk simulasi alur peminjaman alat'
      );
      const prodSwitch = await ensureProduk(
        jenisRouter,
        'Switch TP-Link TL-SG108 [DEMO]',
        'fast_moving',
        'Barang Habis Pakai',
        'unit',
        '[DEMO] Switch 8-port unmanaged untuk simulasi stok unit'
      );
      const prodPatchcord = await ensureProduk(
        jenisFiber,
        'Patchcord Fiber Optik [DEMO]',
        'fast_moving',
        'Barang Habis Pakai',
        'pcs',
        '[DEMO] Patchcord simplex 3m untuk simulasi stok jumlah & tiket'
      );
      const prodDropcore = await ensureProduk(
        jenisFiber,
        'Dropcore FTTH 1 Core [DEMO]',
        'fast_moving',
        'Barang Habis Pakai',
        'meter',
        '[DEMO] Kabel Dropcore 1 Core roll 1000m untuk simulasi Cable Roll & Meter'
      );

      const tipeMk = await ensureTipe(prodMikrotik, 'Gigabit / 5Port', 'scan_sn', 'per_id', 'DM-MK750', '[DEMO] Varian 5 Port Gigabit');
      await conn.query('INSERT IGNORE INTO tipe_nilai (tipe_id, atribut_id, nilai_angka, opsi_id, nilai_teks) VALUES (?, ?, NULL, ?, NULL)', [tipeMk, attrSpeed, opsiGigabit]);
      await conn.query('INSERT IGNORE INTO tipe_nilai (tipe_id, atribut_id, nilai_angka, opsi_id, nilai_teks) VALUES (?, ?, 5, NULL, NULL)', [tipeMk, attrPort]);

      const tipeSw = await ensureTipe(prodSwitch, 'Gigabit / 8Port', 'otomatis', 'per_id', 'DM-TPL8', '[DEMO] Varian 8 Port Gigabit');
      await conn.query('INSERT IGNORE INTO tipe_nilai (tipe_id, atribut_id, nilai_angka, opsi_id, nilai_teks) VALUES (?, ?, NULL, ?, NULL)', [tipeSw, attrSpeed, opsiGigabit]);
      await conn.query('INSERT IGNORE INTO tipe_nilai (tipe_id, atribut_id, nilai_angka, opsi_id, nilai_teks) VALUES (?, ?, 8, NULL, NULL)', [tipeSw, attrPort]);

      const tipePc = await ensureTipe(prodPatchcord, 'SC/APC 3m', 'tanpa_id', 'jumlah', 'DM-PCAPC', '[DEMO] Varian SC/APC 3 Meter');
      await conn.query('INSERT IGNORE INTO tipe_nilai (tipe_id, atribut_id, nilai_angka, opsi_id, nilai_teks) VALUES (?, ?, NULL, ?, NULL)', [tipePc, attrKonektor, opsiScApc]);

      const tipeKbl = await ensureTipe(
        prodDropcore,
        'Precon / Roll 1000m [DEMO]',
        'otomatis',
        'roll_meter',
        'DM-KBL1C',
        '[DEMO] Varian Kabel Roll & Meter 1000m',
        { rollLengthDefault: 1000, idDikunci: 1 }
      );
      await conn.query('INSERT IGNORE INTO tipe_nilai (tipe_id, atribut_id, nilai_angka, opsi_id, nilai_teks) VALUES (?, ?, NULL, ?, NULL)', [tipeKbl, attrKonektor, opsiScApc]);

      const demoBoxes = [
        { id: 'demo-box-01', kode: 'DEMO-BOX-01', keterangan: '[DEMO] Rak Khusus Simulasi & Pelatihan' },
        { id: 'demo-box-02', kode: 'DEMO-BOX-02', keterangan: '[DEMO] Box Cadangan Data Demo' }
      ];
      for (const b of demoBoxes) {
        const bRows = (await conn.query('SELECT id FROM box WHERE id = ? OR kode = ? LIMIT 1', [b.id, b.kode])) as Array<{ id: string }>;
        if (!bRows || bRows.length === 0) {
          await conn.query('INSERT INTO box (id, kode, keterangan, aktif, is_demo) VALUES (?, ?, ?, 1, 1)', [
            b.id,
            b.kode,
            b.keterangan
          ]);
          created.box++;
        } else {
          await conn.query('UPDATE box SET is_demo = 1, aktif = 1 WHERE id = ?', [bRows[0].id]);
        }
      }

      const demoItems = [
        { id: 'demo-item-01', kode_id: 'DEMO-MK-0001', tipe_id: tipeMk, box_id: 'demo-box-01', status: 'aktif', kondisi: 'Baru', catatan_kondisi: null, req: null, usr: null, li: null, lr: null, rs: null, oa: null },
        { id: 'demo-item-02', kode_id: 'DEMO-MK-0002', tipe_id: tipeMk, box_id: 'demo-box-01', status: 'dipesan', kondisi: 'Baik', catatan_kondisi: null, req: 'demo-req-02', usr: actor.id, li: null, lr: null, rs: null, oa: null },
        { id: 'demo-item-03', kode_id: 'DEMO-MK-0003', tipe_id: tipeMk, box_id: 'demo-box-01', status: 'keluar', kondisi: 'Baik', catatan_kondisi: null, req: null, usr: null, li: null, lr: null, rs: null, oa: null },
        { id: 'demo-item-04', kode_id: 'DEMO-TP-0001', tipe_id: tipeSw, box_id: 'demo-box-02', status: 'aktif', kondisi: 'Baik', catatan_kondisi: null, req: null, usr: null, li: null, lr: null, rs: null, oa: null },
        { id: 'demo-item-05', kode_id: 'DEMO-TP-0002', tipe_id: tipeSw, box_id: 'demo-box-02', status: 'aktif', kondisi: 'Rusak', catatan_kondisi: '[DEMO] Port 3 mati saat uji', req: null, usr: null, li: null, lr: null, rs: null, oa: null },
        { id: 'demo-item-kbl-01', kode_id: 'DM-KBL1C-0001', tipe_id: tipeKbl, box_id: 'demo-box-01', status: 'aktif', kondisi: 'Baik', catatan_kondisi: null, req: null, usr: null, li: 1000, lr: 1000, rs: 'UTUH', oa: null },
        { id: 'demo-item-kbl-02', kode_id: 'DM-KBL1C-0002', tipe_id: tipeKbl, box_id: 'demo-box-01', status: 'aktif', kondisi: 'Baik', catatan_kondisi: null, req: null, usr: null, li: 1000, lr: 750, rs: 'TERBUKA', oa: oneHourAgoDt }
      ];
      for (const it of demoItems) {
        const iRows = (await conn.query('SELECT id FROM item WHERE id = ? OR kode_id = ? LIMIT 1', [it.id, it.kode_id])) as Array<{ id: string }>;
        if (!iRows || iRows.length === 0) {
          await conn.query(
            `INSERT INTO item (id, kode_id, tipe_id, box_id, status, kondisi, catatan_kondisi, reserved_for_request_id, reserved_for_user_id, length_initial, length_remaining, roll_status, opened_at, is_demo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [it.id, it.kode_id, it.tipe_id, it.box_id, it.status, it.kondisi, it.catatan_kondisi, it.req, it.usr, it.li, it.lr, it.rs, it.oa]
          );
          created.item++;
        } else {
          await conn.query('UPDATE item SET is_demo = 1 WHERE id = ?', [iRows[0].id]);
        }
      }

      const sjRows = (await conn.query('SELECT tipe_id FROM stok_jumlah WHERE tipe_id = ? AND box_id = ? LIMIT 1', [
        tipePc,
        'demo-box-02'
      ])) as Array<{ tipe_id: number }>;
      if (!sjRows || sjRows.length === 0) {
        await conn.query('INSERT INTO stok_jumlah (tipe_id, box_id, jumlah, reserved_qty, is_demo) VALUES (?, ?, 25, 5, 1)', [
          tipePc,
          'demo-box-02'
        ]);
        created.stok_jumlah++;
      } else {
        await conn.query('UPDATE stok_jumlah SET is_demo = 1 WHERE tipe_id = ? AND box_id = ?', [tipePc, 'demo-box-02']);
      }

      const ensureRequest = async (r: {
        id: string;
        penyetujuId: string | null;
        tipeId: number | null;
        boxId: string | null;
        kodeId: string | null;
        jumlah: number;
        alasan: string;
        status: string;
        requestType: string;
        dibuat: string;
        diproses?: string | null;
        takenAt?: string | null;
        returnedAt?: string | null;
        returnCondition?: string | null;
        returnNotes?: string | null;
        returnBoxId?: string | null;
        allocatedIds?: string | null;
        txOutId?: string | null;
        purchaseName?: string | null;
        purchasePrice?: number | null;
      }) => {
        const rows = (await conn.query('SELECT id FROM request WHERE id = ? LIMIT 1', [r.id])) as Array<{ id: string }>;
        if (!rows || rows.length === 0) {
          await conn.query(
            `INSERT INTO request (
               id, pemohon_id, penyetuju_id, tipe_id, box_id, kode_id, jumlah, alasan, status,
               dibuat_pada, diproses_pada, actor_id, recorded_by_id, taken_at, returned_at,
               return_condition, return_notes, return_box_id, allocated_item_ids, transaction_out_id,
               request_type, purchase_item_name, purchase_estimated_price, is_demo
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [
              r.id,
              actor.id,
              r.penyetujuId,
              r.tipeId,
              r.boxId,
              r.kodeId,
              r.jumlah,
              r.alasan,
              r.status,
              r.dibuat,
              r.diproses || null,
              actor.id,
              actor.id,
              r.takenAt || null,
              r.returnedAt || null,
              r.returnCondition || null,
              r.returnNotes || null,
              r.returnBoxId || null,
              r.allocatedIds || null,
              r.txOutId || null,
              r.requestType,
              r.purchaseName || null,
              r.purchasePrice || null
            ]
          );
          created.request++;
        } else {
          await conn.query('UPDATE request SET is_demo = 1 WHERE id = ?', [r.id]);
        }
      };

      await ensureRequest({
        id: 'demo-req-01',
        penyetujuId: null,
        tipeId: tipeMk,
        boxId: 'demo-box-01',
        kodeId: 'DEMO-MK-0001',
        jumlah: 1,
        alasan: '[DEMO] Tiket #DEMO-201 - Pemasangan router kantor cabang',
        status: 'diajukan',
        requestType: 'ambil',
        dibuat: oneHourAgoSec
      });
      await ensureRequest({
        id: 'demo-req-02',
        penyetujuId: actor.id,
        tipeId: tipeMk,
        boxId: 'demo-box-01',
        kodeId: 'DEMO-MK-0002',
        jumlah: 1,
        alasan: '[DEMO] Penggantian router pelanggan VIP (Menunggu Pickup)',
        status: 'disetujui',
        requestType: 'ambil',
        dibuat: earlierSec,
        diproses: oneHourAgoSec,
        allocatedIds: JSON.stringify(['demo-item-02'])
      });
      await ensureRequest({
        id: 'demo-req-03',
        penyetujuId: actor.id,
        tipeId: tipeMk,
        boxId: 'demo-box-01',
        kodeId: 'DEMO-MK-0003',
        jumlah: 1,
        alasan: '[DEMO] Peminjaman alat troubleshoot jaringan lapangan',
        status: 'diambil',
        requestType: 'ambil',
        dibuat: earlierSec,
        diproses: earlierSec,
        takenAt: oneHourAgoDt,
        allocatedIds: JSON.stringify(['demo-item-03']),
        txOutId: 'demo-tx-03'
      });
      await ensureRequest({
        id: 'demo-req-04',
        penyetujuId: null,
        tipeId: tipeMk,
        boxId: 'demo-box-01',
        kodeId: 'DEMO-MK-0003',
        jumlah: 1,
        alasan: '[DEMO] Pengajuan pengembalian router setelah selesai pekerjaan',
        status: 'diajukan',
        requestType: 'kembalikan',
        dibuat: nowSec,
        returnCondition: 'Baik',
        returnNotes: '[DEMO] Komentar teknisi: unit normal lengkap adaptor',
        returnBoxId: 'demo-box-01',
        allocatedIds: JSON.stringify(['demo-item-03']),
        txOutId: 'demo-req-03'
      });
      await ensureRequest({
        id: 'demo-req-05',
        penyetujuId: actor.id,
        tipeId: null,
        boxId: null,
        kodeId: null,
        jumlah: 2,
        alasan: '[DEMO] Pengajuan pembelian tool cadangan tim lapangan',
        status: 'selesai',
        requestType: 'beli',
        dibuat: earlierSec,
        diproses: oneHourAgoSec,
        returnedAt: nowDt,
        returnCondition: 'Dibeli',
        returnNotes: '[DEMO] Sudah dibeli & diterima gudang',
        purchaseName: '[DEMO] Crimping Tool RJ45 Pro',
        purchasePrice: 250000
      });

      const ensureTx = async (tx: {
        id: string;
        idAktivitas: string;
        aksi: string;
        requestId?: string | null;
        refType: string;
        refNum: string;
        dest: string;
        qty: number;
        mutasi: string;
        boxAsal?: string | null;
        boxTujuan?: string | null;
        catatan: string;
        sec: string;
        dt: string;
        source?: string | null;
        externalRef?: string | null;
        cableTipeId?: number | null;
        requestedMeters?: number | null;
        txStatus?: string | null;
        activeTicketKey?: string | null;
        details: Array<{
          tipeId: number | null;
          itemId: string | null;
          kodeId: string | null;
          namaSnapshot: string;
          jumlah: number;
          sebelum: string | null;
          sesudah: string | null;
        }>;
      }) => {
        const rows = (await conn.query('SELECT id FROM transaksi WHERE id = ? LIMIT 1', [tx.id])) as Array<{ id: string }>;
        if (!rows || rows.length === 0) {
          await conn.query(
            `INSERT INTO transaksi (
               id, id_aktivitas, aksi, pelaku_id, actor_id, actor_nama,
               recorded_by_id, recorded_by_nama, is_on_behalf, request_id,
               reference_type, reference_number, recipient_destination, qty_total,
               tipe_mutasi, box_asal, box_tujuan, catatan, waktu, occurred_at, recorded_at,
               source, external_ref, cable_tipe_id, requested_meters, deficit_meters, stok_minus, tx_status, active_ticket_key, is_demo
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 1)`,
            [
              tx.id,
              tx.idAktivitas,
              tx.aksi,
              actor.id,
              actor.id,
              actor.name,
              actor.id,
              actor.name,
              tx.requestId || null,
              tx.refType,
              tx.refNum,
              tx.dest,
              tx.qty,
              tx.mutasi,
              tx.boxAsal || null,
              tx.boxTujuan || null,
              tx.catatan,
              tx.sec,
              tx.dt,
              tx.dt,
              tx.source || null,
              tx.externalRef || null,
              tx.cableTipeId || null,
              tx.requestedMeters ?? null,
              tx.txStatus || 'AKTIF',
              tx.activeTicketKey || null
            ]
          );
          created.transaksi++;
          for (const d of tx.details) {
            await conn.query(
              `INSERT INTO transaksi_detail (transaksi_id, tipe_id, item_id, kode_id, nama_snapshot, jumlah, status_sebelum, status_sesudah, is_demo)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
              [tx.id, d.tipeId, d.itemId, d.kodeId, d.namaSnapshot, d.jumlah, d.sebelum, d.sesudah]
            );
          }
        } else {
          await conn.query('UPDATE transaksi SET is_demo = 1 WHERE id = ?', [tx.id]);
        }
      };

      await ensureTx({
        id: 'demo-tx-01',
        idAktivitas: 'AKT-DEMO-0001',
        aksi: 'tambah_item',
        refType: 'DEMO_SEED',
        refNum: 'DEMO-INIT-01',
        dest: 'DEMO-BOX-01',
        qty: 5,
        mutasi: 'MASUK',
        boxTujuan: 'DEMO-BOX-01',
        catatan: '[DEMO] Input stok awal simulasi MikroTik & Switch',
        sec: earlierSec,
        dt: earlierDt,
        details: [
          { tipeId: tipeMk, itemId: 'demo-item-01', kodeId: 'DEMO-MK-0001', namaSnapshot: 'MikroTik RB750Gr3 [DEMO] - Gigabit / 5Port', jumlah: 1, sebelum: null, sesudah: 'aktif' },
          { tipeId: tipeSw, itemId: 'demo-item-04', kodeId: 'DEMO-TP-0001', namaSnapshot: 'Switch TP-Link TL-SG108 [DEMO] - Gigabit / 8Port', jumlah: 1, sebelum: null, sesudah: 'aktif' }
        ]
      });
      await ensureTx({
        id: 'demo-tx-02',
        idAktivitas: 'AKT-DEMO-0002',
        aksi: 'setujui_request',
        requestId: 'demo-req-02',
        refType: 'REQUEST_APPROVE',
        refNum: 'demo-req-02',
        dest: 'DEMO-BOX-01',
        qty: 1,
        mutasi: 'SYSTEM',
        catatan: '[DEMO] Persetujuan & reservasi DEMO-MK-0002 untuk Request demo',
        sec: oneHourAgoSec,
        dt: oneHourAgoDt,
        details: [
          { tipeId: tipeMk, itemId: 'demo-item-02', kodeId: 'DEMO-MK-0002', namaSnapshot: 'MikroTik RB750Gr3 [DEMO] - Gigabit / 5Port', jumlah: 1, sebelum: 'aktif', sesudah: 'dipesan' }
        ]
      });
      await ensureTx({
        id: 'demo-tx-03',
        idAktivitas: 'AKT-DEMO-0003',
        aksi: 'ambil_request',
        requestId: 'demo-req-03',
        refType: 'REQUEST_PICKUP',
        refNum: 'demo-req-03',
        dest: actor.name,
        qty: 1,
        mutasi: 'KELUAR',
        boxAsal: 'DEMO-BOX-01',
        catatan: '[DEMO] Penyerahan alat DEMO-MK-0003 ke teknisi lapangan',
        sec: oneHourAgoSec,
        dt: oneHourAgoDt,
        details: [
          { tipeId: tipeMk, itemId: 'demo-item-03', kodeId: 'DEMO-MK-0003', namaSnapshot: 'MikroTik RB750Gr3 [DEMO] - Gigabit / 5Port', jumlah: 1, sebelum: 'dipesan', sesudah: 'keluar' }
        ]
      });
      await ensureTx({
        id: 'demo-tx-04',
        idAktivitas: 'AKT-DEMO-0004',
        aksi: 'barang_keluar_jumlah',
        refType: 'TICKET_CONSUME',
        refNum: 'DEMO-TIKET-001',
        dest: 'DEMO-BOX-02',
        qty: 2,
        mutasi: 'KELUAR',
        boxAsal: 'DEMO-BOX-02',
        catatan: '[DEMO] Auto-deduct Tiket DEMO-TIKET-001 (Patchcord Fiber Optik SC/APC)',
        sec: nowSec,
        dt: nowDt,
        details: [
          { tipeId: tipePc, itemId: null, kodeId: 'DM-PCAPC', namaSnapshot: 'Patchcord Fiber Optik [DEMO] - SC/APC 3m', jumlah: 2, sebelum: 'aktif', sesudah: 'keluar' }
        ]
      });
      await ensureTx({
        id: 'demo-tx-05',
        idAktivitas: 'AKT-DEMO-0005',
        aksi: 'pemakaian_kabel',
        refType: 'CABLE_TICKET_CONSUME',
        refNum: 'DEMO-KBL-001',
        dest: actor.name,
        qty: 250,
        mutasi: 'KELUAR',
        boxAsal: 'DEMO-BOX-01',
        catatan: '[DEMO] Pemakaian kabel roll DM-KBL1C-0002 via tiket DEMO-KBL-001 (250 m)',
        sec: oneHourAgoSec,
        dt: oneHourAgoDt,
        source: 'TICKET',
        externalRef: 'DEMO-KBL-001',
        cableTipeId: tipeKbl,
        requestedMeters: 250,
        txStatus: 'AKTIF',
        activeTicketKey: `DEMO-KBL-001::${tipeKbl}`,
        details: [
          {
            tipeId: tipeKbl,
            itemId: 'demo-item-kbl-02',
            kodeId: 'DM-KBL1C-0002',
            namaSnapshot: 'Dropcore FTTH 1 Core [DEMO] - Precon / Roll 1000m [DEMO]',
            jumlah: 250,
            sebelum: 'UTUH (1000 m)',
            sesudah: 'TERBUKA (750 m)'
          }
        ]
      });

      const cueRows = (await conn.query('SELECT id FROM cable_usage_entries WHERE id = ? LIMIT 1', ['demo-cue-01'])) as Array<{ id: string }>;
      if (!cueRows || cueRows.length === 0) {
        await conn.query(
          'INSERT INTO cable_usage_entries (id, transaction_id, item_id, meters, created_at, is_demo) VALUES (?, ?, ?, 250, ?, 1)',
          ['demo-cue-01', 'demo-tx-05', 'demo-item-kbl-02', oneHourAgoDt]
        );
        created.cable_usage_entries++;
      } else {
        await conn.query('UPDATE cable_usage_entries SET is_demo = 1 WHERE id = ?', ['demo-cue-01']);
      }

      const keyRows = (await conn.query('SELECT id FROM api_keys WHERE id = ? LIMIT 1', ['demo-key-01'])) as Array<{ id: string }>;
      if (!keyRows || keyRows.length === 0) {
        await conn.query(
          `INSERT INTO api_keys (id, name, api_key_hash, system_name, allowed_actions, expires_at, rate_limit_per_min, is_active, is_demo)
           VALUES ('demo-key-01', 'Demo Helpdesk Sandbox [DEMO]', ?, 'DemoServiceDesk', ?, NULL, 120, TRUE, 1)`,
          [DEMO_API_KEY_HASH, JSON.stringify(['tickets.consume', 'tickets.refund', 'inventory.read'])]
        );
        created.api_keys++;
      } else {
        await conn.query('UPDATE api_keys SET is_demo = 1 WHERE id = ?', ['demo-key-01']);
      }

      const demoResponseJson = JSON.stringify({
        ok: true,
        ticketId: 'DEMO-TIKET-001',
        ticketTitle: '[DEMO] Tarikan Ulang Dropcore & Patchcord Pelanggan Uji',
        systemName: 'DemoServiceDesk',
        technicianName: actor.name,
        source: 'SIMULATOR',
        activityIds: ['AKT-DEMO-0004'],
        processedItems: [
          { sku: 'DM-PCAPC', name: 'Patchcord Fiber Optik [DEMO] - SC/APC 3m', deductedQty: 2, remainingQty: 20, unit: 'pcs', boxKode: 'DEMO-BOX-02' }
        ],
        message: '[DEMO] Stok tiket DEMO-TIKET-001 berhasil dipotong otomatis.'
      });

      const consRows = (await conn.query('SELECT ticket_id FROM ticket_consumptions WHERE ticket_id = ? LIMIT 1', [
        'DEMO-TIKET-001'
      ])) as Array<{ ticket_id: string }>;
      if (!consRows || consRows.length === 0) {
        await conn.query(
          `INSERT INTO ticket_consumptions (ticket_id, source, system_name, technician_name, activity_ids_json, response_json, is_demo)
           VALUES ('DEMO-TIKET-001', 'SIMULATOR', 'DemoServiceDesk', ?, ?, ?, 1)`,
          [actor.name, JSON.stringify(['AKT-DEMO-0004']), demoResponseJson]
        );
        created.ticket_consumptions++;
      } else {
        await conn.query('UPDATE ticket_consumptions SET is_demo = 1 WHERE ticket_id = ?', ['DEMO-TIKET-001']);
      }

      const idemRows = (await conn.query('SELECT id FROM ticket_idempotency WHERE id = ? LIMIT 1', [
        'demo-idem-01'
      ])) as Array<{ id: string }>;
      if (!idemRows || idemRows.length === 0) {
        await conn.query(
          `INSERT INTO ticket_idempotency (id, action_type, ticket_id, system_name, api_key_id, activity_ids_json, response_json, is_demo)
           VALUES ('demo-idem-01', 'CONSUME', 'DEMO-TIKET-001', 'DemoServiceDesk', 'demo-key-01', ?, ?, 1)`,
          [JSON.stringify(['AKT-DEMO-0004']), demoResponseJson]
        );
        created.ticket_idempotency++;
      } else {
        await conn.query('UPDATE ticket_idempotency SET is_demo = 1 WHERE id = ?', ['demo-idem-01']);
      }

      const logSeeds = [
        {
          id: 'demo-tlog-01',
          eventType: 'STOCK_READ',
          source: 'WEBHOOK',
          ticketId: null,
          ticketTitle: null,
          tech: null,
          keyId: 'demo-key-01',
          keyName: 'Demo Helpdesk Sandbox [DEMO]',
          actorName: null,
          actId: null,
          itemsJson: null,
          msg: '[DEMO] Query stok katalog untuk sinkronisasi awal DemoServiceDesk'
        },
        {
          id: 'demo-tlog-02',
          eventType: 'CONSUME_SUCCESS',
          source: 'SIMULATOR',
          ticketId: 'DEMO-TIKET-001',
          ticketTitle: '[DEMO] Tarikan Ulang Dropcore & Patchcord Pelanggan Uji',
          tech: actor.name,
          keyId: null,
          keyName: null,
          actorName: actor.name,
          actId: 'AKT-DEMO-0004',
          itemsJson: JSON.stringify([{ sku: 'DM-PCAPC', name: 'Patchcord Fiber Optik [DEMO] - SC/APC 3m', quantity: 2, remainingQty: 20, unit: 'pcs', boxKode: 'DEMO-BOX-02' }]),
          msg: '[DEMO] Auto-deduct simulasi tiket DEMO-TIKET-001 berhasil.'
        },
        {
          id: 'demo-tlog-03',
          eventType: 'CONSUME_IDEMPOTENT',
          source: 'WEBHOOK',
          ticketId: 'DEMO-TIKET-001',
          ticketTitle: '[DEMO] Tarikan Ulang Dropcore & Patchcord Pelanggan Uji',
          tech: actor.name,
          keyId: 'demo-key-01',
          keyName: 'Demo Helpdesk Sandbox [DEMO]',
          actorName: null,
          actId: 'AKT-DEMO-0004',
          itemsJson: JSON.stringify([{ sku: 'DM-PCAPC', name: 'Patchcord Fiber Optik [DEMO] - SC/APC 3m', quantity: 2, remainingQty: 20, unit: 'pcs', boxKode: 'DEMO-BOX-02' }]),
          msg: '[DEMO] Replay idempoten terdeteksi; stok tidak dipotong dua kali.'
        },
        {
          id: 'demo-tlog-04',
          eventType: 'CONSUME_SUCCESS',
          source: 'WEBHOOK',
          ticketId: 'DEMO-KBL-001',
          ticketTitle: null,
          tech: actor.name,
          keyId: 'demo-key-01',
          keyName: 'Demo Helpdesk Sandbox [DEMO]',
          actorName: actor.name,
          actId: 'AKT-DEMO-0005',
          itemsJson: JSON.stringify([{ sku: 'DM-KBL1C', name: 'Dropcore FTTH 1 Core [DEMO] - Precon / Roll 1000m [DEMO]', quantity: 250, remainingQty: 1750, unit: 'meter' }]),
          msg: '[DEMO] Pemakaian kabel tiket "DEMO-KBL-001" (250 m) berhasil dicatat.'
        }
      ];

      for (const ls of logSeeds) {
        const lRows = (await conn.query('SELECT id FROM ticket_integration_logs WHERE id = ? LIMIT 1', [ls.id])) as Array<{ id: string }>;
        if (!lRows || lRows.length === 0) {
          await conn.query(
            `INSERT INTO ticket_integration_logs (
               id, event_type, source, http_status, ticket_id, ticket_title, system_name,
               technician_name, api_key_id, api_key_name, actor_name, activity_id, items_json, message, is_demo
             ) VALUES (?, ?, ?, 200, ?, ?, 'DemoServiceDesk', ?, ?, ?, ?, ?, ?, ?, 1)`,
            [
              ls.id,
              ls.eventType,
              ls.source,
              ls.ticketId,
              ls.ticketTitle,
              ls.tech,
              ls.keyId,
              ls.keyName,
              ls.actorName,
              ls.actId,
              ls.itemsJson,
              ls.msg
            ]
          );
          created.ticket_integration_logs++;
        } else {
          await conn.query('UPDATE ticket_integration_logs SET is_demo = 1 WHERE id = ?', [ls.id]);
        }
      }
    });
  }

  static async cleanDemoData(options: { dryRun?: boolean; allowProduction?: boolean } = {}): Promise<CleanDemoResult> {
    const productionAssessment = this.assessProductionEnvironment();
    const allowProd = Boolean(options.allowProduction) || process.env.FORCE_PRODUCTION_DEMO_CLEAN === 'true';

    if (productionAssessment.isProduction && !allowProd) {
      throw new Error(
        `Operasi pembersihan data demo ditolak karena database terdeteksi sebagai PRODUKSI (${productionAssessment.reasons.join('; ')}). Sertakan flag "--allow-production" secara eksplisit jika Anda benar-benar yakin.`
      );
    }

    const beforeCounts = await this.getDemoDataCounts();
    if (options.dryRun) {
      return {
        success: true,
        dryRun: true,
        runtimeMode: beforeCounts.runtimeMode,
        productionAssessment,
        deleted: emptyCounts(),
        deletedTotal: 0,
        beforeCounts,
        afterCounts: beforeCounts
      };
    }

    if (beforeCounts.runtimeMode === 'memory') {
      this.cleanMemoryDemo();
    } else {
      await this.cleanMariaDbDemo();
    }

    const afterCounts = await this.getDemoDataCounts();
    const deleted = sumCounts({
      jenis: Math.max(0, beforeCounts.demo.jenis - afterCounts.demo.jenis),
      atribut: Math.max(0, beforeCounts.demo.atribut - afterCounts.demo.atribut),
      atribut_opsi: Math.max(0, beforeCounts.demo.atribut_opsi - afterCounts.demo.atribut_opsi),
      produk: Math.max(0, beforeCounts.demo.produk - afterCounts.demo.produk),
      tipe: Math.max(0, beforeCounts.demo.tipe - afterCounts.demo.tipe),
      tipe_nilai: Math.max(0, beforeCounts.demo.tipe_nilai - afterCounts.demo.tipe_nilai),
      box: Math.max(0, beforeCounts.demo.box - afterCounts.demo.box),
      item: Math.max(0, beforeCounts.demo.item - afterCounts.demo.item),
      stok_jumlah: Math.max(0, beforeCounts.demo.stok_jumlah - afterCounts.demo.stok_jumlah),
      request: Math.max(0, beforeCounts.demo.request - afterCounts.demo.request),
      transaksi: Math.max(0, beforeCounts.demo.transaksi - afterCounts.demo.transaksi),
      transaksi_detail: Math.max(0, beforeCounts.demo.transaksi_detail - afterCounts.demo.transaksi_detail),
      cable_usage_entries: Math.max(0, beforeCounts.demo.cable_usage_entries - afterCounts.demo.cable_usage_entries),
      api_keys: Math.max(0, beforeCounts.demo.api_keys - afterCounts.demo.api_keys),
      ticket_consumptions: Math.max(0, beforeCounts.demo.ticket_consumptions - afterCounts.demo.ticket_consumptions),
      ticket_idempotency: Math.max(0, beforeCounts.demo.ticket_idempotency - afterCounts.demo.ticket_idempotency),
      ticket_integration_logs: Math.max(0, beforeCounts.demo.ticket_integration_logs - afterCounts.demo.ticket_integration_logs)
    });

    return {
      success: true,
      dryRun: false,
      runtimeMode: afterCounts.runtimeMode,
      productionAssessment,
      deleted,
      deletedTotal: deleted.total,
      beforeCounts,
      afterCounts
    };
  }

  private static cleanMemoryDemo(): void {
    const isDemo = (row: any) => Number(row?.is_demo || 0) === 1;

    const demoJenisIds = new Set<number>();
    const demoAttrIds = new Set<number>();
    const demoTipeIds = new Set<number>();
    const demoItemIds = new Set<string>();
    const demoTxIds = new Set<string>();
    const demoApiKeyIds = new Set<string>();

    for (const [id, j] of memoryStore.jenis.entries()) {
      if (isDemo(j)) demoJenisIds.add(Number(id));
    }
    for (const [id, a] of memoryStore.atribut.entries()) {
      if (demoJenisIds.has(Number(a.jenis_id))) demoAttrIds.add(Number(id));
    }
    for (const [id, t] of memoryStore.tipe.entries()) {
      if (isDemo(t)) demoTipeIds.add(Number(id));
    }
    for (const [id, it] of memoryStore.item_v2.entries()) {
      if (isDemo(it)) demoItemIds.add(String(id));
    }
    for (const [id, tx] of memoryStore.transaksi_v2.entries()) {
      if (isDemo(tx)) demoTxIds.add(String(id));
    }
    for (const [id, k] of memoryStore.api_keys.entries()) {
      if (isDemo(k)) demoApiKeyIds.add(String(id));
    }

    memoryStore.ticket_integration_logs = memoryStore.ticket_integration_logs.filter(
      (l) => !isDemo(l) && !(l.api_key_id && demoApiKeyIds.has(String(l.api_key_id)))
    );
    for (const [k, row] of memoryStore.ticket_idempotency.entries()) {
      if (isDemo(row) || (row.api_key_id && demoApiKeyIds.has(String(row.api_key_id)))) {
        memoryStore.ticket_idempotency.delete(k);
      }
    }
    for (const [k, row] of memoryStore.ticket_consumptions.entries()) {
      if (isDemo(row)) memoryStore.ticket_consumptions.delete(k);
    }
    for (const id of demoApiKeyIds) {
      memoryStore.api_keys.delete(id);
    }

    memoryStore.cable_usage_entries = memoryStore.cable_usage_entries.filter(
      (c) => !isDemo(c) && !demoTxIds.has(String(c.transaction_id)) && !demoItemIds.has(String(c.item_id))
    );
    memoryStore.transaksi_detail_v2 = memoryStore.transaksi_detail_v2.filter(
      (d) => !isDemo(d) && !demoTxIds.has(String(d.transaksi_id))
    );
    for (const id of demoTxIds) {
      memoryStore.transaksi_v2.delete(id);
    }
    for (const [id, r] of memoryStore.request.entries()) {
      if (isDemo(r)) memoryStore.request.delete(id);
    }
    for (const id of demoItemIds) {
      memoryStore.item_v2.delete(id);
    }
    for (const [key, sj] of memoryStore.stok_jumlah.entries()) {
      if (isDemo(sj)) memoryStore.stok_jumlah.delete(key);
    }
    for (const [key, tn] of memoryStore.tipe_nilai.entries()) {
      if (demoTipeIds.has(Number(tn.tipe_id)) || demoAttrIds.has(Number(tn.atribut_id))) {
        memoryStore.tipe_nilai.delete(key);
      }
    }
    for (const id of demoTipeIds) {
      memoryStore.tipe.delete(id);
    }
    for (const [id, p] of memoryStore.produk.entries()) {
      if (isDemo(p)) memoryStore.produk.delete(id);
    }
    for (const [id, o] of memoryStore.atribut_opsi.entries()) {
      if (demoAttrIds.has(Number(o.atribut_id))) memoryStore.atribut_opsi.delete(id);
    }
    for (const id of demoAttrIds) {
      memoryStore.atribut.delete(id);
    }
    for (const id of demoJenisIds) {
      memoryStore.jenis.delete(id);
    }
    for (const [id, b] of memoryStore.box.entries()) {
      if (isDemo(b)) memoryStore.box.delete(id);
    }
  }

  private static async cleanMariaDbDemo(): Promise<void> {
    await runTransaction(async (conn) => {
      // 1. Ticket Integration logs, idempotency, consumptions & keys
      await conn.query(
        'DELETE FROM ticket_integration_logs WHERE COALESCE(is_demo, 0) = 1 OR api_key_id IN (SELECT id FROM api_keys WHERE COALESCE(is_demo, 0) = 1)'
      );
      await conn.query(
        'DELETE FROM ticket_idempotency WHERE COALESCE(is_demo, 0) = 1 OR api_key_id IN (SELECT id FROM api_keys WHERE COALESCE(is_demo, 0) = 1)'
      );
      await conn.query('DELETE FROM ticket_consumptions WHERE COALESCE(is_demo, 0) = 1');
      await conn.query('DELETE FROM api_keys WHERE COALESCE(is_demo, 0) = 1');

      // 2. Cable usage entries + Ledger details & headers
      await conn.query(
        `DELETE FROM cable_usage_entries
         WHERE COALESCE(is_demo, 0) = 1
            OR transaction_id IN (SELECT id FROM transaksi WHERE COALESCE(is_demo, 0) = 1)
            OR item_id IN (SELECT id FROM item WHERE COALESCE(is_demo, 0) = 1)`
      );
      await conn.query(
        'DELETE FROM transaksi_detail WHERE COALESCE(is_demo, 0) = 1 OR transaksi_id IN (SELECT id FROM transaksi WHERE COALESCE(is_demo, 0) = 1)'
      );
      await conn.query('DELETE FROM transaksi WHERE COALESCE(is_demo, 0) = 1');

      // 3. Requests & Stock
      await conn.query('DELETE FROM request WHERE COALESCE(is_demo, 0) = 1');
      await conn.query('DELETE FROM item WHERE COALESCE(is_demo, 0) = 1');
      await conn.query('DELETE FROM stok_jumlah WHERE COALESCE(is_demo, 0) = 1');

      // 4. Catalog v2 (FK-safe bottom-up order: tipe_nilai -> tipe -> produk -> atribut_opsi -> atribut -> jenis)
      await conn.query(
        'DELETE FROM tipe_nilai WHERE tipe_id IN (SELECT id FROM tipe WHERE COALESCE(is_demo, 0) = 1)'
      );
      await conn.query('DELETE FROM tipe WHERE COALESCE(is_demo, 0) = 1');
      await conn.query('DELETE FROM produk WHERE COALESCE(is_demo, 0) = 1');
      await conn.query(
        'DELETE FROM atribut_opsi WHERE atribut_id IN (SELECT a.id FROM atribut a JOIN jenis j ON a.jenis_id = j.id WHERE COALESCE(j.is_demo, 0) = 1)'
      );
      await conn.query(
        'DELETE FROM atribut WHERE jenis_id IN (SELECT id FROM jenis WHERE COALESCE(is_demo, 0) = 1)'
      );
      await conn.query('DELETE FROM jenis WHERE COALESCE(is_demo, 0) = 1');

      // 5. Storage Boxes
      await conn.query('DELETE FROM box WHERE COALESCE(is_demo, 0) = 1');
    });
  }
}
