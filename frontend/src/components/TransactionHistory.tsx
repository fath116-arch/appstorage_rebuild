/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { CanonicalTransactionView, activityApi } from '../services/activityApi';
import { isFeatureEnabled } from '../utils/permissions';
import { getErrorMessage } from '../utils/errorUtils';
import {
  formatWibDateTime,
  getCurrentWibDateTimeLocalInput,
  getWibDateKey,
  parseDateSafe,
  wibLocalInputToUtcIso
} from '../utils/timezone';
import {
  getPeriodFilenameSlug,
  getPeriodReportLabels,
  type DashboardPeriodSelection,
  type ResolvedDashboardPeriod
} from './dashboard/DashboardPeriodFilter';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Printer,
  UserCheck,
  ShieldAlert,
  Clock
} from 'lucide-react';
import {
  BentoKpiTile,
  HeroSegmentedButton,
  HeroSegmentedTrack
} from './common/CardKit';
import { AlertBanner } from './common/AlertBanner';
import { Button } from './common/Button';
import { Card } from './common/Card';
import { EmptyState } from './common/EmptyState';
import { Input } from './common/FormControls';
import { Modal, ModalBody, ModalFooter, ModalHeader } from './common/Modal';
import { Table, THead, TBody, Tr, Th, Td } from './common/Table';
import {
  CatalogDisplayToolbar,
  CatalogPaginationFooter,
  paginateBatch,
  useCatalogDisplayState
} from './catalog/CatalogDisplayControls';
import { useStaggerIn } from '../hooks/useStaggerIn';
import { triggerFieldShake } from '../utils/formValidation';

export interface TransactionHistoryHandle {
  exportExcel: () => void;
}

interface TransactionHistoryProps {
  periodSelection: DashboardPeriodSelection;
  resolvedPeriod: ResolvedDashboardPeriod;
  onLoadingChange?: (loading: boolean) => void;
  onOpenStockIn: () => void;
  onOpenStockOut: () => void;
  onPrintTransaction: (tx: CanonicalTransactionView) => void;
}

