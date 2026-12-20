/**
 * WhatsApp Delivery Logs Tab
 */

import React from 'react';
import { RefreshCw } from 'lucide-react';
import { WaLogItem } from '../../services/whatsappService';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { Table, THead, TBody, Tr, Th, Td } from '../common/Table';

interface WaLogsTabProps {
  logs: WaLogItem[];
  onRefreshLogs: () => void;
}

export const WaLogsTab: React.FC<WaLogsTabProps> = ({ logs, onRefreshLogs }) => {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
            Riwayat Log Pengiriman WhatsApp
          </h3>
          <p className="text-slate-500 dark:text-slate-400 text-xs">
            Catatan pengiriman riil via Fonnte Gateway beserta pemicu dan status pengiriman.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={onRefreshLogs}
        >
          <span>Segarkan Log</span>
        </Button>
      </div>

      <Table framed>
        <THead>
          <Tr hoverable={false}>
            <Th>Waktu</Th>
            <Th>Pemicu</Th>
            <Th>Penerima</Th>
            <Th>Ringkasan Pesan</Th>
            <Th align="center">Status</Th>
          </Tr>
        </THead>
        <TBody className="font-mono text-xs">
          {logs.length === 0 ? (
            <Tr hoverable={false}>
              <Td colSpan={5} className="!p-0 font-sans">
                <EmptyState
                  size="md"
                  description="Belum ada riwayat pengiriman alert WhatsApp."
                />
              </Td>
            </Tr>
          ) : (
            logs.map(lg => (
              <Tr key={lg.id}>
                <Td mono nowrap className="text-slate-600 dark:text-slate-400">
                  {new Date(lg.sent_at).toLocaleString('id-ID')}
                </Td>
                <Td className="font-semibold text-slate-800 dark:text-slate-200 font-sans">
                  {lg.trigger_type}
                </Td>
                <Td className="max-w-xs truncate" title={lg.recipients}>
                  {lg.recipients}
                </Td>
                <Td className="max-w-md font-sans text-slate-700 dark:text-slate-300">
                  <div>{lg.message_snippet}</div>
                  {lg.fonnte_response && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono italic">
                      Gateway: {lg.fonnte_response}
                    </div>
                  )}
                </Td>
                <Td align="center" className="font-semibold font-sans">
                  {lg.fonnte_status === 'SUCCESS' ? (
                    <span className="text-emerald-700 dark:text-emerald-400">BERHASIL</span>
                  ) : lg.fonnte_status === 'SIMULATED' ? (
                    <span className="text-blue-700 dark:text-blue-400">SIMULASI</span>
                  ) : lg.fonnte_status === 'COOLDOWN_QUEUED' ? (
                    <span className="text-amber-700 dark:text-amber-400">DIANTREKAN</span>
                  ) : (
                    <span className="text-rose-700 dark:text-rose-400">GAGAL</span>
                  )}
                </Td>
              </Tr>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
};
