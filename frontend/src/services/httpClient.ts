/**
 * Shared HTTP Client (Cookie HttpOnly + Auto-Refresh Single-Flight)
 * No auth tokens are ever stored in localStorage or sessionStorage.
 */

const LEGACY_TOKEN_STORAGE_KEY = 'fieldops_token';

// Bersihkan sisa token lama dari localStorage bila ada (migrasi ke cookie HttpOnly penuh)
try {
  localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
} catch {
  // Abaikan bila penyimpanan lokal tidak tersedia
}

export function clearLegacyAuthToken(): void {
  try {
    localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  } catch {
    // Abaikan bila penyimpanan lokal tidak tersedia
  }
}

function isEmbeddedInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function getEmbedHeaders(): Record<string, string> {
  return isEmbeddedInIframe() ? { 'X-FieldOps-Embed': '1' } : {};
}

export function getAuthHeaders(customHeaders: Record<string, string> = {}): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'FieldOps',
    ...getEmbedHeaders(),
    ...customHeaders
  };
}

export interface RequestJsonOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
  skipAuth?: boolean;
  skipRefresh?: boolean;
}

const SESSION_EXPIRED_EVENT = 'fieldops:session-expired';

function dispatchSessionExpired(message?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(SESSION_EXPIRED_EVENT, {
      detail: {
        message: message || 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.'
      }
    })
  );
}

let lastAuthenticatedAtMs = 0;

export function markSessionAuthenticated(): void {
  lastAuthenticatedAtMs = Date.now();
}

export function clearSessionAuthenticatedMarker(): void {
  lastAuthenticatedAtMs = 0;
}

export function isWithinPostLoginGraceWindow(windowMs = 6000): boolean {
  return lastAuthenticatedAtMs > 0 && Date.now() - lastAuthenticatedAtMs < windowMs;
}

let inflightRefresh: Promise<{ ok: boolean; message?: string }> | null = null;

/**
 * Mencoba rotasi refresh token sekali secara terde-duplikasi agar permintaan paralel
 * tidak memicu deteksi token reuse palsu.
 */
export async function attemptSessionRefresh(): Promise<{ ok: boolean; message?: string }> {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'FieldOps',
          ...getEmbedHeaders()
        }
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };
      if (res.ok && data.success) {
        return { ok: true };
      }
      return {
        ok: false,
        message: data.message || 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.'
      };
    } catch {
      return { ok: false, message: 'Tidak bisa memperbarui sesi. Periksa koneksi internet Anda.' };
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

function isAuthEndpoint(url: string): boolean {
  return (
    url.startsWith('/api/auth/login') ||
    url.startsWith('/api/auth/refresh') ||
    url.startsWith('/api/auth/logout') ||
    url.startsWith('/api/auth/me')
  );
}

export async function requestJson<T = Record<string, unknown>>(
  url: string,
  options: RequestJsonOptions = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const { headers: customHeaders = {}, skipAuth = false, skipRefresh = false, credentials = 'include', ...rest } = options;

  const headers: Record<string, string> = skipAuth
    ? { 'Content-Type': 'application/json', 'X-Requested-With': 'FieldOps', ...getEmbedHeaders(), ...customHeaders }
    : getAuthHeaders(customHeaders);

  const performFetch = async (): Promise<Response> => {
    try {
      return await fetch(url, {
        ...rest,
        headers,
        credentials
      });
    } catch {
      throw new Error('Tidak bisa terhubung ke server. Periksa koneksi internet Anda, lalu coba lagi.');
    }
  };

  let res = await performFetch();

  // Bila access token 15 menit kedaluwarsa, coba rotasi refresh token sekali secara otomatis
  if (res.status === 401 && !skipAuth && !skipRefresh && !isAuthEndpoint(url)) {
    if (isWithinPostLoginGraceWindow()) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      res = await performFetch();
      if (res.ok) {
        const retryOkData = (await res.json().catch(() => ({}))) as T;
        return { ok: true, status: res.status, data: retryOkData };
      }
    }

    const refreshResult = await attemptSessionRefresh();
    if (refreshResult.ok) {
      res = await performFetch();
    } else {
      const errData = (await res.json().catch(() => ({}))) as T & { message?: string };
      dispatchSessionExpired(refreshResult.message || errData?.message);
      return { ok: false, status: res.status, data: errData };
    }
  }

  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export async function apiFetch<T = Record<string, unknown>>(
  url: string,
  options: RequestJsonOptions = {},
  fallbackError: string = 'Permintaan ke server belum berhasil. Coba lagi.'
): Promise<T> {
  const { ok, status, data } = await requestJson<T & { message?: string }>(url, options);
  if (!ok) {
    throw new Error(data?.message || messageForStatus(status, fallbackError));
  }
  return data;
}

/** Pesan bawaan yang mudah dipahami untuk status HTTP umum. */
function messageForStatus(status: number, fallback: string): string {
  if (status === 401) return 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.';
  if (status === 403) return 'Anda belum punya izin untuk tindakan ini. Hubungi admin bila perlu.';
  if (status === 429) return 'Terlalu banyak permintaan. Tunggu sebentar, lalu coba lagi.';
  if (status >= 500) return `${fallback} Server sedang bermasalah, coba lagi beberapa saat lagi.`;
  return fallback;
}
