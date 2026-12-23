/**
 * Request ID, Structured API Request Logger, & Error Handling Middleware
 * FieldOps IT v1.4.2 — Memperluas ticket_integration_logs tanpa membuat sistem log kedua.
 */

import type { NextFunction, Request, Response } from 'express';
import {
  extractClientInfo,
  generateRequestId,
  getActiveDataSourceName,
  isDatabaseError,
  isLogDebugEnabled,
  recordIntegrationLog,
  redactSensitiveString,
  runWithRequestLogContext,
  type IntegrationLogEventType,
  type IntegrationLogLevel,
  type IntegrationLogSource
} from '../services/integrationLogService';
import type { AuthenticatedRequest } from './authMiddleware';

function inferSourceForPath(reqPath: string): IntegrationLogSource {
  if (reqPath.startsWith('/api/tickets/') || reqPath.startsWith('/api/integrasi/ticket')) {
    if (reqPath.startsWith('/api/tickets/keys') || reqPath.startsWith('/api/tickets/logs')) {
      return 'ADMIN_UI';
    }
    if (reqPath.startsWith('/api/tickets/simulate')) {
      return 'SIMULATOR';
    }
    return 'WEBHOOK';
  }
  return 'API';
}

export function attachRequestContext(req: Request, res: Response, next: NextFunction): void {
  const requestId = generateRequestId(req.headers['x-request-id']);
  const startMs = Date.now();
  const clientInfo = extractClientInfo(req);

  res.locals.requestId = requestId;
  res.locals.requestStartMs = startMs;
  res.locals.clientInfo = clientInfo;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const cleanPath = (req.originalUrl || req.url || req.path || '').split('?')[0];
    if (!cleanPath.startsWith('/api')) {
      return;
    }
    // Hindari duplikasi baris bila route handler sudah menulis entri kaya secara eksplisit
    if (res.locals.integrationLogRecorded) {
      return;
    }

    const status = res.statusCode;
    // Hindari spam saat admin/developer memuat ulang halaman log dalam mode normal
    if (
      cleanPath === '/api/tickets/logs' &&
      req.method.toUpperCase() === 'GET' &&
      status < 400 &&
      !isLogDebugEnabled()
    ) {
      return;
    }

    const durationMs = Math.max(0, Date.now() - startMs);
    const explicitLevel = res.locals.integrationLogLevel as IntegrationLogLevel | undefined;
    const explicitEvent = res.locals.integrationLogEvent as IntegrationLogEventType | undefined;
    const explicitMessage =
      typeof res.locals.integrationLogMessage === 'string' ? res.locals.integrationLogMessage : '';
    const errorStack =
      typeof res.locals.integrationLogErrorStack === 'string'
        ? res.locals.integrationLogErrorStack
        : null;
    const emptyReason =
      typeof res.locals.integrationLogEmptyReason === 'string'
        ? res.locals.integrationLogEmptyReason
        : null;
    const debugInfo =
      res.locals.integrationLogDebug && typeof res.locals.integrationLogDebug === 'object'
        ? (res.locals.integrationLogDebug as Record<string, unknown>)
        : null;

    const authReq = req as AuthenticatedRequest;
    const eventType: IntegrationLogEventType | string =
      explicitEvent ||
      (status === 404
        ? 'NOT_FOUND'
        : status === 401 || status === 403
          ? 'AUTH_FAILED'
          : status >= 500
            ? 'SERVER_ERROR'
            : 'API_REQUEST');

    const defaultMsg =
      status === 404
        ? `Route API tidak ditemukan: ${req.method.toUpperCase()} ${cleanPath}`
        : `${req.method.toUpperCase()} ${cleanPath} -> HTTP ${status} (${durationMs} ms)`;

    void recordIntegrationLog({
      eventType,
      source: inferSourceForPath(cleanPath),
      level: explicitLevel,
      httpStatus: status,
      requestId,
      method: req.method.toUpperCase(),
      path: cleanPath,
      query: (req.query as Record<string, unknown>) || null,
      clientInfo,
      durationMs,
      dataSource: getActiveDataSourceName(),
      actorName: authReq.user?.name || null,
      emptyReason,
      debugInfo,
      errorStack,
      message: explicitMessage || defaultMsg
    });
  });

  const cleanInitialPath = (req.originalUrl || req.url || req.path || '').split('?')[0];
  runWithRequestLogContext(
    {
      requestId,
      method: req.method.toUpperCase(),
      path: cleanInitialPath,
      query: req.query && typeof req.query === 'object' ? (req.query as Record<string, unknown>) : null,
      clientInfo,
      startMs,
      markRecorded: () => {
        res.locals.integrationLogRecorded = true;
      }
    },
    () => next()
  );
}

export function apiNotFoundLogger(req: Request, res: Response): void {
  const cleanPath = (req.originalUrl || req.url || req.path || '').split('?')[0];
  res.locals.integrationLogEvent = 'NOT_FOUND';
  res.locals.integrationLogLevel = 'WARN';
  res.locals.integrationLogMessage = `Route API tidak ditemukan: ${req.method.toUpperCase()} ${cleanPath}`;

  res.status(404).json({
    ok: false,
    success: false,
    code: 'NOT_FOUND',
    message: 'Endpoint API tidak ditemukan.',
    requestId: res.locals.requestId
  });
}

export function apiErrorLogger(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    return next(err);
  }

  const cleanPath = (req.originalUrl || req.url || req.path || '').split('?')[0];
  const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
  const errObj = (err && typeof err === 'object' ? err : {}) as {
    status?: number;
    statusCode?: number;
    type?: string;
    message?: string;
    stack?: string;
  };

  // JSON rusak dari express.json()
  if (err instanceof SyntaxError && (errObj.status === 400 || errObj.type === 'entity.parse.failed')) {
    res.locals.integrationLogEvent = 'INVALID_JSON';
    res.locals.integrationLogLevel = 'WARN';
    res.locals.integrationLogMessage = `JSON rusak pada ${req.method.toUpperCase()} ${cleanPath}: ${redactSensitiveString(err.message)}`;
    res.locals.integrationLogErrorStack = isLogDebugEnabled() ? err.stack || null : null;

    res.status(400).json({
      ok: false,
      success: false,
      code: 'INVALID_JSON',
      message: 'Format JSON pada body request tidak valid.',
      requestId
    });
    return;
  }

  const dbFailure = isDatabaseError(err);
  const status =
    typeof errObj.status === 'number' && errObj.status >= 400 && errObj.status < 600
      ? errObj.status
      : typeof errObj.statusCode === 'number' && errObj.statusCode >= 400 && errObj.statusCode < 600
        ? errObj.statusCode
        : 500;
  const safeMsg = redactSensitiveString(errObj.message || 'Terjadi kesalahan internal pada server.');

  res.locals.integrationLogEvent = dbFailure ? 'DB_ERROR' : status >= 500 ? 'SERVER_ERROR' : 'VALIDATION_FAILED';
  res.locals.integrationLogLevel = status >= 500 || dbFailure ? 'ERROR' : 'WARN';
  res.locals.integrationLogMessage = `${req.method.toUpperCase()} ${cleanPath} gagal: ${safeMsg}`;
  res.locals.integrationLogErrorStack = errObj.stack ? redactSensitiveString(errObj.stack) : null;

  res.status(status).json({
    ok: false,
    success: false,
    code: dbFailure ? 'DB_ERROR' : status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST',
    message: status >= 500 ? 'Terjadi kesalahan internal pada server.' : safeMsg,
    requestId
  });
}
