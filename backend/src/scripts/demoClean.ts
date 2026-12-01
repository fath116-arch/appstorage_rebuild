/**
 * CLI Clean Data Demo (MariaDB + Memory Mode)
 * Menghapus HANYA entitas bertanda is_demo = 1 beserta log/riwayat terkaitnya.
 * Tidak pernah menyentuh data asli (is_demo = 0).
 *
 * Aturan Keamanan:
 * 1. Selalu menampilkan ringkasan jumlah data yang akan dihapus (dry-run preview).
 * 2. Memerlukan konfirmasi interaktif (atau flag --yes / -y setelah meninjau dry-run).
 * 3. Menolak eksekusi otomatis jika target database terdeteksi sebagai PRODUKSI tanpa --allow-production.
 *
 * Penggunaan:
 *   npm run demo:clean -- --dry-run
 *   npm run demo:clean
 *   npm run demo:clean -- --yes
 *   npm run demo:clean -- --memory --dry-run
 *   npm run demo:clean -- --allow-production --yes
 */

import { initDatabase } from '../db/database';
import { DemoDataService, DemoDataCountSummary } from '../services/demoDataService';
import { getErrorMessage } from '../utils/errorUtils';
import { loadLocalEnv, parseCliArgs, printBanner, promptYesNo } from './setupUtils';

function printHelp(): void {
  console.log('Penggunaan: npm run demo:clean -- [opsi]\n');
  console.log('Opsi:');
  console.log('  --dry-run           Tampilkan pratinjau jumlah data is_demo=1 tanpa menghapus apa pun');
  console.log('  --yes, -y           Konfirmasi penghapusan tanpa prompt interaktif (setelah cek dry-run)');
  console.log('  --allow-production  Izinkan pembersihan pada lingkungan yang terdeteksi sebagai produksi');
  console.log('  --memory            Paksa berjalan pada mode memori lokal tanpa mencoba koneksi MariaDB');
  console.log('  --json              Cetak output dalam format JSON (berlaku untuk --dry-run atau --yes)');
  console.log('  --help              Tampilkan bantuan ini\n');
}

function printPreviewTable(summary: DemoDataCountSummary): void {
  console.log('------------------------------------------------------------------');
  console.log('| Tabel / Entitas         | Akan Dihapus (is_demo=1) | Data Asli |');
  console.log('------------------------------------------------------------------');

  const rows: Array<[string, keyof typeof summary.demo]> = [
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
    const demoCnt = Number(summary.demo[key] || 0);
    const realCnt = Number(summary.real[key] || 0);
    console.log(
      `| ${label.padEnd(23)} | ${String(demoCnt).padStart(24)} | ${String(realCnt).padStart(9)} |`
    );
  }
  console.log('------------------------------------------------------------------');
  console.log(
    `| ${'TOTAL'.padEnd(23)} | ${String(summary.demo.total).padStart(24)} | ${String(summary.real.total).padStart(9)} |`
  );
  console.log('------------------------------------------------------------------\n');
}

