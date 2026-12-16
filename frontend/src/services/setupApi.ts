/**
 * System Setup & Diagnostics API Client
 * Connects to /api/setup/* endpoints (Developer & Admin only)
 */

import { apiFetch, requestJson } from './httpClient';

export interface MaskedSecretInfo {
  hasValue: boolean;
  masked: string;
  length: number;
}

export interface TunnelTokenInspection {
  configured: boolean;
  validFormat: boolean;
  tunnelId?: string;
  accountTagPreview?: string;
  reason: string;
}

export interface SystemMaskedSettings {
  envFileExists: boolean;
  backendFallbackEnvExists: boolean;
  envPathRelative: string;
  envSourceSummary: string;
  app: {
    port: string;
    nodeEnv: string;
    appTitle: string;
    secretKey: MaskedSecretInfo;
    secretKeyStrong: boolean;
    demoMode?: boolean;
  };
  database: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: MaskedSecretInfo;
    rootPassword: MaskedSecretInfo;
    runtimeActiveMariaDb: boolean;
  };
  tunnel: {
    token: MaskedSecretInfo;
    inspection: TunnelTokenInspection;
    publicUrl: string;
  };
  whatsapp: {
    apiUrl: string;
    token: MaskedSecretInfo;
    autoAlert: boolean;
    targetPhones: string;
  };
}

export type CheckStatusLevel = 'connected' | 'warning' | 'unconfigured';

export interface SystemDiagnosticItem {
  key: 'env' | 'database' | 'whatsapp' | 'tunnel' | 'admin';
  label: string;
  status: CheckStatusLevel;
  summary: string;
  details: string;
  hint?: string;
  cliCommand?: string;
  latencyMs?: number;
}

export interface CliScriptEntry {
  command: string;
  category: 'setup' | 'maintenance' | 'runtime';
  summary: string;
  flags?: string;
}

export interface DbConnectionTestResult {
  connected: boolean;
  latencyMs: number;
  host: string;
  port: number;
  database: string;
  user: string;
  serverVersion?: string;
  tableCount: number;
  missingCoreTables: string[];
  hasCoreTables: boolean;
  error?: string;
}

export interface PublicUrlProbe {
  url: string;
  reachable: boolean;
  statusCode?: number;
  latencyMs?: number;
  error?: string;
}

export interface SystemCheckReport {
  overallStatus: 'ready' | 'partial' | 'incomplete';
  checkedAt: string;
  checks: SystemDiagnosticItem[];
  databaseProbe: DbConnectionTestResult;
  tunnelInspection: TunnelTokenInspection;
  publicUrlProbe?: PublicUrlProbe;
}

export interface LoginDiagnosticStep {
  key: 'runtime_db' | 'user_lookup' | 'account_status' | 'password_verify' | 'session_tables' | 'activity_log';
  label: string;
  passed: boolean;
  detail: string;
}

export interface LoginDiagnosticResult {
  username: string;
  overallSuccess: boolean;
  runtimeMode: 'mariadb' | 'memory';
  userSummary?: {
    id: string;
    username: string;
    name: string;
    role: string;
    status: string;
    hasPasswordHash: boolean;
    hasSalt: boolean;
  };
  steps: LoginDiagnosticStep[];
  recommendation?: string;
  testedAt: string;
}

export interface SetupStatusResponse {
  success: boolean;
  settings: SystemMaskedSettings;
  report: SystemCheckReport;
  cliScripts: CliScriptEntry[];
}

export interface DemoEntityCounts {
  jenis: number;
  atribut: number;
  atribut_opsi: number;
  produk: number;
  box: number;
  item: number;
  stok_jumlah: number;
  transaksi: number;
  transaksi_detail: number;
  cable_usage_entries: number;
  checklists: number;
  sampah_hapus: number;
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

export interface DemoModeStatusResponse {
  success: boolean;
  enabled: boolean;
  envSynced?: boolean;
  autoSeeded?: boolean;
  counts: DemoDataCountSummary;
  productionAssessment: ProductionAssessment;
  message?: string;
}

export const setupApi = {
  getStatus: () =>
    apiFetch<SetupStatusResponse>('/api/setup/status', {}, 'Status konfigurasi sistem belum bisa dimuat. Coba lagi.'),

  runCheck: (publicUrl?: string) =>
    apiFetch<{ success: boolean; settings: SystemMaskedSettings; report: SystemCheckReport }>(
      '/api/setup/check',
      {
        method: 'POST',
        body: JSON.stringify({ publicUrl })
      },
      'Gagal menjalankan pemeriksaan koneksi sistem.'
    ),

  saveAndTestDatabase: (payload: {
    host: string;
    port: number | string;
    name: string;
    user: string;
    password?: string;
    rootPassword?: string;
    reloadPool?: boolean;
  }) =>
    requestJson<{
      success: boolean;
      message: string;
      result?: {
        saved: boolean;
        testResult: DbConnectionTestResult;
        runtimeActiveMariaDb: boolean;
      };
      settings?: SystemMaskedSettings;
    }>('/api/setup/database', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  saveAndTestTunnel: (payload: {
    token?: string;
    publicUrl?: string;
    clearToken?: boolean;
    testPublicUrl?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      message: string;
      result: {
        saved: boolean;
        inspection: TunnelTokenInspection;
        publicUrlProbe?: PublicUrlProbe;
        dockerHint: string;
      };
      settings: SystemMaskedSettings;
    }>(
      '/api/setup/tunnel',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      },
      'Konfigurasi Cloudflare Tunnel belum bisa diperbarui. Coba lagi.'
    ),

  saveAndTestWhatsapp: (payload: {
    apiUrl?: string;
    apiToken?: string;
    targetPhones?: string[] | string;
    isEnabled?: boolean;
    cooldownMinutes?: number;
    runTest?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      message: string;
      result: {
        saved: boolean;
        testResult?: { success: boolean; message: string };
      };
      settings: SystemMaskedSettings;
    }>(
      '/api/setup/whatsapp',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      },
      'Konfigurasi WhatsApp Gateway belum bisa diperbarui. Coba lagi.'
    ),

  testLogin: (payload: { username: string; password?: string }) =>
    apiFetch<{
      success: boolean;
      diagnostic: LoginDiagnosticResult;
    }>(
      '/api/setup/test-login',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      },
      'Gagal menjalankan diagnostik tes login akun.'
    ),

  getDemoMode: () =>
    apiFetch<DemoModeStatusResponse>('/api/setup/demo-mode', {}, 'Status Mode Data Demo belum bisa dimuat. Coba lagi.'),

  setDemoMode: (enabled: boolean) =>
    apiFetch<DemoModeStatusResponse>(
      '/api/setup/demo-mode',
      {
        method: 'POST',
        body: JSON.stringify({ enabled })
      },
      'Status Mode Data Demo belum bisa diubah. Coba lagi.'
    )
};
