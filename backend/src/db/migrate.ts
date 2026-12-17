/**
 * Standalone Migration Runner (Dual-Driver: MariaDB / PostgreSQL)
 */

import { initDatabase } from './database';

async function run() {
  console.log('[Migration] Menjalankan migrasi skema database...');
  const res = await initDatabase();
  const modeLabel =
    res.activeDriver === 'postgres'
      ? 'PostgreSQL Connection Pool'
      : res.activeDriver === 'mariadb'
      ? 'MariaDB Connection Pool'
      : 'Local Development Adapter';
  console.log(`[Migration] Selesai. Mode: ${modeLabel}`);
  process.exit(0);
}

run().catch(err => {
  console.error('[Migration Error]:', err);
  process.exit(1);
});