async function main(): Promise<void> {
  loadLocalEnv();
  const { flags } = parseCliArgs();
  const rawArgv = process.argv.slice(2);

  if (flags.help) {
    printHelp();
    process.exit(0);
  }

  const forceMemory = Boolean(flags.memory);
  const dryRun = Boolean(flags['dry-run']);
  const confirmedFlag = Boolean(flags.yes) || rawArgv.includes('-y');
  const allowProduction = Boolean(flags['allow-production']) || process.env.FORCE_PRODUCTION_DEMO_CLEAN === 'true';
  const asJson = Boolean(flags.json);

  if (!asJson) {
    printBanner(
      'BERSIHKAN DATA DEMO (IS_DEMO = 1)',
      'Hanya menghapus entitas bertanda is_demo = 1 beserta log terkait; data asli (is_demo = 0) dilindungi'
    );
  }

  await initDatabase({ forceMemory });

  const prodAssessment = DemoDataService.assessProductionEnvironment();
  if (prodAssessment.isProduction && !allowProduction) {
    const reasonText = prodAssessment.reasons.join('; ');
    if (asJson) {
      console.log(
        JSON.stringify(
          {
            success: false,
            blockedByProductionGuard: true,
            productionAssessment: prodAssessment,
            message: `Ditolak: target database terdeteksi sebagai PRODUKSI (${reasonText}). Gunakan --allow-production untuk override eksplisit.`
          },
          null,
          2
        )
      );
    } else {
      console.error('PERINGATAN KEAMANAN PRODUKSI — EKSEKUSI DITOLAK!');
      console.error(`Alasan terdeteksi : ${reasonText}`);
      console.error(`Target DB / Host  : ${prodAssessment.targetDatabase || '-'} @ ${prodAssessment.targetHost}`);
      console.error('\nScript demo:clean tidak diizinkan berjalan otomatis pada lingkungan produksi.');
      console.error('Jika Anda benar-benar yakin ingin menghapus entitas is_demo=1, jalankan ulang dengan flag --allow-production.');
    }
    process.exit(2);
  }

  // Selalu jalankan dry-run terlebih dahulu untuk menampilkan jumlah data yang akan dihapus
  const preview = await DemoDataService.cleanDemoData({ dryRun: true, allowProduction });

  if (!asJson) {
    console.log(`Mode database aktif : ${preview.runtimeMode === 'mariadb' ? 'MariaDB' : 'Memori Lokal'}`);
    console.log(`Target DB / Host    : ${prodAssessment.targetDatabase || '-'} @ ${prodAssessment.targetHost}`);
    if (prodAssessment.isProduction) {
      console.log(`Status Produksi     : TERDETEKSI (${prodAssessment.reasons.join('; ')}) — diizinkan oleh --allow-production`);
    }
    console.log('\nPratinjau Dry-Run (Data yang akan dihapus vs Data Asli yang aman):');
    printPreviewTable(preview.beforeCounts);
  }

  if (preview.beforeCounts.demo.total === 0) {
    if (asJson) {
      console.log(JSON.stringify(preview, null, 2));
    } else {
      console.log('Tidak ada data demo (is_demo = 1) yang ditemukan. Database sudah bersih dari data demo.');
    }
    process.exit(0);
  }

  if (dryRun) {
    if (asJson) {
      console.log(JSON.stringify(preview, null, 2));
    } else {
      console.log('Mode --dry-run aktif: Tidak ada baris yang dihapus.');
      console.log('Jalankan "npm run demo:clean" untuk eksekusi interaktif dengan konfirmasi.');
    }
    process.exit(0);
  }

  if (!confirmedFlag) {
    if (!process.stdin.isTTY) {
      const msg =
        'Konfirmasi dibutuhkan sebelum menghapus data demo. Jalankan secara interaktif di terminal TTY atau sertakan flag --yes setelah meninjau --dry-run.';
      if (asJson) {
        console.log(
          JSON.stringify(
            {
              success: false,
              requiresConfirmation: true,
              beforeCounts: preview.beforeCounts,
              message: msg
            },
            null,
            2
          )
        );
      } else {
        console.error(`Eksekusi dibatalkan: ${msg}`);
      }
      process.exit(1);
    }

    const ok = await promptYesNo(
      `Konfirmasi: hapus permanen ${preview.beforeCounts.demo.total} baris DATA DEMO (is_demo = 1)? (${preview.beforeCounts.real.total} baris data asli tetap aman)`,
      false
    );

    if (!ok) {
      console.log('\nOperasi dibatalkan oleh pengguna. Tidak ada data yang diubah.');
      process.exit(0);
    }
  }

  const result = await DemoDataService.cleanDemoData({ dryRun: false, allowProduction });

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  }

  console.log(`\nPembersihan selesai. Total baris data demo yang dihapus : ${result.deletedTotal}`);
  console.log(`Sisa data demo (is_demo = 1)                           : ${result.afterCounts.demo.total}`);
  console.log(`Data asli (is_demo = 0) sebelum / sesudah              : ${result.beforeCounts.real.total} / ${result.afterCounts.real.total} (utuh 100%)\n`);
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error('Gagal menjalankan pembersihan data demo:', getErrorMessage(err));
  process.exit(1);
});
