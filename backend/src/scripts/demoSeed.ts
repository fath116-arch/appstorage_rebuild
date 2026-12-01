/**
 * CLI Seed Data Demo (MariaDB + Memory Mode)
 * Menambahkan dataset demo terisolasi dengan penanda is_demo = 1 secara idempoten.
 *
 * Penggunaan:
 *   npm run demo:seed
 *   npm run demo:seed -- --memory
 *   npm run demo:seed -- --json
 */

import { initDatabase } from '../db/database';
import { DemoDataService } from '../services/demoDataService';
import { getErrorMessage } from '../utils/errorUtils';
import { loadLocalEnv, parseCliArgs, printBanner } from './setupUtils';

function printHelp(): void {
  console.log('Penggunaan: npm run demo:seed -- [opsi]\n');
  console.log('Opsi:');
  console.log('  --memory   Paksa berjalan pada mode memori lokal tanpa mencoba koneksi MariaDB');
  console.log('  --json     Cetak hasil dalam format JSON');
  console.log('  --help     Tampilkan bantuan ini\n');
}

async function main(): Promise<void> {
  loadLocalEnv();
  const { flags } = parseCliArgs();

  if (flags.help) {
    printHelp();
    process.exit(0);
  }

  const forceMemory = Boolean(flags.memory);
  const asJson = Boolean(flags.json);

  if (!asJson) {
    printBanner(
      'SEED DATA DEMO (IS_DEMO = 1)',
      'Menyiapkan contoh katalog, box/stok, request, mutasi ledger, & integrasi tiket terisolasi'
    );
  }

  await initDatabase({ forceMemory });
  const result = await DemoDataService.seedDemoData();

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  }

  console.log(`Mode database aktif : ${result.runtimeMode === 'mariadb' ? 'MariaDB' : 'Memori Lokal'}`);
  console.log(`API Key Sandbox     : ${result.demoApiKeyToken}`);
  console.log('\nRingkasan entitas demo (is_demo = 1) vs data asli (is_demo = 0):');
  console.log('---------------------------------------------------------------------');
  console.log('| Tabel / Entitas         | Baru Dibuat | Total Demo | Total Asli   |');
  console.log('---------------------------------------------------------------------');

  const rows: Array<[string, keyof typeof result.countsAfter.demo]> = [
    ['jenis', 'jenis'],
    ['atribut', 'atribut'],
    ['atribut_opsi', 'atribut_opsi'],
    ['produk', 'produk'],
    ['tipe', 'tipe'],
    ['tipe_nilai', 'tipe_nilai'],
    ['box', 'box'],
    ['item', 'item'],
    ['stok_jumlah', 'stok_jumlah'],
    ['request', 'request'],
    ['transaksi', 'transaksi'],
    ['transaksi_detail', 'transaksi_detail'],
    ['cable_usage_entries', 'cable_usage_entries'],
    ['api_keys', 'api_keys'],
    ['ticket_consumptions', 'ticket_consumptions'],
    ['ticket_idempotency', 'ticket_idempotency'],
    ['ticket_integration_logs', 'ticket_integration_logs']
  ];

  for (const [label, key] of rows) {
    const newCnt = Number(result.created[key] || 0);
    const demoCnt = Number(result.countsAfter.demo[key] || 0);
    const realCnt = Number(result.countsAfter.real[key] || 0);
    console.log(
      `| ${label.padEnd(23)} | ${String(newCnt).padStart(11)} | ${String(demoCnt).padStart(10)} | ${String(realCnt).padStart(12)} |`
    );
  }
  console.log('---------------------------------------------------------------------');
  console.log(
    `| ${'TOTAL'.padEnd(23)} | ${String('-').padStart(11)} | ${String(result.countsAfter.demo.total).padStart(10)} | ${String(result.countsAfter.real.total).padStart(12)} |`
  );
  console.log('---------------------------------------------------------------------\n');
  console.log('Selesai. Untuk menyembunyikan data demo tanpa menghapusnya, atur DEMO_MODE=false via Setting atau .env.');
  console.log('Untuk pratinjau pembersihan data demo: npm run demo:clean -- --dry-run\n');
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error('Gagal menjalankan seed data demo:', getErrorMessage(err));
  process.exit(1);
});
