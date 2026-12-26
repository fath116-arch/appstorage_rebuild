/**
 * WhatsApp Message Templates
 * FieldOps IT Inventory
 */

export interface LowStockAlertItem {
  sku: string;
  name: string;
  quantity: number;
  unit?: string;
  min_stock_alert?: number;
  minStockAlert?: number;
}

export function formatLowStockAlertMessage(
  items: LowStockAlertItem[],
  triggerSource: string = 'Sistem Inventori FieldOps IT'
): string {
  const timeFormatted = new Date().toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  const itemListText = items
    .map((item, idx) => {
      const isOutOfStock = item.quantity === 0;
      const statusLabel = isOutOfStock ? '🚨 STOK HABIS' : '⚠️ STOK MENIPIS';
      const minAlert = item.min_stock_alert ?? item.minStockAlert ?? 2;
      return `${idx + 1}. [${item.sku}] ${item.name}\n   Status: ${statusLabel}\n   Sisa Stok: ${item.quantity} ${item.unit || 'pcs'} (Min Alert: ${minAlert} ${item.unit || 'pcs'})`;
    })
    .join('\n\n');

  return `⚠️ [ALERT STOK FIELD-OPS IT]\nSumber: ${triggerSource}\n\n${itemListText}\n\n⏰ Waktu Audit: ${timeFormatted}\n\nMohon segera ajukan PO restock ke tim pengadaan gudang.`;
}

export function formatTestConnectionMessage(targetPhone: string): string {
  return `✅ [UJI KONEKSI WHATSAPP FIELD-OPS IT]\nSistem backend server berhasil terhubung dengan Gateway WhatsApp.\n\n⏰ Waktu Uji: ${new Date().toLocaleString('id-ID')}\nTarget: ${targetPhone}\nStatus: ONLINE & SIAP TERIMA ALERT STOK.`;
}

export function formatNewRequestMessage(input: {
  requestId: string;
  pemohonName: string;
  produkNama: string;
  tipeNama?: string;
  jumlah: number;
  alasan: string;
}): string {
  const timeFormatted = new Date().toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
  const itemLabel = input.tipeNama && input.tipeNama.trim()
    ? `${input.produkNama} - ${input.tipeNama}`
    : input.produkNama;

  return `📦 [PERMOHONAN BARANG BARU - FIELDOPS IT]
ID Request: ${input.requestId}
Pemohon: ${input.pemohonName}
Barang: ${itemLabel}
Jumlah: ${input.jumlah} unit
Alasan: ${input.alasan}
Waktu: ${timeFormatted}

Status: MENUNGGU PERSETUJUAN
Mohon Developer / Admin segera memproses melalui sistem.`;
}

export function formatPurchaseRequestMessage(input: {
  requestId: string;
  pemohonName: string;
  itemName: string;
  jumlah: number;
  satuan?: string;
  estimatedPrice?: number | null;
  alasan: string;
}): string {
  const timeFormatted = new Date().toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  const formattedPrice =
    typeof input.estimatedPrice === 'number' && input.estimatedPrice > 0
      ? `Rp ${input.estimatedPrice.toLocaleString('id-ID')}`
      : 'Tidak dicantumkan (Opsional)';

  return `🛒 [PENGAJUAN PEMBELIAN BARANG - FIELDOPS IT]
ID Request: ${input.requestId}
Pemohon: ${input.pemohonName}
Barang: ${input.itemName}
Jumlah: ${input.jumlah} ${input.satuan || 'unit'}
Estimasi Harga: ${formattedPrice}
Alasan: ${input.alasan}
Waktu: ${timeFormatted}

Status: MENUNGGU PERSETUJUAN ADMIN
Mohon tim Admin meninjau pengajuan pembelian melalui sistem.`;
}

export interface ConsolidatedAlertEntry {
  sku: string;
  name: string;
  quantity?: number;
  unit?: string;
  threshold?: number;
  source?: string;
  isCable?: boolean;
  rollUtuh?: number;
  rollTerbukaCount?: number;
  totalMeter?: number;
  rollLengthDefault?: number | null;
  openRolls?: Array<{ kode_id: string; length_remaining: number }>;
}

export interface ConsolidatedSummaryInput {
  outOfStock: ConsolidatedAlertEntry[];
  lowStock: Array<ConsolidatedAlertEntry & { quantity: number; threshold: number }>;
  earlyWarning: Array<ConsolidatedAlertEntry & { quantity: number; threshold: number }>;
  triggerSource?: string;
  cooldownWindowMinutes?: number;
}

function formatCableExtraDetail(it: ConsolidatedAlertEntry): string {
  if (!it.isCable) return '';
  const openCount = it.rollTerbukaCount ?? (it.openRolls ? it.openRolls.length : 0);
  const openList =
    it.openRolls && it.openRolls.length > 0
      ? ` (${it.openRolls.map((r) => `${r.kode_id}: ${r.length_remaining} m`).join(', ')})`
      : '';
  const meterInfo =
    it.totalMeter !== undefined
      ? ` | Total sisa: ${it.totalMeter} m${it.rollLengthDefault ? ` (${it.rollLengthDefault} m/roll)` : ''}`
      : '';
  return `\n     Roll utuh: ${it.rollUtuh ?? 0} roll | Roll terbuka: ${openCount} roll${openList}${meterInfo}`;
}

