/**
 * Cloudflare Tunnel (.env Token + Validation + URL Probe) & Mobile QR Access Panel
 * Rendered full-width inside the Setting tab (Developer & Admin only)
 */

import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Save,
  Trash2,
  Terminal
} from 'lucide-react';
import {
  PublicUrlProbe,
  SystemMaskedSettings,
  TunnelTokenInspection,
  setupApi
} from '../../services/setupApi';
import { MobileAccessModal } from '../MobileAccessModal';
import { useToast } from '../../context/ToastContext';
import { AlertBanner } from '../common/AlertBanner';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { Checkbox } from '../common/Checkbox';
import { Input } from '../common/FormControls';

interface TunnelSetupPanelProps {
  settings: SystemMaskedSettings | null;
  onUpdated: () => Promise<void>;
}

export const TunnelSetupPanel: React.FC<TunnelSetupPanelProps> = ({
  settings,
  onUpdated
}) => {
  const { showToast } = useToast();

  const [tokenInput, setTokenInput] = useState('');
  const [publicUrlInput, setPublicUrlInput] = useState(settings?.tunnel.publicUrl || '');
  const [testPublicUrl, setTestPublicUrl] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [lastResult, setLastResult] = useState<{
    message: string;
    inspection: TunnelTokenInspection;
    publicUrlProbe?: PublicUrlProbe;
    dockerHint: string;
  } | null>(null);

  useEffect(() => {
    if (settings) {
      setPublicUrlInput(settings.tunnel.publicUrl || '');
    }
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await setupApi.saveAndTestTunnel({
        token: tokenInput.trim() || undefined,
        publicUrl: publicUrlInput.trim(),
        testPublicUrl: Boolean(testPublicUrl && publicUrlInput.trim())
      });
      setLastResult({
        message: res.message,
        inspection: res.result.inspection,
        publicUrlProbe: res.result.publicUrlProbe,
        dockerHint: res.result.dockerHint
      });
      setTokenInput('');
      showToast(res.message, res.result.inspection.validFormat ? 'success' : 'info');
      await onUpdated();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Konfigurasi Cloudflare Tunnel belum bisa disimpan. Coba lagi.';
      showToast(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearToken = async () => {
    setIsSaving(true);
    try {
      const res = await setupApi.saveAndTestTunnel({ clearToken: true });
      setLastResult({
        message: res.message,
        inspection: res.result.inspection,
        dockerHint: res.result.dockerHint
      });
      setConfirmClear(false);
      showToast('Token Cloudflare Tunnel berhasil dihapus.', 'info');
      await onUpdated();
    } catch {
      showToast('Token Tunnel belum terhapus. Coba lagi.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const activeInspection = lastResult?.inspection || settings?.tunnel.inspection;

  return (
    <div className="space-y-6">
      <Card
        as="form"
        padding="xl"
        onSubmit={handleSave}
        className="space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-600/50 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[0.75rem] bg-slate-100 dark:bg-[var(--color-surface-elevated)] flex items-center justify-center text-slate-700 dark:text-slate-200">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Konfigurasi Cloudflare Tunnel (.env)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Atur <code className="font-mono">CLOUDFLARE_TUNNEL_TOKEN</code> dan URL publik HTTPS tanpa membuka port router.
              </p>
            </div>
          </div>

          <div className="text-xs font-mono text-right">
            <div className={activeInspection?.validFormat ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
              {activeInspection?.validFormat ? '● Token Valid' : '● Token Belum Diatur / Invalid'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">CLI: npm run setup:tunnel</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Token Tunnel (<code className="font-mono">CLOUDFLARE_TUNNEL_TOKEN</code>)
            </label>
            <Input
              type="password"
              mono
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder={settings?.tunnel.token.hasValue ? `Tersimpan (${settings.tunnel.token.masked})` : 'Tempel token eyJhIjo... dari Zero Trust'}
            />
            <span className="text-xs text-slate-500 dark:text-slate-400 mt-1 block">
              Kosongkan jika hanya ingin mengubah atau menguji URL publik.
            </span>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              URL Publik Tunnel (<code className="font-mono">CLOUDFLARE_PUBLIC_URL</code>, Opsional)
            </label>
            <Input
              type="url"
              mono
              value={publicUrlInput}
              onChange={(e) => setPublicUrlInput(e.target.value)}
              placeholder="https://stok.domainanda.com"
            />
            <Checkbox
              size="sm"
              checked={testPublicUrl}
              onChange={(e) => setTestPublicUrl(e.target.checked)}
              label={
                <span>
                  Uji jangkauan endpoint <code className="font-mono">/api/health</code> setelah menyimpan
                </span>
              }
              labelClassName="text-xs text-slate-600 dark:text-slate-400"
              wrapperClassName="mt-1.5"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-600/50">
          <div>
            {settings?.tunnel.token.hasValue && (
              confirmClear ? (
                <div className="inline-flex items-center gap-2 text-xs">
                  <span className="text-rose-600 dark:text-rose-400 font-semibold">Hapus token tunnel dari .env?</span>
                  <Button
                    variant="danger"
                    size="xs"
                    loading={isSaving}
                    onClick={handleClearToken}
                  >
                    Hapus Token
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => setConfirmClear(false)}
                  >
                    Batal
                  </Button>
                </div>
              ) : (
                <Button
                  variant="danger-soft"
                  size="sm"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() => setConfirmClear(true)}
                >
                  <span>Hapus Token</span>
                </Button>
              )
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={isSaving}
            leftIcon={<Save className="w-3.5 h-3.5" />}
          >
            <span>{isSaving ? 'Menyimpan...' : 'Simpan ke .env & Validasi'}</span>
          </Button>
        </div>

        {(lastResult || activeInspection?.configured) && (
          <AlertBanner
            variant={activeInspection?.validFormat ? 'success' : 'warning'}
            title={<span className="font-semibold">{lastResult?.message || activeInspection?.reason}</span>}
          >
            <div className="space-y-1.5">
              {activeInspection?.tunnelId && (
                <div className="font-mono text-xs opacity-90">
                  Tunnel ID: {activeInspection.tunnelId} · Account: {activeInspection.accountTagPreview}
                </div>
              )}
              {lastResult?.publicUrlProbe && (
                <div className="font-mono text-xs tabular-nums">
                  {lastResult.publicUrlProbe.reachable
                    ? `URL Publik Terjangkau: ${lastResult.publicUrlProbe.url} (${lastResult.publicUrlProbe.latencyMs} ms)`
                    : `URL Publik Gagal Dijangkau: ${lastResult.publicUrlProbe.error}`}
                </div>
              )}
              <div className="pt-2 border-t border-current/20 flex items-center gap-2 text-xs opacity-90">
                <Terminal className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Sinkron Docker Container: <code className="font-mono">docker compose up -d --force-recreate cloudflared</code>
                </span>
              </div>
            </div>
          </AlertBanner>
        )}
      </Card>

      {/* Embedded Mobile Access & QR Code Guide */}
      <MobileAccessModal
        embedded
        isOpen
        onClose={() => {}}
        publicTunnelUrl={publicUrlInput.trim() || undefined}
      />
    </div>
  );
};
