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
  'Jika akun terdaftar dan memiliki nomor WhatsApp aktif, kode verifikasi 6 digit sedang dikirim ke WhatsApp Anda.';

export const GATEWAY_UNAVAILABLE_MESSAGE =
  'Layanan pengiriman WhatsApp sedang mengalami gangguan atau belum dikonfigurasi. Silakan coba beberapa saat lagi atau hubungi Admin/Developer.';

export const UNIFORM_OTP_VERIFY_ERROR_MESSAGE =
  'Kode verifikasi tidak valid, sudah kedaluwarsa, atau batas percobaan telah tercapai. Silakan minta kode baru.';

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
   * Meminta kode OTP 6 digit ke nomor WhatsApp yang tersimpan pada akun.
   * Selalu mengembalikan pesan respons netral seragam (anti-enumerasi).
   */
  static async requestOtp(params: {
    username: string;
    requestIp?: string | null;
  }): Promise<{ success: boolean; statusCode: number; message: string }> {
    const cleanUsername = String(params.username || '').trim();
    if (!cleanUsername) {
      return { success: true, statusCode: 200, message: UNIFORM_OTP_REQUEST_MESSAGE };
    }

    // Periksa kesiapan Gateway WhatsApp SEBELUM mengecek username (cegah enumerasi akun)
    const readiness = await WhatsappAlertService.checkGatewayReadiness();
    if (!readiness.ready) {
      await WhatsappAlertService.recordExternalDeliveryLog({
        trigger_type: 'OTP_RESET_SANDI',
        recipients: '-',
        message_snippet: 'Permintaan kode verifikasi reset kata sandi ditahan karena gateway belum siap.',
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
    if (!targetUser || targetUser.status === 'SUSPENDED' || targetUser.status === 'REJECTED') {
      return { success: true, statusCode: 200, message: UNIFORM_OTP_REQUEST_MESSAGE };
    }

    const destinationPhone = normalizeWhatsAppPhone(targetUser.phone);
    if (!destinationPhone) {
      return { success: true, statusCode: 200, message: UNIFORM_OTP_REQUEST_MESSAGE };
    }

    const nowMs = Date.now();
    const oneHourAgoMs = nowMs - 60 * 60 * 1000;
    const twentyFourHoursAgoMs = nowMs - 24 * 60 * 60 * 1000;
    const nowSql = toMysqlUtcSeconds(new Date(nowMs));
    const cutoff24hSql = toMysqlUtcSeconds(new Date(twentyFourHoursAgoMs));
    const expiresSql = toMysqlUtcSeconds(new Date(nowMs + OTP_EXPIRY_MINUTES * 60 * 1000));
    const safeIp = params.requestIp ? String(params.requestIp).slice(0, 45) : null;

    const generated = await runTransaction<{ otpCode: string; allowed: boolean }>(async (conn) => {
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

      if (
        resetsIn24h >= PASSWORD_MAX_RESETS_PER_24H ||
        codesIn24h >= OTP_MAX_CODES_PER_24H ||
        codesIn1h >= OTP_MAX_CODES_PER_HOUR ||
        (latestCreatedMs > 0 && nowMs - latestCreatedMs < OTP_RESEND_COOLDOWN_SECONDS * 1000)
      ) {
        return { otpCode: '', allowed: false };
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
      return { success: true, statusCode: 200, message: UNIFORM_OTP_REQUEST_MESSAGE };
    }

    // Antrekan kode OTP ke nomor tersimpan via Gateway 1 -> failover Gateway 2 (simulasi ketik 60-84 KPM)
    // Kode OTP otomatis disamarkan pada Delivery Logs
    try {
      const message = formatPasswordResetOtpMessage({
        username: targetUser.username,
        otpCode: generated.otpCode,
        expiryMinutes: OTP_EXPIRY_MINUTES
      });
      await WhatsappAlertService.sendDirectFailoverMessage(destinationPhone, message, {
        triggerType: 'OTP_RESET_SANDI',
        operatorId: targetUser.id,
        isOtp: true,
        summaryCounts: { expiryMinutes: OTP_EXPIRY_MINUTES }
      });
    } catch (err: unknown) {
      console.warn('[PasswordReset] Kesalahan saat mengantrekan OTP WhatsApp:', getErrorMessage(err));
    }

    return { success: true, statusCode: 200, message: UNIFORM_OTP_REQUEST_MESSAGE };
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
