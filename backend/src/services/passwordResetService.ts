/**
 * Password Reset OTP Service (Per-Account DB Rate Limits & WhatsApp Failover Delivery)
 * - 6-digit numeric OTP stored hashed (PBKDF2 100k SHA-256 + 16-byte salt)
 * - Valid 5 minutes, single-use, invalidated on new code request
 * - Max 5 failed verification attempts -> immediately burned
 * - Resend cooldown: 60 seconds per account (DB-enforced)
 * - Max 3 code generations per 1 hour per account (DB-enforced)
 * - Max 7 code generations per 24 hours per account (DB-enforced)
 * - Max 3 password changes per 24 hours per account (DB-enforced)
 * - Uniform anti-enumeration responses for both request and verify steps
 */

import crypto from 'crypto';
import { executeQuery, runTransaction } from '../db/database';
import { AuthService } from './authService';
import { SessionService } from './sessionService';
import { ActivityLogService } from './activityLogService';
import { WhatsappAlertService } from './whatsappAlertService';
import {
  formatPasswordChangedNotificationMessage,
  formatPasswordResetOtpMessage
} from '../integrations/whatsapp/templates';
import { normalizeWhatsAppPhone } from '../utils/phoneUtils';
import { normalizeDbDateToIso, toMysqlUtcSeconds } from '../utils/timezone';
import { getErrorMessage } from '../utils/errorUtils';

export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MINUTES = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_WRONG_ATTEMPTS = 5;
export const OTP_MAX_CODES_PER_HOUR = 3;
export const OTP_MAX_CODES_PER_24H = 7;
export const PASSWORD_MAX_RESETS_PER_24H = 3;

const OTP_PBKDF2_ITERATIONS = 100000;
const OTP_KEY_LENGTH = 32;

export const UNIFORM_OTP_REQUEST_MESSAGE =
  'Permintaan diterima. Jika akun terdaftar dan memiliki nomor WhatsApp aktif, kode verifikasi 6 digit sedang diantrekan ke WhatsApp Anda.';

export const OTP_SENT_MESSAGE =
  'Kode verifikasi 6 digit sudah diteruskan ke WhatsApp. Silakan periksa pesan masuk Anda.';

export const GATEWAY_UNAVAILABLE_MESSAGE =
  'Layanan pengiriman WhatsApp sedang mengalami gangguan atau belum dikonfigurasi. Silakan coba beberapa saat lagi atau hubungi Admin/Developer.';

export const UNIFORM_OTP_VERIFY_ERROR_MESSAGE =
  'Kode verifikasi tidak valid, sudah kedaluwarsa, atau batas percobaan telah tercapai. Silakan minta kode baru.';

export type OtpTrackingState = 'queued' | 'sent' | 'failed' | 'neutral';

interface OtpTrackingEntry {
  state: OtpTrackingState;
  logId?: string;
  createdAtMs: number;
}

const OTP_TRACKING_TTL_MS = 5 * 60 * 1000;
const otpTrackingStore = new Map<string, OtpTrackingEntry>();

function pruneExpiredTracking(nowMs: number): void {
  for (const [key, entry] of otpTrackingStore.entries()) {
    if (nowMs - entry.createdAtMs > OTP_TRACKING_TTL_MS) {
      otpTrackingStore.delete(key);
    }
  }
}

function createTrackingId(state: OtpTrackingState, logId?: string): string {
  const nowMs = Date.now();
  pruneExpiredTracking(nowMs);
  const trackingId = crypto.randomUUID();
  otpTrackingStore.set(trackingId, {
    state,
    logId,
    createdAtMs: nowMs
  });
  return trackingId;
}

interface ResetUserRow {
  id: string;
  username: string;
  phone?: string | null;
  status: string;
}

interface OtpHistoryRow {
  id: string;
  dibuat_pada: string | Date;
  digunakan_pada?: string | Date | null;
}

interface ActiveOtpRow {
  id: string;
  user_id: string;
  kode_hash: string;
  kode_salt: string;
  salah_percobaan: number | string;
  kedaluwarsa_pada: string | Date;
  dibatalkan_pada?: string | Date | null;
  digunakan_pada?: string | Date | null;
}

interface WriteResult {
  affectedRows?: number;
}

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(OTP_LENGTH, '0');
}

function hashOtpCode(code: string, saltHex: string): string {
  return crypto
    .pbkdf2Sync(code, saltHex, OTP_PBKDF2_ITERATIONS, OTP_KEY_LENGTH, 'sha256')
    .toString('hex');
}

