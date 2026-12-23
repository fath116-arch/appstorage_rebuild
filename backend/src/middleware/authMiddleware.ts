/**
 * Authentication, Origin Protection & RBAC Middleware
 * FieldOps IT Inventory v1.4.2
 */

import { Request, Response, NextFunction } from 'express';
import { UserProfile } from '../services/authService';
import { SessionService } from '../services/sessionService';
import { ConfirmationService } from '../services/confirmationService';
import { FeatureKey, isFeatureEnabled, isRoleAllowed, UserRole } from '../utils/permissions';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  sessionId?: string;
  deviceId?: string;
  authSource?: 'cookie' | 'bearer';
  authExpiredReason?: string;
  authExpiredCode?: string;
}

/**
 * Helper untuk parsing cookie tanpa dependensi tambahan
 */
export function parseCookies(cookieHeader?: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  cookieHeader.split(';').forEach(cookie => {
    const parts = cookie.split('=');
    const name = parts[0]?.trim();
    if (name) {
      try {
        cookies[name] = decodeURIComponent(parts.slice(1).join('=').trim());
      } catch {
        cookies[name] = parts.slice(1).join('=').trim();
      }
    }
  });

  return cookies;
}

/**
 * Mengekstrak host dari header Origin/Referer secara aman
 */
function extractHostFromUrl(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Middleware proteksi asal permintaan (Origin/CSRF) untuk mutasi berbasis cookie
 */
export function verifyCookieOrigin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return next();
  }

  // Lewati endpoint integrasi eksternal yang menggunakan API Key
  if (req.path.startsWith('/api/tickets') || req.path.startsWith('/api/integrasi/ticket')) {
    return next();
  }

  const cookies = parseCookies(req.headers.cookie);
  const hasSessionCookie = Boolean(cookies['fieldops_access'] || cookies['fieldops_refresh']);
  const isLoginOrRefresh = req.path === '/api/auth/login' || req.path === '/api/auth/refresh';
  if (!hasSessionCookie && !isLoginOrRefresh) {
    return next();
  }

  const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
  const customHeader = req.headers['x-requested-with'];

  if (originHeader) {
    const originHost = extractHostFromUrl(originHeader);
    if (!originHost || !requestHost || originHost !== requestHost) {
      res.locals.integrationLogEvent = 'AUTH_FAILED';
      res.locals.integrationLogLevel = 'WARN';
      res.locals.integrationLogMessage = 'Permintaan ditolak (Origin tidak valid).';
      return res.status(403).json({
        success: false,
        message: 'Permintaan ditolak karena asal permintaan tidak valid.'
      });
    }
    return next();
  }

  if (refererHeader) {
    const refererHost = extractHostFromUrl(refererHeader);
    if (!refererHost || !requestHost || refererHost !== requestHost) {
      res.locals.integrationLogEvent = 'AUTH_FAILED';
      res.locals.integrationLogLevel = 'WARN';
      res.locals.integrationLogMessage = 'Permintaan ditolak (Referer tidak valid).';
      return res.status(403).json({
        success: false,
        message: 'Permintaan ditolak karena rujukan asal tidak valid.'
      });
    }
    return next();
  }

  // Bila browser/klien tidak mengirim Origin maupun Referer, wajibkan header kustom aplikasi
  if (hasSessionCookie && !customHeader && !req.headers.authorization) {
    res.locals.integrationLogEvent = 'AUTH_FAILED';
    res.locals.integrationLogLevel = 'WARN';
    res.locals.integrationLogMessage = 'Permintaan ditolak (header verifikasi CSRF tidak ditemukan).';
    return res.status(403).json({
      success: false,
      message: 'Permintaan ditolak: header verifikasi permintaan tidak ditemukan.'
    });
  }

  return next();
}

/**
 * Middleware untuk mengekstrak dan memvalidasi sesi server dari Cookie HttpOnly (atau Header Bearer + Device ID)
 */
