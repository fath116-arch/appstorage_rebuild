/**
 * Demo Mode Sandbox Isolation Helper (DEMO_MODE)
 * - Mode Normal (DEMO_MODE = false / default): hanya membaca & mengubah data asli (is_demo = 0)
 * - Mode Demo Sandbox (DEMO_MODE = true): hanya membaca & mengubah data demo (is_demo = 1)
 */

import fs from 'fs';
import { ROOT_ENV_FILE_PATH } from '../db/database';
import { SettingService } from '../services/settingService';

export function parseDemoBoolean(raw: string | boolean | null | undefined, fallback = false): boolean {
  if (typeof raw === 'boolean') return raw;
  const clean = String(raw ?? '').trim().toLowerCase();
  if (!clean) return fallback;
  if (['false', '0', 'off', 'no', 'tidak'].includes(clean)) return false;
  if (['true', '1', 'on', 'yes', 'ya'].includes(clean)) return true;
  return fallback;
}

export async function isDemoModeEnabled(): Promise<boolean> {
  const raw = await SettingService.get('DEMO_MODE');
  return parseDemoBoolean(raw, false);
}

export async function getActiveDemoFlag(): Promise<0 | 1> {
  return (await isDemoModeEnabled()) ? 1 : 0;
}

export async function setDemoModeEnabled(enabled: boolean): Promise<{
  enabled: boolean;
  envSynced: boolean;
}> {
  const val = enabled ? 'true' : 'false';
  await SettingService.set(
    'DEMO_MODE',
    val,
    'Mengaktifkan (true) atau menonaktifkan (false) Mode Demo Sandbox eksklusif (is_demo = 1)'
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

/**
 * Predikat SQL partisi eksklusif:
 * - demoEnabled = true  -> COALESCE(col, 0) = 1 (hanya data demo)
 * - demoEnabled = false -> COALESCE(col, 0) = 0 (hanya data asli)
 */
export function demoModeSqlPredicate(alias?: string, demoEnabled = false): string {
  const col = alias ? `${alias}.is_demo` : 'is_demo';
  return demoEnabled ? ` AND COALESCE(${col}, 0) = 1` : ` AND COALESCE(${col}, 0) = 0`;
}
