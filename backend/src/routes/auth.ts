/**
 * Auth Router (Server-Authoritative Endpoints)
 * FieldOps IT Inventory Rebuild
 */

import express from 'express';
import { AuthService, normalizeUserRole, sanitizeClientIp } from '../services/authService';
import { AuthenticatedRequest, requireAuth, requireFeature, requireRole, parseCookies } from '../middleware/authMiddleware';
import { SessionService } from '../services/sessionService';
import { ConfirmationService } from '../services/confirmationService';
import { SettingService } from '../services/settingService';
import { ActivityLogService, UserActivityCategory } from '../services/activityLogService';
import { TrashService } from '../services/trashService';
import { executeQuery } from '../db/database';
import { createRateLimiter } from '../middleware/rateLimitMiddleware';
import { getErrorMessage } from '../utils/errorUtils';
import {
  FEATURE_CATALOG,
  FeaturePermissionsMap,
  isDeveloperRole,
  normalizeRole,
  parseFeaturePermissions
} from '../utils/permissions';
import { PasswordResetService, UNIFORM_OTP_REQUEST_MESSAGE } from '../services/passwordResetService';
import { normalizeWhatsAppPhone } from '../utils/phoneUtils';

interface AuthUserRow {
  id: string;
  username: string;
  name: string;
  email: string;
  role: string;
  department: string;
  phone?: string | null;
  status: string;
  feature_permissions?: string | FeaturePermissionsMap | null;
  created_at?: string;
}

const router = express.Router();

// Rate limiter untuk proteksi DoS pada komputasi berat PBKDF2 (10 percobaan per 5 menit)
const loginRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'auth_login',
  message: 'Terlalu banyak percobaan masuk dari IP ini. Demi keamanan sistem inventaris, silakan tunggu 5 menit sebelum mencoba kembali.'
});

// Pelindung banjir IP lapisan luar (batas utama per akun dihitung ketat di database)
const otpRequestRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'auth_otp_req',
  message: UNIFORM_OTP_REQUEST_MESSAGE
});

const resetPasswordRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'auth_reset_pwd',
  message: 'Terlalu banyak percobaan reset kata sandi dari jaringan ini. Tunggu beberapa saat lalu coba lagi.'
});

const otpStatusRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 120,
  keyPrefix: 'auth_otp_status',
  message: 'Terlalu banyak pengecekan status pengiriman OTP.'
});

function isHttpsRequest(req: express.Request): boolean {
  if (req.secure) return true;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return forwardedProto === 'https';
}

function isCrossSiteIframeRequest(req: express.Request): boolean {
  const embedHeader = String(req.headers['x-fieldops-embed'] || '').trim();
  if (embedHeader === '1') return true;

  const secFetchDest = String(req.headers['sec-fetch-dest'] || '').trim().toLowerCase();
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (secFetchDest === 'iframe') return true;
  if (secFetchSite === 'cross-site') return true;

  const referer = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
  const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (referer && requestHost) {
    try {
      const refHost = new URL(referer).host.toLowerCase();
      if (refHost && refHost !== requestHost) return true;
    } catch {
      // Abaikan referer tidak valid
    }
  }
  return false;
}

function getCookieSecurityAttrs(req: express.Request): string {
  if (!isHttpsRequest(req)) {
    return 'HttpOnly; SameSite=Lax';
  }
  // Safari macOS dapat mengkarantina cookie CHIPS (Partitioned) saat navigasi first-party & popup Simpan Sandi.
  return isCrossSiteIframeRequest(req)
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; Secure; SameSite=Lax';
}

function buildSessionCookieHeaders(
  req: express.Request,
  params: {
    accessToken: string;
    refreshToken: string;
    accessMaxAge: number;
    refreshMaxAge: number;
    deviceId?: string;
  }
): string[] {
  const attrs = getCookieSecurityAttrs(req);
  const cookies = [
    `fieldops_access=${params.accessToken}; Path=/; ${attrs}; Max-Age=${Math.max(1, Math.floor(params.accessMaxAge))}`,
    `fieldops_refresh=${params.refreshToken}; Path=/; ${attrs}; Max-Age=${Math.max(1, Math.floor(params.refreshMaxAge))}`,
    // Bersihkan cookie duplikat lama bila masih tersimpan di browser
    `fieldops_session=; Path=/; ${attrs}; Max-Age=0`
  ];
  if (params.deviceId) {
    cookies.push(`fieldops_device=${params.deviceId}; Path=/; ${attrs}; Max-Age=${365 * 24 * 3600}`);
  }
  return cookies;
}

