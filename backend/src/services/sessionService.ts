/**
 * Server-Authoritative Session & Token Service
 * FieldOps Inventory v1.4.2 - Hardened Session Lifecycle
 * Menegakkan tabel `sesi`, hash penuh access token (timingSafeEqual),
 * pengikatan perangkat wajib (device_id_hash), rotasi refresh token anti-replay,
 * batas idle 6 jam, batas absolut 12 jam, dan kuota maksimal 2 perangkat per akun.
 */

import crypto from 'crypto';
import { executeQuery, runTransaction } from '../db/database';
import { SettingService } from './settingService';
import { UserProfile, normalizeUserRole, sanitizeClientIp } from './authService';
import { ActivityLogService } from './activityLogService';
import { getErrorMessage } from '../utils/errorUtils';
import { parseToDate, toMysqlUtcSeconds } from '../utils/timezone';
import { FeaturePermissionsMap, parseFeaturePermissions } from '../utils/permissions';

export interface SessionRecord {
  id: string;
  user_id: string;
  refresh_hash: string;
  access_token_hash?: string | null;
  device_id_hash: string;
  user_agent: string;
  ip: string;
  dibuat_pada: string;
  aktivitas_terakhir: string;
  kedaluwarsa_mutlak: string;
  dicabut_pada: string | null;
}

export interface PublicSessionSummary {
  id: string;
  user_agent: string;
  ip: string;
  dibuat_pada: string;
  aktivitas_terakhir: string;
  kedaluwarsa_mutlak: string;
  is_current: boolean;
}

interface SessionWithUserRow extends SessionRecord {
  username: string;
  name: string;
  email: string;
  role: string;
  department: string;
  phone: string;
  status: string;
  feature_permissions?: string | FeaturePermissionsMap | null;
}

interface DbUpdateResult {
  affectedRows?: number;
}

export class SessionService {
  /**
   * Helper hash SHA-256 untuk token dan device ID
   */
  private static hashToken(token: string): string {
    return crypto.createHash('sha256').update(token.trim()).digest('hex');
  }

