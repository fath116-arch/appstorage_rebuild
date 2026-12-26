/**
 * Frontend Auth, Checklist & Trash API Service Layer
 * FieldOps IT — Single Unified Model
 */

import { clearLegacyAuthToken, requestJson, apiFetch } from './httpClient';

export interface UserProfile {
  id: string;
  username: string;
  name: string;
  email: string;
  role: 'developer' | 'admin' | 'technician' | 'warehouse_admin' | 'supervisor' | 'superadmin';
  department: string;
  phone?: string;
  status: string;
  created_at?: string;
  is_master_admin?: boolean;
  feature_permissions?: Record<string, boolean> | null;
}

export type UserActivityCategory = 'all' | 'auth' | 'session' | 'account';

export interface UserActivityLogEntry {
  id: string;
  id_aktivitas: string;
  aksi: string;
  category: 'auth' | 'session' | 'account';
  pelaku_id: string;
  nama_pelaku?: string | null;
  username_pelaku?: string | null;
  role_pelaku?: string | null;
  actor_id?: string | null;
  actor_nama?: string | null;
  catatan?: string | null;
  occurred_at?: string | null;
  recorded_at?: string | null;
  waktu: string;
}

export interface TrashEntry {
  id: string;
  jenis_objek: 'item' | 'produk' | 'jenis' | 'box' | 'akun' | 'stok_jumlah';
  objek_id: string;
  snapshot: string;
  dihapus_oleh: string;
  nama_penghapus?: string;
  dihapus_pada: string;
  aktivitas_id: string;
  purge_setelah: string;
  status: 'menunggu' | 'dipulihkan' | 'dibersihkan';
  sisa_hari?: number;
}

export interface BagToolEntry {
  produk_id: number;
  nama_produk: string;
  kategori_barang?: 'Alat' | 'Barang Habis Pakai';
  tipe_stok?: string;
  mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
  jumlah: number;
  kode_id?: string | null;
  catatan?: string | null;
  stok_tersedia?: number;
}

export interface ToolBagRecord {
  id: string;
  nama_tas: string;
  keterangan: string;
  dibuat_oleh_id: string;
  dibuat_oleh_nama: string;
  dibuat_pada: string;
  items: BagToolEntry[];
  total_unit: number;
}

export interface ActiveSessionItem {
  id: string;
  user_agent: string;
  ip: string;
  dibuat_pada: string;
  aktivitas_terakhir: string;
  kedaluwarsa_mutlak: string;
  is_current: boolean;
}

export interface SessionPolicyInfo {
  idleTimeoutMinutes: number;
  absoluteTimeoutHours: number;
  maxSessionsPerAccount: number;
}

interface AuthResponse {
  success: boolean;
  user?: UserProfile;
  expiresInSeconds?: number;
  absoluteExpiry?: string;
  message?: string;
}

interface BasicResponse {
  success: boolean;
  message: string;
  user?: UserProfile;
}

const LAST_LOGIN_KEY = 'fieldops_last_login_ts';

export function getLastLoginTime(): number {
  try {
    const raw = localStorage.getItem(LAST_LOGIN_KEY);
    return raw ? parseInt(raw, 10) || 0 : 0;
  } catch {
    return 0;
  }
}

