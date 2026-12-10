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
        className={`hidden md:inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-full text-xs font-medium bg-slate-100/85 dark:bg-[var(--color-surface-elevated)] hover:bg-slate-200/80 dark:hover:bg-[var(--color-surface-hover)] border border-slate-200/70 dark:border-slate-600/40 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 ui-shadow-1 disabled:opacity-75 ${className}`.trim()}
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
              ? 'animate-spin text-amber-600 dark:text-amber-400'
              : isError
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-700 dark:text-emerald-400'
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
        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium">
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
        <div className="text-xs text-slate-500 dark:text-slate-400 pl-3.5 flex flex-wrap items-center gap-x-1.5">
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
  return (
    <div
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 ${className}`.trim()}
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-1.5">
        {isError ? (
          <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
        ) : (
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isSyncing
                ? 'bg-amber-500 animate-pulse'
                : lastUpdatedAt
                ? 'bg-emerald-500'
                : 'bg-slate-400'
            }`}
            aria-hidden="true"
          />
        )}
        <span className="font-medium text-slate-600 dark:text-slate-300">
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
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 font-medium">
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
          className="!px-1 !py-0 !min-h-0 !text-rose-700 dark:!text-rose-300 underline"
        >
          Coba refresh lagi
        </Button>
      )}
    </div>
  );
};