export const TransactionHistory = forwardRef<TransactionHistoryHandle, TransactionHistoryProps>(({
  periodSelection,
  resolvedPeriod,
  onLoadingChange,
  onPrintTransaction
}, ref) => {
  const { user } = useAuth();
  const {
    transactions,
    globalSearchQuery: searchQuery,
    setGlobalSearchQuery,
    refreshData,
    showToast,
    syncRevision
  } = useInventory();
  const canCorrect = isFeatureEnabled(user, 'history_correct');

  const [typeFilter, setTypeFilter] = useState<'ALL' | 'IN' | 'OUT' | 'TRANSFER'>('ALL');
  const [selectedTx, setSelectedTx] = useState<CanonicalTransactionView | null>(null);
  const [fetchedPeriodTx, setFetchedPeriodTx] = useState<CanonicalTransactionView[] | null>(null);
  const [isLoadingPeriod, setIsLoadingPeriod] = useState(false);
  const activityDisplay = useCatalogDisplayState('reports_activity', 25);

  // Correction modal state (append-only audit correction, never overwrite/delete)
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionOccurredLocal, setCorrectionOccurredLocal] = useState('');
  const [submittingCorrection, setSubmittingCorrection] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoadingPeriod(true);
    onLoadingChange?.(true);

    const filters = resolvedPeriod.isAllTime
      ? { limit: 500 }
      : {
          dateFrom: resolvedPeriod.startUtcIso,
          dateTo: resolvedPeriod.endUtcIso,
          limit: 500
        };

    activityApi
      .getTransactions(filters)
      .then((list) => {
        if (active) {
          setFetchedPeriodTx(list);
        }
      })
      .catch(() => {
        if (active) {
          setFetchedPeriodTx(null);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingPeriod(false);
          onLoadingChange?.(false);
        }
      });

    return () => {
      active = false;
      onLoadingChange?.(false);
    };
  }, [
    resolvedPeriod.isAllTime,
    resolvedPeriod.startUtcIso,
    resolvedPeriod.endUtcIso,
    syncRevision,
    transactions.length,
    onLoadingChange
  ]);

  const periodTransactions = useMemo(() => {
    const source = fetchedPeriodTx ?? transactions;
    if (resolvedPeriod.isAllTime) return source;
    const startMs = new Date(resolvedPeriod.startUtcIso).getTime();
    const endMs = new Date(resolvedPeriod.endUtcIso).getTime();
    return source.filter((tx) => {
      const ms = parseDateSafe(tx.occurred_at || tx.waktu).getTime();
      return ms >= startMs && ms <= endMs;
    });
  }, [fetchedPeriodTx, transactions, resolvedPeriod]);

  const isPeriodCapped = (fetchedPeriodTx?.length ?? 0) >= 500;

  const filteredTransactions = useMemo(() => {
    return periodTransactions.filter((tx) => {
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) {
        return false;
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const ref = (tx.reference_number || '').toLowerCase();
        const name = (tx.item_name || '').toLowerCase();
        const sku = (tx.item_sku || '').toLowerCase();
        const actor = (tx.actor_nama || tx.performed_by || '').toLowerCase();
        const recorder = (tx.recorded_by_nama || '').toLowerCase();
        const dest = (tx.recipient_destination || '').toLowerCase();
        const notes = (tx.notes || '').toLowerCase();
        return (
          ref.includes(q) ||
          name.includes(q) ||
          sku.includes(q) ||
          actor.includes(q) ||
          recorder.includes(q) ||
          dest.includes(q) ||
          notes.includes(q)
        );
      }
      return true;
    });
  }, [periodTransactions, typeFilter, searchQuery]);

  const txPagination = useMemo(
    () => paginateBatch(filteredTransactions, activityDisplay.page, activityDisplay.batchSize),
    [filteredTransactions, activityDisplay.page, activityDisplay.batchSize]
  );

  useEffect(() => {
    activityDisplay.resetPage();
  }, [
    typeFilter,
    searchQuery,
    resolvedPeriod.mode,
    resolvedPeriod.startUtcIso,
    activityDisplay.resetPage
  ]);

  const totalInCount = periodTransactions.filter(t => t.type === 'IN').length;
  const totalOutCount = periodTransactions.filter(t => t.type === 'OUT').length;
  const totalQtyOut = periodTransactions
    .filter(t => t.type === 'OUT' && t.item_unit !== 'meter')
    .reduce((acc, c) => acc + Number(c.quantity || 0), 0);
  const totalMeterOut = periodTransactions
    .filter(t => t.type === 'OUT')
    .reduce((acc, c) => {
      if (c.item_unit === 'meter') return acc + Number(c.quantity || 0);
      if (c.meter_total) return acc + Number(c.meter_total || 0);
      return acc;
    }, 0);
  const totalQtyIn = periodTransactions
    .filter(t => t.type === 'IN' && t.item_unit !== 'meter')
    .reduce((acc, c) => acc + Number(c.quantity || 0), 0);
  const totalMeterIn = periodTransactions
    .filter(t => t.type === 'IN')
    .reduce((acc, c) => acc + Number(c.meter_total || 0), 0);

  const getReferenceLabel = (tx: CanonicalTransactionView) => {
    switch (tx.reference_type) {
      case 'TICKET_EXTERNAL':
      case 'EXTERNAL_TICKET':
        return 'Tiket Insiden Lapangan';
      case 'TICKET_CABLE':
        return 'Tiket Pemakaian Kabel';
      case 'CABLE_ROLL_IN':
        return 'Input Roll Kabel';
      case 'CABLE_ROLL_OUT':
        return 'Keluar Roll Utuh';
      case 'CABLE_OUT':
        return 'Pemakaian Kabel (Meter)';
      case 'CABLE_LEGACY_MIGRATION':
        return 'Migrasi Kabel Legacy';
      case 'CABLE_REVERT':
        return 'Pembatalan Pemakaian Kabel';
      case 'PURCHASE_ORDER':
        return 'Purchase Order (PO)';
      case 'TECHNICIAN_REQUEST':
        return 'Permohonan Teknisi';
      case 'AUDIT_CORRECTION':
        return 'Koreksi Audit';
      case 'ROUTINE_MAINTENANCE':
        return 'Pemeliharaan Rutin';
      case 'EMERGENCY_REPAIR':
        return 'Perbaikan Darurat';
      case 'RETURN_RESTOCK':
        return 'Pengembalian / Retur';
      case 'STOCK_RESTORE':
        return tx.item_unit === 'roll' ? 'Pemulihan Roll ke Gudang' : 'Pemulihan ke Gudang';
      case 'REQUEST_COMPLETE':
        return 'Pemakaian Pelanggan';
      default:
        return tx.aksi ? tx.aksi.replace(/_/g, ' ') : 'Mutasi';
    }
  };

  const openCorrectionDialog = (tx: CanonicalTransactionView) => {
    setCorrectionReason('');
    setCorrectionOccurredLocal(getCurrentWibDateTimeLocalInput(new Date(tx.occurred_at || tx.waktu)));
    setCorrectionOpen(true);
  };

  const handleSubmitCorrection = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedTx) return;
    if (correctionReason.trim().length < 5) {
      showToast('Tulis alasan koreksi minimal 5 karakter.', 'warning');
      const reasonInput = e.currentTarget.querySelector<HTMLElement>('input[required]');
      triggerFieldShake(reasonInput, { focus: true, markInvalid: true });
      return;
    }

    setSubmittingCorrection(true);
    try {
      const occurredIso = correctionOccurredLocal ? wibLocalInputToUtcIso(correctionOccurredLocal) : undefined;
      await activityApi.correctTransaction(selectedTx.id_aktivitas, {
        alasan: correctionReason.trim(),
        occurred_at: occurredIso
      });
      showToast('Entri koreksi audit berhasil dicatat tanpa mengubah log historis.', 'success');
      setCorrectionOpen(false);
      setSelectedTx(null);
      await refreshData();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Entri koreksi belum bisa dicatat. Coba lagi.'), 'error');
    } finally {
      setSubmittingCorrection(false);
    }
  };

  useImperativeHandle(ref, () => ({
    exportExcel: async () => {
      try {
        const { exportWeeklyReportToExcel } = await import('../utils/multiFormatExporter');
        const periodSlug = getPeriodFilenameSlug(periodSelection);
        const periodLabels = getPeriodReportLabels(periodSelection.mode);
        exportWeeklyReportToExcel(
          filteredTransactions,
          `fieldops-audit-mutasi-${periodSlug}-${getWibDateKey(new Date())}.xlsx`,
          {
            title: periodLabels.excelTitle,
            periodLabel: resolvedPeriod.label
          }
        );
      } catch (err: unknown) {
        showToast(getErrorMessage(err, 'Ekspor Excel belum bisa dimuat. Coba lagi.'), 'error');
      }
    }
  }));

  const rootRef = useRef<HTMLDivElement>(null);
  useStaggerIn(rootRef, '[data-anim-card]', []);

  return (
    <div ref={rootRef} className="space-y-5">
      {/* 3 Bento KPI Cards (1+2 staggered bento di mobile, 3 kolom sejajar di sm+) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 items-start sm:items-stretch">
        <BentoKpiTile
          soft
          className="col-span-2 sm:col-span-1"
          label="Total Catatan Transaksi"
          value={periodTransactions.length}
          iconTone="accent"
          icon={<ArrowLeftRight className="w-4 h-4" />}
          caption={`Periode ${resolvedPeriod.label}`}
        />

        <BentoKpiTile
          soft
          label="Barang Keluar"
          value={totalOutCount}
          valueClass="text-outflow"
          iconTone="inverse"
          icon={<ArrowUpRight className="w-4 h-4" />}
          extra={`${totalQtyOut} unit/roll${totalMeterOut > 0 ? ` · ${totalMeterOut.toLocaleString('id-ID')} m kabel` : ''}`}
          caption="Pengeluaran tiket & pemakaian lapangan"
        />

        <BentoKpiTile
          soft
          label="Barang Masuk (Restock / Retur)"
          value={totalInCount}
          valueClass="text-inflow"
          iconTone="success"
          icon={<ArrowDownLeft className="w-4 h-4" />}
          extra={
            totalQtyIn > 0
              ? `${totalQtyIn} unit/roll${totalMeterIn > 0 ? ` · ${totalMeterIn.toLocaleString('id-ID')} m` : ''}`
              : undefined
          }
          caption="Penambahan & pengembalian ke box"
        />
      </div>

      {isPeriodCapped && (
        <AlertBanner variant="warning" role="status">
          Menampilkan 500 transaksi terbaru pada periode <strong>{resolvedPeriod.label}</strong>. Persempit filter ke Bulanan atau Mingguan untuk melihat seluruh riwayat.
        </AlertBanner>
      )}

      {/* Filter Bar */}
      <Card data-anim-card padding="md" className="sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-soft transition-colors">
        <div className="text-xs text-fg-muted flex items-center gap-2 flex-wrap">
          {isLoadingPeriod ? (
            <span>Memuat transaksi periode {resolvedPeriod.label}...</span>
          ) : searchQuery.trim() !== '' ? (
            <>
              <span>
                Filter pencarian header: <strong className="text-fg">&ldquo;{searchQuery}&rdquo;</strong> ({filteredTransactions.length} transaksi · {resolvedPeriod.label})
              </span>
              <Button
                variant="link"
                size="xs"
                onClick={() => setGlobalSearchQuery('')}
              >
                Reset
              </Button>
            </>
          ) : (
            <span>
              Menampilkan {filteredTransactions.length} transaksi periode <strong className="text-fg">{resolvedPeriod.label}</strong> (gunakan Search Bar di header untuk mencari).
            </span>
          )}
        </div>

        <HeroSegmentedTrack ariaLabel="Filter jenis mutasi" className="self-start md:self-auto">
          <HeroSegmentedButton
            active={typeFilter === 'ALL'}
            onClick={() => setTypeFilter('ALL')}
          >
            <span>Semua ({periodTransactions.length})</span>
          </HeroSegmentedButton>
          <HeroSegmentedButton
            active={typeFilter === 'IN'}
            onClick={() => setTypeFilter('IN')}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Masuk ({totalInCount})</span>
          </HeroSegmentedButton>
          <HeroSegmentedButton
            active={typeFilter === 'OUT'}
            onClick={() => setTypeFilter('OUT')}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Keluar ({totalOutCount})</span>
          </HeroSegmentedButton>
          <HeroSegmentedButton
            active={typeFilter === 'TRANSFER'}
            onClick={() => setTypeFilter('TRANSFER')}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Transfer</span>
          </HeroSegmentedButton>
        </HeroSegmentedTrack>
      </Card>

      {/* Transactions Table */}
      <Card data-anim-card padding="none" className="overflow-hidden shadow-soft transition-colors">
        <div className="px-4 sm:px-5 py-2.5 border-b border-line-subtle bg-inset/40">
          <CatalogDisplayToolbar
            compact
            batchSize={activityDisplay.batchSize}
            onChangeBatchSize={activityDisplay.setBatchSize}
            totalItems={txPagination.totalItems}
            startIndex={txPagination.startIndex}
            endIndex={txPagination.endIndex}
            itemLabel="transaksi"
          />
        </div>

        <Table>
          <THead>
            <Tr hoverable={false}>
              <Th>Waktu Kejadian (WIB)</Th>
              <Th>Jenis Mutasi</Th>
              <Th>Data Barang</Th>
              <Th align="right">Jumlah</Th>
              <Th>Referensi</Th>
              <Th>Pelaku &amp; Pencatat</Th>
              <Th>Tujuan / Box</Th>
              <Th align="right">Aksi</Th>
            </Tr>
          </THead>
          <TBody>
            {filteredTransactions.length === 0 ? (
              <Tr hoverable={false}>
                <Td colSpan={8} className="!p-0">
                  <EmptyState
                    size="lg"
                    description={
                      searchQuery.trim() !== '' || typeFilter !== 'ALL'
                        ? `Belum ada catatan transaksi pada periode ${resolvedPeriod.label} yang sesuai dengan filter. Ubah kata kunci, jenis mutasi, atau periode.`
                        : `Belum ada transaksi mutasi tercatat pada periode ${resolvedPeriod.label}. Catat barang masuk atau ubah periode filter untuk melihat riwayat lain.`
                    }
                  />
                </Td>
              </Tr>
            ) : (
              txPagination.pagedItems.map((tx) => {
                const isIn = tx.type === 'IN';
                const isOut = tx.type === 'OUT';

                return (
                  <Tr
                    key={tx.id_aktivitas}
                    interactive
                    className="group"
                    onClick={() => setSelectedTx(tx)}
                  >
                    <Td mono nowrap className="text-fg-sub text-xs">
                      <div>{formatWibDateTime(tx.occurred_at || tx.waktu)}</div>
                      {tx.recorded_at && tx.occurred_at && tx.recorded_at !== tx.occurred_at && (
                        <div className="text-xs text-fg-muted">
                          Dicatat: {formatWibDateTime(tx.recorded_at)}
                        </div>
                      )}
                    </Td>

                    <Td nowrap>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isIn
                            ? 'text-success'
                            : isOut
                            ? 'text-fg'
                            : 'text-info'
                        }`}
                      >
                        {isIn ? (
                          <>
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                            <span>MASUK (IN)</span>
                          </>
                        ) : isOut ? (
                          <>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            <span>KELUAR (OUT)</span>
                          </>
                        ) : (
                          <>
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            <span>{tx.aksi.toUpperCase()}</span>
                          </>
                        )}
                      </span>
                      {tx.correction_of_id && (
                        <div className="text-xs text-warning font-mono mt-0.5">
                          Koreksi dari {tx.correction_of_id}
                        </div>
                      )}
                    </Td>

                    <Td className="max-w-xs">
                      <div className="font-semibold text-fg group-hover:text-accent-text transition-colors truncate">
                        {tx.item_name || '-'}
                      </div>
                      <div className="font-mono text-xs text-fg-muted truncate">
                        {tx.item_sku || '-'}
                      </div>
                    </Td>

                    <Td align="right" mono nowrap>
                      <div>
                        <span
                          className={`font-semibold text-sm ${
                            isIn
                              ? 'text-success'
                              : isOut
                              ? 'text-fg'
                              : 'text-info'
                          }`}
                        >
                          {isIn ? `+${tx.quantity}` : isOut ? `-${tx.quantity}` : tx.quantity}
                        </span>
                        <span className="text-fg-muted ml-1 font-sans text-xs">
                          {tx.item_unit || 'unit'}
                        </span>
                      </div>
                      {tx.sub_info && (
                        <div className="text-xs text-fg-muted tabular-nums mt-0.5">
                          {tx.sub_info}
                        </div>
                      )}
                    </Td>

                    <Td nowrap>
                      <div className="font-mono font-semibold text-fg">
                        {tx.reference_number || '-'}
                      </div>
                      <div className="text-xs text-fg-muted">
                        {getReferenceLabel(tx)}
                      </div>
                    </Td>

                    <Td className="text-fg-sub">
                      <div className="font-semibold text-fg">
                        {tx.actor_nama || tx.performed_by || '-'}
                      </div>
                      {tx.is_on_behalf && (
                        <div className="text-xs text-warning flex items-center gap-1 mt-0.5">
                          <UserCheck className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-[180px]" title={tx.on_behalf_reason || ''}>
                            Dibuatkan oleh {tx.recorded_by_nama}
                          </span>
                        </div>
                      )}
                    </Td>

                    <Td
                      className="text-fg-sub max-w-[180px] truncate"
                      title={tx.recipient_destination || tx.box_tujuan || tx.box_asal || ''}
                    >
                      {tx.recipient_destination || tx.box_tujuan || tx.box_asal || '-'}
                    </Td>

                    <Td align="right" nowrap onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="secondary"
                        size="xs"
                        leftIcon={<Printer className="w-3 h-3" />}
                        onClick={() => onPrintTransaction(tx)}
                        title="Cetak Bukti Transaksi / Surat Jalan"
                      >
                        <span>Bukti</span>
                      </Button>
                    </Td>
                  </Tr>
                );
              })
            )}
          </TBody>
        </Table>

        {txPagination.totalItems > 0 && (
          <div className="px-4 sm:px-5 pb-3.5">
            <CatalogPaginationFooter
              compact
              currentPage={txPagination.currentPage}
              totalPages={txPagination.totalPages}
              totalItems={txPagination.totalItems}
              startIndex={txPagination.startIndex}
              endIndex={txPagination.endIndex}
              onPageChange={activityDisplay.setPage}
              itemLabel="transaksi"
            />
          </div>
        )}
      </Card>

      {/* Transaction Detail Modal */}
      {selectedTx && (
        <Modal
          isOpen={Boolean(selectedTx)}
          onClose={() => {
            setSelectedTx(null);
            setCorrectionOpen(false);
          }}
          size="md"
          className="!max-w-lg"
          closeOnBackdrop={false}
          closeOnEsc={false}
          labelledBy="tx-detail-modal-title"
        >
          <ModalHeader
            onClose={() => {
              setSelectedTx(null);
              setCorrectionOpen(false);
            }}
          >
            <div className="flex items-center gap-2">
              {selectedTx.type === 'IN' ? (
                <ArrowDownLeft className="w-5 h-5 text-success shrink-0" />
              ) : selectedTx.type === 'OUT' ? (
                <ArrowUpRight className="w-5 h-5 text-fg shrink-0" />
              ) : (
                <ArrowLeftRight className="w-5 h-5 text-info shrink-0" />
              )}
              <div className="min-w-0">
                <h3 id="tx-detail-modal-title" className="font-semibold text-fg text-sm truncate">
                  Detail Mutasi: {selectedTx.reference_number || selectedTx.id_aktivitas}
                </h3>
                <p className="text-xs font-mono text-fg-muted">
                  ID Log: {selectedTx.id_aktivitas}
                </p>
              </div>
            </div>
          </ModalHeader>

          <ModalBody className="space-y-3 text-xs">
            <div className="ui-surface-modal-sub p-3 rounded-[var(--radius-inner)] space-y-1">
              <div className="text-fg-muted font-medium">Data Barang:</div>
              <div className="font-semibold text-fg text-sm">{selectedTx.item_name}</div>
              <div className="font-mono text-fg-muted">{selectedTx.item_sku}</div>
              <div className="pt-2 flex flex-wrap items-baseline gap-2">
                <span className="text-fg-muted">Volume Mutasi:</span>
                <span
                  className={`text-base font-semibold font-mono tabular-nums ${
                    selectedTx.type === 'IN'
                      ? 'text-success'
                      : 'text-fg'
                  }`}
                >
                  {selectedTx.type === 'IN' ? '+' : selectedTx.type === 'OUT' ? '-' : ''}
                  {selectedTx.quantity} {selectedTx.item_unit || 'unit'}
                </span>
                  {selectedTx.sub_info && (
                    <span className="text-xs font-mono text-fg-muted tabular-nums">
                      · {selectedTx.sub_info}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-fg-sub">
                <div>
                  <div className="text-fg-muted font-medium flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Waktu Kejadian (WIB):</span>
                  </div>
                  <div className="font-mono text-fg-label tabular-nums">
                    {formatWibDateTime(selectedTx.occurred_at || selectedTx.waktu)}
                  </div>
                </div>
                <div>
                  <div className="text-fg-muted font-medium">Waktu Dicatat (WIB):</div>
                  <div className="font-mono text-fg-label tabular-nums">
                    {formatWibDateTime(selectedTx.recorded_at || selectedTx.waktu)}
                  </div>
                </div>
                <div>
                  <div className="text-fg-muted font-medium">Pelaku Transaksi:</div>
                  <div className="font-semibold text-fg">
                    {selectedTx.actor_nama || selectedTx.performed_by}
                  </div>
                </div>
                <div>
                  <div className="text-fg-muted font-medium">Dicatat Oleh:</div>
                  <div className="font-medium text-fg-label">
                    {selectedTx.recorded_by_nama || selectedTx.performed_by}
                  </div>
                </div>
              </div>

              {selectedTx.is_on_behalf && (
                <AlertBanner
                  variant="warning"
                  role="none"
                  icon={<UserCheck className="w-4 h-4" />}
                  title={`Transaksi Atas Nama (Dibuatkan oleh ${selectedTx.recorded_by_nama})`}
                  className="p-2.5"
                >
                  <span className="text-xs">Alasan: {selectedTx.on_behalf_reason || '-'}</span>
                </AlertBanner>
              )}

              {selectedTx.correction_of_id && (
                <AlertBanner
                  variant="info"
                  role="none"
                  icon={false}
                  className="p-2.5 !bg-inset !border-line-subtle !text-fg-sub font-mono text-xs"
                >
                  Entri Koreksi untuk Log Asli: <strong>{selectedTx.correction_of_id}</strong>
                </AlertBanner>
              )}

              {selectedTx.details && selectedTx.details.length > 0 && (
                <div>
                  <div className="text-fg-muted font-medium mb-1">
                    Rincian Item ({selectedTx.details.length}):
                  </div>
                  <div className="max-h-36 overflow-y-auto ui-surface-modal-sub rounded-[var(--radius-inner)] divide-y divide-line-subtle">
                    {selectedTx.details.map((d) => (
                      <div key={d.id} className="p-2 flex items-center justify-between gap-2 text-xs">
                        <div className="truncate">
                          <div className="font-semibold text-fg-label truncate">
                            {d.nama_snapshot}
                          </div>
                          {d.kode_id && (
                            <div className="font-mono text-fg-muted">{d.kode_id}</div>
                          )}
                        </div>
                        <span className="font-mono font-semibold tabular-nums text-fg shrink-0">
                          {d.jumlah} {selectedTx.detail_unit || 'unit'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="text-fg-muted font-medium">Tujuan / Lokasi:</div>
                <div className="font-medium text-fg-label ui-surface-modal-sub p-2 rounded-[var(--radius-inner)] mt-1">
                  {selectedTx.recipient_destination || selectedTx.box_tujuan || selectedTx.box_asal || '-'}
                </div>
              </div>

              <div>
                <div className="text-fg-muted font-medium">Catatan / Detail Pekerjaan:</div>
                <div className="text-fg-sub ui-surface-modal-sub p-2.5 rounded-[var(--radius-inner)] mt-1 leading-relaxed">
                  {selectedTx.notes || 'Tidak ada catatan tambahan.'}
                </div>
              </div>

              {/* Inline Audit Correction Form */}
              {correctionOpen && canCorrect && (
                <form
                  onSubmit={handleSubmitCorrection}
                  className="p-3 rounded-[var(--radius-inner)] bg-warning-soft border border-warning-line space-y-2.5"
                >
                  <div className="font-semibold text-warning flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Catat Entri Koreksi Audit</span>
                  </div>
                  <p className="text-xs text-warning">
                    Catatan asli tetap permanen. Sistem menambahkan entri koreksi baru yang merujuk ke {selectedTx.id_aktivitas}.
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-fg-label mb-1">
                      Alasan Koreksi Audit (wajib min. 5 karakter)
                    </label>
                    <Input
                      size="sm"
                      type="text"
                      required
                      minLength={5}
                      value={correctionReason}
                      onChange={(e) => setCorrectionReason(e.target.value)}
                      placeholder="Contoh: Salah input jam kejadian saat penarikan lapangan"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-fg-label mb-1">
                      Waktu Kejadian Terkoreksi (WIB)
                    </label>
                    <Input
                      size="sm"
                      type="datetime-local"
                      value={correctionOccurredLocal}
                      onChange={(e) => setCorrectionOccurredLocal(e.target.value)}
                      mono
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setCorrectionOpen(false)}
                    >
                      Batal
                    </Button>
                    <Button
                      type="submit"
                      variant="warning"
                      size="sm"
                      loading={submittingCorrection}
                    >
                      {submittingCorrection ? 'Menyimpan...' : 'Simpan Koreksi Audit'}
                    </Button>
                  </div>
                </form>
              )}
          </ModalBody>

          <ModalFooter className="!justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Printer className="w-4 h-4" />}
                onClick={() => {
                  onPrintTransaction(selectedTx);
                  setSelectedTx(null);
                }}
              >
                <span>Cetak Lembar Serah Terima</span>
              </Button>
              {canCorrect && !correctionOpen && (
                <Button
                  variant="warning-soft"
                  size="sm"
                  leftIcon={<ShieldAlert className="w-3.5 h-3.5" />}
                  onClick={() => openCorrectionDialog(selectedTx)}
                >
                  <span>Catat Koreksi Audit</span>
                </Button>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedTx(null);
                setCorrectionOpen(false);
              }}
            >
              Tutup
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </div>
  );
});

TransactionHistory.displayName = 'TransactionHistory';
