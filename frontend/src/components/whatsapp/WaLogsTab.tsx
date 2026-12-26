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
          <h3 className="font-semibold text-fg text-sm">
            Riwayat Log Pengiriman WhatsApp
          </h3>
          <p className="text-fg-muted text-xs">
            Catatan antrean simulasi ketik (60–84 KPM) dan hasil respons gateway (Fonnte, Wablas, Webhook kustom). Kode OTP otomatis disamarkan.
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
                <Td mono nowrap className="text-fg-muted">
                  {new Date(lg.sent_at).toLocaleString('id-ID')}
                </Td>
                <Td className="font-semibold text-fg-label font-sans">
                  {lg.trigger_type}
                </Td>
                <Td className="max-w-xs truncate" title={lg.recipients}>
                  {lg.recipients}
                </Td>
                <Td className="max-w-md font-sans text-fg-sub space-y-1">
                  <div>{lg.message_snippet}</div>
                  {lg.fonnte_response && (
                    <div className="text-xs text-fg-muted font-mono break-words">
                      Gateway: {lg.fonnte_response}
                    </div>
                  )}
                </Td>
                <Td align="center" className="font-semibold font-sans">
                  {lg.fonnte_status === 'SUCCESS' ? (
                    <span className="text-success">BERHASIL</span>
                  ) : lg.fonnte_status === 'SIMULATED' ? (
                    <span className="text-info">SIMULASI</span>
                  ) : lg.fonnte_status === 'COOLDOWN_QUEUED' ? (
                    <span className="text-warning">DIANTREKAN</span>
                  ) : (
                    <span className="text-danger">GAGAL</span>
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
