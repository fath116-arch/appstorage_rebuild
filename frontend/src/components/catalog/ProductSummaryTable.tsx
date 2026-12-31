/**
 * ProductSummaryTable.tsx
 * Tabel ringkas daftar produk di layar Catalog (tab Products)
 * - Desktop/Tablet (>= 768px): 6 kolom (Nama Produk, Jumlah Total, Normal, Terpakai, Rusak, Aksi ⋮)
 * - Mobile (< 768px): 3 kolom (Produk, Total, Kondisi / Aksi) tanpa scroll horizontal
 */

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Produk } from '../../services/catalogApi';
import { ConditionGroupTab } from '../../services/stockApi';
import { IconButton } from '../common/Button';

const PRODUCT_TABLE_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,2fr)_1fr_0.9fr_0.9fr_0.9fr_44px] items-center gap-2.5 md:gap-4 px-4 sm:px-5';

export const ProductTableHeader: React.FC = () => {
  return (
    <div
      role="row"
      className={`${PRODUCT_TABLE_GRID} py-3 bg-inset border-b border-line-subtle text-xs font-semibold text-fg-sub rounded-t-[calc(var(--radius-card)-1px)] select-none`}
    >
      <div role="columnheader" className="min-w-0">
        <span className="md:hidden">Produk</span>
        <span className="hidden md:inline">Nama Produk</span>
      </div>
      <div role="columnheader" className="text-right whitespace-nowrap">
        <span className="md:hidden">Total</span>
        <span className="hidden md:inline">Jumlah Total</span>
      </div>
      <div role="columnheader" className="hidden md:block text-right whitespace-nowrap">
        Normal
      </div>
      <div role="columnheader" className="hidden md:block text-right whitespace-nowrap">
        Terpakai
      </div>
      <div role="columnheader" className="hidden md:block text-right whitespace-nowrap">
        Rusak
      </div>
      <div role="columnheader" className="text-right whitespace-nowrap">
        <span className="md:hidden">Kondisi / Aksi</span>
        <span className="hidden md:inline sr-only">Aksi</span>
      </div>
    </div>
  );
};

export interface ProductTableRowProps {
  produk: Produk;
  isExpanded: boolean;
  isLast: boolean;
  isMenuOpen: boolean;
  canEdit: boolean;
  canMove: boolean;
  canDelete: boolean;
  onToggleExpand: () => void;
  onOpenDetailTab: (tab: ConditionGroupTab) => void;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onEdit: () => void;
  onMove: () => void;
  onDelete: () => void;
  expandedContent?: React.ReactNode;
}

