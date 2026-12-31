/**
 * DataSyncStatus — Tampilan ringkas status sinkronisasi data & waktu pembaruan terakhir (WIB).
 */

import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { useToast } from '../../context/ToastContext';
import { formatWibTimeOnly } from '../../utils/timezone';
import { Button } from './Button';

export type DataSyncStatusVariant = 'hero' | 'topbar' | 'dropdown';

interface DataSyncStatusProps {
  variant: DataSyncStatusVariant;
  className?: string;
  compactMobile?: boolean;
  onRefreshComplete?: () => void;
}

function formatUpdatedWib(value: string | Date | number): string {
  return formatWibTimeOnly(value).replace(':', '.');
}

export const DataSyncStatus: React.FC<DataSyncStatusProps> = ({
  variant,
  className = '',
  compactMobile: _compactMobile = false,
  onRefreshComplete,
}) => {
  const {
    syncStatus,
    lastUpdatedAt,
    lastSyncError,
    refreshData,
  } = useInventory();
  const { showToast } = useToast();

  const isSyncing = syncStatus === 'syncing';
  const isError = syncStatus === 'error';
  const shortWibTime = lastUpdatedAt ? formatUpdatedWib(lastUpdatedAt) : '-';

  const handleManualRefresh = async () => {
    if (isSyncing) return;
    const ok = await refreshData({ showSkeleton: false, source: 'manual' });
    if (ok) {
      showToast('Data inventaris berhasil diperbarui.', 'success');
    }
    onRefreshComplete?.();
  };

  const statusDotClass = isSyncing
    ? 'bg-amber-500 animate-pulse'
    : isError
    ? 'bg-rose-500'
    : lastUpdatedAt
    ? 'bg-emerald-500'
    : 'bg-slate-400';

  if (variant === 'topbar') {
    const tooltipText = isSyncing
      ? 'Memperbarui data...'
      : isError
      ? `Gagal memperbarui (${lastSyncError || 'gangguan koneksi'}). Klik untuk mencoba lagi.`
      : lastUpdatedAt
      ? `Diperbarui ${shortWibTime}. Klik untuk memperbarui.`
      : 'Menyiapkan data...';

    return (
      <button
        type="button"
        onClick={() => {
          void handleManualRefresh();
        }}
        disabled={isSyncing}
        title={tooltipText}
        aria-label={tooltipText}
        className={`hidden md:inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-full text-xs font-medium bg-track/85 hover:bg-btn-secondary-bg/80 dark:hover:bg-hover border border-line/70 dark:border-line/40 text-fg-label transition duration-150 enabled:active:shadow-soft-pressed whitespace-nowrap shrink-0 ui-shadow-1 disabled:opacity-75 ${className}`.trim()}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`}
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
        <span className="hidden lg:inline tabular-nums">
          {isSyncing
            ? 'Memperbarui...'
            : isError
            ? 'Gagal memperbarui'
            : lastUpdatedAt
            ? `Diperbarui ${shortWibTime}`
            : 'Menyiapkan data...'}
        </span>
      </button>
    );
  }

  if (variant === 'dropdown') {
    return (
      <div className={`flex items-center gap-1.5 text-xs text-fg-label font-medium ${className}`.trim()}>
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`}
          aria-hidden="true"
        />
        <span className="tabular-nums">
          {isSyncing
            ? 'Memperbarui data...'
            : isError
            ? 'Gagal memperbarui'
            : lastUpdatedAt
            ? `Diperbarui ${shortWibTime}`
            : 'Menyiapkan data...'}
        </span>
      </div>
    );
  }

  // Default variant: 'hero' (metadata inline di kartu hero halaman)
  return (
    <div
      className={`flex items-center gap-1.5 text-xs text-fg-muted whitespace-nowrap overflow-hidden ${className}`.trim()}
      aria-live="polite"
    >
      {isError ? (
        <AlertCircle className="w-3.5 h-3.5 text-danger shrink-0" />
      ) : (
        <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} aria-hidden="true" />
      )}
      <span className="truncate tabular-nums">
        {isSyncing ? (
          'Memperbarui data...'
        ) : isError ? (
          'Gagal memperbarui'
        ) : lastUpdatedAt ? (
          <>
            Diperbarui{' '}
            <span className="text-fg-label font-medium">{shortWibTime}</span>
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
  );
};
