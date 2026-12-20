/**
 * Read-only Cloudflare Tunnel Status Panel & Mobile QR Access Guide
 * Configuration is managed strictly on the server (.env / CLI: npm run setup:tunnel).
 */

import React from 'react';
import {
  CheckCircle2,
  Cloud,
  Globe,
  RefreshCw,
  Terminal,
  AlertTriangle
} from 'lucide-react';
import type {
  SystemCheckReport,
  SystemMaskedSettings
} from '../../services/setupApi';
import { MobileAccessModal } from '../MobileAccessModal';
import { AlertBanner } from '../common/AlertBanner';
import { Button } from '../common/Button';
import { Card, CardInset } from '../common/Card';
import { StatusPill } from '../common/CardKit';

interface TunnelSetupPanelProps {
  settings: SystemMaskedSettings | null;
  report: SystemCheckReport | null;
  isChecking: boolean;
  onRunCheck: (publicUrl?: string) => Promise<void>;
  canRefresh: boolean;
}

export const TunnelSetupPanel: React.FC<TunnelSetupPanelProps> = ({
  settings,
  report,
  isChecking,
  onRunCheck,
  canRefresh
}) => {
  const inspection = report?.tunnelInspection || settings?.tunnel.inspection;
  const publicUrl = settings?.tunnel.publicUrl?.trim() || '';
  const probe = report?.publicUrlProbe;
  const tunnelCheck = report?.checks.find((c) => c.key === 'tunnel');

  const isValidToken = Boolean(inspection?.validFormat);
  const isConfigured = Boolean(inspection?.configured);

  const statusTone = isValidToken ? 'emerald' : isConfigured ? 'amber' : 'slate';
  const statusLabel = isValidToken
    ? 'Token Valid'
    : isConfigured
    ? 'Format Perlu Dicek'
    : 'Belum Diatur';

  return (
    <div className="space-y-6">
      <Card padding="xl" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line-subtle pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[0.75rem] bg-inset border border-line flex items-center justify-center text-fg-muted shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-fg">
                Status Cloudflare Tunnel
              </h2>
              <p className="text-xs text-fg-muted">
                Tampilan baca-saja (read-only). Token dan URL publik tunnel tidak lagi dikelola dari aplikasi web.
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
                onClick={() => void onRunCheck(publicUrl || undefined)}
              >
                <span>{isChecking ? 'Memeriksa...' : 'Periksa Ulang Status'}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Ringkasan status token & jangkauan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <CardInset className="p-3 space-y-1">
            <div className="text-fg-muted flex items-center gap-1.5">
              {isValidToken ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0" />
              )}
              <span>Status Token</span>
            </div>
            <div className={`font-semibold ${isValidToken ? 'text-success' : isConfigured ? 'text-warning' : 'text-fg-sub'}`}>
              {isValidToken
                ? 'Valid'
                : isConfigured
                ? 'Format tidak valid'
                : 'Belum diatur di server'}
            </div>
          </CardInset>

          <CardInset className="p-3 space-y-1">
            <div className="text-fg-muted flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-fg-muted shrink-0" />
              <span>URL Publik</span>
            </div>
            <div className="font-semibold font-mono text-fg break-all">
              {publicUrl || '-'}
            </div>
          </CardInset>

          <CardInset className="p-3 space-y-1">
            <div className="text-fg-muted">Jangkauan Endpoint Publik</div>
            <div
              className={`font-semibold font-mono tabular-nums ${
                probe
                  ? probe.reachable
                    ? 'text-success'
                    : 'text-danger'
                  : 'text-fg-sub'
              }`}
            >
              {probe
                ? probe.reachable
                  ? `Terjangkau (${probe.latencyMs ?? 0} ms)`
                  : 'Tidak terjangkau'
                : 'Belum diuji'}
            </div>
          </CardInset>
        </div>

        {(inspection?.tunnelId || inspection?.accountTagPreview) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-[var(--radius-inner)] bg-card dark:bg-elevated border border-line space-y-1">
              <div className="text-fg-muted">Tunnel ID</div>
              <div className="font-semibold font-mono text-fg break-all">
                {inspection.tunnelId || '-'}
              </div>
            </div>
            <div className="p-3 rounded-[var(--radius-inner)] bg-card dark:bg-elevated border border-line space-y-1">
              <div className="text-fg-muted">Pratinjau Account Tag</div>
              <div className="font-semibold font-mono text-fg break-all">
                {inspection.accountTagPreview || '-'}
              </div>
            </div>
          </div>
        )}

        {(inspection?.reason || tunnelCheck?.details) && (
          <AlertBanner
            variant={isValidToken ? 'success' : isConfigured ? 'warning' : 'info'}
            title={<span className="font-semibold">{tunnelCheck?.summary || statusLabel}</span>}
          >
            <div className="space-y-1 text-xs opacity-90">
              <div>{inspection?.reason || tunnelCheck?.details}</div>
              {probe && !probe.reachable && probe.error && (
                <div className="font-mono break-words">{probe.error}</div>
              )}
            </div>
          </AlertBanner>
        )}

        <AlertBanner
          variant="info"
          icon={<Terminal className="w-4 h-4 shrink-0" />}
          title={<span className="font-semibold">Dikelola langsung melalui server</span>}
        >
          <p className="text-xs opacity-90">
            Untuk menambah, memperbarui, atau menghapus <code className="font-mono">CLOUDFLARE_TUNNEL_TOKEN</code> dan{' '}
            <code className="font-mono">CLOUDFLARE_PUBLIC_URL</code>, ubah berkas <code className="font-mono">.env</code> di server atau jalankan{' '}
            <code className="font-mono">npm run setup:tunnel</code> lalu mulai ulang layanan <code className="font-mono">cloudflared</code>.
          </p>
        </AlertBanner>
      </Card>

      {/* Embedded Mobile Access & QR Code Guide (Read-only URL) */}
      <MobileAccessModal
        embedded
        isOpen
        onClose={() => {}}
        publicTunnelUrl={publicUrl || undefined}
      />
    </div>
  );
};