function clearSessionCookieHeaders(req: express.Request): string[] {
  const attrs = getCookieSecurityAttrs(req);
  const cookies = [
    `fieldops_access=; Path=/; ${attrs}; Max-Age=0`,
    `fieldops_refresh=; Path=/; ${attrs}; Max-Age=0`,
    `fieldops_session=; Path=/; ${attrs}; Max-Age=0`
  ];
  // Saat HTTPS, bersihkan juga varian atribut lain agar sisa cookie lama tidak saling bentrok di Safari
  if (isHttpsRequest(req)) {
    const altAttrs = attrs.includes('Partitioned')
      ? 'HttpOnly; Secure; SameSite=Lax'
      : 'HttpOnly; Secure; SameSite=None; Partitioned';
    cookies.push(
      `fieldops_access=; Path=/; ${altAttrs}; Max-Age=0`,
      `fieldops_refresh=; Path=/; ${altAttrs}; Max-Age=0`,
      `fieldops_session=; Path=/; ${altAttrs}; Max-Age=0`
    );
  }
  return cookies;
}

/**
 * POST /api/auth/login
 * Memverifikasi username dan password di backend, mengeluarkan cookie httpOnly v2 (access, refresh, device)
 */
router.post('/login', loginRateLimiter, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username dan kata sandi wajib diisi.'
      });
    }

    const clientIp = sanitizeClientIp((req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1');
    const userAgent = req.headers['user-agent'] || 'Unknown Client';

    const result = await AuthService.login(String(username).trim(), String(password), clientIp, userAgent);

    if (!result.success || !result.user) {
      return res.status(401).json({
        success: false,
        message: result.message
      });
    }

    const cookies = parseCookies(req.headers.cookie);
    const clientDeviceId = cookies['fieldops_device'];

    // Buat Sesi Server dengan Token Akses 15 menit, Rotasi Refresh Token, & Device ID wajib
    const sessionRes = await SessionService.createSession(
      result.user,
      clientIp,
      userAgent,
      clientDeviceId
    );

    res.setHeader(
      'Set-Cookie',
      buildSessionCookieHeaders(req, {
        accessToken: sessionRes.accessToken,
        refreshToken: sessionRes.refreshToken,
        deviceId: sessionRes.deviceId,
        accessMaxAge: sessionRes.expiresInSeconds,
        refreshMaxAge: sessionRes.refreshExpiresInSeconds
      })
    );

    // Jangan pernah mengirim token mentah di body JSON respons
    return res.json({
      success: true,
      message: 'Login berhasil.',
      user: result.user,
      expiresInSeconds: sessionRes.expiresInSeconds,
      absoluteExpiry: sessionRes.absoluteExpiry
    });
  } catch (err: unknown) {
    console.error('[Auth Login Error]:', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan sistem saat proses autentikasi.' });
  }
});

/**
 * POST /api/auth/register
 * Pendaftaran mandiri dari halaman login dinonaktifkan (v1.2.8).
 * Akun baru hanya dapat dibuat dari dalam sistem oleh Developer/Admin atau via terminal server (npm run setup:admin).
 */
router.post('/register', async (_req: express.Request, res: express.Response) => {
  return res.status(403).json({
    success: false,
    message: 'Pendaftaran akun mandiri dari halaman login telah ditutup. Akun hanya dapat dibuat dari dalam sistem oleh Developer/Admin atau melalui terminal server (npm run setup:admin).'
  });
});

/**
 * GET /api/auth/me
 * Mengambil profil pengguna aktif dari sesi terverifikasi server (status 200 bila belum login untuk kebersihan konsol)
 */
router.get('/me', (req: AuthenticatedRequest, res: express.Response) => {
  if (!req.user) {
    return res.status(200).json({
      success: false,
      user: null,
      reason: req.authExpiredReason || undefined,
      code: req.authExpiredCode || undefined
    });
  }
  return res.json({
    success: true,
    user: req.user
  });
});

/**
 * POST /api/auth/refresh
 * Merotasi refresh token dari cookie HttpOnly untuk memperpanjang access token (Anti-Replay)
 */
