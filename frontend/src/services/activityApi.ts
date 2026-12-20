/**
 * Canonical Activities, Reports, Clock Verification & Actors API Client
 * FieldOps IT — Single Unified Ledger
 */

import { apiFetch } from './httpClient';

export interface ActivityDetailView {
  id: number;
  aktivitas_id: string;
  produk_id?: number | null;
  item_id?: string | null;
  kode_id?: string | null;
  nama_snapshot: string;
  jumlah: number;
  status_sebelum?: string | null;
  status_sesudah?: string | null;
  kondisi_sebelum?: string | null;
  kondisi_sesudah?: string | null;
}

export interface CanonicalTransactionView {
  id: string;
  id_aktivitas: string;
  aksi: string;
  type: 'IN' | 'OUT' | 'TRANSFER' | 'SYSTEM';
  tipe_mutasi: 'MASUK' | 'KELUAR' | 'TRANSFER' | 'SYSTEM';
  item_id?: string | null;
  produk_id?: number | null;
  item_name: string;
  item_sku: string;
  item_unit: string;
  quantity: number;
  sub_info?: string | null;
  meter_total?: number | null;
  is_cable?: boolean;
  detail_unit?: string;
  reference_type?: string | null;
  reference_number?: string | null;
  recipient_destination?: string | null;
  performed_by: string;
  actor_id?: string | null;
  actor_nama: string;
  recorded_by_id?: string | null;
  recorded_by_nama: string;
  is_on_behalf: boolean;
  on_behalf_reason?: string | null;
  occurred_at: string;
  recorded_at: string;
  waktu: string;
  correction_of_id?: string | null;
  box_asal?: string | null;
  box_tujuan?: string | null;
  notes?: string | null;
  details: ActivityDetailView[];
}

export interface ActorOption {
  id: string;
  username: string;
  name: string;
  role: 'developer' | 'admin' | 'technician' | string;
  department: string;
  status: string;
}

export interface WeeklyReportResponse {
  success: boolean;
  reportPeriod: {
    mode: string;
    startDate: string;
    endDate: string;
    startDateWib: string;
    endDateWib: string;
    label: string;
    timezone: string;
    isCapped?: boolean;
  };
  summary: {
    totalInQty: number;
    totalOutQty: number;
    totalInMeters?: number;
    totalOutMeters?: number;
    totalInTxCount: number;
    totalOutTxCount: number;
    activeProductsCount: number;
    totalAvailableUnits: number;
    totalReservedUnits: number;
    totalDamagedUnits: number;
    heldByTechniciansCount: number;
    stockStatusBreakdown: {
      normal: number;
      lowStock: number;
      outOfStock: number;
    };
  };
  topMovingItems: Array<{
    itemId: string;
    name: string;
    sku: string;
    outQty: number;
    inQty: number;
  }>;
  dailyTrendWib: Array<{
    dateWib: string;
    inQty: number;
    outQty: number;
    inMeters?: number;
    outMeters?: number;
  }>;
  transactions: CanonicalTransactionView[];
}

export interface DebugClockResponse {
  success: boolean;
  timezone: string;
  processTzEnv: string;
  serverUtcIso: string;
  serverWibFormatted: string;
  serverWibDateKey: string;
  weekRangeWib: {
    startUtcIso: string;
    endUtcIso: string;
    startDateWib: string;
    endDateWib: string;
    label: string;
  };
}

export interface ReportSignerConfig {
  roleLabel: string;
  name: string;
  title: string;
  useCurrentUser: boolean;
}

export interface ReportApprovalConfig {
  companyName: string;
  divisionName: string;
  companyAddress: string;
  signers: [ReportSignerConfig, ReportSignerConfig, ReportSignerConfig];
}

export const DEFAULT_REPORT_APPROVAL_CONFIG: ReportApprovalConfig = {
  companyName: 'PT. SOLUSI INFORMATIKA LAPANGAN',
  divisionName: 'Divisi Operasional & Manajemen Infrastruktur IT Lapangan',
  companyAddress: 'Gedung Pusat Operasi IT · Jl. Sudirman Kav. 45, Jakarta Pusat · Telp: (021) 555-0199 · info@fieldops.id',
  signers: [
    {
      roleLabel: 'Dibuat Oleh (Admin Logistik)',
      name: 'Admin Logistik IT',
      title: 'Admin Inventori & Logistik IT',
      useCurrentUser: true
    },
    {
      roleLabel: 'Diverifikasi (Teknisi Lapangan)',
      name: 'Lead Field Technician',
      title: 'Lead Field Technician',
      useCurrentUser: false
    },
    {
      roleLabel: 'Disetujui Oleh (Supervisor IT)',
      name: 'Supervisor IT Infrastructure',
      title: 'Supervisor IT Infrastructure',
      useCurrentUser: false
    }
  ]
};

