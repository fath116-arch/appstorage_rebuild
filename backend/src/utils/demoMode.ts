/**
 * Demo Mode Isolation Helper (DEMO_MODE)
 * Mengatur apakah entitas bertanda is_demo = 1 ditampilkan atau disembunyikan tanpa menghapusnya.
 */

import fs from 'fs';
import { ROOT_ENV_FILE_PATH } from '../db/database';
import { SettingService } from '../services/settingService';

export function parseDemoBoolean(raw: string | boolean | null | undefined, fallback = true): boolean {
  if (typeof raw === 'boolean') return raw;
  const clean = String(raw ?? '').trim().toLowerCase();
  if (!clean) return fallback;
  if (['false', '0', 'off', 'no', 'tidak'].includes(clean)) return false;
  if (['true', '1', 'on', 'yes', 'ya'].includes(clean)) return true;
  return fallback;
}

export async function isDemoModeEnabled(): Promise<boolean> {
  const raw = await SettingService.get('DEMO_MODE');
  return parseDemoBoolean(raw, true);
}

export async function setDemoModeEnabled(enabled: boolean): Promise<{
  enabled: boolean;
  envSynced: boolean;
}> {
  const val = enabled ? 'true' : 'false';
  await SettingService.set(
    'DEMO_MODE',
    val,
    'Menampilkan (true) atau menyembunyikan (false) data demo bertanda is_demo = 1 tanpa menghapusnya'
  );
  process.env.DEMO_MODE = val;

  let envSynced = false;
  if (fs.existsSync(ROOT_ENV_FILE_PATH)) {
    try {
      const { SystemSetupService } = await import('../services/systemSetupService');
      SystemSetupService.upsertEnvVars({ DEMO_MODE: val });
      envSynced = true;
    } catch {
      envSynced = false;
    }
  }

  return { enabled, envSynced };
}

export function demoModeSqlPredicate(alias?: string, showDemo = true): string {
  if (showDemo) return '';
  const col = alias ? `${alias}.is_demo` : 'is_demo';
  return ` AND COALESCE(${col}, 0) = 0`;
}