export const api = {
  // Auth API
  async login(username: string, passwordAttempt: string): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
    const { data } = await requestJson<AuthResponse>('/api/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ username, password: passwordAttempt })
    });
    if (data.success) {
      clearLegacyAuthToken();
      try {
        localStorage.setItem(LAST_LOGIN_KEY, String(Date.now()));
      } catch {
        // Ignore storage error
      }
    }
    return data;
  },

  async getMe(): Promise<{ success: boolean; user?: UserProfile; reason?: string; code?: string }> {
    const { ok, data } = await requestJson<{ success: boolean; user?: UserProfile; reason?: string; code?: string }>('/api/auth/me');
    if (!ok) return { success: false };
    return data;
  },

  async logout(): Promise<void> {
    clearLegacyAuthToken();
    try {
      localStorage.removeItem(LAST_LOGIN_KEY);
    } catch {
      // Ignore storage error
    }
    await requestJson('/api/auth/logout', { method: 'POST', skipRefresh: true });
  },

  async getMySessions(): Promise<{ success: boolean; sessions: ActiveSessionItem[]; policy?: SessionPolicyInfo }> {
    const data = await apiFetch<{ success: boolean; sessions?: ActiveSessionItem[]; policy?: SessionPolicyInfo }>(
      '/api/auth/sessions',
      { method: 'GET' },
      'Daftar sesi aktif belum bisa dimuat.'
    );
    return {
      success: data.success,
      sessions: data.sessions || [],
      policy: data.policy
    };
  },

  async revokeMySession(sessionId: string): Promise<{ success: boolean; revokedCurrent?: boolean; message: string }> {
    return apiFetch<{ success: boolean; revokedCurrent?: boolean; message: string }>(
      `/api/auth/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
      'Sesi perangkat belum bisa dicabut.'
    );
  },

  async revokeMyAllSessions(keepCurrent = false): Promise<{ success: boolean; revokedCount?: number; signedOut?: boolean; message: string }> {
    return apiFetch<{ success: boolean; revokedCount?: number; signedOut?: boolean; message: string }>(
      '/api/auth/sessions/revoke-all',
      {
        method: 'POST',
        body: JSON.stringify({ keepCurrent })
      },
      'Sesi belum bisa ditutup.'
    );
  },

  async getUserSessions(userId: string): Promise<{ success: boolean; sessions: ActiveSessionItem[]; policy?: SessionPolicyInfo }> {
    const data = await apiFetch<{ success: boolean; sessions?: ActiveSessionItem[]; policy?: SessionPolicyInfo }>(
      `/api/auth/users/${encodeURIComponent(userId)}/sessions`,
      { method: 'GET' },
      'Daftar sesi pengguna belum bisa dimuat.'
    );
    return {
      success: data.success,
      sessions: data.sessions || [],
      policy: data.policy
    };
  },

  async revokeUserSession(userId: string, sessionId: string): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(
      `/api/auth/users/${encodeURIComponent(userId)}/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
      'Sesi perangkat pengguna belum bisa dicabut.'
    );
  },

  async revokeAllUserSessions(userId: string): Promise<{ success: boolean; revokedCount?: number; message: string }> {
    return apiFetch<{ success: boolean; revokedCount?: number; message: string }>(
      `/api/auth/users/${encodeURIComponent(userId)}/revoke-sessions`,
      { method: 'POST' },
      'Seluruh sesi pengguna belum bisa dicabut.'
    );
  },

  async requestConfirmationToken(payload: {
    actionType: string;
    targetId: string;
    targetName?: string;
    objectNameTyped?: string;
    reauthPassword?: string;
    lastLoginTime?: number;
  }): Promise<{
    success: boolean;
    tier: number;
    token?: string;
    expiresInSeconds?: number;
    message: string;
    requiresReauth?: boolean;
  }> {
    const { data } = await requestJson<{
      success: boolean;
      tier: number;
      token?: string;
      expiresInSeconds?: number;
      message: string;
      requiresReauth?: boolean;
    }>('/api/auth/confirm-token', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        lastLoginTime: payload.lastLoginTime ?? getLastLoginTime()
      })
    });
    return data;
  },

  async getUsers(): Promise<UserProfile[]> {
    const { data } = await requestJson<{ users?: UserProfile[] }>('/api/auth/users');
    return data.users || [];
  },

  async approveUser(userId: string): Promise<{ success: boolean; message: string }> {
    const { data } = await requestJson<BasicResponse>(`/api/auth/users/${userId}/approve`, { method: 'POST' });
    return data;
  },

  async rejectUser(userId: string): Promise<{ success: boolean; message: string }> {
    const { data } = await requestJson<BasicResponse>(`/api/auth/users/${userId}/reject`, { method: 'POST' });
    return data;
  },

  async updateUserStatus(userId: string, status: string): Promise<{ success: boolean; message: string }> {
    const { data } = await requestJson<BasicResponse>(`/api/auth/users/${userId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status })
    });
    return data;
  },

  async deleteUser(userId: string): Promise<{ success: boolean; message: string }> {
    const { data } = await requestJson<BasicResponse>(`/api/auth/users/${userId}`, { method: 'DELETE' });
    return data;
  },

  async createUser(userData: {
    username: string;
    name: string;
    email: string;
    role: string;
    department?: string;
    phone: string;
    password: string;
    status?: string;
  }): Promise<{ success: boolean; message: string; user?: UserProfile }> {
    const { data } = await requestJson<BasicResponse>('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
    return data;
  },

  async updateUserPhone(userId: string, phone: string): Promise<{ success: boolean; message: string; phone?: string }> {
    const { data } = await requestJson<BasicResponse & { phone?: string }>(
      `/api/auth/users/${encodeURIComponent(userId)}/phone`,
      {
        method: 'PATCH',
        body: JSON.stringify({ phone })
      }
    );
    return data;
  },

  async requestPasswordResetOtp(username: string): Promise<{ success: boolean; message: string; trackingId?: string }> {
    const { ok, data } = await requestJson<BasicResponse & { trackingId?: string }>('/api/auth/reset-password/request', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ username })
    });
    return {
      success: ok && data.success !== false,
      message:
        data.message ||
        (ok
          ? 'Permintaan diterima. Jika akun terdaftar dan memiliki nomor WhatsApp aktif, kode verifikasi 6 digit sedang diantrekan ke WhatsApp Anda.'
          : 'Layanan pengiriman WhatsApp sedang mengalami gangguan. Silakan coba lagi.'),
      trackingId: data.trackingId
    };
  },

  async getPasswordResetOtpStatus(trackingId: string): Promise<{
    state: 'queued' | 'sent' | 'failed' | 'neutral';
    message: string;
  }> {
    const { data } = await requestJson<{
      state?: 'queued' | 'sent' | 'failed' | 'neutral';
      message?: string;
    }>(`/api/auth/reset-password/status/${encodeURIComponent(trackingId)}`, {
      method: 'GET',
      skipAuth: true
    });
    return {
      state: data.state || 'neutral',
      message:
        data.message ||
        'Permintaan diterima. Jika akun terdaftar dan memiliki nomor WhatsApp aktif, kode verifikasi 6 digit sedang diantrekan ke WhatsApp Anda.'
    };
  },

  async resetPassword(data: {
    username: string;
    otpCode: string;
    newPassword: string;
  }): Promise<{ success: boolean; message: string }> {
    const { data: resData } = await requestJson<BasicResponse>('/api/auth/reset-password', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify(data)
    });
    return resData;
  },

  async adminResetPassword(userId: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    const { data } = await requestJson<BasicResponse>(`/api/auth/users/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword })
    });
    return data;
  },

  async updateUserFeatures(
    userId: string,
    featurePermissions: Record<string, boolean> | null
  ): Promise<{ success: boolean; message: string; user?: UserProfile }> {
    const { data } = await requestJson<BasicResponse>(`/api/auth/users/${userId}/features`, {
      method: 'PUT',
      body: JSON.stringify({ feature_permissions: featurePermissions })
    });
    return data;
  },

  async getUserActivityLogs(filters?: {
    category?: UserActivityCategory;
    actorId?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<UserActivityLogEntry[]> {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.actorId) params.append('actorId', filters.actorId);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.limit) params.append('limit', String(filters.limit));
    if (filters?.offset) params.append('offset', String(filters.offset));
    const qs = params.toString() ? `?${params.toString()}` : '';
    const data = await apiFetch<{ logs?: UserActivityLogEntry[] }>(
      `/api/auth/user-logs${qs}`,
      {},
      'Log aktivitas pengguna belum bisa dimuat. Coba lagi.'
    );
    return data.logs || [];
  },

  // Trash (14-Day Retention)
  async getTrash(): Promise<TrashEntry[]> {
    const { ok, data } = await requestJson<{ trash?: TrashEntry[] }>('/api/auth/trash');
    if (!ok) return [];
    return data.trash || [];
  },

  async purgeTrash(): Promise<{ success: boolean; purgedCount: number }> {
    return apiFetch<{ success: boolean; purgedCount: number }>(
      '/api/auth/trash/purge',
      { method: 'POST' },
      'Gagal membersihkan tempat sampah kedaluwarsa.'
    );
  },

  // Weekly Reports (canonical)
  async getWeeklyReport(week: 'current' | 'previous' | 'all' = 'current'): Promise<Record<string, unknown>> {
    const { data } = await requestJson<Record<string, unknown>>(`/api/reports/weekly?week=${encodeURIComponent(week)}`);
    return data;
  },

  // Checklists & Multi-Tas Lapangan
  async listBags(): Promise<ToolBagRecord[]> {
    const { ok, data } = await requestJson<{ bags?: ToolBagRecord[] }>('/api/checklists/bags');
    if (!ok) return [];
    return data.bags || [];
  },

  async createBag(payload: {
    nama_tas: string;
    keterangan?: string;
    items: Array<{ produk_id: number; jumlah: number; kode_id?: string | null; catatan?: string | null }>;
  }): Promise<{ success: boolean; bag: ToolBagRecord; message?: string }> {
    return apiFetch(
      '/api/checklists/bags',
      { method: 'POST', body: JSON.stringify(payload) },
      'Tas Lapangan baru belum bisa dibuat. Coba lagi.'
    );
  },

  async updateBag(
    id: string,
    payload: {
      nama_tas: string;
      keterangan?: string;
      items: Array<{ produk_id: number; jumlah: number; kode_id?: string | null; catatan?: string | null }>;
    }
  ): Promise<{ success: boolean; bag: ToolBagRecord; message?: string }> {
    return apiFetch(
      `/api/checklists/bags/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      'Tas Lapangan belum bisa diperbarui. Coba lagi.'
    );
  },

  async deleteBag(id: string): Promise<{ success: boolean; message: string }> {
    return apiFetch(
      `/api/checklists/bags/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Tas Lapangan belum bisa dihapus. Coba lagi.'
    );
  },

  async getChecklists(): Promise<Array<Record<string, unknown>>> {
    const { data } = await requestJson<{ checklists?: Array<Record<string, unknown>> }>('/api/checklists');
    return data.checklists || [];
  },

  async createChecklist(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return apiFetch(
      '/api/checklists',
      { method: 'POST', body: JSON.stringify(payload) },
      'Checklist belum bisa disimpan. Coba lagi.'
    );
  }
};

export const apiService = api;
