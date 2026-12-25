/**
 * Catalog API Service (FieldOps Inventory v1.4.0 — Produk-Only Model)
 * Client-side communication for Jenis, Atribut, and Produk
 */

import { apiFetch, requestJson } from './httpClient';

export interface AtributOpsi {
  id: number;
  atribut_id: number;
  nilai: string;
  urutan: number;
}

export interface Atribut {
  id: number;
  jenis_id: number;
  kode: string;
  nama: string;
  tipe_isian: 'angka' | 'pilihan' | 'teks';
  satuan?: string | null;
  wajib: boolean | number;
  urutan: number;
  masuk_nama: boolean | number;
  opsi?: AtributOpsi[];
}

export interface Jenis {
  id: number;
  nama: string;
  sumber_id_bawaan: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
  prefix_id_bawaan?: string | null;
  aktif: boolean | number;
  dibuat_pada: string;
  atributs?: Atribut[];
  total_produk?: number;
}

export interface ProductThresholdInfo {
  lowStockThreshold?: number;
  earlyWarningThreshold?: number;
  lowStockSource?: 'dari produk' | 'dari global' | string;
  earlyWarningSource?: 'dari produk' | 'dari global' | string;
  isWatchlist?: boolean;
}

export interface CableOpenRollItem {
  id: string;
  kode_id: string;
  box_kode?: string;
  length_initial: number;
  length_remaining: number;
  opened_at?: string | null;
}

export interface CableRollSummary {
  produk_id: number;
  roll_length_default: number | null;
  roll_utuh: number;
  roll_terbuka: number;
  roll_habis: number;
  total_meter: number;
  open_rolls: CableOpenRollItem[];
}

export interface ProductStockBreakdown {
  baru: number;
  baik: number;
  terpakai?: number;
  perlu_perbaikan: number;
  rusak: number;
}

export interface Produk {
  id: number;
  jenis_id: number;
  jenis_nama?: string;
  kategori_id?: number;
  kategori_nama?: string;
  nama: string;
  kategori: 'fast_moving' | 'recycle';
  kategori_barang?: 'Alat' | 'Barang Habis Pakai';
  tipe_stok?: string;
  catatan?: string | null;
  sumber_id: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
  mode_stok: 'per_id' | 'jumlah' | 'roll_meter';
  prefix_id?: string | null;
  pola_id?: string | null;
  roll_length_default?: number | null;
  id_dikunci: boolean | number;
  aktif: boolean | number;
  is_demo?: boolean | number;
  dibuat_oleh?: string | null;
  dibuat_pada: string;
  total_stok?: number;
  stok_total?: number;
  stok_tersedia?: number;
  stok_dipesan?: number;
  stok_baru_normal?: number;
  stok_terpakai?: number;
  stok_rusak?: number;
  stok_per_kondisi?: ProductStockBreakdown;
  cable_summary?: CableRollSummary | null;
  sebaran_box?: Array<{ box_id: string; box_kode: string; box_keterangan?: string; jumlah: number; total_meter?: number }>;
  riwayat_terakhir?: Array<{
    id_aktivitas: string;
    aksi: string;
    waktu: string;
    catatan?: string;
    nama_pelaku?: string;
    jumlah?: number;
    kode_id?: string;
    status_sebelum?: string;
    status_sesudah?: string;
  }>;
  status_stok?: 'aman' | 'menipis' | 'habis';
  threshold?: ProductThresholdInfo;
  regeneratedCount?: number;
}

