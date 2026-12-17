/**
 * Setup Database MariaDB Script
 * Jalankan: npm run setup:db
 */

import { initDatabase, normalizeDbClient } from '../db/database';
import { SystemSetupService } from '../services/systemSetupService';
import { getErrorMessage } from '../utils/errorUtils';
import { loadLocalEnv, parseCliArgs, printBanner, promptSecret, promptText, promptYesNo } from './setupUtils';

async function main() {
  loadLocalEnv();
  const { flags } = parseCliArgs();

  if (flags.help) {
    printBanner('KONFIGURASI DATABASE MARIADB / POSTGRESQL (.env & LIVE TEST)');
    console.log('Penggunaan:');
    console.log('  npm run setup:db                  (Mode interaktif)');
    console.log('  npm run setup:db -- --client postgres --host localhost --port 5432 --name fieldops_inventory --user postgres --password <sandi>\n');
    console.log('Opsi:');
    console.log('  --client <driver>       Driver database: mariadb atau postgres (default: mariadb)');
    console.log('  --host <host>           Alamat server DB (contoh: localhost / mariadb / postgres)');
    console.log('  --port <port>           Port DB (default: 3306 untuk MariaDB, 5432 untuk PostgreSQL)');
    console.log('  --name <db_name>        Nama database');
    console.log('  --user <db_user>        Username database');
    console.log('  --password <pass>       Password user database');
    console.log('  --root-password <pass>  Password root MariaDB (opsional untuk Docker)');
    console.log('  --migrate               Jalankan inisialisasi skema & migrasi jika koneksi berhasil\n');
    process.exit(0);
  }

  printBanner('KONFIGURASI DATABASE DUAL-DRIVER', 'Simpan ke .env & Uji Koneksi Langsung (MariaDB / PostgreSQL)');
  const current = SystemSetupService.getMaskedSettings();

  const hasNonInteractiveFlags = Boolean(flags.client || flags.host || flags.port || flags.name || flags.user || flags.password);

  const clientRaw = typeof flags.client === 'string'
    ? flags.client
    : hasNonInteractiveFlags
    ? current.database.client
    : await promptText('Driver Database (mariadb / postgres)', current.database.client || 'mariadb');
  const client = normalizeDbClient(clientRaw);
  const dbLabel = client === 'postgres' ? 'PostgreSQL' : 'MariaDB';
  const defaultPort = client === 'postgres' ? 5432 : 3306;
  const defaultUser = client === 'postgres' ? 'postgres' : 'fieldops_user';

  const host = typeof flags.host === 'string'
    ? flags.host
    : hasNonInteractiveFlags
    ? current.database.host
    : await promptText(`Host ${dbLabel}`, current.database.host || 'localhost');

  const port = typeof flags.port === 'string'
    ? flags.port
    : hasNonInteractiveFlags
    ? String(flags.client && !flags.port ? defaultPort : current.database.port)
    : await promptText(`Port ${dbLabel}`, String(client !== current.database.client ? defaultPort : (current.database.port || defaultPort)));

  const name = typeof flags.name === 'string'
    ? flags.name
    : hasNonInteractiveFlags
    ? current.database.name
    : await promptText('Nama Database', current.database.name || 'fieldops_inventory');

  const user = typeof flags.user === 'string'
    ? flags.user
    : hasNonInteractiveFlags
    ? (flags.client && !flags.user ? defaultUser : current.database.user)
    : await promptText('Username Database', client !== current.database.client ? defaultUser : (current.database.user || defaultUser));

  const password = typeof flags.password === 'string'
    ? flags.password
    : hasNonInteractiveFlags
    ? ''
    : await promptSecret('Password Database User', current.database.password.hasValue);

  const rootPassword = typeof flags['root-password'] === 'string'
    ? flags['root-password']
    : '';

  console.log(`\n[1/2] Menyimpan konfigurasi ke .env & menguji koneksi ke ${dbLabel}...`);
  const saveRes = await SystemSetupService.saveAndTestDatabase({
    client,
    host,
    port,
    name,
    user,
    password: password || undefined,
    rootPassword: rootPassword || undefined,
    reloadPool: false
  });

  const probe = saveRes.testResult;
  if (probe.connected) {
    console.log(`✅ Koneksi ${dbLabel} BERHASIL! (${probe.host}:${probe.port}/${probe.database}, latency ${probe.latencyMs} ms)`);
    if (probe.serverVersion) {
      console.log(`   Versi Server  : ${probe.serverVersion}`);
    }
    console.log(`   Jumlah Tabel  : ${probe.tableCount}`);
    if (probe.hasCoreTables) {
      console.log('   Skema Inti    : Lengkap dan siap digunakan.\n');
    } else {
      console.log(`   Skema Inti    : Belum lengkap (${probe.missingCoreTables.join(', ')}).\n`);
    }

    const shouldMigrate = Boolean(flags.migrate) || (!probe.hasCoreTables && !hasNonInteractiveFlags && await promptYesNo('Jalankan inisialisasi & migrasi skema tabel sekarang?', true));
    if (shouldMigrate) {
      console.log('\n[2/2] Menjalankan migrasi database...');
      await initDatabase();
      console.log('✅ Migrasi skema selesai dijalankan.\n');
    }
  } else {
    console.log(`\n⚠️ Konfigurasi disimpan ke .env, namun koneksi ke ${dbLabel} belum berhasil.`);
    console.log(`   Detail Galat  : ${probe.error || `Tidak dapat menjangkau host ${dbLabel}.`}`);
    console.log(`   Tips          : Pastikan layanan ${dbLabel}/Docker container sedang berjalan dan kredensial sesuai.\n`);
    process.exit(1);
  }

  process.exit(0);
}

main().catch((err: unknown) => {
  console.error('❌ Gagal menjalankan setup:db:', getErrorMessage(err));
  process.exit(1);
});