  /**
   * Perbandingan hash waktu-konstan untuk mencegah timing attack
   */
  private static safeEqualHex(a: string | null | undefined, b: string | null | undefined): boolean {
    if (!a || !b) return false;
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  /**
   * Mengambil batas TTL dari tabel pengaturan dengan nilai aman
   */
  static async getPolicy(): Promise<{
    accessTtlSeconds: number;
    idleTimeoutMinutes: number;
    absoluteTimeoutHours: number;
    maxSessionsPerAccount: number;
  }> {
    const rawAccess = await SettingService.getInt('ACCESS_TOKEN_TTL_DETIK');
    const rawIdle = await SettingService.getInt('IDLE_TIMEOUT_MENIT');
    const rawAbs = await SettingService.getInt('ABSOLUTE_TIMEOUT_JAM');
    const rawMax = await SettingService.getInt('MAX_SESI_PER_AKUN');

    return {
      accessTtlSeconds: Number.isFinite(rawAccess) && rawAccess > 0 ? rawAccess : 900,
      idleTimeoutMinutes: Number.isFinite(rawIdle) && rawIdle > 0 ? rawIdle : 360,
      absoluteTimeoutHours: Number.isFinite(rawAbs) && rawAbs > 0 ? rawAbs : 12,
      maxSessionsPerAccount: Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 2
    };
  }

  /**
   * Membuat sesi server baru saat login berhasil
   */
  static async createSession(
    user: UserProfile,
    clientIp: string,
    userAgent: string,
    existingDeviceId?: string
  ): Promise<{
    sessionId: string;
    accessToken: string;
    refreshToken: string;
    deviceId: string;
    expiresInSeconds: number;
    refreshExpiresInSeconds: number;
    absoluteExpiry: string;
  }> {
    const policy = await this.getPolicy();

    // 1. Cabut sesi paling lama tidak aktif bila melebihi kuota MAX_SESI_PER_AKUN (default: 2 perangkat)
    const activeSessions = await executeQuery<SessionRecord>(
      `SELECT id, dibuat_pada, aktivitas_terakhir, kedaluwarsa_mutlak FROM sesi WHERE user_id = ? AND dicabut_pada IS NULL ORDER BY aktivitas_terakhir ASC`,
      [user.id]
    );

    const nowMs = Date.now();
    const stillValidSessions: SessionRecord[] = [];
    for (const s of activeSessions) {
      const exp = parseToDate(s.kedaluwarsa_mutlak);
      const last = parseToDate(s.aktivitas_terakhir);
      const isExpired =
        !exp ||
        exp.getTime() < nowMs ||
        (last && nowMs - last.getTime() > policy.idleTimeoutMinutes * 60 * 1000);
      if (isExpired) {
        await executeQuery('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [s.id]);
      } else {
        stillValidSessions.push(s);
      }
    }

    if (stillValidSessions.length >= policy.maxSessionsPerAccount) {
      const sessionsToRevoke = stillValidSessions.slice(
        0,
        stillValidSessions.length - policy.maxSessionsPerAccount + 1
      );
      for (const s of sessionsToRevoke) {
        await executeQuery('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [s.id]);
        try {
          await ActivityLogService.recordActivity({
            aksi: 'cabut_sesi_otomatis',
            pelaku_id: user.id,
            catatan: `Sesi ${s.id} dicabut otomatis karena batas maksimal ${policy.maxSessionsPerAccount} perangkat per akun.`
          });
        } catch (auditErr: unknown) {
          console.warn('[SessionService] Peringatan gagal mencatat log pencabutan sesi otomatis:', getErrorMessage(auditErr));
        }
      }
    }

    // 2. Buat ID Sesi baru, Token Akses penuh, Token Refresh, dan Device ID
    const sessionId = `ses-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const accessToken = `${sessionId}.${crypto.randomBytes(24).toString('hex')}`;
    const refreshToken = crypto.randomBytes(32).toString('hex');
    const deviceId = existingDeviceId && existingDeviceId.length >= 16
      ? existingDeviceId
      : crypto.randomBytes(16).toString('hex');

    const refreshHash = this.hashToken(refreshToken);
    const accessTokenHash = this.hashToken(accessToken);
    const deviceHash = this.hashToken(deviceId);
    const safeIp = sanitizeClientIp(clientIp);
    const refreshExpiresInSeconds = policy.absoluteTimeoutHours * 3600;
    const expiryDate = new Date(Date.now() + refreshExpiresInSeconds * 1000);
    const kedaluwarsaMutlakSql = toMysqlUtcSeconds(expiryDate);

    // 3. Simpan ke tabel sesi (format tanggal UTC SQL ketat + hash penuh + IP <= 45 karakter)
    await executeQuery(
      `INSERT INTO sesi (id, user_id, refresh_hash, access_token_hash, device_id_hash, user_agent, ip, dibuat_pada, aktivitas_terakhir, kedaluwarsa_mutlak)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), ?)`,
      [sessionId, user.id, refreshHash, accessTokenHash, deviceHash, userAgent || 'Unknown', safeIp, kedaluwarsaMutlakSql]
    );

    // 4. Catat aktivitas login (non-blocking bila audit bermasalah)
    try {
      await ActivityLogService.recordActivity({
        aksi: 'login',
        pelaku_id: user.id,
        catatan: `Login pengguna ${user.username} (Peran: ${user.role}) dari IP ${safeIp}`
      });
    } catch (auditErr: unknown) {
      console.warn('[SessionService] Peringatan gagal mencatat aktivitas login ke ledger transaksi:', getErrorMessage(auditErr));
    }

    return {
      sessionId,
      accessToken,
      refreshToken,
      deviceId,
      expiresInSeconds: Math.min(policy.accessTtlSeconds, refreshExpiresInSeconds),
      refreshExpiresInSeconds,
      absoluteExpiry: expiryDate.toISOString()
    };
  }

  /**
   * Memvalidasi token sesi penuh (sessionId.secret), device ID wajib, idle 6 jam, dan absolut 12 jam
   */
  static async validateSession(
    token: string,
    deviceId?: string
  ): Promise<{
    valid: boolean;
    user?: UserProfile;
    sessionId?: string;
    reason?: string;
    expiredCode?: 'INVALID_TOKEN' | 'REVOKED' | 'ABSOLUTE_EXPIRED' | 'IDLE_EXPIRED' | 'DEVICE_MISMATCH' | 'INACTIVE_ACCOUNT';
  }> {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      return { valid: false, reason: 'Format token akses tidak valid.', expiredCode: 'INVALID_TOKEN' };
    }

    const sessionId = token.split('.')[0].trim();
    if (!sessionId) {
      return { valid: false, reason: 'ID sesi tidak ditemukan pada token.', expiredCode: 'INVALID_TOKEN' };
    }

    const sessions = await executeQuery<SessionWithUserRow>(
      `SELECT s.*, u.username, u.name, u.email, u.role, u.department, u.phone, u.status, u.feature_permissions
       FROM sesi s
       JOIN users u ON s.user_id = u.id
       WHERE s.id = ?`,
      [sessionId]
    );

    if (!sessions || sessions.length === 0) {
      return { valid: false, reason: 'Sesi tidak ditemukan di server.', expiredCode: 'INVALID_TOKEN' };
    }

    const session = sessions[0];

    // Cek apakah sesi sudah dicabut
    if (session.dicabut_pada) {
      return { valid: false, reason: 'Sesi telah dicabut atau Anda sudah keluar.', expiredCode: 'REVOKED' };
    }

    // Verifikasi hash rahasia penuh access token dengan perbandingan waktu konstan
    if (!session.access_token_hash) {
      await executeQuery('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [session.id]);
      return { valid: false, reason: 'Sesi lama tidak lagi berlaku. Silakan login kembali.', expiredCode: 'INVALID_TOKEN' };
    }

    const providedAccessHash = this.hashToken(token);
    if (!this.safeEqualHex(providedAccessHash, session.access_token_hash)) {
      return { valid: false, reason: 'Token akses tidak cocok.', expiredCode: 'INVALID_TOKEN' };
    }

    // Wajibkan pengikatan perangkat (device_id_hash)
    if (!deviceId || deviceId.trim().length < 16) {
      return { valid: false, reason: 'Identitas perangkat tidak disertakan.', expiredCode: 'DEVICE_MISMATCH' };
    }

    const currentDeviceHash = this.hashToken(deviceId);
    if (!this.safeEqualHex(session.device_id_hash, currentDeviceHash)) {
      return { valid: false, reason: 'Identitas perangkat tidak cocok dengan sesi awal.', expiredCode: 'DEVICE_MISMATCH' };
    }

    // Cek status akun pengguna
    if (session.status !== 'ACTIVE') {
      return { valid: false, reason: `Akun berstatus ${session.status}.`, expiredCode: 'INACTIVE_ACCOUNT' };
    }

    const now = Date.now();
    const policy = await this.getPolicy();

    // Cek batas kedaluwarsa mutlak (ABSOLUTE_TIMEOUT_JAM)
    const expiryDate = parseToDate(session.kedaluwarsa_mutlak);
    if (!expiryDate || expiryDate.getTime() < now) {
      await executeQuery('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [session.id]);
      return {
        valid: false,
        reason: `Masa sesi maksimal ${policy.absoluteTimeoutHours} jam telah tercapai. Silakan login kembali.`,
        expiredCode: 'ABSOLUTE_EXPIRED'
      };
    }

    // Cek batas idle timeout (IDLE_TIMEOUT_MENIT)
    const lastActiveDate = parseToDate(session.aktivitas_terakhir);
    const lastActiveTime = lastActiveDate ? lastActiveDate.getTime() : now;
    if (now - lastActiveTime > policy.idleTimeoutMinutes * 60 * 1000) {
      await executeQuery('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [session.id]);
      const idleLabel = policy.idleTimeoutMinutes >= 60 && policy.idleTimeoutMinutes % 60 === 0
        ? `${policy.idleTimeoutMinutes / 60} jam`
        : `${policy.idleTimeoutMinutes} menit`;
      return {
        valid: false,
        reason: `Sesi berakhir karena tidak ada aktivitas selama ${idleLabel}. Silakan login kembali.`,
        expiredCode: 'IDLE_EXPIRED'
      };
    }

    // Perbarui aktivitas_terakhir (throttle per 30 detik untuk efisiensi kueri)
    if (now - lastActiveTime > 30000) {
      await executeQuery('UPDATE sesi SET aktivitas_terakhir = NOW() WHERE id = ?', [session.id]);
    }

    const user: UserProfile = {
      id: session.user_id,
      username: session.username,
      name: session.name,
      email: session.email,
      role: normalizeUserRole(session.role),
      department: session.department,
      phone: session.phone,
      status: session.status,
      feature_permissions: parseFeaturePermissions(session.feature_permissions)
    };

    return {
      valid: true,
      user,
      sessionId: session.id
    };
  }

  /**
   * Merotasi refresh token untuk mendapatkan access token baru (tanpa memperpanjang batas mutlak 12 jam)
   * Anti-Replay: Jika refresh token lama dicoba kembali, seluruh sesi user dicabut!
   */
  static async rotateRefreshToken(
    refreshToken: string,
    deviceId?: string,
    clientIp?: string,
    userAgent?: string
  ): Promise<{
    success: boolean;
    accessToken?: string;
    newRefreshToken?: string;
    accessExpiresInSeconds?: number;
    refreshExpiresInSeconds?: number;
    absoluteExpiry?: string;
    user?: UserProfile;
    message: string;
  }> {
    if (!refreshToken || !deviceId || deviceId.trim().length < 16) {
      return {
        success: false,
        message: 'Refresh token atau identitas perangkat tidak lengkap. Silakan login kembali.'
      };
    }

    const refreshHash = this.hashToken(refreshToken);
    const deviceHash = this.hashToken(deviceId);
    const policy = await this.getPolicy();

    return await runTransaction(async (conn) => {
      const rows = await conn.query<SessionWithUserRow[] | { rows?: SessionWithUserRow[] }>(
        `SELECT s.*, u.username, u.name, u.email, u.role, u.department, u.phone, u.status, u.feature_permissions
         FROM sesi s
         JOIN users u ON s.user_id = u.id
         WHERE s.refresh_hash = ?`,
        [refreshHash]
      );

      const sessions = Array.isArray(rows) ? rows : rows.rows || [];
      if (!sessions || sessions.length === 0) {
        return {
          success: false,
          message: 'Refresh token tidak sah atau sudah kedaluwarsa. Silakan login kembali.'
        };
      }

      const session = sessions[0];

      // Deteksi token reuse pada sesi yang sudah dicabut
      if (session.dicabut_pada) {
        await conn.query('UPDATE sesi SET dicabut_pada = NOW() WHERE user_id = ?', [session.user_id]);
        await ActivityLogService.recordActivity({
          aksi: 'deteksi_token_reuse',
          pelaku_id: session.user_id,
          catatan: `PERINGATAN KEAMANAN: Upaya pemakaian ulang refresh token lama terdeteksi dari IP ${sanitizeClientIp(clientIp || '')}. Seluruh sesi pengguna telah dicabut.`
        });
        return {
          success: false,
          message: 'Peringatan keamanan: Upaya pemakaian token lama terdeteksi. Seluruh sesi telah dicabut demi keamanan akun Anda.'
        };
      }

      // Wajib cocok device_id_hash
      if (!this.safeEqualHex(session.device_id_hash, deviceHash)) {
        return {
          success: false,
          message: 'Identitas perangkat tidak cocok. Silakan login kembali.'
        };
      }

      // Cek status akun
      if (session.status !== 'ACTIVE') {
        await conn.query('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [session.id]);
        return {
          success: false,
          message: `Akun berstatus ${session.status}. Silakan hubungi administrator.`
        };
      }

      const now = Date.now();
      const expiryDate = parseToDate(session.kedaluwarsa_mutlak);
      if (!expiryDate || expiryDate.getTime() <= now) {
        await conn.query('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [session.id]);
        return {
          success: false,
          message: `Masa sesi maksimal ${policy.absoluteTimeoutHours} jam telah tercapai. Silakan login kembali.`
        };
      }

      const lastActiveDate = parseToDate(session.aktivitas_terakhir);
      if (lastActiveDate && now - lastActiveDate.getTime() > policy.idleTimeoutMinutes * 60 * 1000) {
        await conn.query('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [session.id]);
        const idleLabel = policy.idleTimeoutMinutes >= 60 && policy.idleTimeoutMinutes % 60 === 0
          ? `${policy.idleTimeoutMinutes / 60} jam`
          : `${policy.idleTimeoutMinutes} menit`;
        return {
          success: false,
          message: `Sesi berakhir karena tidak ada aktivitas selama ${idleLabel}. Silakan login kembali.`
        };
      }

      // Rotasi refresh token & access token baru (batas kedaluwarsa_mutlak tetap sama)
      const newRefreshToken = crypto.randomBytes(32).toString('hex');
      const newRefreshHash = this.hashToken(newRefreshToken);
      const newAccessToken = `${session.id}.${crypto.randomBytes(24).toString('hex')}`;
      const newAccessTokenHash = this.hashToken(newAccessToken);
      const safeIp = clientIp ? sanitizeClientIp(clientIp) : sanitizeClientIp(session.ip);

      await conn.query(
        `UPDATE sesi SET refresh_hash = ?, access_token_hash = ?, aktivitas_terakhir = NOW(), ip = ?, user_agent = ? WHERE id = ?`,
        [newRefreshHash, newAccessTokenHash, safeIp, userAgent || session.user_agent, session.id]
      );

      const remainingSeconds = Math.max(1, Math.floor((expiryDate.getTime() - now) / 1000));
      const accessExpiresInSeconds = Math.min(policy.accessTtlSeconds, remainingSeconds);

      const user: UserProfile = {
        id: session.user_id,
        username: session.username,
        name: session.name,
        email: session.email,
        role: normalizeUserRole(session.role),
        department: session.department,
        phone: session.phone,
        status: session.status,
        feature_permissions: parseFeaturePermissions(session.feature_permissions)
      };

      return {
        success: true,
        accessToken: newAccessToken,
        newRefreshToken,
        accessExpiresInSeconds,
        refreshExpiresInSeconds: remainingSeconds,
        absoluteExpiry: expiryDate.toISOString(),
        user,
        message: 'Token berhasil dirotasi.'
      };
    });
  }

  /**
   * Mengambil daftar sesi aktif milik pengguna (tanpa membocorkan hash token atau device hash)
   */
  static async listActiveSessions(
    userId: string,
    currentSessionId?: string
  ): Promise<PublicSessionSummary[]> {
    const policy = await this.getPolicy();
    const rows = await executeQuery<SessionRecord>(
      `SELECT id, user_agent, ip, dibuat_pada, aktivitas_terakhir, kedaluwarsa_mutlak
       FROM sesi
       WHERE user_id = ? AND dicabut_pada IS NULL
       ORDER BY aktivitas_terakhir DESC`,
      [userId]
    );

    const now = Date.now();
    const active: PublicSessionSummary[] = [];
    for (const s of rows || []) {
      const exp = parseToDate(s.kedaluwarsa_mutlak);
      const last = parseToDate(s.aktivitas_terakhir);
      const isExpired =
        !exp ||
        exp.getTime() <= now ||
        (last && now - last.getTime() > policy.idleTimeoutMinutes * 60 * 1000);
      if (isExpired) {
        await executeQuery('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [s.id]);
        continue;
      }
      active.push({
        id: s.id,
        user_agent: s.user_agent || 'Perangkat tidak diketahui',
        ip: s.ip || '-',
        dibuat_pada: parseToDate(s.dibuat_pada)?.toISOString() || String(s.dibuat_pada),
        aktivitas_terakhir: last?.toISOString() || String(s.aktivitas_terakhir),
        kedaluwarsa_mutlak: exp.toISOString(),
        is_current: Boolean(currentSessionId && s.id === currentSessionId)
      });
    }

    return active;
  }

  /**
   * Menutup sesi (Logout)
   */
  static async revokeSession(sessionId: string, userId?: string): Promise<void> {
    await executeQuery('UPDATE sesi SET dicabut_pada = NOW() WHERE id = ?', [sessionId]);
    if (userId) {
      try {
        await ActivityLogService.recordActivity({
          aksi: 'logout',
          pelaku_id: userId,
          catatan: `Pengguna logout (Sesi ${sessionId} dicabut)`
        });
      } catch (auditErr: unknown) {
        console.warn('[SessionService] Peringatan gagal mencatat aktivitas logout:', getErrorMessage(auditErr));
      }
    }
  }

  /**
   * Pengguna mencabut satu sesi miliknya sendiri (validasi kepemilikan wajib)
   */
  static async revokeOwnSession(sessionId: string, userId: string): Promise<boolean> {
    const result = (await executeQuery<never>(
      'UPDATE sesi SET dicabut_pada = NOW() WHERE id = ? AND user_id = ? AND dicabut_pada IS NULL',
      [sessionId, userId]
    )) as unknown as DbUpdateResult;
    const affected = result?.affectedRows || 0;
    if (affected > 0) {
      try {
        await ActivityLogService.recordActivity({
          aksi: 'cabut_sesi_mandiri',
          pelaku_id: userId,
          catatan: `Pengguna mencabut sesi perangkat ${sessionId}`
        });
      } catch (auditErr: unknown) {
        console.warn('[SessionService] Peringatan gagal mencatat cabut sesi mandiri:', getErrorMessage(auditErr));
      }
    }
    return affected > 0;
  }

  /**
   * Pengguna mencabut seluruh sesi miliknya (opsional mempertahankan sesi perangkat saat ini)
   */
  static async revokeOwnAllSessions(userId: string, keepSessionId?: string): Promise<number> {
    const result = keepSessionId
      ? ((await executeQuery<never>(
          'UPDATE sesi SET dicabut_pada = NOW() WHERE user_id = ? AND id <> ? AND dicabut_pada IS NULL',
          [userId, keepSessionId]
        )) as unknown as DbUpdateResult)
      : ((await executeQuery<never>(
          'UPDATE sesi SET dicabut_pada = NOW() WHERE user_id = ? AND dicabut_pada IS NULL',
          [userId]
        )) as unknown as DbUpdateResult);
    const affected = result?.affectedRows || 0;
    try {
      await ActivityLogService.recordActivity({
        aksi: 'cabut_seluruh_sesi_mandiri',
        pelaku_id: userId,
        catatan: keepSessionId
          ? `Pengguna mencabut ${affected} sesi di perangkat lain.`
          : `Pengguna keluar dari seluruh perangkat (${affected} sesi dicabut).`
      });
    } catch (auditErr: unknown) {
      console.warn('[SessionService] Peringatan gagal mencatat cabut seluruh sesi mandiri:', getErrorMessage(auditErr));
    }
    return affected;
  }

  /**
   * Admin/Developer mencabut satu sesi tertentu milik akun target
   */
  static async revokeUserSessionByAdmin(
    sessionId: string,
    targetUserId: string,
    performedBy: string
  ): Promise<boolean> {
    const result = (await executeQuery<never>(
      'UPDATE sesi SET dicabut_pada = NOW() WHERE id = ? AND user_id = ? AND dicabut_pada IS NULL',
      [sessionId, targetUserId]
    )) as unknown as DbUpdateResult;
    const affected = result?.affectedRows || 0;
    if (affected > 0) {
      try {
        await ActivityLogService.recordActivity({
          aksi: 'cabut_sesi_admin',
          pelaku_id: performedBy,
          catatan: `Administrator mencabut sesi ${sessionId} milik pengguna ID: ${targetUserId}`
        });
      } catch (auditErr: unknown) {
        console.warn('[SessionService] Peringatan gagal mencatat cabut sesi admin:', getErrorMessage(auditErr));
      }
    }
    return affected > 0;
  }

  /**
   * Memaksa cabut seluruh sesi akun tertentu (Admin/Developer Force Logout)
   */
  static async revokeAllUserSessions(targetUserId: string, performedBy: string): Promise<number> {
    const result = (await executeQuery<never>(
      'UPDATE sesi SET dicabut_pada = NOW() WHERE user_id = ? AND dicabut_pada IS NULL',
      [targetUserId]
    )) as unknown as DbUpdateResult;

    try {
      await ActivityLogService.recordActivity({
        aksi: 'cabut_seluruh_sesi_admin',
        pelaku_id: performedBy,
        catatan: `Administrator mencabut paksa seluruh sesi pengguna ID: ${targetUserId}`
      });
    } catch (auditErr: unknown) {
      console.warn('[SessionService] Peringatan gagal mencatat cabut seluruh sesi admin:', getErrorMessage(auditErr));
    }

    return result.affectedRows || 0;
  }
}
