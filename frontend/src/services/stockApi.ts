/**
 * Stock & Box API Client (FieldOps IT v1.4.0 — Produk-Only Model)
 */

import { apiFetch } from './httpClient';
import { CableRollSummary, Produk } from './catalogApi';

export type CableRollStatus = 'UTUH' | 'TERBUKA' | 'HABIS';
export type ItemCondition = 'Baru' | 'Baik' | 'Terpakai' | 'Perlu Perbaikan' | 'Rusak';
export type ConditionGroupTab = 'all' | 'normal' | 'terpakai' | 'rusak';

export interface Box {
  id: string;
  kode: string;
  keterangan?: string | null;
  aktif: boolean | number;
  dibuat_pada: string;
  total_item?: number;
}

export interface BoxContentItem {
  id: string;
  kode_id: string;
  produk_id: number;
  box_id: string;
  kode_box?: string;
  status: string;
  dibuat_pada: string;
  nama_produk: string;
  jenis_nama?: string;
  kondisi?: ItemCondition;
  catatan_kondisi?: string | null;
  mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
  roll_length_default?: number | null;
  tipe_stok?: string;
  length_initial?: number | null;
  length_remaining?: number | null;
  roll_status?: CableRollStatus | null;
  opened_at?: string | null;
}

export interface BoxContentsResponse {
  success: boolean;
  box: Box;
  total_items: number;
  total_stok_jumlah: number;
  contents: {
    [produkNama: string]: {
      items: BoxContentItem[];
      stokJumlah: number;
    };
  };
  raw_items: BoxContentItem[];
  raw_stok_jumlah: Array<{
    produk_id: number;
    box_id: string;
    jumlah: number;
    reserved_qty?: number;
    nama_produk?: string;
    jenis_nama?: string;
    tipe_stok?: string;
  }>;
}

export interface SearchStockItemResult {
  id: string;
  kode_id: string;
  produk_id: number;
  nama_produk: string;
  jenis_nama?: string;
  box_id: string;
  box_kode: string;
  kode_box?: string;
  status: 'aktif' | 'dipesan' | 'keluar' | 'dihapus' | string;
  kondisi: 'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak' | string;
  tipe_stok: string;
  mode_stok?: 'per_id' | 'jumlah' | 'roll_meter';
  roll_status?: CableRollStatus | null;
  length_initial?: number | null;
  length_remaining?: number | null;
  kategori_barang: 'Alat' | 'Barang Habis Pakai';
  selectable: boolean;
  unselectableReason?: string | null;
}

export interface StockAttributionPayload {
  actor_id?: string;
  on_behalf_reason?: string;
  occurred_at?: string;
  reference_number?: string;
  recipient_destination?: string;
}

export interface ArchivedItemRecord {
  id: string;
  kode_id: string;
  produk_id: number;
  box_id: string;
  status: string;
  kondisi?: string;
  nama_produk?: string;
  kode_box?: string;
  dibuat_pada?: string;
}

export interface ProdukStockItemRecord {
  id: string;
  kode_id: string;
  produk_id: number;
  box_id: string;
  box_kode?: string;
  box_keterangan?: string | null;
  status: 'aktif' | 'dipesan' | 'keluar' | string;
  kondisi?: ItemCondition;
  catatan_kondisi?: string | null;
  dibuat_pada: string;
  length_initial?: number | null;
  length_remaining?: number | null;
  roll_status?: CableRollStatus | null;
  opened_at?: string | null;
}

export interface ProdukStokJumlahRecord {
  produk_id: number;
  box_id: string;
  box_kode?: string;
  box_keterangan?: string | null;
  jumlah: number;
  reserved_qty?: number;
}

