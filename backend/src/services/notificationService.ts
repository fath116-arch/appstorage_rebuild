/**
 * Notification Service (FieldOps Inventory v2 - Tahap 8 & Purchase Alert)
 * WhatsApp Gateway (Fonnte) Auto-Alert System
 * Menggunakan 4 slot nomor penerima + saklar ON/OFF dari WhatsappAlertService
 * dan hanya dipicu untuk Pengajuan Pembelian Barang (request_type = 'beli').
 */

import { executeQuery } from '../db/database';
import {
  formatNewRequestMessage,
  formatPurchaseRequestMessage
} from '../integrations/whatsapp/templates';
import { WhatsappAlertService } from './whatsappAlertService';

export class NotificationService {
  /**
   * Mengambil nomor target aktif (maks 4 nomor dari slot ON di pengaturan WA).
   * Jika saklar master dimatikan atau seluruh slot OFF, mengembalikan [].
   */
  static async getTargetPhoneNumbers(): Promise<string[]> {
    try {
      const deliveryCfg = await WhatsappAlertService.getActiveDeliveryConfig();
      if (!deliveryCfg.isEnabled) {
        return [];
      }

      const activeFromSlots = deliveryCfg.recipients.slice(0, 4);
      if (activeFromSlots.length > 0) {
        return activeFromSlots;
      }

      // Jika seluruh slot kosong & belum ada nomor sama sekali, fallback env
      const hasAnyConfiguredSlot = deliveryCfg.recipientSlots.some(s => s.number.trim().length > 0);
      if (hasAnyConfiguredSlot) {
        // Semua nomor yang terdaftar sedang dimatikan (saklar OFF)
        return [];
      }

      const envPhones = String(process.env.WHATSAPP_TARGET_PHONES || '')
        .split(',')
        .map(p => p.trim())
        .filter(p => p.length > 0)
        .slice(0, 4);
      return envPhones;
    } catch {
      const envPhone = (process.env.WHATSAPP_TARGET_PHONES || '').trim();
      return envPhone ? [envPhone] : [];
    }
  }

  /**
   * Mengirim notifikasi WhatsApp KHUSUS untuk Pengajuan Pembelian Barang ('beli')
   * ke maksimal 4 nomor penerima yang saklarnya ON.
   * PENTING: Kegagalan kirim WA TIDAK BOLEH menggagalkan transaksi database!
   */
  static async notifyPurchaseRequest(input: {
    requestId: string;
    pemohonId: string;
    itemName: string;
    jumlah: number;
    satuan?: string;
    estimatedPrice?: number | null;
    alasan: string;
  }): Promise<{ attempted: boolean; targetsCount: number; skippedReason?: string }> {
    try {
      const deliveryCfg = await WhatsappAlertService.getActiveDeliveryConfig();
      if (!deliveryCfg.isEnabled) {
        return { attempted: false, targetsCount: 0, skippedReason: 'WA Gateway sedang dinonaktifkan.' };
      }

      const targets = await this.getTargetPhoneNumbers();
      if (targets.length === 0) {
        return { attempted: false, targetsCount: 0, skippedReason: 'Tidak ada nomor penerima WA yang saklarnya ON.' };
      }

      const userRows = await executeQuery<any>('SELECT name, username FROM users WHERE id = ?', [input.pemohonId]);
      const pemohonName = userRows && userRows.length > 0 ? (userRows[0].name || userRows[0].username) : input.pemohonId;

      const message = formatPurchaseRequestMessage({
        requestId: input.requestId,
        pemohonName,
        itemName: input.itemName,
        jumlah: input.jumlah,
        satuan: input.satuan,
        estimatedPrice: input.estimatedPrice,
        alasan: input.alasan
      });

      for (const target of targets) {
        await WhatsappAlertService.enqueueMessageDelivery({
          target,
          message,
          triggerType: 'PURCHASE_REQUEST',
          operatorId: input.pemohonId,
          configOverride: deliveryCfg,
          summaryCounts: { requestId: input.requestId, jumlah: input.jumlah }
        });
      }

      return { attempted: true, targetsCount: targets.length };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[NotificationService] Gagal memicu notifikasi WA pembelian (non-fatal):', msg);
      return { attempted: false, targetsCount: 0 };
    }
  }

  /**
   * Helper backward-compatible untuk pengujian internal
   */
  static async notifyNewRequest(input: {
    requestId: string;
    pemohonId: string;
    produkNama: string;
    tipeNama?: string;
    jumlah: number;
    alasan: string;
  }): Promise<{ attempted: boolean; targetsCount: number }> {
    try {
      const deliveryCfg = await WhatsappAlertService.getActiveDeliveryConfig();
      const targets = await this.getTargetPhoneNumbers();
      if (!deliveryCfg.isEnabled || targets.length === 0) {
        return { attempted: false, targetsCount: 0 };
      }

      const userRows = await executeQuery<any>('SELECT name, username FROM users WHERE id = ?', [input.pemohonId]);
      const pemohonName = userRows && userRows.length > 0 ? (userRows[0].name || userRows[0].username) : input.pemohonId;

      const message = formatNewRequestMessage({
        requestId: input.requestId,
        pemohonName,
        produkNama: input.produkNama,
        tipeNama: input.tipeNama,
        jumlah: input.jumlah,
        alasan: input.alasan
      });

      for (const target of targets) {
        await WhatsappAlertService.enqueueMessageDelivery({
          target,
          message,
          triggerType: 'NEW_REQUEST',
          operatorId: input.pemohonId,
          configOverride: deliveryCfg,
          summaryCounts: { requestId: input.requestId, jumlah: input.jumlah }
        });
      }

      return { attempted: true, targetsCount: targets.length };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[NotificationService] Gagal memicu notifikasi WA (non-fatal):', msg);
      return { attempted: false, targetsCount: 0 };
    }
  }
}
