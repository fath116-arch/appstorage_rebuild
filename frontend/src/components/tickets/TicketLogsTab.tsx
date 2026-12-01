import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { formatWibDateTime } from '../../utils/timezone';
import {
  CATALOG_BATCH_OPTIONS,
  CatalogBatchSize,
  CatalogPaginationFooter,
  paginateBatch,
} from '../catalog/CatalogDisplayControls';
import {
  EVENT_LABELS,
  SOURCE_LABELS,
  TicketIntegrationLogEntry,
} from './types';

interface TicketLogsTabProps {
  integrationLogs: TicketIntegrationLogEntry[];
  logsLoading: boolean;
  logsError: string | null;
  logSourceFilter: 'ALL' | 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI';
  setLogSourceFilter: React.Dispatch<React.SetStateAction<'ALL' | 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI'>>;
  logStatusFilter: 'all' | 'success' | 'failed';
  setLogStatusFilter: React.Dispatch<React.SetStateAction<'all' | 'success' | 'failed'>>;
  logSearch: string;
  setLogSearch: React.Dispatch<React.SetStateAction<string>>;
  onRefreshLogs: () => Promise<void>;
}

export const TicketLogsTab: React.FC<TicketLogsTabProps> = ({
  integrationLogs,
  logsLoading,
  logsError,
  logSourceFilter,
  setLogSourceFilter,
  logStatusFilter,
  setLogStatusFilter,
  logSearch,
  setLogSearch,
  onRefreshLogs,
}) => {
  const [logPage, setLogPage] = useState(1);
  const [logBatchSize, setLogBatchSize] = useState<CatalogBatchSize>(25);

  const pagedLogs = useMemo(
    () => paginateBatch(integrationLogs, logPage, logBatchSize),
    [integrationLogs, logPage, logBatchSize]
  );

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Log Aktivitas Integrasi Tiket
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Rekam jejak persisten Webhook (potong, refund, retry idempoten, cek stok, rate limit 429), simulasi UI, dan manajemen API Key (hingga 1.000 baris terbaru).
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshLogs}
            disabled={logsLoading}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang Log</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
          <div className="md:col-span-5 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={logSearch}
              onChange={e => {
                setLogSearch(e.target.value);
                setLogPage(1);
              }}
              placeholder="Cari no. tiket, API Key, AKT-..., SKU, box, keterangan..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={logSourceFilter}
              onChange={e => {
                setLogSourceFilter(e.target.value as typeof logSourceFilter);
                setLogPage(1);
              }}
              className="w-full py-1.5 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">Semua Sumber</option>
              <option value="WEBHOOK">Webhook Eksternal</option>
              <option value="SIMULATOR">Simulator UI</option>
              <option value="ADMIN_UI">Kelola API Key</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={logStatusFilter}
              onChange={e => {
                setLogStatusFilter(e.target.value as typeof logStatusFilter);
                setLogPage(1);
              }}
              className="w-full py-1.5 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="all">Semua Status</option>
              <option value="success">Sukses (2xx)</option>
              <option value="failed">Gagal (4xx/5xx)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={logBatchSize}
              onChange={e => {
                setLogBatchSize(Number(e.target.value) as CatalogBatchSize);
                setLogPage(1);
              }}
              className="w-full py-1.5 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums text-slate-900 dark:text-slate-100"
            >
              {CATALOG_BATCH_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {opt} per halaman
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {logsError && (
        <div className="m-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{logsError}</span>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-medium">
            <tr>
              <th className="py-3 px-4">Waktu (WIB)</th>
              <th className="py-3 px-4">Sumber &amp; Event</th>
              <th className="py-3 px-4">Tiket / Referensi</th>
              <th className="py-3 px-4">Sistem / API Key</th>
              <th className="py-3 px-4">Data Barang</th>
              <th className="py-3 px-4 text-center">Status HTTP</th>
              <th className="py-3 px-4">Keterangan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {logsLoading && integrationLogs.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  Memuat log aktivitas integrasi...
                </td>
              </tr>
            ) : pagedLogs.pagedItems.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  Belum ada aktivitas integrasi tiket yang cocok dengan filter saat ini.
                </td>
              </tr>
            ) : (
              pagedLogs.pagedItems.map(log => {
                const isSuccess = log.httpStatus < 400;
                const isRateLimit = log.httpStatus === 429;
                return (
                  <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 align-top">
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono tabular-nums text-[11px] whitespace-nowrap">
                      {formatWibDateTime(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {EVENT_LABELS[log.eventType] || log.eventType}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {SOURCE_LABELS[log.source] || log.source}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {log.ticketId ? (
                        <>
                          <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            {log.ticketId}
                          </div>
                          {log.ticketTitle && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[170px]">
                              {log.ticketTitle}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                      {log.activityId && (
                        <div className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                          {log.activityId}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {log.systemName || '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {log.apiKeyName ? `Key: ${log.apiKeyName}` : log.actorName ? `Oleh: ${log.actorName}` : ''}
                        {log.technicianName ? ` · Teknisi: ${log.technicianName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      {log.items && log.items.length > 0 ? (
                        <div className="space-y-0.5">
                          {log.items.map((ir, i) => (
                            <div key={i} className="text-[11px] text-slate-700 dark:text-slate-300">
                              <span className="font-mono tabular-nums font-bold">{ir.quantity}x</span>{' '}
                              <span>{ir.name || ir.sku}</span>
                              {ir.boxKode && (
                                <span className="text-slate-500 dark:text-slate-400 font-mono"> [{ir.boxKode}]</span>
                              )}
                              {ir.remainingQty !== undefined && (
                                <span className="text-slate-400 font-mono"> (Sisa: {ir.remainingQty})</span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-mono tabular-nums font-bold text-[11px] ${
                          isSuccess
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isRateLimit
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isSuccess ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        {log.httpStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 text-[11px] max-w-sm">
                      {log.message}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="p-3.5">
        <CatalogPaginationFooter
          currentPage={pagedLogs.currentPage}
          totalPages={pagedLogs.totalPages}
          totalItems={pagedLogs.totalItems}
          startIndex={pagedLogs.startIndex}
          endIndex={pagedLogs.endIndex}
          onPageChange={setLogPage}
          itemLabel="log integrasi"
          compact
        />
      </div>
    </div>
  );
};