router.post('/refresh', async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const refreshToken = cookies['fieldops_refresh'];
    const deviceId = cookies['fieldops_device'];
    const clientIp = sanitizeClientIp((req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1');
    const userAgent = req.headers['user-agent'] || 'Unknown Client';

    if (!refreshToken || !deviceId) {
      res.setHeader('Set-Cookie', clearSessionCookieHeaders(req));
      return res.status(401).json({
        success: false,
        message: 'Sesi telah berakhir. Silakan masuk kembali.'
      });
    }

    const result = await SessionService.rotateRefreshToken(refreshToken, deviceId, clientIp, userAgent);

    if (!result.success || !result.accessToken || !result.newRefreshToken) {
      res.setHeader('Set-Cookie', clearSessionCookieHeaders(req));
      return res.status(401).json({ success: false, message: result.message });
    }

    res.setHeader(
      'Set-Cookie',
      buildSessionCookieHeaders(req, {
        accessToken: result.accessToken,
        refreshToken: result.newRefreshToken,
        accessMaxAge: result.accessExpiresInSeconds || 900,
        refreshMaxAge: result.refreshExpiresInSeconds || 3600
      })
    );

    return res.json({
      success: true,
      message: 'Token berhasil dirotasi.',
      user: result.user,
      expiresInSeconds: result.accessExpiresInSeconds,
      absoluteExpiry: result.absoluteExpiry
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/logout
 * Menghapus sesi dari database dan mereset seluruh cookie
 */
router.post('/logout', async (req: AuthenticatedRequest, res: express.Response) => {
  if (req.sessionId) {
    await SessionService.revokeSession(req.sessionId, req.user?.id);
    await AuthService.logout(req.sessionId);
  }

  res.setHeader('Set-Cookie', clearSessionCookieHeaders(req));

  return res.json({
    success: true,
    message: 'Logout berhasil. Sesi telah dimusnahkan.'
  });
});

/**
 * GET /api/auth/sessions
 * Daftar perangkat/sesi aktif milik pengguna saat ini
 */
router.get('/sessions', requireAuth, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const policy = await SessionService.getPolicy();
    const sessions = await SessionService.listActiveSessions(req.user!.id, req.sessionId);
    return res.json({
      success: true,
      sessions,
      policy: {
        idleTimeoutMinutes: policy.idleTimeoutMinutes,
        absoluteTimeoutHours: policy.absoluteTimeoutHours,
        maxSessionsPerAccount: policy.maxSessionsPerAccount
      }
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * DELETE /api/auth/sessions/:sessionId
 * Mencabut satu sesi milik pengguna saat ini
 */
router.delete('/sessions/:sessionId', requireAuth, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const targetSessionId = String(req.params.sessionId || '').trim();
    if (!targetSessionId) {
      return res.status(400).json({ success: false, message: 'ID sesi tidak valid.' });
    }
    const revoked = await SessionService.revokeOwnSession(targetSessionId, req.user!.id);
    if (!revoked) {
      return res.status(404).json({ success: false, message: 'Sesi aktif tidak ditemukan atau sudah dicabut.' });
    }
    const isCurrent = targetSessionId === req.sessionId;
    if (isCurrent) {
      res.setHeader('Set-Cookie', clearSessionCookieHeaders(req));
    }
    return res.json({
      success: true,
      revokedCurrent: isCurrent,
      message: isCurrent
        ? 'Sesi perangkat ini berhasil ditutup.'
        : 'Sesi perangkat tersebut berhasil dicabut.'
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/sessions/revoke-all
 * Keluar dari seluruh perangkat (opsional pertahankan perangkat saat ini)
 */
router.post('/sessions/revoke-all', requireAuth, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const keepCurrent = Boolean(req.body?.keepCurrent);
    const revokedCount = await SessionService.revokeOwnAllSessions(
      req.user!.id,
      keepCurrent ? req.sessionId : undefined
    );
    if (!keepCurrent) {
      res.setHeader('Set-Cookie', clearSessionCookieHeaders(req));
    }
    return res.json({
      success: true,
      revokedCount,
      signedOut: !keepCurrent,
      message: keepCurrent
        ? `Berhasil mencabut ${revokedCount} sesi di perangkat lain.`
        : `Anda telah keluar dari seluruh perangkat (${revokedCount} sesi dicabut).`
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * GET /api/auth/actors
 * Daftar pengguna aktif untuk pilihan "Atas Nama" pada pencatatan mutasi (Developer & Admin)
 */
router.get('/actors', requireAuth, requireRole(['developer', 'admin']), async (_req, res) => {
  try {
    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'username' | 'name' | 'role' | 'department' | 'status'>>(
      'SELECT id, username, name, role, department, status FROM users ORDER BY name ASC'
    );
    const active = (users || [])
      .filter(u => u.status === 'ACTIVE')
      .map(u => ({
        ...u,
        role: normalizeUserRole(u.role)
      }));
    return res.json({ success: true, actors: active });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * GET /api/auth/users
 * Mendapatkan daftar seluruh pengguna (Akses: Developer & pengguna dengan izin users_manage)
 */
router.get('/users', requireAuth, requireFeature('users_manage'), async (_req, res) => {
  try {
    const users = await executeQuery<AuthUserRow>(
      'SELECT id, username, name, email, role, department, phone, status, feature_permissions, created_at FROM users ORDER BY created_at DESC'
    );
    const normalized = (users || []).map((u) => ({
      ...u,
      role: normalizeUserRole(u.role),
      feature_permissions: parseFeaturePermissions(u.feature_permissions)
    }));
    return res.json({ success: true, users: normalized });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/users/:id/approve
 * Menyetujui akun baru (Admin terbatas hanya untuk akun role admin & technician)
 */
router.post('/users/:id/approve', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const userId = String(req.params.id);
    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'username' | 'name' | 'role' | 'status'>>(
      'SELECT id, username, name, role, status FROM users WHERE id = ?',
      [userId]
    );
    const targetUser = users && users[0];

    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    const targetRole = normalizeUserRole(targetUser.role);
    if (isDeveloperRole(targetRole) && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: 'Akses Ditolak: Admin hanya dapat menyetujui akun Admin dan Teknisi.'
      });
    }

    const requestedRoleRaw = req.body?.role ? String(req.body.role).trim().toLowerCase() : null;
    let finalRole = targetRole;
    if (requestedRoleRaw) {
      if ((requestedRoleRaw === 'developer' || requestedRoleRaw === 'superadmin') && !isDeveloperRole(req.user?.role)) {
        return res.status(403).json({
          success: false,
          message: 'Akses Ditolak: Admin tidak dapat menaikkan peran akun menjadi Developer.'
        });
      }
      const nextRole = normalizeRole(requestedRoleRaw);
      finalRole = nextRole;
      await executeQuery('UPDATE users SET status = ?, role = ? WHERE id = ?', ['ACTIVE', nextRole, userId]);
    } else {
      await executeQuery('UPDATE users SET status = ? WHERE id = ?', ['ACTIVE', userId]);
    }

    try {
      await ActivityLogService.recordActivity({
        aksi: 'setujui_akun',
        pelaku_id: req.user!.id,
        catatan: `Menyetujui akun "@${targetUser.username}" (${targetUser.name}) menjadi AKTIF dengan peran ${finalRole}`
      });
    } catch {
      // Non-blocking audit log
    }

    return res.json({
      success: true,
      message: `Akun "${targetUser.username}" (${targetUser.name}) berhasil disetujui dan kini AKTIF.`
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/users/:id/reject
 * Menolak pendaftaran akun (Admin terbatas hanya untuk role admin & technician)
 */
router.post('/users/:id/reject', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const userId = String(req.params.id);
    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'username' | 'name' | 'role'>>(
      'SELECT id, username, name, role FROM users WHERE id = ?',
      [userId]
    );
    const targetUser = users && users[0];

    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    if (isDeveloperRole(targetUser.role) && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: 'Akses Ditolak: Hanya peran Developer yang dapat mengelola akun Developer.'
      });
    }

    await executeQuery('UPDATE users SET status = ? WHERE id = ?', ['REJECTED', userId]);

    try {
      await ActivityLogService.recordActivity({
        aksi: 'tolak_akun',
        pelaku_id: req.user!.id,
        catatan: `Menolak pendaftaran akun "@${targetUser.username}" (${targetUser.name})`
      });
    } catch {
      // Non-blocking audit log
    }

    return res.json({
      success: true,
      message: `Pendaftaran akun "${targetUser.username}" telah ditolak.`
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/users/:id/status
 * Memperbarui status akun (ACTIVE, SUSPENDED, PENDING_APPROVAL, REJECTED)
 */
router.post('/users/:id/status', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const userId = String(req.params.id);
    const { status } = req.body;

    if (!['ACTIVE', 'SUSPENDED', 'PENDING_APPROVAL', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status tidak valid.' });
    }

    if (req.user?.id === userId && status !== 'ACTIVE') {
      return res.status(400).json({ success: false, message: 'Dilarang menonaktifkan status akun Anda sendiri.' });
    }

    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'username' | 'role'>>(
      'SELECT id, username, role FROM users WHERE id = ?',
      [userId]
    );
    const target = users && users[0];
    if (!target) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    if (isDeveloperRole(target.role) && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: 'Akses Ditolak: Hanya peran Developer yang dapat mengubah status akun Developer.'
      });
    }

    await executeQuery('UPDATE users SET status = ? WHERE id = ?', [status, userId]);

    try {
      await ActivityLogService.recordActivity({
        aksi: 'ubah_status_akun',
        pelaku_id: req.user!.id,
        catatan: `Mengubah status akun "@${target.username}" menjadi ${status}`
      });
    } catch {
      // Non-blocking audit log
    }

    return res.json({
      success: true,
      message: `Status pengguna berhasil diperbarui menjadi ${status}.`
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * PUT /api/auth/users/:id/features
 * Mengatur akses fitur per akun menggunakan saklar ON/OFF (KHUSUS PERAN DEVELOPER!)
 */
router.put('/users/:id/features', requireAuth, requireRole(['developer']), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    if (!isDeveloperRole(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: 'Akses Ditolak: Fitur pengaturan akses per akun hanya dapat diakses oleh peran Developer.'
      });
    }

    const userId = String(req.params.id);
    const { featurePermissions, feature_permissions, resetToDefault } = req.body || {};
    const requestedMap = featurePermissions ?? feature_permissions;
    const isReset = Boolean(resetToDefault) || requestedMap === null;

    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'username' | 'name' | 'role'>>(
      'SELECT id, username, name, role FROM users WHERE id = ?',
      [userId]
    );
    const target = users && users[0];
    if (!target) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    if (isDeveloperRole(target.role)) {
      return res.status(400).json({
        success: false,
        message: 'Akun dengan peran Developer selalu memiliki akses penuh sistem dan tidak dibatasi per fitur.'
      });
    }

    let nextMap: FeaturePermissionsMap = {};
    if (!isReset && requestedMap && typeof requestedMap === 'object') {
      for (const def of FEATURE_CATALOG) {
        if (typeof (requestedMap as Record<string, unknown>)[def.key] === 'boolean') {
          nextMap[def.key] = Boolean((requestedMap as Record<string, boolean>)[def.key]);
        }
      }
    }

    const serialized = Object.keys(nextMap).length > 0 ? JSON.stringify(nextMap) : null;
    await executeQuery('UPDATE users SET feature_permissions = ? WHERE id = ?', [serialized, userId]);

    await ActivityLogService.recordActivity({
      aksi: 'ubah_akses_fitur',
      pelaku_id: req.user!.id,
      catatan: isReset
        ? `Reset akses fitur akun "@${target.username}" ke bawaan peran (${normalizeUserRole(target.role)})`
        : `Memperbarui saklar akses fitur akun "@${target.username}" (${Object.keys(nextMap).length} penyesuaian)`
    });

    return res.json({
      success: true,
      message: isReset
        ? `Akses fitur akun "@${target.username}" berhasil direset ke bawaan peran.`
        : `Akses fitur akun "@${target.username}" berhasil disimpan.`,
      feature_permissions: nextMap
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * DELETE /api/auth/users/:id
 * Menghapus akun pengguna (Developer: semua non-self; Admin: hanya admin & technician)
 */
router.delete('/users/:id', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const userId = String(req.params.id);

    if (req.user?.id === userId) {
      return res.status(400).json({ success: false, message: 'Dilarang menghapus akun Anda sendiri saat sedang login.' });
    }

    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'username' | 'role'>>(
      'SELECT id, username, role FROM users WHERE id = ?',
      [userId]
    );
    const target = users && users[0];
    if (!target) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    if (isDeveloperRole(target.role) && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Hanya peran Developer yang dapat mengelola akun Developer.' });
    }

    await executeQuery('DELETE FROM users WHERE id = ?', [userId]);

    try {
      await ActivityLogService.recordActivity({
        aksi: 'hapus_akun',
        pelaku_id: req.user!.id,
        catatan: `Menghapus permanen akun "@${target.username}" (peran: ${normalizeUserRole(target.role)})`
      });
    } catch {
      // Non-blocking audit log
    }

    return res.json({
      success: true,
      message: `Akun "${target.username}" berhasil dihapus secara permanen.`
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/users
 * Membuat akun pengguna baru dari dalam sistem (Admin terbatas membuat role admin & technician)
 */
router.post('/users', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const { username, name, email, role, department, phone, password, status, feature_permissions } = req.body;

    if (!username || !name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username, nama, email, dan kata sandi wajib diisi.'
      });
    }

    const cleanUsername = String(username).trim();
    const cleanEmail = String(email).trim();
    const normalizedPhone = normalizeWhatsAppPhone(phone);
    const rawRequestedRole = String(role || 'technician').trim().toLowerCase();

    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: 'Nomor WhatsApp wajib diisi dengan format yang valid (contoh: 081234567890 atau 6281234567890).'
      });
    }

    if ((rawRequestedRole === 'developer' || rawRequestedRole === 'superadmin') && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: 'Akses Ditolak: Admin hanya dapat membuat akun dengan peran Admin atau Teknisi.'
      });
    }

    const targetRole = normalizeRole(rawRequestedRole);

    const existing = await executeQuery<{ id: string }>('SELECT id FROM users WHERE username = ? OR email = ?', [cleanUsername, cleanEmail]);
    if (existing && existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Username "${cleanUsername}" atau email "${cleanEmail}" sudah digunakan.`
      });
    }

    const userId = `usr-${Date.now()}`;
    const { hash, salt } = AuthService.hashPassword(password);
    const initialStatus = ['ACTIVE', 'PENDING_APPROVAL'].includes(status) ? status : 'ACTIVE';
    const parsedFeatures = isDeveloperRole(req.user?.role) && targetRole !== 'developer'
      ? parseFeaturePermissions(feature_permissions)
      : {};

    await executeQuery(
      `INSERT INTO users (id, username, name, email, role, department, phone, password_hash, salt, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, cleanUsername, name.trim(), cleanEmail, targetRole, department || 'IT Operations', normalizedPhone, hash, salt, initialStatus]
    );

    if (Object.keys(parsedFeatures).length > 0) {
      await executeQuery('UPDATE users SET feature_permissions = ? WHERE id = ?', [JSON.stringify(parsedFeatures), userId]);
    }

    try {
      await ActivityLogService.recordActivity({
        aksi: 'buat_akun',
        pelaku_id: req.user!.id,
        catatan: `Membuat akun baru "@${cleanUsername}" (${name.trim()}) dengan peran ${targetRole} dan status ${initialStatus}`
      });
    } catch {
      // Non-blocking audit log
    }

    return res.json({
      success: true,
      message: `Akun "${cleanUsername}" (${targetRole}) berhasil dibuat.`,
      user: {
        id: userId,
        username: cleanUsername,
        name: name.trim(),
        email: cleanEmail,
        role: targetRole,
        department,
        phone: normalizedPhone,
        status: initialStatus,
        feature_permissions: parsedFeatures
      }
    });
  } catch (err: unknown) {
    console.error('[Create User Error]:', err);
    return res.status(500).json({ success: false, message: 'Gagal membuat akun pengguna.' });
  }
});

/**
 * POST /api/auth/reset-password/request
 * Meminta kode verifikasi 6 digit ke nomor WhatsApp yang tersimpan pada akun.
 * Selalu mengembalikan respons seragam (anti-enumerasi).
 */
router.post('/reset-password/request', otpRequestRateLimiter, async (req: express.Request, res: express.Response) => {
  try {
    const { username } = req.body as { username?: unknown };
    const clientIp = sanitizeClientIp((req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1');
    const result = await PasswordResetService.requestOtp({
      username: typeof username === 'string' ? username : '',
      requestIp: clientIp
    });
    return res.status(result.statusCode || 200).json({
      success: result.success,
      message: result.message,
      trackingId: result.trackingId
    });
  } catch (err: unknown) {
    console.error('[OTP Request Error]:', getErrorMessage(err));
    return res.status(200).json({
      success: true,
      message: UNIFORM_OTP_REQUEST_MESSAGE
    });
  }
});

/**
 * GET /api/auth/reset-password/status/:trackingId
 * Cek status pengiriman OTP sementara secara netral (tanpa membocorkan username/nomor/alasan internal).
 */
router.get('/reset-password/status/:trackingId', otpStatusRateLimiter, async (req: express.Request, res: express.Response) => {
  try {
    const trackingId = String(req.params.trackingId || '').trim();
    const status = await PasswordResetService.getOtpDeliveryStatus(trackingId);
    return res.status(200).json({
      success: true,
      state: status.state,
      message: status.message
    });
  } catch (err: unknown) {
    console.warn('[OTP Status Error]:', getErrorMessage(err));
    return res.status(200).json({
      success: true,
      state: 'neutral',
      message: UNIFORM_OTP_REQUEST_MESSAGE
    });
  }
});

/**
 * POST /api/auth/reset-password
 * Reset kata sandi mandiri menggunakan username, kode verifikasi OTP 6 digit, dan kata sandi baru.
 */
router.post('/reset-password', resetPasswordRateLimiter, async (req: express.Request, res: express.Response) => {
  try {
    const { username, otpCode, newPassword } = req.body as {
      username?: unknown;
      otpCode?: unknown;
      newPassword?: unknown;
    };

    const result = await PasswordResetService.verifyAndResetPassword({
      username: typeof username === 'string' ? username : '',
      otpCode: typeof otpCode === 'string' ? otpCode : '',
      newPassword: typeof newPassword === 'string' ? newPassword : ''
    });

    if (!result.success) {
      return res.status(result.statusCode).json({
        success: false,
        message: result.message
      });
    }

    return res.json({
      success: true,
      message: result.message
    });
  } catch (err: unknown) {
    console.error('[Reset Password Error]:', getErrorMessage(err));
    return res.status(500).json({ success: false, message: 'Gagal memperbarui kata sandi akun.' });
  }
});

/**
 * PATCH /api/auth/users/:id/phone
 * Memperbarui nomor WhatsApp terdaftar pada akun pengguna (Admin/Developer)
 */
router.patch('/users/:id/phone', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const userId = String(req.params.id);
    const { phone } = req.body as { phone?: unknown };
    const normalizedPhone = normalizeWhatsAppPhone(phone);

    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: 'Nomor WhatsApp wajib diisi dengan format yang valid (contoh: 081234567890 atau 6281234567890).'
      });
    }

    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'username' | 'name' | 'role' | 'phone'>>(
      'SELECT id, username, name, role, phone FROM users WHERE id = ?',
      [userId]
    );
    const target = users && users[0];

    if (!target) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    if (isDeveloperRole(target.role) && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: 'Hanya peran Developer yang dapat mengubah nomor WhatsApp akun Developer.'
      });
    }

    await executeQuery('UPDATE users SET phone = ? WHERE id = ?', [normalizedPhone, userId]);

    try {
      await ActivityLogService.recordActivity({
        aksi: 'ubah_nomor_wa',
        pelaku_id: req.user!.id,
        catatan: `Memperbarui nomor WhatsApp akun "@${target.username}" (${target.name})`
      });
    } catch {
      // Non-blocking audit log
    }

    return res.json({
      success: true,
      message: `Nomor WhatsApp akun "@${target.username}" berhasil diperbarui.`,
      phone: normalizedPhone
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/users/:id/reset-password
 * Reset kata sandi pengguna oleh Admin atau Developer dari Panel Manajemen Akun
 */
router.post('/users/:id/reset-password', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const userId = String(req.params.id);
    const { newPassword } = req.body;

    if (!newPassword || String(newPassword).trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Kata sandi baru wajib diisi.' });
    }

    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'username' | 'name' | 'role'>>(
      'SELECT id, username, name, role FROM users WHERE id = ?',
      [userId]
    );
    const target = users && users[0];

    if (!target) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    // Admin tidak boleh mereset password akun Developer
    if (isDeveloperRole(target.role) && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Hanya peran Developer yang dapat mereset kata sandi akun Developer.' });
    }

    const { hash, salt } = AuthService.hashPassword(String(newPassword).trim());

    await executeQuery('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?', [hash, salt, userId]);

    // Hapus sesi aktif pengguna agar wajib login ulang
    await executeQuery('DELETE FROM sessions WHERE user_id = ?', [userId]);
    await SessionService.revokeAllUserSessions(String(userId), req.user?.id || 'admin');

    try {
      await ActivityLogService.recordActivity({
        aksi: 'reset_sandi',
        pelaku_id: req.user!.id,
        catatan: `Mereset kata sandi akun "@${target.username}" (${target.name}) melalui panel Kelola User`
      });
    } catch {
      // Non-blocking audit log
    }

    return res.json({
      success: true,
      message: `Kata sandi akun "${target.username}" (${target.name}) berhasil direset!`
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/confirm-token
 * Menerbitkan token konfirmasi bertingkat sekali pakai (Tier 2 & 3 Server Enforcement)
 */
router.post('/confirm-token', requireAuth, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const { actionType, targetId, targetName, objectNameTyped, reauthPassword, lastLoginTime } = req.body;

    if (!actionType || !targetId) {
      return res.status(400).json({ success: false, message: 'actionType dan targetId wajib disertakan.' });
    }

    const result = await ConfirmationService.requestConfirmationToken({
      userId: req.user!.id,
      actionType,
      targetId,
      targetName,
      objectNameTyped,
      reauthPassword,
      lastLoginTime
    });

    return res.json(result);
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * GET /api/auth/users/:id/sessions
 * Melihat daftar sesi aktif milik pengguna tertentu (Akses: Developer & Admin dengan users_manage)
 */
router.get('/users/:id/sessions', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const targetUserId = String(req.params.id);
    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'role'>>(
      'SELECT id, role FROM users WHERE id = ?',
      [targetUserId]
    );
    const target = users && users[0];
    if (!target) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }
    if (isDeveloperRole(target.role) && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Hanya peran Developer yang dapat melihat sesi akun Developer.' });
    }

    const sessions = await SessionService.listActiveSessions(targetUserId, req.sessionId);
    const policy = await SessionService.getPolicy();
    return res.json({
      success: true,
      sessions,
      policy: {
        idleTimeoutMinutes: policy.idleTimeoutMinutes,
        absoluteTimeoutHours: policy.absoluteTimeoutHours,
        maxSessionsPerAccount: policy.maxSessionsPerAccount
      }
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * DELETE /api/auth/users/:id/sessions/:sessionId
 * Mencabut satu sesi tertentu milik pengguna lain (Akses: Developer & Admin dengan users_manage)
 */
router.delete('/users/:id/sessions/:sessionId', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const targetUserId = String(req.params.id);
    const targetSessionId = String(req.params.sessionId || '').trim();
    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'role'>>(
      'SELECT id, role FROM users WHERE id = ?',
      [targetUserId]
    );
    const target = users && users[0];
    if (!target) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }
    if (isDeveloperRole(target.role) && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Hanya peran Developer yang dapat mencabut sesi akun Developer.' });
    }

    const revoked = await SessionService.revokeUserSessionByAdmin(targetSessionId, targetUserId, req.user!.id);
    if (!revoked) {
      return res.status(404).json({ success: false, message: 'Sesi aktif tidak ditemukan atau sudah dicabut.' });
    }
    if (targetSessionId === req.sessionId) {
      res.setHeader('Set-Cookie', clearSessionCookieHeaders(req));
    }
    return res.json({
      success: true,
      message: 'Sesi perangkat pengguna berhasil dicabut.'
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/users/:id/revoke-sessions
 * Memaksa cabut seluruh sesi akun pengguna lain (Akses: Developer & Admin dengan users_manage)
 */
router.post('/users/:id/revoke-sessions', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const targetUserId = String(req.params.id);
    const users = await executeQuery<Pick<AuthUserRow, 'id' | 'role'>>(
      'SELECT id, role FROM users WHERE id = ?',
      [targetUserId]
    );
    const target = users && users[0];
    if (target && isDeveloperRole(target.role) && !isDeveloperRole(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Hanya peran Developer yang dapat mencabut sesi akun Developer.' });
    }

    const revokedCount = await SessionService.revokeAllUserSessions(targetUserId, req.user!.id);
    if (targetUserId === req.user?.id) {
      res.setHeader('Set-Cookie', clearSessionCookieHeaders(req));
    }
    return res.json({
      success: true,
      revokedCount,
      message: `Berhasil mencabut ${revokedCount} sesi aktif untuk pengguna tersebut.`
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * GET /api/auth/settings
 * Mengambil parameter konfigurasi sistem (pengaturan) - Akses Developer / Audit Keamanan
 */
router.get('/settings', requireAuth, requireFeature('security_audit'), async (_req, res) => {
  try {
    const settings = await SettingService.getAll();
    return res.json({ success: true, settings });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * PUT /api/auth/settings/:key
 * Memperbarui nilai parameter konfigurasi sistem
 */
router.put('/settings/:key', requireAuth, requireFeature('security_audit'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const key = String(req.params.key);
    const { value, keterangan } = req.body;

    if (value === undefined || value === null) {
      return res.status(400).json({ success: false, message: 'Nilai pengaturan wajib disertakan.' });
    }

    await SettingService.set(key, String(value), keterangan);
    await ActivityLogService.recordActivity({
      aksi: 'ubah_pengaturan',
      pelaku_id: req.user!.id,
      catatan: `Pengaturan "${key}" diperbarui menjadi "${value}"`
    });

    return res.json({ success: true, message: `Pengaturan "${key}" berhasil diperbarui.` });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * GET /api/auth/user-logs
 * Mengambil log aktivitas pengguna (login, logout, sesi, & manajemen akun)
 * Akses: Admin & Developer yang memiliki izin users_manage
 */
router.get('/user-logs', requireAuth, requireFeature('users_manage'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const rawCat = String(req.query.category || 'all').toLowerCase();
    const category: 'all' | UserActivityCategory =
      rawCat === 'auth' || rawCat === 'session' || rawCat === 'account' ? rawCat : 'all';
    const actorId = req.query.actorId ? String(req.query.actorId) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const dateFrom = req.query.dateFrom ? String(req.query.dateFrom) : undefined;
    const dateTo = req.query.dateTo ? String(req.query.dateTo) : undefined;
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
    const offset = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;

    const logs = await ActivityLogService.getUserActivityLogs({
      category,
      actorId,
      search,
      dateFrom,
      dateTo,
      limit,
      offset
    });

    return res.json({ success: true, logs });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * GET /api/auth/activity-logs
 * Mengambil log transaksi & mutasi dengan ID Aktivitas (AKT-YYYYMMDD-NNNN)
 */
router.get('/activity-logs', requireAuth, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const { action, actorId, dateFrom, dateTo, limit, offset } = req.query;

    const logs = await ActivityLogService.getLogs({
      action: action as string,
      actorId: actorId as string,
      dateFrom: dateFrom as string,
      dateTo: dateTo as string,
      limit: limit ? parseInt(limit as string, 10) : 50,
      offset: offset ? parseInt(offset as string, 10) : 0
    });

    return res.json({ success: true, logs });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * GET /api/auth/activity-logs/:id/details
 * Mengambil detail item dalam transaksi log
 */
router.get('/activity-logs/:id/details', requireAuth, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const id = String(req.params.id);
    const details = await ActivityLogService.getActivityDetails(id);
    return res.json({ success: true, details });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * GET /api/auth/trash
 * Mengambil daftar data di tempat sampah (retensi 14 hari)
 */
router.get('/trash', requireAuth, requireFeature('security_audit'), async (_req, res) => {
  try {
    const list = await TrashService.listTrash();
    return res.json({ success: true, trash: list });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

/**
 * POST /api/auth/trash/purge
 * Menjalankan pembersihan sampah yang telah melewati masa retensi 14 hari
 */
router.post('/trash/purge', requireAuth, requireFeature('security_audit'), async (_req, res) => {
  try {
    const result = await TrashService.purgeExpiredTrash();
    return res.json({ success: true, purgedCount: result.purgedCount });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

export default router;