export const catalogApi = {
  // JENIS
  async listJenis(): Promise<Jenis[]> {
    const data = await apiFetch<{ jenis?: Jenis[] }>('/api/catalog/jenis', {}, 'Jenis katalog belum bisa dimuat. Coba lagi.');
    return data.jenis || [];
  },

  async getJenis(id: number): Promise<Jenis> {
    const data = await apiFetch<{ jenis: Jenis }>(`/api/catalog/jenis/${id}`, {}, 'Detail jenis belum bisa diambil. Coba lagi.');
    return data.jenis;
  },

  async createJenis(payload: {
    nama: string;
    sumber_id_bawaan?: string;
    prefix_id_bawaan?: string;
    atributs?: Array<{
      kode: string;
      nama: string;
      tipe_isian: 'angka' | 'pilihan' | 'teks';
      satuan?: string;
      wajib?: boolean;
      urutan?: number;
      masuk_nama?: boolean;
      opsi?: string[];
    }>;
  }): Promise<Jenis> {
    const data = await apiFetch<{ jenis: Jenis }>(
      '/api/catalog/jenis',
      { method: 'POST', body: JSON.stringify(payload) },
      'Jenis baru belum bisa dibuat. Coba lagi.'
    );
    return data.jenis;
  },

  async updateJenis(
    id: number,
    payload: {
      nama: string;
      sumber_id_bawaan?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
      prefix_id_bawaan?: string;
    }
  ): Promise<Jenis> {
    const data = await apiFetch<{ jenis: Jenis }>(
      `/api/catalog/jenis/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      'Kategori belum bisa diperbarui. Coba lagi.'
    );
    return data.jenis;
  },

  async deleteJenis(id: number, confirmationToken?: string): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(
      `/api/catalog/jenis/${id}`,
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {}
      },
      'Kategori belum bisa dihapus. Coba lagi.'
    );
  },

  async deleteJenisWithOptions(
    id: number,
    confirmationToken?: string,
    options?: { mode?: 'block' | 'move_products' | 'cascade'; target_jenis_id?: number }
  ): Promise<{ success: boolean; message: string; deletedProducts?: number; movedProducts?: number }> {
    return apiFetch<{ success: boolean; message: string; deletedProducts?: number; movedProducts?: number }>(
      `/api/catalog/jenis/${id}`,
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {},
        body: JSON.stringify({
          mode: options?.mode || 'block',
          target_jenis_id: options?.target_jenis_id,
          confirmation_token: confirmationToken
        })
      },
      'Kategori belum bisa dihapus. Coba lagi.'
    );
  },

  async deleteJenisBulk(ids: number[], confirmationToken?: string): Promise<{ success: boolean; deletedCount?: number; message: string }> {
    return apiFetch<{ success: boolean; deletedCount?: number; message: string }>(
      '/api/catalog/jenis/bulk',
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {},
        body: JSON.stringify({ ids, confirmation_token: confirmationToken })
      },
      'Kategori terpilih belum bisa dihapus. Coba lagi.'
    );
  },

  // ATRIBUT
  async listAtributByJenis(jenisId: number): Promise<Atribut[]> {
    const data = await apiFetch<{ atributs?: Atribut[] }>(
      `/api/catalog/jenis/${jenisId}/attributes`,
      {},
      'Atribut belum bisa dimuat. Coba lagi.'
    );
    return data.atributs || [];
  },

  async createAtribut(payload: {
    jenis_id: number;
    kode: string;
    nama: string;
    tipe_isian: 'angka' | 'pilihan' | 'teks';
    satuan?: string;
    wajib?: boolean;
    urutan?: number;
    masuk_nama?: boolean;
    opsi?: string[];
  }): Promise<Atribut> {
    const data = await apiFetch<{ atribut: Atribut }>(
      '/api/catalog/attributes',
      { method: 'POST', body: JSON.stringify(payload) },
      'Atribut belum bisa ditambahkan. Coba lagi.'
    );
    return data.atribut;
  },

  async updateAtribut(
    id: number,
    payload: {
      kode: string;
      nama: string;
      tipe_isian?: 'angka' | 'pilihan' | 'teks';
      satuan?: string;
      wajib?: boolean;
      urutan?: number;
      masuk_nama?: boolean;
      opsi?: Array<{ id?: number; nilai: string }> | string[];
    }
  ): Promise<Atribut> {
    const data = await apiFetch<{ atribut: Atribut }>(
      `/api/catalog/attributes/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      'Atribut belum bisa diperbarui. Coba lagi.'
    );
    return data.atribut;
  },

  async deleteAtribut(id: number, confirmationToken?: string): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(
      `/api/catalog/attributes/${id}`,
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {}
      },
      'Atribut belum bisa dihapus. Coba lagi.'
    );
  },

  async deleteAtributBulk(ids: number[], confirmationToken?: string): Promise<{ success: boolean; deletedCount?: number; message: string }> {
    return apiFetch<{ success: boolean; deletedCount?: number; message: string }>(
      '/api/catalog/attributes/bulk',
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {},
        body: JSON.stringify({ ids, confirmation_token: confirmationToken })
      },
      'Atribut terpilih belum bisa dihapus. Coba lagi.'
    );
  },

  async addAtributOpsi(atributId: number, nilai: string): Promise<AtributOpsi> {
    const data = await apiFetch<{ option: AtributOpsi }>(
      `/api/catalog/attributes/${atributId}/options`,
      { method: 'POST', body: JSON.stringify({ nilai }) },
      'Opsi atribut belum bisa ditambahkan. Coba lagi.'
    );
    return data.option;
  },

  // PRODUK (Single-Level SKU & Aturan ID)
  async listProduk(filters?: { jenis_id?: number; kategori_id?: number; kategori?: string; kategori_barang?: string; search?: string; status?: string }): Promise<Produk[]> {
    const params = new URLSearchParams();
    const jId = filters?.jenis_id || filters?.kategori_id;
    if (jId) params.append('jenis_id', String(jId));
    if (filters?.kategori && filters.kategori !== 'ALL') params.append('kategori', filters.kategori);
    if (filters?.kategori_barang && filters.kategori_barang !== 'ALL') params.append('kategori_barang', filters.kategori_barang);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.status && filters.status !== 'ALL') params.append('status', filters.status);

    const data = await apiFetch<{ products?: Produk[] }>(
      `/api/catalog/products?${params.toString()}`,
      {},
      'Daftar produk belum bisa dimuat. Coba lagi.'
    );
    return data.products || [];
  },

  async getProduk(id: number): Promise<Produk> {
    const data = await apiFetch<{ product: Produk }>(`/api/catalog/products/${id}`, {}, 'Detail produk belum bisa diambil. Coba lagi.');
    return data.product;
  },

  async createProduk(payload: {
    jenis_id: number;
    nama: string;
    kategori: 'fast_moving' | 'recycle';
    kategori_barang?: 'Alat' | 'Barang Habis Pakai';
    tipe_stok?: string;
    catatan?: string;
    sumber_id?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
    mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
    prefix_id?: string;
    pola_id?: string;
    roll_length_default?: number | null;
    stok_awal?: number;
    box_id?: string;
  }): Promise<Produk> {
    const data = await apiFetch<{ product: Produk }>(
      '/api/catalog/products',
      { method: 'POST', body: JSON.stringify(payload) },
      'Produk baru belum bisa dibuat. Coba lagi.'
    );
    return data.product;
  },

  async updateProduk(
    id: number,
    payload: {
      nama?: string;
      kategori?: 'fast_moving' | 'recycle';
      kategori_barang?: 'Alat' | 'Barang Habis Pakai';
      tipe_stok?: string;
      catatan?: string;
      sumber_id?: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
      mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
      prefix_id?: string;
      pola_id?: string;
      roll_length_default?: number | null;
    }
  ): Promise<Produk> {
    const data = await apiFetch<{ product: Produk; regeneratedCount?: number }>(
      `/api/catalog/products/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      'Produk belum bisa diperbarui. Coba lagi.'
    );
    return {
      ...data.product,
      regeneratedCount: data.regeneratedCount ?? data.product?.regeneratedCount ?? 0
    };
  },

  async updateProdukIdRule(
    produkId: number,
    payload: {
      nama?: string;
      sumber_id: 'scan_sn' | 'otomatis' | 'manual' | 'tanpa_id';
      mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
      roll_length_default?: number | null;
      prefix_id?: string;
      pola_id?: string;
      alasan: string;
      confirmation_token?: string;
    }
  ): Promise<Produk> {
    const data = await apiFetch<{ product: Produk; regeneratedCount?: number }>(
      `/api/catalog/products/${produkId}/id-rule`,
      { method: 'PUT', body: JSON.stringify(payload) },
      'Gagal memperbarui produk dan aturan ID.'
    );
    return {
      ...data.product,
      regeneratedCount: data.regeneratedCount ?? data.product?.regeneratedCount ?? 0
    };
  },

  async getTipeStokSuggestions(): Promise<string[]> {
    const { ok, data } = await requestJson<{ suggestions?: string[] }>('/api/catalog/tipe-stok-suggestions');
    if (!ok) return ['unit', 'roll', 'meter', 'pcs', 'box', 'set'];
    return data.suggestions || ['unit', 'roll', 'meter', 'pcs', 'box', 'set'];
  },

  async updateItemCondition(
    itemId: string,
    kondisi: 'Baru' | 'Baik' | 'Terpakai' | 'Perlu Perbaikan' | 'Rusak',
    catatan_kondisi?: string
  ): Promise<Record<string, unknown>> {
    return apiFetch(
      `/api/stock/items/${encodeURIComponent(itemId)}/condition`,
      { method: 'PUT', body: JSON.stringify({ kondisi, catatan_kondisi }) },
      'Kondisi item belum bisa diperbarui. Coba lagi.'
    );
  },

  async deleteProduk(id: number, confirmationToken?: string): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(
      `/api/catalog/products/${id}`,
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {}
      },
      'Produk belum bisa dihapus. Coba lagi.'
    );
  },

  async deleteProdukBulk(ids: number[], confirmationToken?: string): Promise<{ success: boolean; deletedCount?: number; message: string }> {
    return apiFetch<{ success: boolean; deletedCount?: number; message: string }>(
      '/api/catalog/products/bulk',
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {},
        body: JSON.stringify({ ids, confirmation_token: confirmationToken })
      },
      'Produk terpilih belum bisa dihapus. Coba lagi.'
    );
  },

  async moveProduk(
    produkIds: number[],
    targetJenisId: number
  ): Promise<{ success: boolean; movedCount?: number; message: string }> {
    return apiFetch<{ success: boolean; movedCount?: number; message: string }>(
      '/api/catalog/products/move',
      {
        method: 'POST',
        body: JSON.stringify({ produk_ids: produkIds, target_jenis_id: targetJenisId })
      },
      'Produk belum bisa dipindahkan ke kategori tujuan. Coba lagi.'
    );
  },

  // IMPOR EXCEL / GOOGLE SPREADSHEET
  async downloadImportTemplate(): Promise<void> {
    const res = await fetch('/api/import/template', {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'FieldOps' }
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.message || 'Template impor belum bisa diunduh. Coba lagi.');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Template_Impor_Katalog_FieldOps.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async downloadCsvImportTemplate(): Promise<void> {
    const res = await fetch('/api/import/template/csv', {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'FieldOps' }
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.message || 'Template CSV belum bisa diunduh. Coba lagi.');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Template_Impor_Katalog_FieldOps.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async previewImport(payload: {
    sourceType: 'file' | 'google_sheet';
    fileBase64?: string;
    fileName?: string;
    googleSheetUrl?: string;
    conflictMode?: 'add_stock_only' | 'skip_existing';
  }): Promise<{
    sourceLabel: string;
    totalRows: number;
    validRows: number;
    errorRows: number;
    newCatalogItems: number;
    existingCatalogItems: number;
    totalStockToAdd: number;
    rows: Array<{
      rowNumber: number;
      kategori: string;
      produk: string;
      kategoriBarang: 'Alat' | 'Barang Habis Pakai';
      perputaran: 'fast_moving' | 'recycle';
      satuan: string;
      modeStok: 'per_id' | 'jumlah' | 'roll_meter';
      sumberId: 'tanpa_id' | 'manual' | 'otomatis' | 'scan_sn';
      prefixId: string | null;
      polaId: string | null;
      rollLengthDefault?: number | null;
      kodeBox: string | null;
      stokAwal: number;
      kondisi?: 'Baru' | 'Baik' | 'Terpakai' | 'Perlu Perbaikan' | 'Rusak';
      catatanKondisi?: string | null;
      serialNumbers: string[];
      rowState: 'new' | 'existing_add_stock' | 'skip' | 'error';
      messages: string[];
    }>;
  }> {
    const data = await apiFetch<{ preview: any }>(
      '/api/import/preview',
      { method: 'POST', body: JSON.stringify(payload) },
      'Gagal memvalidasi berkas impor.'
    );
    return data.preview;
  },

  async commitImport(payload: {
    rows: Array<Record<string, unknown>>;
    conflictMode?: 'add_stock_only' | 'skip_existing';
    sourceLabel?: string;
  }): Promise<{
    success: boolean;
    message: string;
    createdJenis: number;
    createdProduk: number;
    createdBoxes: number;
    addedStockUnits: number;
    skippedRows: number;
  }> {
    return apiFetch(
      '/api/import/commit',
      { method: 'POST', body: JSON.stringify(payload) },
      'Gagal mengeksekusi impor data.'
    );
  }
};