export const activityApi = {
  async getTransactions(filters?: {
    type?: 'IN' | 'OUT' | 'TRANSFER' | 'SYSTEM';
    actorId?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    limit?: number;
  }): Promise<CanonicalTransactionView[]> {
    const params = new URLSearchParams();
    if (filters?.type) params.append('type', filters.type);
    if (filters?.actorId) params.append('actorId', filters.actorId);
    if (filters?.dateFrom) params.append('dateFrom', filters.dateFrom);
    if (filters?.dateTo) params.append('dateTo', filters.dateTo);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.limit) params.append('limit', String(filters.limit));

    const qs = params.toString() ? `?${params.toString()}` : '';
    const data = await apiFetch<{ transactions?: CanonicalTransactionView[] }>(
      `/api/activities${qs}`,
      {},
      'Log aktivitas mutasi belum bisa dimuat. Coba lagi.'
    );
    return data.transactions || [];
  },

  async getDetails(aktivitasId: string): Promise<ActivityDetailView[]> {
    const data = await apiFetch<{ details?: ActivityDetailView[] }>(
      `/api/activities/${encodeURIComponent(aktivitasId)}/details`,
      {},
      'Rincian aktivitas belum bisa dimuat. Coba lagi.'
    );
    return data.details || [];
  },

  async correctTransaction(aktivitasId: string, payload: { alasan: string; occurred_at?: string }) {
    return apiFetch<{
      success: boolean;
      message: string;
      idAktivitas: string;
      transaksiId: string;
    }>(
      `/api/activities/${encodeURIComponent(aktivitasId)}/correct`,
      { method: 'POST', body: JSON.stringify(payload) },
      'Entri koreksi audit belum bisa dicatat. Coba lagi.'
    );
  },

  async getWeeklyReport(
    weekOrOptions:
      | 'current'
      | 'previous'
      | 'all'
      | {
          week?: 'current' | 'previous' | 'all';
          dateFrom?: string;
          dateTo?: string;
          label?: string;
        } = 'current'
  ): Promise<WeeklyReportResponse> {
    const params = new URLSearchParams();
    if (typeof weekOrOptions === 'string') {
      params.append('week', weekOrOptions);
    } else {
      if (weekOrOptions.week) params.append('week', weekOrOptions.week);
      if (weekOrOptions.dateFrom) params.append('dateFrom', weekOrOptions.dateFrom);
      if (weekOrOptions.dateTo) params.append('dateTo', weekOrOptions.dateTo);
      if (weekOrOptions.label) params.append('label', weekOrOptions.label);
    }
    return apiFetch<WeeklyReportResponse>(
      `/api/reports/weekly?${params.toString()}`,
      {},
      'Laporan stok belum bisa dimuat. Coba lagi.'
    );
  },

  async getDebugClock(): Promise<DebugClockResponse> {
    return apiFetch<DebugClockResponse>(
      '/api/reports/debug-clock',
      {},
      'Informasi jam server belum bisa dimuat. Coba lagi.'
    );
  },

  async getReportApprovalConfig(): Promise<ReportApprovalConfig> {
    const data = await apiFetch<{ config?: ReportApprovalConfig }>(
      '/api/reports/approval-config',
      {},
      'Konfigurasi lembar pengesahan laporan belum bisa dimuat. Coba lagi.'
    );
    return data.config || DEFAULT_REPORT_APPROVAL_CONFIG;
  },

  async updateReportApprovalConfig(payload: ReportApprovalConfig): Promise<{
    success: boolean;
    message: string;
    config: ReportApprovalConfig;
  }> {
    return apiFetch<{ success: boolean; message: string; config: ReportApprovalConfig }>(
      '/api/reports/approval-config',
      { method: 'PUT', body: JSON.stringify(payload) },
      'Konfigurasi lembar pengesahan laporan belum bisa disimpan. Coba lagi.'
    );
  },

  async getActors(): Promise<ActorOption[]> {
    const data = await apiFetch<{ actors?: ActorOption[] }>(
      '/api/auth/actors',
      {},
      'Daftar pengguna belum bisa dimuat. Coba lagi.'
    );
    return data.actors || [];
  }
};
