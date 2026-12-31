/**
 * Read-only Database Connection Status Panel
 * Configuration is managed strictly on the server (.env / CLI: npm run setup:db).
 */

import React from 'react';
import {
  CheckCircle2,
  Database,
  RefreshCw,
  Server,
  Terminal,
  AlertTriangle,
  XCircle
} from 'lucide-react';
import type {
  SystemCheckReport,
  SystemMaskedSettings
} from '../../services/setupApi';
import { AlertBanner } from '../common/AlertBanner';
import { Button } from '../common/Button';
import { Card, CardInset } from '../common/Card';
import { StatusPill } from '../common/CardKit';

interface DatabaseSetupPanelProps {
  settings: SystemMaskedSettings | null;
  report: SystemCheckReport | null;
  isChecking: boolean;
  onRunCheck: () => Promise<void>;
  canRefresh: boolean;
}

export const DatabaseSetupPanel: React.FC<DatabaseSetupPanelProps> = ({
  settings,
  report,
  isChecking,
  onRunCheck,
  canRefresh
}) => {
  const probe = report?.databaseProbe;
  const dbCheck = report?.checks.find((c) => c.key === 'database');
  const isConnected = Boolean(probe?.connected);
  const isActiveRuntime = Boolean(settings?.database.runtimeActiveMariaDb);

  const statusTone = isConnected ? 'success' : isActiveRuntime ? 'warning' : 'danger';
  const statusLabel = isConnected
    ? 'Terhubung'
    : probe
    ? 'Tidak Terjangkau'
    : isActiveRuntime
    ? 'Pool Aktif'
    : 'Mode Memori Lokal';

  const infoItems: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'Host Database', value: settings?.database.host || probe?.host || '-', mono: true },
    { label: 'Port', value: String(settings?.database.port ?? probe?.port ?? '-'), mono: true },
    { label: 'Nama Database', value: settings?.database.name || probe?.database || '-', mono: true },
    { label: 'Username', value: settings?.database.user || probe?.user || '-', mono: true },
    {
      label: 'Kata Sandi User',
      value: settings?.database.password.hasValue ? 'Tersimpan di server' : 'Belum diatur'
    },
    {
      label: 'Mode Runtime Aktif',
      value: isActiveRuntime ? 'Database Server Aktif' : 'Memori Lokal (Fallback)'
    }
  ];

  return (
    <div className="space-y-6">
      <Card padding="xl" className="space-y-5 shadow-soft">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line-subtle pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[0.75rem] bg-inset border border-line flex items-center justify-center text-fg-muted shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-fg">
                Status Koneksi Database
              </h2>
              <p className="text-xs text-fg-muted">
                Tampilan baca-saja (read-only). Pengaturan database dan cadangan data tidak lagi dikelola dari aplikasi web.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <StatusPill tone={statusTone} size="xs" bordered>
              {statusLabel}
            </StatusPill>
            {canRefresh && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={isChecking}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => void onRunCheck()}
              >
                <span>{isChecking ? 'Memeriksa...' : 'Periksa Ulang Status'}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Ringkasan diagnostik koneksi */}
        {probe && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <CardInset className="p-3 space-y-1">
              <div className="text-fg-muted flex items-center gap-1.5">
                {probe.connected ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-danger shrink-0" />
                )}
                <span>Status Koneksi</span>
              </div>
              <div className={`font-semibold ${probe.connected ? 'text-success' : 'text-danger'}`}>
                {probe.connected ? 'Terhubung' : 'Gagal Terhubung'}
              </div>
            </CardInset>

            <CardInset className="p-3 space-y-1">
              <div className="text-fg-muted">Latensi</div>
              <div className="font-semibold font-mono tabular-nums text-fg">
                {probe.connected ? `${probe.latencyMs} ms` : '-'}
              </div>
            </CardInset>

            <CardInset className="p-3 space-y-1">
              <div className="text-fg-muted">Jumlah Tabel</div>
              <div className="font-semibold font-mono tabular-nums text-fg">
                {probe.connected ? probe.tableCount : '-'}
              </div>
            </CardInset>

            <CardInset className="p-3 space-y-1">
              <div className="text-fg-muted">Skema Inti</div>
              <div className={`font-semibold ${probe.hasCoreTables ? 'text-success' : 'text-warning'}`}>
                {probe.connected
                  ? probe.hasCoreTables
                    ? 'Lengkap'
                    : `Kurang ${probe.missingCoreTables.length} tabel`
                  : '-'}
              </div>
            </CardInset>
          </div>
        )}

        {/* Parameter aktif (read-only, tanpa rahasia) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {infoItems.map((item) => (
            <div
              key={item.label}
              className="p-3 rounded-[var(--radius-inner)] bg-control border border-line space-y-1"
            >
              <div className="text-fg-muted">{item.label}</div>
              <div className={`font-semibold text-fg break-all ${item.mono ? 'font-mono tabular-nums' : ''}`}>
                {item.value}
              </div>
            </div>
          ))}
        </div>

        {probe?.serverVersion && (
          <div className="flex items-center gap-2 text-xs text-fg-sub">
            <Server className="w-3.5 h-3.5 text-fg-muted shrink-0" />
            <span>
              Versi server: <span className="font-mono text-fg">{probe.serverVersion}</span>
            </span>
          </div>
        )}

        {probe && !probe.connected && probe.error && (
          <AlertBanner
            variant="warning"
            title={<span className="font-semibold">Koneksi database belum terjangkau</span>}
          >
            <div className="text-xs font-mono break-words opacity-90">{probe.error}</div>
          </AlertBanner>
        )}

        {probe && probe.connected && !probe.hasCoreTables && probe.missingCoreTables.length > 0 && (
          <AlertBanner
            variant="warning"
            title={
              <span className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Skema tabel inti belum lengkap
              </span>
            }
          >
            <div className="text-xs font-mono break-words opacity-90">
              Tabel belum ditemukan: {probe.missingCoreTables.join(', ')}
            </div>
          </AlertBanner>
        )}

        {!probe && dbCheck && (
          <AlertBanner
            variant={dbCheck.status === 'connected' ? 'success' : 'warning'}
            title={<span className="font-semibold">{dbCheck.summary}</span>}
          >
            <div className="text-xs opacity-90">{dbCheck.details}</div>
          </AlertBanner>
        )}

        <AlertBanner
          variant="info"
          icon={<Terminal className="w-4 h-4 shrink-0" />}
          title={<span className="font-semibold">Dikelola langsung melalui server</span>}
        >
          <p className="text-xs opacity-90">
            Untuk mengubah host, port, kredensial database, atau menjalankan migrasi, perbarui berkas{' '}
            <code className="font-mono">.env</code> di server atau jalankan perintah CLI{' '}
            <code className="font-mono">npm run setup:db</code>.
          </p>
        </AlertBanner>
      </Card>
    </div>
  );
};