export async function authenticate(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const cookies = parseCookies(req.headers.cookie);
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  const cookieToken = cookies['fieldops_access'];
  const token = cookieToken || bearerToken;
  const deviceId = cookies['fieldops_device'] || (typeof req.headers['x-device-id'] === 'string' ? req.headers['x-device-id'].trim() : undefined);

  if (!token) {
    return next();
  }

  try {
    const result = await SessionService.validateSession(token, deviceId);
    if (result.valid && result.user) {
      req.user = result.user;
      req.sessionId = result.sessionId;
      req.deviceId = deviceId;
      req.authSource = cookieToken ? 'cookie' : 'bearer';
    } else if (result.reason) {
      req.authExpiredReason = result.reason;
      req.authExpiredCode = result.expiredCode;
    }
  } catch (err) {
    console.warn('[Auth Middleware Warning]:', err);
  }

  next();
}

/**
 * Middleware wajib login
 */
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    const msg = req.authExpiredReason || 'Akses ditolak: Anda harus login terlebih dahulu.';
    res.locals.integrationLogEvent = 'AUTH_FAILED';
    res.locals.integrationLogLevel = 'WARN';
    res.locals.integrationLogMessage = msg;
    return res.status(401).json({
      success: false,
      code: req.authExpiredCode || 'UNAUTHENTICATED',
      message: msg
    });
  }
  next();
}

/**
 * Middleware penegakan hak akses peran (RBAC) di sisi server
 */
export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      const msg = req.authExpiredReason || 'Akses ditolak: Sesi tidak terautentikasi.';
      res.locals.integrationLogEvent = 'AUTH_FAILED';
      res.locals.integrationLogLevel = 'WARN';
      res.locals.integrationLogMessage = msg;
      return res.status(401).json({
        success: false,
        code: req.authExpiredCode || 'UNAUTHENTICATED',
        message: msg
      });
    }

    if (!isRoleAllowed(req.user.role, allowedRoles)) {
      const msg = `Hak akses tidak memadai: Diperlukan peran [${allowedRoles.join('/')}], peran Anda adalah ${req.user.role}.`;
      res.locals.integrationLogEvent = 'AUTH_FAILED';
      res.locals.integrationLogLevel = 'WARN';
      res.locals.integrationLogMessage = msg;
      return res.status(403).json({
        success: false,
        message: msg
      });
    }

    next();
  };
}

/**
 * Middleware penegakan izin fitur per akun (slider ON/OFF yang dikelola Developer)
 */
export function requireFeature(featureKey: FeatureKey) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      const msg = req.authExpiredReason || 'Akses ditolak: Sesi tidak terautentikasi.';
      res.locals.integrationLogEvent = 'AUTH_FAILED';
      res.locals.integrationLogLevel = 'WARN';
      res.locals.integrationLogMessage = msg;
      return res.status(401).json({
        success: false,
        code: req.authExpiredCode || 'UNAUTHENTICATED',
        message: msg
      });
    }

    if (!isFeatureEnabled(req.user, featureKey)) {
      const msg = `Akses ditolak: Fitur "${featureKey}" tidak diaktifkan untuk akun Anda.`;
      res.locals.integrationLogEvent = 'AUTH_FAILED';
      res.locals.integrationLogLevel = 'WARN';
      res.locals.integrationLogMessage = msg;
      return res.status(403).json({
        success: false,
        message: msg
      });
    }

    next();
  };
}

/**
 * Middleware penegakan konfirmasi sensitif bertingkat (Tier 2 & 3 Server Enforcement)
 */
export function requireConfirmation(
  actionType: string,
  targetIdExtractor: (req: AuthenticatedRequest) => string
) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.locals.integrationLogEvent = 'AUTH_FAILED';
      res.locals.integrationLogLevel = 'WARN';
      res.locals.integrationLogMessage = 'Konfirmasi sensitif ditolak: belum login.';
      return res.status(401).json({ success: false, message: 'Harus login terlebih dahulu.' });
    }

    const targetId = targetIdExtractor(req);
    const confirmationToken = (req.headers['x-confirmation-token'] as string) || req.body?.confirmation_token;

    const validation = await ConfirmationService.consumeConfirmationToken(
      confirmationToken,
      req.user.id,
      actionType,
      targetId
    );

    if (!validation.valid) {
      res.locals.integrationLogEvent = 'AUTH_FAILED';
      res.locals.integrationLogLevel = 'WARN';
      res.locals.integrationLogMessage = `Konfirmasi aksi "${actionType}" ditolak: ${validation.message}`;
      return res.status(403).json({
        success: false,
        message: validation.message,
        requiresConfirmation: true,
        actionType,
        targetId
      });
    }

    next();
  };
}