function verifyOtpHash(code: string, saltHex: string, expectedHashHex: string): boolean {
  if (!saltHex || !expectedHashHex) return false;
  const derivedHex = hashOtpCode(code, saltHex);
  const derivedBuf = Buffer.from(derivedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHashHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function toTimestampMs(value: string | Date | null | undefined): number {
  const iso = normalizeDbDateToIso(value);
  if (!iso) return NaN;
  return new Date(iso).getTime();
}

export class PasswordResetService {
  /**
   * Mengecek status pengiriman OTP menggunakan kode pelacakan acak sementara (anti-enumerasi).
   * Tidak pernah mengembalikan username, nomor telepon, atau alasan internal penahanan.
   */
  static async getOtpDeliveryStatus(trackingId: string): Promise<{
    state: OtpTrackingState;
    message: string;
  }> {
    const cleanId = String(trackingId || '').trim();
    if (!/^[a-f0-9-]{36}$/i.test(cleanId)) {
      return { state: 'neutral', message: UNIFORM_OTP_REQUEST_MESSAGE };
    }

    const nowMs = Date.now();
    pruneExpiredTracking(nowMs);
    const entry = otpTrackingStore.get(cleanId);
    if (!entry) {
      return { state: 'neutral', message: UNIFORM_OTP_REQUEST_MESSAGE };
    }

    if (entry.state === 'neutral' || !entry.logId) {
      return { state: 'neutral', message: UNIFORM_OTP_REQUEST_MESSAGE };
    }

    const log = await WhatsappAlertService.getLogById(entry.logId);
    if (!log || log.fonnte_status === 'COOLDOWN_QUEUED') {
      return {
        state: 'queued',
        message: 'Kode verifikasi sedang diproses melalui antrean pengiriman WhatsApp (simulasi ketikan otomatis)...'
      };
    }

    if (log.fonnte_status === 'SUCCESS') {
      entry.state = 'sent';
      return {
        state: 'sent',
        message: OTP_SENT_MESSAGE
      };
    }

    entry.state = 'failed';
    return {
      state: 'failed',
      message: GATEWAY_UNAVAILABLE_MESSAGE
    };
  }

  /**
   * Meminta kode OTP 6 digit ke nomor WhatsApp yang tersimpan pada akun.
   * Mencatat seluruh percobaan (termasuk yang ditahan) ke Delivery Logs WA Alert,
   * sambil menjaga respons layar login tetap netral (anti-enumerasi).
   */
  static async requestOtp(params: {
    username: string;
    requestIp?: string | null;
  }): Promise<{ success: boolean; statusCode: number; message: string; trackingId?: string }> {
    const cleanUsername = String(params.username || '').trim();
    const safeUserLabel = cleanUsername ? cleanUsername.slice(0, 60) : '-';
    if (!cleanUsername) {
      await WhatsappAlertService.recordExternalDeliveryLog({
        trigger_type: 'OTP_RESET_SANDI',
        recipients: '-',
        message_snippet: 'Permintaan OTP reset sandi ditahan (input username kosong).',
        summary_counts: JSON.stringify({ heldReason: 'EMPTY_USERNAME' }),
        fonnte_status: 'FAILED',
        fonnte_response: 'DITAHAN: Username wajib diisi.',
        operator_id: 'system'
      });
      return {
        success: true,
        statusCode: 200,
        message: UNIFORM_OTP_REQUEST_MESSAGE,
        trackingId: createTrackingId('neutral')
      };
    }

    // Periksa kesiapan Gateway WhatsApp SEBELUM mengecek username (cegah enumerasi akun)
    const readiness = await WhatsappAlertService.checkGatewayReadiness();
    if (!readiness.ready) {
      await WhatsappAlertService.recordExternalDeliveryLog({
        trigger_type: 'OTP_RESET_SANDI',
        recipients: '-',
        message_snippet: `Permintaan OTP reset sandi ditahan (@${safeUserLabel}) karena gateway belum siap.`,
        summary_counts: JSON.stringify({ reason: readiness.reason || 'GATEWAY_UNAVAILABLE' }),
        fonnte_status: 'FAILED',
        fonnte_response: readiness.technicalDetails || 'Gateway WhatsApp tidak aktif atau mengalami gangguan.',
        operator_id: 'system'
      });
      return {
        success: false,
        statusCode: 503,
        message: GATEWAY_UNAVAILABLE_MESSAGE
      };
    }

    const users = await executeQuery<ResetUserRow>(
      'SELECT id, username, phone, status FROM users WHERE LOWER(TRIM(username)) = LOWER(?)',
      [cleanUsername]
    );
    const targetUser = users && users[0];

    // Tetap kembalikan pesan seragam bila username tidak ditemukan atau akun nonaktif
    if (!targetUser) {
      await WhatsappAlertService.recordExternalDeliveryLog({
        trigger_type: 'OTP_RESET_SANDI',
        recipients: '-',
        message_snippet: `Permintaan OTP reset sandi ditahan untuk username "@${safeUserLabel}".`,
        summary_counts: JSON.stringify({ heldReason: 'USER_NOT_FOUND' }),
        fonnte_status: 'FAILED',
        fonnte_response: 'DITAHAN: Username tidak ditemukan di database.',
        operator_id: 'system'
      });
      return {
        success: true,
        statusCode: 200,
        message: UNIFORM_OTP_REQUEST_MESSAGE,
        trackingId: createTrackingId('neutral')
      };
    }

    if (targetUser.status === 'SUSPENDED' || targetUser.status === 'REJECTED') {
      await WhatsappAlertService.recordExternalDeliveryLog({
        trigger_type: 'OTP_RESET_SANDI',
        recipients: '-',
        message_snippet: `Permintaan OTP reset sandi ditahan untuk akun "@${targetUser.username}".`,
        summary_counts: JSON.stringify({ heldReason: 'USER_INACTIVE', status: targetUser.status }),
        fonnte_status: 'FAILED',
        fonnte_response: `DITAHAN: Akun berstatus ${targetUser.status}.`,
        operator_id: targetUser.id
      });
      return {
        success: true,
        statusCode: 200,
        message: UNIFORM_OTP_REQUEST_MESSAGE,
        trackingId: createTrackingId('neutral')
      };
    }

    const destinationPhone = normalizeWhatsAppPhone(targetUser.phone);
    if (!destinationPhone) {
      await WhatsappAlertService.recordExternalDeliveryLog({
        trigger_type: 'OTP_RESET_SANDI',
        recipients: String(targetUser.phone || '-').trim() || '-',
        message_snippet: `Permintaan OTP reset sandi ditahan untuk akun "@${targetUser.username}".`,
        summary_counts: JSON.stringify({ heldReason: 'INVALID_OR_EMPTY_PHONE' }),
        fonnte_status: 'FAILED',
        fonnte_response: 'DITAHAN: Nomor WhatsApp akun belum diisi atau formatnya tidak valid.',
        operator_id: targetUser.id
      });
      return {
        success: true,
        statusCode: 200,
        message: UNIFORM_OTP_REQUEST_MESSAGE,
        trackingId: createTrackingId('neutral')
      };
    }

    const nowMs = Date.now();
    const oneHourAgoMs = nowMs - 60 * 60 * 1000;
    const twentyFourHoursAgoMs = nowMs - 24 * 60 * 60 * 1000;
    const nowSql = toMysqlUtcSeconds(new Date(nowMs));
    const cutoff24hSql = toMysqlUtcSeconds(new Date(twentyFourHoursAgoMs));
    const expiresSql = toMysqlUtcSeconds(new Date(nowMs + OTP_EXPIRY_MINUTES * 60 * 1000));
    const safeIp = params.requestIp ? String(params.requestIp).slice(0, 45) : null;

    const generated = await runTransaction<{ otpCode: string; allowed: boolean; holdReason?: string }>(async (conn) => {
      const history = await conn.query<OtpHistoryRow[]>(
        `SELECT id, dibuat_pada, digunakan_pada
         FROM password_reset_otps
         WHERE user_id = ?
           AND (dibuat_pada >= ? OR (digunakan_pada IS NOT NULL AND digunakan_pada >= ?))
         ORDER BY dibuat_pada DESC`,
        [targetUser.id, cutoff24hSql, cutoff24hSql]
      );

      let codesIn1h = 0;
      let codesIn24h = 0;
      let resetsIn24h = 0;
      let latestCreatedMs = 0;

      for (const row of history || []) {
        const createdMs = toTimestampMs(row.dibuat_pada);
        if (!Number.isNaN(createdMs)) {
          if (createdMs > latestCreatedMs) latestCreatedMs = createdMs;
          if (createdMs >= twentyFourHoursAgoMs) codesIn24h++;
          if (createdMs >= oneHourAgoMs) codesIn1h++;
        }
        const usedMs = toTimestampMs(row.digunakan_pada);
        if (!Number.isNaN(usedMs) && usedMs >= twentyFourHoursAgoMs) {
          resetsIn24h++;
        }
      }

      if (resetsIn24h >= PASSWORD_MAX_RESETS_PER_24H) {
        return { otpCode: '', allowed: false, holdReason: `Batas ${PASSWORD_MAX_RESETS_PER_24H} perubahan sandi per 24 jam tercapai.` };
      }
      if (codesIn24h >= OTP_MAX_CODES_PER_24H) {
        return { otpCode: '', allowed: false, holdReason: `Batas ${OTP_MAX_CODES_PER_24H} kode OTP per 24 jam tercapai.` };
      }
      if (codesIn1h >= OTP_MAX_CODES_PER_HOUR) {
        return { otpCode: '', allowed: false, holdReason: `Batas ${OTP_MAX_CODES_PER_HOUR} kode OTP per 1 jam tercapai.` };
      }
      if (latestCreatedMs > 0 && nowMs - latestCreatedMs < OTP_RESEND_COOLDOWN_SECONDS * 1000) {
        const remainSec = Math.ceil((OTP_RESEND_COOLDOWN_SECONDS * 1000 - (nowMs - latestCreatedMs)) / 1000);
        return { otpCode: '', allowed: false, holdReason: `Masih dalam jeda kirim ulang ${OTP_RESEND_COOLDOWN_SECONDS} detik (tersisa ${remainSec} dtk).` };
      }

      // Batalkan semua kode aktif lama milik akun ini agar hanya kode terbaru yang berlaku
      await conn.query(
        'UPDATE password_reset_otps SET dibatalkan_pada = ? WHERE user_id = ? AND digunakan_pada IS NULL AND dibatalkan_pada IS NULL',
        [nowSql, targetUser.id]
      );

      const otpCode = generateSixDigitOtp();
      const kodeSalt = crypto.randomBytes(16).toString('hex');
      const kodeHash = hashOtpCode(otpCode, kodeSalt);
      const otpId = `otp-${crypto.randomUUID()}`;

      await conn.query(
        `INSERT INTO password_reset_otps (id, user_id, kode_hash, kode_salt, salah_percobaan, dibuat_pada, kedaluwarsa_pada, dibatalkan_pada, digunakan_pada, request_ip)
         VALUES (?, ?, ?, ?, 0, ?, ?, NULL, NULL, ?)`,
        [otpId, targetUser.id, kodeHash, kodeSalt, nowSql, expiresSql, safeIp]
      );

      return { otpCode, allowed: true };
    });

    if (!generated.allowed || !generated.otpCode) {
      await WhatsappAlertService.recordExternalDeliveryLog({
        trigger_type: 'OTP_RESET_SANDI',
        recipients: destinationPhone,
        message_snippet: `Permintaan OTP reset sandi ditahan untuk akun "@${targetUser.username}".`,
        summary_counts: JSON.stringify({ heldReason: 'RATE_LIMITED' }),
        fonnte_status: 'FAILED',
        fonnte_response: `DITAHAN: ${generated.holdReason || 'Batas permintaan OTP akun tercapai.'}`,
        operator_id: targetUser.id
      });
      return {
        success: true,
        statusCode: 200,
        message: UNIFORM_OTP_REQUEST_MESSAGE,
        trackingId: createTrackingId('neutral')
      };
    }

    // Antrekan kode OTP ke nomor tersimpan via Gateway 1 -> failover Gateway 2 (simulasi ketik 60-84 KPM)
    // Kode OTP otomatis disamarkan pada Delivery Logs
    let trackingId = createTrackingId('neutral');
    try {
      const message = formatPasswordResetOtpMessage({
        username: targetUser.username,
        otpCode: generated.otpCode,
        expiryMinutes: OTP_EXPIRY_MINUTES
      });
      const delivery = await WhatsappAlertService.sendDirectFailoverMessage(destinationPhone, message, {
        triggerType: 'OTP_RESET_SANDI',
        operatorId: targetUser.id,
        isOtp: true,
        summaryCounts: { expiryMinutes: OTP_EXPIRY_MINUTES }
      });
      if (delivery.logId) {
        trackingId = createTrackingId('queued', delivery.logId);
      }
    } catch (err: unknown) {
      console.warn('[PasswordReset] Kesalahan saat mengantrekan OTP WhatsApp:', getErrorMessage(err));
      await WhatsappAlertService.recordExternalDeliveryLog({
        trigger_type: 'OTP_RESET_SANDI',
        recipients: destinationPhone,
        message_snippet: `Gagal mengantrekan OTP reset sandi untuk "@${targetUser.username}".`,
        summary_counts: JSON.stringify({ heldReason: 'ENQUEUE_ERROR' }),
        fonnte_status: 'FAILED',
        fonnte_response: `GAGAL ANTREAN: ${getErrorMessage(err)}`,
        operator_id: targetUser.id
      });
      return {
        success: false,
        statusCode: 503,
        message: GATEWAY_UNAVAILABLE_MESSAGE
      };
    }

    return {
      success: true,
      statusCode: 200,
      message: UNIFORM_OTP_REQUEST_MESSAGE,
      trackingId
    };
  }

  /**
   * Memverifikasi kode OTP 6 digit dan mengganti kata sandi secara atomik.
   * Setelah berhasil: cabut semua sesi aktif, catat ke log aktivitas, dan kirim notifikasi WA.
   */
  static async verifyAndResetPassword(params: {
    username: string;
    otpCode: string;
    newPassword: string;
  }): Promise<{ success: boolean; statusCode: number; message: string }> {
    const cleanUsername = String(params.username || '').trim();
    const cleanCode = String(params.otpCode || '').trim();
    const cleanPassword = String(params.newPassword || '').trim();

    if (!cleanUsername || !cleanCode || !cleanPassword) {
      return {
        success: false,
        statusCode: 400,
        message: 'Username, kode verifikasi 6 digit, dan kata sandi baru wajib diisi.'
      };
    }

    if (!/^\d{6}$/.test(cleanCode)) {
      return {
        success: false,
        statusCode: 400,
        message: 'Kode verifikasi harus terdiri dari 6 digit angka.'
      };
    }

    if (cleanPassword.length < 6) {
      return {
        success: false,
        statusCode: 400,
        message: 'Kata sandi baru minimal 6 karakter.'
      };
    }

    const users = await executeQuery<ResetUserRow>(
      'SELECT id, username, phone, status FROM users WHERE LOWER(TRIM(username)) = LOWER(?)',
      [cleanUsername]
    );
    const targetUser = users && users[0];

    if (!targetUser || targetUser.status === 'SUSPENDED' || targetUser.status === 'REJECTED') {
      return {
        success: false,
        statusCode: 400,
        message: UNIFORM_OTP_VERIFY_ERROR_MESSAGE
      };
    }

    const nowMs = Date.now();
    const nowSql = toMysqlUtcSeconds(new Date(nowMs));
    const cutoff24hSql = toMysqlUtcSeconds(new Date(nowMs - 24 * 60 * 60 * 1000));
    const { hash: newHash, salt: newSalt } = AuthService.hashPassword(cleanPassword);

    const txResult = await runTransaction<{ updated: boolean }>(async (conn) => {
      // 1. Cek batas maksimal 3 perubahan kata sandi dalam 24 jam per akun
      const recentResets = await conn.query<Array<{ id: string }>>(
        'SELECT id FROM password_reset_otps WHERE user_id = ? AND digunakan_pada IS NOT NULL AND digunakan_pada >= ?',
        [targetUser.id, cutoff24hSql]
      );
      if (recentResets && recentResets.length >= PASSWORD_MAX_RESETS_PER_24H) {
        return { updated: false };
      }

      // 2. Ambil kode OTP aktif terbaru milik akun
      const activeRows = await conn.query<ActiveOtpRow[]>(
        `SELECT id, user_id, kode_hash, kode_salt, salah_percobaan, kedaluwarsa_pada, dibatalkan_pada, digunakan_pada
         FROM password_reset_otps
         WHERE user_id = ? AND digunakan_pada IS NULL AND dibatalkan_pada IS NULL
         ORDER BY dibuat_pada DESC
         LIMIT 1`,
        [targetUser.id]
      );
      const activeOtp = activeRows && activeRows[0];
      if (!activeOtp) {
        return { updated: false };
      }

      // 3. Periksa kedaluwarsa 5 menit & batas salah 5 kali
      const expiryMs = toTimestampMs(activeOtp.kedaluwarsa_pada);
      if (Number.isNaN(expiryMs) || expiryMs <= nowMs) {
        await conn.query(
          'UPDATE password_reset_otps SET dibatalkan_pada = ? WHERE id = ?',
          [nowSql, activeOtp.id]
        );
        return { updated: false };
      }

      if (Number(activeOtp.salah_percobaan || 0) >= OTP_MAX_WRONG_ATTEMPTS) {
        await conn.query(
          'UPDATE password_reset_otps SET dibatalkan_pada = ? WHERE id = ?',
          [nowSql, activeOtp.id]
        );
        return { updated: false };
      }

      // 4. Verifikasi hash OTP dengan perbandingan waktu konstan
      const isMatch = verifyOtpHash(cleanCode, activeOtp.kode_salt, activeOtp.kode_hash);
      if (!isMatch) {
        await conn.query(
          'UPDATE password_reset_otps SET salah_percobaan = salah_percobaan + 1 WHERE id = ?',
          [activeOtp.id]
        );
        await conn.query(
          'UPDATE password_reset_otps SET dibatalkan_pada = ? WHERE id = ? AND salah_percobaan >= ?',
          [nowSql, activeOtp.id, OTP_MAX_WRONG_ATTEMPTS]
        );
        return { updated: false };
      }

      // 5. Tandai kode sebagai terpakai secara atomik (cegah pemakaian ganda paralel)
      const consumeRes = await conn.query<WriteResult>(
        'UPDATE password_reset_otps SET digunakan_pada = ? WHERE id = ? AND digunakan_pada IS NULL AND dibatalkan_pada IS NULL AND kedaluwarsa_pada >= ?',
        [nowSql, activeOtp.id, nowSql]
      );
      if (!consumeRes || Number(consumeRes.affectedRows || 0) !== 1) {
        return { updated: false };
      }

      // 6. Batalkan sisa kode aktif lain milik akun jika ada
      await conn.query(
        'UPDATE password_reset_otps SET dibatalkan_pada = ? WHERE user_id = ? AND digunakan_pada IS NULL AND dibatalkan_pada IS NULL',
        [nowSql, targetUser.id]
      );

      // 7. Perbarui kata sandi akun & bersihkan sesi lama
      await conn.query(
        'UPDATE users SET password_hash = ?, salt = ? WHERE id = ?',
        [newHash, newSalt, targetUser.id]
      );
      await conn.query('DELETE FROM sessions WHERE user_id = ?', [targetUser.id]);

      return { updated: true };
    });

    if (!txResult.updated) {
      return {
        success: false,
        statusCode: 400,
        message: UNIFORM_OTP_VERIFY_ERROR_MESSAGE
      };
    }

    // Cabut seluruh sesi aktif di tabel sesi utama (v2)
    try {
      await SessionService.revokeAllUserSessions(targetUser.id, targetUser.id);
    } catch (err: unknown) {
      console.warn('[PasswordReset] Peringatan gagal mencabut sesi v2:', getErrorMessage(err));
    }

    // Catat ke Activity Log
    try {
      await ActivityLogService.recordActivity({
        aksi: 'reset_sandi',
        pelaku_id: targetUser.id,
        catatan: `Kata sandi akun "@${targetUser.username}" direset mandiri melalui verifikasi OTP WhatsApp`
      });
    } catch {
      // Non-blocking audit log
    }

    // Antrekan notifikasi keamanan ke WhatsApp pemilik akun (Gateway 1 -> failover Gateway 2)
    const ownerPhone = normalizeWhatsAppPhone(targetUser.phone);
    if (ownerPhone) {
      try {
        const notifMessage = formatPasswordChangedNotificationMessage({
          username: targetUser.username
        });
        await WhatsappAlertService.sendDirectFailoverMessage(ownerPhone, notifMessage, {
          triggerType: 'PASSWORD_CHANGED_NOTICE',
          operatorId: targetUser.id,
          isOtp: false
        });
      } catch (err: unknown) {
        console.warn('[PasswordReset] Gagal mengantrekan notifikasi perubahan sandi WA:', getErrorMessage(err));
      }
    }

    return {
      success: true,
      statusCode: 200,
      message: 'Kata sandi berhasil diperbarui. Seluruh sesi aktif Anda telah dikeluarkan, silakan masuk dengan kata sandi baru.'
    };
  }
}