export function formatCableStockAlertMessage(input: {
  sku: string;
  name: string;
  totalMeter: number;
  rollUtuh: number;
  rollTerbukaCount: number;
  rollLengthDefault?: number | null;
  openRolls: Array<{ kode_id: string; length_remaining: number }>;
  threshold: number;
  thresholdSource?: string;
  statusLabel: string;
  stokMinus?: boolean;
  deficitMeters?: number;
  triggerSource?: string;
}): string {
  const timeFormatted = new Date().toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  const activeRolls = (input.rollUtuh || 0) + (input.rollTerbukaCount || 0);
  const openList =
    input.openRolls.length > 0
      ? input.openRolls.map((r) => `  • ${r.kode_id}: ${r.length_remaining} m`).join('\n')
      : '  (Tidak ada roll terbuka)';

  const minusSection =
    input.stokMinus && input.deficitMeters && input.deficitMeters > 0
      ? `\n🚨 *DEFISIT (STOK MINUS)*: ${input.deficitMeters} m (Perlu Koreksi Stok)`
      : '';

  return [
    `⚠️ *[ALERT STOK KABEL - FIELDOPS IT]*`,
    `Sumber: ${input.triggerSource || 'Sistem Inventori Kabel'}`,
    `Waktu: ${timeFormatted}`,
    ``,
    `Produk: [${input.sku}] ${input.name}`,
    `Status: *${input.statusLabel}*${minusSection}`,
    `Stok tersedia: *${activeRolls} roll* (Roll utuh: ${input.rollUtuh} · Terbuka: ${input.rollTerbukaCount})`,
    `Roll terbuka (${input.rollTerbukaCount} roll):`,
    openList,
    `Total kabel tersisa: *${input.totalMeter} meter*${input.rollLengthDefault ? ` (${input.rollLengthDefault} m/roll)` : ''}`,
    `Ambang batas: ${input.threshold} roll${input.thresholdSource ? ` (${input.thresholdSource})` : ''}`,
    ``,
    `_Mohon tim gudang/pengadaan segera menindaklanjuti restock kabel._`
  ].join('\n');
}

export function formatConsolidatedStockAlertMessage(input: ConsolidatedSummaryInput): string {
  const timeFormatted = new Date().toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  const sections: string[] = [];

  // 1. Bagian Stok Habis
  if (input.outOfStock && input.outOfStock.length > 0) {
    const list = input.outOfStock
      .map((it, idx) => `  ${idx + 1}. [${it.sku}] ${it.name} (Sisa: 0 ${it.unit || 'unit'})${formatCableExtraDetail(it)}`)
      .join('\n');
    sections.push(`🚨 *STOK HABIS (0 UNIT)*:\n${list}`);
  }

  // 2. Bagian Stok Menipis
  if (input.lowStock && input.lowStock.length > 0) {
    const list = input.lowStock
      .map(
        (it, idx) =>
          `  ${idx + 1}. [${it.sku}] ${it.name} - Sisa: ${it.quantity} ${it.unit || 'unit'} (Ambang: ${it.threshold}${it.source ? ` [${it.source}]` : ''})${formatCableExtraDetail(it)}`
      )
      .join('\n');
    sections.push(`⚠️ *STOK MENIPIS (PERLU RESTOCK)*:\n${list}`);
  }

  // 3. Bagian Peringatan Dini (Daftar Pantauan)
  if (input.earlyWarning && input.earlyWarning.length > 0) {
    const list = input.earlyWarning
      .map(
        (it, idx) =>
          `  ${idx + 1}. [${it.sku}] ${it.name} - Sisa: ${it.quantity} ${it.unit || 'unit'} (Ambang Dini: ${it.threshold}${it.source ? ` [${it.source}]` : ''})${formatCableExtraDetail(it)}`
      )
      .join('\n');
    sections.push(`ℹ️ *PERLU DISIAPKAN (PERINGATAN DINI / DAFTAR PANTAUAN)*:\n${list}`);
  }

  const content = sections.join('\n\n');
  const source = input.triggerSource || 'Sistem Audit Otomatis FieldOps IT';
  const cooldownNote = input.cooldownWindowMinutes ? `\n(Ringkasan Konsolidasi Jendela ${input.cooldownWindowMinutes} Menit)` : '';

  return `📊 *[RINGKASAN ALERT STOK - FIELDOPS IT]*${cooldownNote}\nSumber: ${source}\nWaktu: ${timeFormatted}\n\n${content}\n\n_Mohon tim logistik & pengadaan gudang segera menindaklanjuti._`;
}

export function formatPasswordResetOtpMessage(input: {
  username: string;
  otpCode: string;
  expiryMinutes: number;
}): string {
  const timeFormatted = new Date().toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta'
  });

  return [
    `🔐 *[KODE VERIFIKASI RESET SANDI - FIELDOPS IT]*`,
    ``,
    `Halo @${input.username},`,
    `Kode verifikasi Anda adalah: *${input.otpCode}*`,
    ``,
    `• Berlaku selama *${input.expiryMinutes} menit* (sekali pakai).`,
    `• Jangan bagikan kode ini kepada siapa pun, termasuk pihak yang mengaku admin.`,
    `• Diminta pada: ${timeFormatted} WIB`,
    ``,
    `_Abaikan pesan ini jika Anda tidak merasa meminta reset kata sandi._`
  ].join('\n');
}

export function formatPasswordChangedNotificationMessage(input: {
  username: string;
}): string {
  const timeFormatted = new Date().toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta'
  });

  return [
    `🛡️ *[NOTIFIKASI KEAMANAN - FIELDOPS IT]*`,
    ``,
    `Kata sandi akun *@${input.username}* baru saja berhasil diubah pada ${timeFormatted} WIB.`,
    `Seluruh sesi aktif pada perangkat lain telah dikeluarkan secara otomatis.`,
    ``,
    `_Jika Anda tidak melakukan perubahan ini, segera hubungi Admin atau Developer FieldOps IT._`
  ].join('\n');
}
