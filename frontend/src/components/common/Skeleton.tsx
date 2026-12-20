/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

/** Blok kerangka dengan kilau (shimmer). Atur ukuran lewat className. */
export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`ui-skeleton ${className}`} aria-hidden="true" />
);

const SkeletonCard: React.FC<{ className?: string; children?: React.ReactNode }> = ({
  className = '',
  children,
}) => <div className={`glass p-5 sm:p-6 ${className}`}>{children}</div>;

const StatusRegion: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div role="status" aria-live="polite" aria-busy="true">
    <span className="sr-only">Memuat...</span>
    {children}
  </div>
);

/** Kerangka halaman umum: judul, deretan tile, dan dua kartu */
export const PageSkeleton: React.FC = () => (
  <StatusRegion>
    <div className="space-y-5">
      <SkeletonCard>
        <Skeleton className="h-3 w-40 !rounded-full" />
        <Skeleton className="h-7 w-2/3 mt-3 ui-skeleton-nested" />
        <Skeleton className="h-3 w-1/2 mt-3 !rounded-full" />
      </SkeletonCard>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} className="!p-3.5 sm:!p-5 space-y-3 sm:space-y-4">
            <Skeleton className="h-3 w-20 sm:w-24 !rounded-full" />
            <Skeleton className="h-12 sm:h-16 w-full ui-skeleton-nested" />
            <Skeleton className="h-3 w-24 sm:w-32 !rounded-full" />
          </SkeletonCard>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SkeletonCard className="lg:col-span-7">
          <Skeleton className="h-3 w-24 !rounded-full" />
          <Skeleton className="h-6 w-1/2 mt-3 ui-skeleton-nested" />
          <Skeleton className="h-60 w-full mt-5 ui-skeleton-nested" />
        </SkeletonCard>
        <SkeletonCard className="lg:col-span-5 space-y-4">
          <Skeleton className="h-3 w-24 !rounded-full" />
          <Skeleton className="h-6 w-2/3 ui-skeleton-nested" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-1/2 !rounded-full" />
              <Skeleton className="h-2.5 w-full !rounded-full" />
            </div>
          ))}
        </SkeletonCard>
      </div>
    </div>
  </StatusRegion>
);

/** Kerangka layar penuh saat sesi login sedang diperiksa */
export const AppShellSkeleton: React.FC = () => (
  <div className="min-h-[100dvh] w-full bg-transparent">
    <div className="glass !rounded-none">
      <div className="w-full px-4 sm:px-5 lg:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton className="w-10 h-10 !rounded-full" />
          <Skeleton className="h-4 w-28 !rounded-full hidden sm:block" />
        </div>
        <div className="hidden xl:flex items-center gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 !rounded-full" />
          ))}
        </div>
        <Skeleton className="h-9 w-9 !rounded-full" />
      </div>
    </div>
    <main id="main-content" className="w-full px-4 sm:px-5 lg:px-6 py-4 sm:py-6">
      <PageSkeleton />
    </main>
  </div>
);

/** Fallback untuk modal yang dimuat lazy: overlay + kartu kerangka */
export const ModalSkeleton: React.FC = () => (
  <div
    className="fixed inset-0 z-[60] flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-[2px]"
    role="status"
    aria-live="polite"
    aria-busy="true"
  >
    <span className="sr-only">Memuat...</span>
    <div className="glass ui-surface-modal w-full max-w-lg p-6 space-y-4">
      <div className="flex items-center gap-3">
        <Skeleton className="w-10 h-10 !rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/2 !rounded-full" />
          <Skeleton className="h-3 w-3/4 !rounded-full" />
        </div>
      </div>
      <Skeleton className="h-10 w-full !rounded-full" />
      <Skeleton className="h-10 w-full !rounded-full" />
      <Skeleton className="h-24 w-full ui-skeleton-nested" />
      <div className="flex justify-end gap-2">
        <Skeleton className="h-9 w-24 !rounded-full" />
        <Skeleton className="h-9 w-28 !rounded-full" />
      </div>
    </div>
  </div>
);
