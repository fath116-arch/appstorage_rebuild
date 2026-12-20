/**
 * Memory Database Seeding & Auth Seed Persistence (v1.4.0 Clean First-Time Startup)
 * Seeds ONLY auth users, whatsapp_config, and system pengaturan on startup.
 * Zero pre-seeded business catalog/box/stock/item rows; sample dev data lives in DemoDataService (is_demo = 1).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { memoryStore } from './memoryStore';
import { normalizeRole } from '../utils/permissions';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Seeding format pengaturan awal ke memory store (tanpa data bisnis dummy)
 */
export async function seedMemoryDb(): Promise<void> {
  const seedsDir = path.join(__dirname, 'seeds');
  const authSeedPath = path.join(seedsDir, 'auth_seed.json');

  if (fs.existsSync(authSeedPath)) {
    const users: Array<Record<string, unknown>> = JSON.parse(fs.readFileSync(authSeedPath, 'utf-8'));
    users.forEach((u) => {
      if (typeof u.id === 'string') {
        memoryStore.users.set(u.id, {
          ...u,
          role: normalizeRole(typeof u.role === 'string' ? u.role : 'technician'),
          created_at: u.created_at || new Date().toISOString()
        });
      }
    });
  }

  // Set default WhatsApp Config
  if (!memoryStore.whatsapp_config.has('1')) {
    memoryStore.whatsapp_config.set('1', {
      id: 1,
      gateway_type: process.env.WHATSAPP_GATEWAY_TYPE || 'fonnte',
      api_url: process.env.WHATSAPP_API_URL || 'https://api.fonnte.com/send',
      api_token: process.env.WHATSAPP_API_TOKEN || '',
      target_phones: process.env.WHATSAPP_TARGET_PHONES || '',
      auto_alert_enabled: process.env.WHATSAPP_AUTO_ALERT !== 'false',
      updated_at: new Date().toISOString()
    });
  }

  // Set default v1.4.2 Pengaturan Keamanan Sesi (Access 15m, Idle 6 jam, Absolut 12 jam, Maks 2 perangkat)
  const defaultSettings: Array<[string, string, string]> = [
    ['ACCESS_TOKEN_TTL_DETIK', '900', 'Masa berlaku access token (15 menit)'],
    ['IDLE_TIMEOUT_MENIT', '360', 'Sesi mati bila tidak ada aktivitas (6 jam)'],
    ['ABSOLUTE_TIMEOUT_JAM', '12', 'Sesi mati mutlak setelah 12 jam'],
    ['MAX_SESI_PER_AKUN', '2', 'Batas sesi aktif per akun (maksimal 2 perangkat: HP dan laptop)'],
    ['REAUTH_MENIT', '15', 'Batas waktu re-autentikasi password untuk aksi tingkat 3'],
    ['RETENSI_SAMPAH_HARI', '14', 'Masa simpan sampah hapus permanen sebelum dibersihkan'],
    ['CONFIRMATION_TOKEN_TTL_DETIK', '120', 'Masa berlaku token konfirmasi bertingkat sekali pakai'],
    [
      'CONFIRMATION_TIERS',
      JSON.stringify({
        stock_move_single: 0,
        notes_update: 0,
        stock_out_single: 1,
        restore_single: 1,
        bulk_stock_out: 2,
        bulk_stock_in: 2,
        permanent_delete: 3,
        delete_product: 3,
        delete_kind: 3,
        delete_box: 3,
        delete_attribute: 3,
        delete_item: 3,
        correct_item_id: 3,
        change_role: 3,
        change_id_rule: 3
      }),
      'Pemetaan tingkat konfirmasi bertingkat (Tingkat 0-3)'
    ]
  ];

  defaultSettings.forEach(([kunci, nilai, keterangan]) => {
    if (!memoryStore.pengaturan.has(kunci)) {
      memoryStore.pengaturan.set(kunci, { kunci, nilai, keterangan, diperbarui_pada: new Date().toISOString() });
    }
  });
}

function isAutomatedTestProcess(): boolean {
  if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID) return true;
  return process.argv.some((arg) => arg.includes('.test.'));
}

/**
 * Persist memory users to seeds/auth_seed.json (skipped during automated test runs)
 */
export function persistUsersToSeed(): void {
  if (isAutomatedTestProcess()) {
    return;
  }
  try {
    const seedsDir = path.join(__dirname, 'seeds');
    const authSeedPath = path.join(seedsDir, 'auth_seed.json');
    const users = Array.from(memoryStore.users.values());
    fs.writeFileSync(authSeedPath, JSON.stringify(users, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[FieldOps Database] Gagal menyimpan user ke auth_seed.json:', err);
  }
}
