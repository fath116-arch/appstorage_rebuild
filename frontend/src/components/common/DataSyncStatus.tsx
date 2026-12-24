/**
 * DataSyncStatus — Tampilan status sinkronisasi data, waktu terakhir refresh (WIB),
 * dan informasi auto-refresh otomatis tiap 5 menit.
 */

import React, { useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { RefreshSource, useInventory } from '../../context/InventoryContext';
import { useToast } from '../../context/ToastContext';
import {
  formatRelativeRefreshTime,
  formatWibTimeOnly,
  formatWibTimeWithSeconds,
} from '../../utils/timezone';
import { Button } from './Button';

export type DataSyncStatusVariant = 'hero' | 'topbar' | 'dropdown';

interface DataSyncStatusProps {
  variant: DataSyncStatusVariant;
  className?: string;
  compactMobile?: boolean;
  onRefreshComplete?: () => void;
}

const SOURCE_LABEL: Record<RefreshSource, string> = {
  initial: 'Awal muat',
  manual: 'Manual',
  auto: 'Otomatis 5 mnt',
};

export const DataSyncStatus: React.FC<DataSyncStatusProps> = ({
  variant,
  className = '',
  compactMobile = false,
  onRefreshComplete,
}) => {
  const {
    syncStatus,
    lastUpdatedAt,
    lastRefreshSource,
    lastSyncError,
    refreshData,
  } = useInventory();
  const { showToast } = useToast();

  // Ticker per 30 detik agar teks relatif ("Baru saja" -> "1 menit lalu") selalu akurat
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const isSyncing = syncStatus === 'syncing';
  const isError = syncStatus === 'error';
  const exactWibTime = lastUpdatedAt ? formatWibTimeWithSeconds(lastUpdatedAt) : '-';
  const shortWibTime = lastUpdatedAt ? formatWibTimeOnly(lastUpdatedAt) : '-';
  const relativeText = lastUpdatedAt ? formatRelativeRefreshTime(lastUpdatedAt, nowMs) : 'Belum dimuat';
  const sourceText = lastRefreshSource ? SOURCE_LABEL[lastRefreshSource] : null;

  const handleManualRefresh = async () => {
    if (isSyncing) return;
    const ok = await refreshData({ showSkeleton: false, source: 'manual' });
    if (ok) {
      showToast('Data inventaris berhasil diperbarui.', 'success');
    }
    onRefreshComplete?.();
  };

  if (variant === 'topbar') {
    const tooltipText = isSyncing
      ? 'Sedang memperbarui data inventaris dari server...'
      : isError
      ? `Pembaruan terakhir gagal (${lastSyncError || 'gangguan koneksi'}). Klik untuk mencoba lagi.`
      : lastUpdatedAt
      ? `Terakhir refresh ${exactWibTime} (${relativeText})${sourceText ? ` · ${sourceText}` : ''} · Auto-refresh aktif tiap 5 menit. Klik untuk refresh sekarang.`
      : 'Auto-refresh aktif tiap 5 menit. Klik untuk memuat ulang data sekarang.';

    return (
      <button
        type="button"
        onClick={() => {
          void handleManualRefresh();
        }}
        disabled={isSyncing}
        title={tooltipText}
        aria-label={tooltipText}
        className={`hidden md:inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-full text-xs font-medium bg-track/85 hover:bg-btn-secondary-bg/80 dark:hover:bg-hover border border-line/70 dark:border-line/40 text-fg-label transition-colors whitespace-nowrap shrink-0 ui-shadow-1 disabled:opacity-75 ${className}`.trim()}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            isSyncing
              ? 'bg-amber-500 animate-pulse'
              : isError
              ? 'bg-rose-500'
              : lastUpdatedAt
              ? 'bg-emerald-500'
              : 'bg-slate-400'
          }`}
          aria-hidden="true"
        />
        <RefreshCw
          className={`w-3.5 h-3.5 shrink-0 ${
            isSyncing
              ? 'animate-spin text-warning'
              : isError
              ? 'text-danger'
              : 'text-success'
          }`}
        />
        <span className="hidden lg:inline font-mono tabular-nums">
          {isSyncing
            ? 'Memperbarui...'
            : isError
            ? 'Gagal sync'
            : lastUpdatedAt
            ? `Update ${shortWibTime}`
            : 'Menunggu sync'}
        </span>
      </button>
    );
  }

  if (variant === 'dropdown') {
    return (
      <div className={`flex flex-col gap-0.5 text-xs ${className}`.trim()}>
        <div className="flex items-center gap-1.5 text-fg-label font-medium">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isSyncing
                ? 'bg-amber-500 animate-pulse'
                : isError
                ? 'bg-rose-500'
                : lastUpdatedAt
                ? 'bg-emerald-500'
                : 'bg-slate-400'
            }`}
            aria-hidden="true"
          />
          <span>
            {isSyncing
              ? 'Memperbarui data...'
              : isError
              ? 'Pembaruan data gagal'
              : lastUpdatedAt
              ? `Terakhir refresh ${exactWibTime}`
              : 'Menyiapkan data...'}
          </span>
        </div>
        <div className="text-xs text-fg-muted pl-3.5 flex flex-wrap items-center gap-x-1.5">
          {lastUpdatedAt && (
            <>
              <span>{relativeText}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>Auto-refresh tiap 5 menit</span>
        </div>
      </div>
    );
  }

  // Default variant: 'hero' (metadata inline di kartu hero halaman)
  const statusDotClass = isSyncing
    ? 'bg-amber-500 animate-pulse'
    : lastUpdatedAt
    ? 'bg-emerald-500'
    : 'bg-slate-400';

  return (
    <>
      {compactMobile && (
        <div
          className={`flex md:hidden items-center gap-1.5 text-xs text-fg-muted whitespace-nowrap overflow-hidden ${className}`.trim()}
          aria-live="polite"
        >
          {isError ? (
            <AlertCircle className="w-3.5 h-3.5 text-danger shrink-0" />
          ) : (
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} aria-hidden="true" />
          )}
          <span className="truncate">
            {isSyncing ? (
              'Memperbarui data...'
            ) : isError ? (
              'Gagal memperbarui'
            ) : lastUpdatedAt ? (
              <>
                Diperbarui{' '}
                <span className="font-mono tabular-nums text-fg-label font-medium">
                  {shortWibTime}
                </span>
              </>
            ) : (
              'Menyiapkan data...'
            )}
          </span>
          {isError && (
            <Button
              variant="link"
              size="xs"
              onClick={() => {
                void handleManualRefresh();
              }}
              className="!px-1 !py-0 !min-h-0 !text-danger underline shrink-0"
            >
              Coba lagi
            </Button>
          )}
        </div>
      )}

      <div
        className={`${compactMobile ? 'hidden md:flex' : 'flex'} flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted ${className}`.trim()}
        aria-live="polite"
      >
        <span className="inline-flex items-center gap-1.5">
          {isError ? (
            <AlertCircle className="w-3.5 h-3.5 text-danger shrink-0" />
          ) : (
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`}
              aria-hidden="true"
            />
          )}
          <span className="font-medium text-fg-sub">
            {isSyncing
              ? 'Memperbarui data inventaris...'
              : isError
              ? 'Pembaruan data terakhir gagal'
              : lastUpdatedAt
              ? 'Data terupdate'
              : 'Menyiapkan status data'}
          </span>
        </span>

        {lastUpdatedAt && !isSyncing && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              Terakhir refresh{' '}
              <span className="font-mono tabular-nums text-fg-label font-medium">
                {exactWibTime}
              </span>{' '}
              <span>({relativeText})</span>
            </span>
          </>
        )}

        <span aria-hidden="true">·</span>
        <span>Auto-refresh tiap 5 menit</span>

        {sourceText && lastUpdatedAt && !isSyncing && !isError && (
          <>
            <span aria-hidden="true">·</span>
            <span>{sourceText}</span>
          </>
        )}

        {isError && (
          <Button
            variant="link"
            size="xs"
            onClick={() => {
              void handleManualRefresh();
            }}
            className="!px-1 !py-0 !min-h-0 !text-danger underline"
          >
            Coba refresh lagi
          </Button>
        )}
      </div>
    </>
  );
};