export interface ProdukItemsResponse {
  success: boolean;
  produk: Produk;
  counts: {
    total: number;
    baru_normal: number;
    terpakai: number;
    perlu_perbaikan: number;
    rusak: number;
    baru: number;
    baik: number;
  };
  items: ProdukStockItemRecord[];
  stokJumlah: ProdukStokJumlahRecord[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface CableRollRecord {
  id: string;
  kode_id: string;
  produk_id: number;
  box_id: string;
  box_kode?: string;
  box_keterangan?: string | null;
  status: string;
  kondisi?: string;
  length_initial: number;
  length_remaining: number;
  roll_status: CableRollStatus;
  opened_at?: string | null;
  dibuat_pada: string;
}

export interface CableRollHistoryEntry {
  id: string;
  transaction_id: string;
  item_id: string;
  meters: number;
  created_at: string;
  id_aktivitas: string;
  aksi: string;
  source?: string | null;
  external_ref?: string | null;
  tx_status: string;
  catatan?: string | null;
  occurred_at: string;
  actor_nama?: string | null;
  on_behalf_nama?: string | null;
}

export interface CableDeficitAlert {
  id: string;
  id_aktivitas: string;
  cable_produk_id: number | null;
  cable_produk_nama: string | null;
  requested_meters: number;
  deficit_meters: number;
  external_ref: string | null;
  source: string | null;
  actor_nama: string | null;
  occurred_at: string;
  catatan: string | null;
}

export const stockApi = {
  async listBoxes(): Promise<Box[]> {
    const data = await apiFetch<{ boxes?: Box[] }>('/api/boxes', {}, 'Daftar box belum bisa dimuat. Coba lagi.');
    return data.boxes || [];
  },

  async getBoxContents(boxIdOrKode: string): Promise<BoxContentsResponse> {
    return apiFetch<BoxContentsResponse>(
      `/api/boxes/${encodeURIComponent(boxIdOrKode)}`,
      {},
      'Isi box belum bisa dimuat. Coba lagi.'
    );
  },

  async createBox(kode: string, keterangan?: string): Promise<Box> {
    const data = await apiFetch<{ box: Box }>(
      '/api/boxes',
      { method: 'POST', body: JSON.stringify({ kode, keterangan }) },
      'Box baru belum bisa dibuat. Coba lagi.'
    );
    return data.box;
  },

  async deleteBox(id: string, confirmationToken?: string): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(
      `/api/boxes/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {}
      },
      'Storage Box belum bisa dihapus. Coba lagi.'
    );
  },

  async deleteBoxBulk(ids: string[], confirmationToken?: string): Promise<{ success: boolean; deletedCount?: number; message: string }> {
    return apiFetch<{ success: boolean; deletedCount?: number; message: string }>(
      '/api/boxes/bulk',
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {},
        body: JSON.stringify({ ids, confirmation_token: confirmationToken })
      },
      'Storage Box terpilih belum bisa dihapus. Coba lagi.'
    );
  },

  async deleteItem(itemId: string, confirmationToken?: string): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(
      `/api/stock/items/${encodeURIComponent(itemId)}`,
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {}
      },
      'Item fisik belum bisa dihapus. Coba lagi.'
    );
  },

  async deleteItemsBulk(ids: string[], confirmationToken?: string): Promise<{ success: boolean; deletedCount?: number; message: string }> {
    return apiFetch<{ success: boolean; deletedCount?: number; message: string }>(
      '/api/stock/items/bulk',
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {},
        body: JSON.stringify({ ids, confirmation_token: confirmationToken })
      },
      'Item fisik terpilih belum bisa dihapus. Coba lagi.'
    );
  },

  async pindahBox(payload: {
    item_id?: string;
    produk_id?: number;
    box_asal_id: string;
    box_tujuan_id: string;
    jumlah?: number;
    catatan?: string;
  }): Promise<{ success: boolean; message: string; activityId: string }> {
    return apiFetch<{ success: boolean; message: string; activityId: string }>(
      '/api/boxes/move',
      { method: 'POST', body: JSON.stringify(payload) },
      'Barang antar box belum bisa dipindahkan. Coba lagi.'
    );
  },

  async deleteStokJumlah(
    produkId: number,
    boxId: string,
    jumlah?: number,
    confirmationToken?: string
  ): Promise<{ success: boolean; message: string; deletedQty?: number }> {
    return apiFetch<{ success: boolean; message: string; deletedQty?: number }>(
      '/api/stock/quantity',
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {},
        body: JSON.stringify({
          produk_id: produkId,
          box_id: boxId,
          jumlah,
          confirmation_token: confirmationToken
        })
      },
      'Stok jumlah belum bisa dihapus. Coba lagi.'
    );
  },

  async deleteStokJumlahBulk(
    entries: Array<{ produk_id: number; box_id: string; jumlah?: number }>,
    confirmationToken?: string
  ): Promise<{ success: boolean; deletedCount?: number; message: string }> {
    return apiFetch<{ success: boolean; deletedCount?: number; message: string }>(
      '/api/stock/quantity/bulk',
      {
        method: 'DELETE',
        headers: confirmationToken ? { 'X-Confirmation-Token': confirmationToken } : {},
        body: JSON.stringify({ entries, confirmation_token: confirmationToken })
      },
      'Stok jumlah terpilih belum bisa dihapus. Coba lagi.'
    );
  },

  async moveUnit(payload: {
    item_ids?: string[];
    produk_asal_id?: number;
    box_asal_id?: string;
    jumlah?: number;
    box_tujuan_id?: string;
    produk_tujuan_id?: number;
    catatan?: string;
  }): Promise<{ success: boolean; message: string; activityId: string }> {
    return apiFetch<{ success: boolean; message: string; activityId: string }>(
      '/api/stock/move',
      { method: 'POST', body: JSON.stringify(payload) },
      'Gagal memindahkan barang/unit ke box atau produk tujuan.'
    );
  },

  async searchItems(q: string): Promise<SearchStockItemResult[]> {
    const data = await apiFetch<{ items?: SearchStockItemResult[] }>(
      `/api/stock/search?q=${encodeURIComponent(q)}`,
      {},
      'Gagal mencari item stok.'
    );
    return data.items || [];
  },

  async checkDuplicateId(kodeId: string): Promise<{ exists: boolean; item?: BoxContentItem }> {
    return apiFetch<{ exists: boolean; item?: BoxContentItem }>(
      `/api/stock/check-id/${encodeURIComponent(kodeId)}`,
      {},
      'Gagal memeriksa ID.'
    );
  },

  async inputSingleStock(payload: StockAttributionPayload & {
    produk_id: number;
    box_id: string;
    kode_id: string;
    kondisi?: string;
    catatan_kondisi?: string;
    catatan?: string;
  }) {
    return apiFetch<{ success: boolean; message: string; itemId?: string; kodeId?: string; activityId?: string }>(
      '/api/stock/single',
      { method: 'POST', body: JSON.stringify(payload) },
      'Gagal input stok tunggal.'
    );
  },

  async inputBulkStock(payload: StockAttributionPayload & {
    produk_id: number;
    box_id: string;
    kode_ids?: string[];
    auto_count?: number;
    kondisi?: ItemCondition;
    catatan_kondisi?: string;
    catatan?: string;
    confirmation_token?: string;
  }) {
    return apiFetch<{ success: boolean; message: string; totalCount?: number; activityId?: string; generatedIds?: string[] }>(
      '/api/stock/bulk',
      { method: 'POST', body: JSON.stringify(payload) },
      'Gagal input stok massal.'
    );
  },

  async inputQuantityStock(payload: StockAttributionPayload & {
    produk_id: number;
    box_id: string;
    jumlah: number;
    kondisi?: ItemCondition;
    catatan_kondisi?: string;
    catatan?: string;
  }) {
    return apiFetch<{ success: boolean; message: string; activityId?: string }>(
      '/api/stock/quantity',
      { method: 'POST', body: JSON.stringify(payload) },
      'Gagal input stok jumlah.'
    );
  },

  async outSingle(payload: StockAttributionPayload & {
    kode_id?: string;
    item_id?: string;
    produk_id?: number;
    box_id?: string;
    jumlah?: number;
    kondisi?: ItemCondition;
    catatan_kondisi?: string;
    catatan?: string;
    confirmation_token?: string;
  }) {
    return apiFetch<{
      success: boolean;
      message: string;
      activityId?: string;
      transaksiId?: string;
      lowStockAlert?: boolean;
    }>(
      '/api/stock/out',
      { method: 'POST', body: JSON.stringify(payload) },
      'Barang keluar belum bisa dicatat. Coba lagi.'
    );
  },

  async outBulk(payload: StockAttributionPayload & {
    items: Array<{
      kodeId?: string;
      itemId?: string;
      produkId?: number;
      boxId?: string;
      jumlah?: number;
    }>;
    kondisi?: ItemCondition;
    catatan_kondisi?: string;
    catatan?: string;
    confirmation_token?: string;
  }) {
    return apiFetch<{
      success: boolean;
      message: string;
      activityId?: string;
      transaksiId?: string;
      totalQty?: number;
      lowStockAlert?: boolean;
    }>(
      '/api/stock/out/bulk',
      { method: 'POST', body: JSON.stringify(payload) },
      'Keranjang barang keluar belum bisa dicatat. Coba lagi.'
    );
  },

  async listArchive(search?: string): Promise<ArchivedItemRecord[]> {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    const data = await apiFetch<{ items?: ArchivedItemRecord[] }>(
      `/api/stock/archive${query}`,
      {},
      'Daftar arsip barang keluar belum bisa dimuat. Coba lagi.'
    );
    return data.items || [];
  },

  async restoreItem(payload: StockAttributionPayload & {
    kode_id: string;
    target_box_id: string;
    confirm_product_matched: boolean;
    kondisi?: ItemCondition;
    catatan_kondisi?: string;
    catatan?: string;
  }) {
    return apiFetch<{ success: boolean; message: string; activityId?: string }>(
      '/api/stock/restore',
      { method: 'POST', body: JSON.stringify(payload) },
      'Gagal memulihkan barang ke gudang.'
    );
  },

  async getItemsByProduk(
    produkId: number,
    options?: {
      excludeRusak?: boolean;
      conditionGroup?: ConditionGroupTab;
      status?: string;
      search?: string;
      includeExhausted?: boolean;
      page?: number;
      limit?: number;
    }
  ): Promise<ProdukItemsResponse> {
    const params = new URLSearchParams();
    if (options?.excludeRusak) params.append('exclude_rusak', 'true');
    if (options?.conditionGroup) params.append('condition_group', options.conditionGroup);
    if (options?.status && options.status !== 'ALL') params.append('status', options.status);
    if (options?.search && options.search.trim()) params.append('search', options.search.trim());
    if (options?.includeExhausted) params.append('include_exhausted', 'true');
    if (options?.page) params.append('page', String(options.page));
    if (options?.limit) params.append('limit', String(options.limit));
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<ProdukItemsResponse>(
      `/api/stock/products/${encodeURIComponent(String(produkId))}/items${qs}`,
      {},
      'Daftar stok produk belum bisa dimuat. Coba lagi.'
    );
  },

  // CABLE ROLL-METER ENDPOINTS
  async getCableRolls(
    produkId: number,
    options?: { includeExhausted?: boolean }
  ): Promise<{ summary: CableRollSummary; rolls: CableRollRecord[] }> {
    const includeExhausted = options?.includeExhausted !== false;
    return apiFetch<{ success: boolean; summary: CableRollSummary; rolls: CableRollRecord[] }>(
      `/api/stock/cable/products/${encodeURIComponent(String(produkId))}/rolls?include_exhausted=${includeExhausted ? 'true' : 'false'}`,
      {},
      'Daftar roll kabel belum bisa dimuat. Coba lagi.'
    );
  },

  async getCableRollDetail(itemIdOrKode: string): Promise<{ roll: CableRollRecord; history: CableRollHistoryEntry[] }> {
    return apiFetch<{ success: boolean; roll: CableRollRecord; history: CableRollHistoryEntry[] }>(
      `/api/stock/cable/rolls/${encodeURIComponent(itemIdOrKode)}`,
      {},
      'Detail riwayat roll kabel belum bisa dimuat. Coba lagi.'
    );
  },

  async inputCableRolls(
    payload: StockAttributionPayload & {
      produk_id: number;
      box_id: string;
      roll_count?: number;
      roll_length_meters?: number;
      kode_ids?: string[];
      kondisi?: ItemCondition;
      catatan_kondisi?: string;
      catatan?: string;
    }
  ): Promise<{
    success: boolean;
    message: string;
    rolls: CableRollRecord[];
    totalRolls: number;
    totalMetersAdded: number;
    activityId: string;
    transaksiId: string;
    summary: CableRollSummary;
  }> {
    return apiFetch(
      '/api/stock/cable/in',
      { method: 'POST', body: JSON.stringify(payload) },
      'Gagal menambah roll kabel masuk.'
    );
  },

  async consumeCable(
    payload: StockAttributionPayload & {
      produk_id: number;
      meters: number;
      actor_name?: string;
      catatan?: string;
    }
  ): Promise<{
    success: boolean;
    transaction_id: string;
    id_aktivitas: string;
    produk_id: number;
    requested_meters: number;
    meters_deducted: number;
    stok_minus: boolean;
    deficit_meters: number;
    deductions: Array<{
      item_id: string;
      kode_id: string;
      box_kode?: string;
      meters: number;
      remaining_after: number;
      status_before: CableRollStatus;
      status_after: CableRollStatus;
    }>;
    summary_after: CableRollSummary;
  }> {
    return apiFetch(
      '/api/stock/cable/out',
      { method: 'POST', body: JSON.stringify(payload) },
      'Pemakaian kabel belum bisa dicatat. Coba lagi.'
    );
  },

  async issueCableRolls(
    payload: StockAttributionPayload & {
      produk_id?: number;
      box_id?: string;
      roll_count?: number;
      item_ids?: string[];
      kode_ids?: string[];
      actor_name?: string;
      catatan?: string;
    }
  ): Promise<{
    success: boolean;
    message: string;
    rolls: CableRollRecord[];
    totalRolls: number;
    totalMetersOut: number;
    activityId: string;
    transaction_id: string;
    summary_after?: CableRollSummary;
  }> {
    return apiFetch(
      '/api/stock/cable/out-rolls',
      { method: 'POST', body: JSON.stringify(payload) },
      'Gagal mengeluarkan roll kabel utuh.'
    );
  },

  async adjustCableRoll(
    itemId: string,
    payload: {
      new_remaining_meters: number;
      reason: string;
      confirmation_token?: string;
    }
  ): Promise<{
    success: boolean;
    message: string;
    transaction_id: string;
    id_aktivitas: string;
    roll: CableRollRecord;
  }> {
    return apiFetch(
      `/api/stock/cable/rolls/${encodeURIComponent(itemId)}/adjust`,
      {
        method: 'PUT',
        headers: payload.confirmation_token ? { 'X-Confirmation-Token': payload.confirmation_token } : {},
        body: JSON.stringify(payload)
      },
      'Gagal menyesuaikan panjang sisa roll kabel.'
    );
  },

  async adjustMultipleCableRolls(payload: {
    adjustments: Array<{ item_id: string; new_remaining_meters: number }>;
    reason: string;
    confirmation_token?: string;
  }): Promise<{
    success: boolean;
    message: string;
    transaction_id: string;
    id_aktivitas: string;
    adjustedCount: number;
    rolls: CableRollRecord[];
  }> {
    return apiFetch(
      '/api/stock/cable/rolls/adjust-batch',
      {
        method: 'POST',
        headers: payload.confirmation_token ? { 'X-Confirmation-Token': payload.confirmation_token } : {},
        body: JSON.stringify(payload)
      },
      'Gagal menyesuaikan panjang multi-roll kabel.'
    );
  },

  async getCableDeficitAlerts(produkId?: number): Promise<CableDeficitAlert[]> {
    const qs = produkId ? `?produk_id=${encodeURIComponent(String(produkId))}` : '';
    const data = await apiFetch<{ alerts?: CableDeficitAlert[] }>(
      `/api/stock/cable/alerts/deficit${qs}`,
      {},
      'Daftar alert defisit kabel belum bisa dimuat. Coba lagi.'
    );
    return data.alerts || [];
  },

  async resolveCableDeficitAlert(txId: string): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(
      `/api/stock/cable/alerts/deficit/${encodeURIComponent(txId)}/resolve`,
      { method: 'POST', body: JSON.stringify({}) },
      'Alert defisit kabel belum bisa diselesaikan. Coba lagi.'
    );
  }
};