export const ProductTableRow: React.FC<ProductTableRowProps> = ({
  produk,
  isExpanded,
  isLast,
  isMenuOpen,
  canEdit,
  canMove,
  canDelete,
  onToggleExpand,
  onOpenDetailTab,
  onToggleMenu,
  onCloseMenu,
  onEdit,
  onMove,
  onDelete,
  expandedContent,
}) => {
  const reducedMotion = useReducedMotion();
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const isCable = produk.mode_stok === 'roll_meter';
  const unitLabel = isCable ? 'Roll' : produk.tipe_stok || 'unit';
  const activeRolls =
    isCable && produk.cable_summary
      ? Number(produk.cable_summary.roll_utuh || 0) + Number(produk.cable_summary.roll_terbuka || 0)
      : 0;
  const totalMeter =
    isCable && produk.cable_summary ? Number(produk.cable_summary.total_meter || 0) : 0;
  const totalDisplay =
    isCable && produk.cable_summary
      ? activeRolls
      : Number(produk.stok_total ?? produk.total_stok ?? 0);
  const normalVal = Number(
    produk.stok_baru_normal ?? (isCable ? activeRolls : produk.stok_tersedia ?? produk.total_stok ?? 0)
  );
  const terpakaiVal = Number(produk.stok_terpakai ?? produk.stok_per_kondisi?.terpakai ?? 0);
  const rusakVal = Number(produk.stok_rusak ?? 0);
  const hasAnyAction = canEdit || canMove || canDelete;

  useEffect(() => {
    if (!isMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        event.target instanceof Node &&
        !menuContainerRef.current.contains(event.target)
      ) {
        onCloseMenu();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMenu();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, onCloseMenu]);

  const handleRowKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onToggleExpand();
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    if (!items || items.length === 0) return;
    event.preventDefault();
    const list = Array.from(items);
    const activeIdx = list.findIndex((el) => el === document.activeElement);
    const nextIdx =
      event.key === 'ArrowDown'
        ? activeIdx < 0
          ? 0
          : (activeIdx + 1) % list.length
        : activeIdx <= 0
          ? list.length - 1
          : activeIdx - 1;
    list[nextIdx]?.focus();
  };

  return (
    <div
      data-anim-item
      className={`relative ${isMenuOpen ? 'z-20' : 'z-0'} ${
        !isLast || isExpanded ? 'border-b border-line-subtle' : ''
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        onClick={onToggleExpand}
        onKeyDown={handleRowKeyDown}
        className={`${PRODUCT_TABLE_GRID} py-3 cursor-pointer transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
          isLast && !isExpanded ? 'rounded-b-[calc(var(--radius-card)-1px)]' : ''
        }`}
      >
        {/* Kolom 1: Nama Produk + Kategori kecil di bawahnya */}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-semibold text-xs sm:text-sm text-fg truncate">
              {produk.nama}
            </span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
            )}
          </div>
          <div className="text-xs text-fg-muted truncate mt-0.5">
            {produk.jenis_nama || 'Tanpa Kategori'}
          </div>
        </div>

        {/* Kolom 2: Jumlah Total (Roll aktif + sub-info meter untuk kabel) */}
        <div className="text-right font-mono tabular-nums shrink-0">
          <div className="text-xs sm:text-sm font-semibold text-fg whitespace-nowrap">
            {totalDisplay.toLocaleString('id-ID')}{' '}
            <span className="font-normal text-xs text-fg-muted">
              {unitLabel}
            </span>
          </div>
          {isCable && produk.cable_summary && (
            <div className="text-xs text-fg-muted whitespace-nowrap">
              {totalMeter.toLocaleString('id-ID')} m
            </div>
          )}
        </div>

        {/* Kolom 3 (Desktop/Tablet): Normal (Baru + Baik) */}
        <div className="hidden md:block text-right">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetailTab('normal');
            }}
            aria-label={`Lihat rincian stok Normal ${produk.nama}: ${normalVal.toLocaleString('id-ID')} ${unitLabel}`}
            title={`Lihat rincian stok Baru / Normal ${produk.nama}`}
            className="inline-flex items-center justify-end gap-1 min-h-[36px] px-2.5 py-1 rounded-full font-mono tabular-nums text-xs sm:text-sm font-semibold text-success transition duration-150 enabled:active:shadow-soft-pressed cursor-pointer [@media(hover:hover)_and_(pointer:fine)]:hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="sr-only">Normal </span>
            <span>{normalVal.toLocaleString('id-ID')}</span>
          </button>
        </div>

        {/* Kolom 4 (Desktop/Tablet): Terpakai */}
        <div className="hidden md:block text-right">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetailTab('terpakai');
            }}
            aria-label={`Lihat rincian stok Terpakai ${produk.nama}: ${terpakaiVal.toLocaleString('id-ID')} ${unitLabel}`}
            title={`Lihat rincian stok Terpakai ${produk.nama}`}
            className={`inline-flex items-center justify-end gap-1 min-h-[36px] px-2.5 py-1 rounded-full font-mono tabular-nums text-xs sm:text-sm font-semibold transition duration-150 enabled:active:shadow-soft-pressed cursor-pointer [@media(hover:hover)_and_(pointer:fine)]:hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              terpakaiVal > 0 ? 'text-warning' : 'text-fg-muted'
            }`}
          >
            <span className="sr-only">Terpakai </span>
            <span>{terpakaiVal.toLocaleString('id-ID')}</span>
          </button>
        </div>

        {/* Kolom 5 (Desktop/Tablet): Rusak */}
        <div className="hidden md:block text-right">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetailTab('rusak');
            }}
            aria-label={`Lihat rincian stok Rusak ${produk.nama}: ${rusakVal.toLocaleString('id-ID')} ${unitLabel}`}
            title={`Lihat rincian stok Rusak ${produk.nama}`}
            className={`inline-flex items-center justify-end gap-1 min-h-[36px] px-2.5 py-1 rounded-full font-mono tabular-nums text-xs sm:text-sm font-semibold transition duration-150 enabled:active:shadow-soft-pressed cursor-pointer [@media(hover:hover)_and_(pointer:fine)]:hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              rusakVal > 0
                ? 'text-danger'
                : 'text-fg-muted'
            }`}
          >
            <span className="sr-only">Rusak </span>
            <span>{rusakVal.toLocaleString('id-ID')}</span>
          </button>
        </div>

        {/* Kolom 6 (Desktop) / Kolom 3 (Mobile): Ringkasan Kondisi (Mobile) + Menu Aksi ⋮ */}
        <div className="flex items-center justify-end gap-1.5 shrink-0">
          {/* Mobile: Normal, Terpakai & Rusak ditumpuk ringkas */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="md:hidden text-right font-mono tabular-nums text-xs leading-snug select-none"
          >
            <div className="font-medium text-success whitespace-nowrap">
              Normal {normalVal.toLocaleString('id-ID')}
            </div>
            <div
              className={`font-medium whitespace-nowrap ${
                terpakaiVal > 0 ? 'text-warning' : 'text-fg-muted'
              }`}
            >
              Terpakai {terpakaiVal.toLocaleString('id-ID')}
            </div>
            <div
              className={`font-medium whitespace-nowrap ${
                rusakVal > 0
                  ? 'text-danger'
                  : 'text-fg-muted'
              }`}
            >
              Rusak {rusakVal.toLocaleString('id-ID')}
            </div>
          </div>

          {hasAnyAction ? (
            <div
              ref={menuContainerRef}
              onClick={(e) => e.stopPropagation()}
              className="relative shrink-0"
            >
              <IconButton
                ref={triggerRef}
                variant="ghost"
                size="md"
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                aria-label={`Aksi untuk ${produk.nama}`}
                onClick={onToggleMenu}
                className="!min-w-[44px] !min-h-[44px] !w-11 !h-11"
              >
                <MoreVertical className="w-4 h-4" />
              </IconButton>

              <AnimatePresence>
                {isMenuOpen && (
                  <motion.div
                    ref={menuRef}
                    role="menu"
                    aria-label={`Menu aksi ${produk.nama}`}
                    onKeyDown={handleMenuKeyDown}
                    initial={reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: reducedMotion ? 0 : 0.15, ease: 'easeOut' }}
                    className="absolute right-0 top-full mt-1 w-48 max-w-[calc(100vw-2rem)] p-1.5 ui-surface-dropdown rounded-3xl border z-[65]"
                  >
                    {canEdit && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onCloseMenu();
                          onEdit();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-2xl text-xs font-medium text-left text-fg transition-colors cursor-pointer [@media(hover:hover)_and_(pointer:fine)]:hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <Pencil className="w-3.5 h-3.5 shrink-0 text-fg-muted" />
                        <span>Edit Produk</span>
                      </button>
                    )}

                    {canMove && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onCloseMenu();
                          onMove();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-2xl text-xs font-medium text-left text-fg transition-colors cursor-pointer [@media(hover:hover)_and_(pointer:fine)]:hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 shrink-0 text-fg-muted" />
                        <span>Pindahkan Produk</span>
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onCloseMenu();
                          onDelete();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-2xl text-xs font-medium text-left text-danger transition-colors cursor-pointer [@media(hover:hover)_and_(pointer:fine)]:hover:bg-danger-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Hapus Produk</span>
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <div className="hidden md:block w-11 h-11 shrink-0" aria-hidden="true" />
          )}
        </div>
      </div>

      {isExpanded && expandedContent && (
        <div className={isLast ? 'rounded-b-[calc(var(--radius-card)-1px)] overflow-hidden' : ''}>
          {expandedContent}
        </div>
      )}
    </div>
  );
};
