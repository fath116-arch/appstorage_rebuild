/**
 * System Connection Diagnostics & CLI Scripts Panel
 * Rendered full-width inside the Setting tab (Developer & Admin only)
 */

import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Terminal,
  Copy,
  Check,
  Globe,
  Clock,
  ShieldCheck,
  Eye,
  EyeOff,
  Layers
} from 'lucide-react';
import {
  CliScriptEntry,
  DemoModeStatusResponse,
  LoginDiagnosticResult,
  SystemCheckReport,
  SystemMaskedSettings,
  setupApi
} from '../../services/setupApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useInventory } from '../../context/InventoryContext';
import { isDeveloperRole } from '../../utils/permissions';
import { shakeFormInvalidFields } from '../../utils/formValidation';
import { AlertBanner } from '../common/AlertBanner';
import { Button, IconButton } from '../common/Button';
import { Card, CardInset } from '../common/Card';
import { Input } from '../common/FormControls';
import { Switch } from '../common/Switch';
import { Table, THead, TBody, Tr, Th, Td } from '../common/Table';

interface SystemCheckPanelProps {
  settings: SystemMaskedSettings | null;
  report: SystemCheckReport | null;
  cliScripts: CliScriptEntry[];
  isChecking: boolean;
  onRunCheck: (publicUrl?: string) => Promise<void>;
}

export const SystemCheckPanel: React.FC<SystemCheckPanelProps> = ({
  settings,
  report,
  cliScripts,
  isChecking,
  onRunCheck
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { refreshData } = useInventory();
  const isDeveloper = isDeveloperRole(user?.role);
  const [publicUrlInput, setPublicUrlInput] = useState(settings?.tunnel.publicUrl || '');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [testUsername, setTestUsername] = useState('developer');
  const [testPassword, setTestPassword] = useState('');
  const [showTestPassword, setShowTestPassword] = useState(false);
  const [isTestingLogin, setIsTestingLogin] = useState(false);
  const [loginDiag, setLoginDiag] = useState<LoginDiagnosticResult | null>(null);
  const [demoStatus, setDemoStatus] = useState<DemoModeStatusResponse | null>(null);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [isTogglingDemo, setIsTogglingDemo] = useState(false);

  React.useEffect(() => {
    let active = true;
    setIsLoadingDemo(true);
    setupApi
      .getDemoMode()
      .then((res) => {
        if (active) setDemoStatus(res);
      })
      .catch(() => {
        // Non-fatal
      })
      .finally(() => {
        if (active) setIsLoadingDemo(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const demoEnabled = demoStatus?.enabled ?? settings?.app.demoMode ?? false;

  const handleToggleDemoMode = async (nextEnabled: boolean) => {
    if (!isDeveloper) {
      showToast('Hanya peran Developer yang dapat mengubah Mode Demo.', 'error');
      return;
    }
    setIsTogglingDemo(true);
    try {
      const res = await setupApi.setDemoMode(nextEnabled);
      setDemoStatus(res);
      await Promise.all([
        refreshData({ silent: true }),
        onRunCheck().catch(() => {})
      ]);
      showToast(
        res.message ||
          (nextEnabled
            ? res.autoSeeded
              ? 'Mode Demo Sandbox diaktifkan dan data contoh otomatis disiapkan.'
              : 'Mode Demo Sandbox diaktifkan.'
            : 'Mode Demo Sandbox dimatikan; data demo disembunyikan tanpa dihapus.'),
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Mode Demo Sandbox belum bisa diubah. Coba lagi.';
      showToast(msg, 'error');
    } finally {
      setIsTogglingDemo(false);
    }
  };

  const handleRunLoginDiagnostic = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanUsername = testUsername.trim();
    if (!cleanUsername) {
      showToast('Isi username yang ingin diuji.', 'error');
      shakeFormInvalidFields(e.currentTarget);
      return;
    }
    setIsTestingLogin(true);
    try {
      const res = await setupApi.testLogin({
        username: cleanUsername,
        password: testPassword !== '' ? testPassword : undefined
      });
      setLoginDiag(res.diagnostic);
      showToast(
        res.diagnostic.overallSuccess
          ? `Diagnostik login "${cleanUsername}" lulus seluruh tahapan.`
          : `Diagnostik login "${cleanUsername}" menemukan kendala yang perlu ditindaklanjuti.`,
        res.diagnostic.overallSuccess ? 'success' : 'error'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menjalankan diagnostik login.';
      showToast(msg, 'error');
    } finally {
      setIsTestingLogin(false);
    }
  };

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      showToast(`Perintah "${cmd}" disalin ke clipboard.`, 'success');
      setTimeout(() => setCopiedCmd(null), 2000);
    } catch {
      showToast('Perintah belum tersalin. Salin secara manual.', 'error');
    }
  };

  const getStatusBadge = (status: 'connected' | 'warning' | 'unconfigured') => {
    if (status === 'connected') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Terhubung</span>
        </span>
      );
    }
    if (status === 'warning') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Perhatian</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
        <XCircle className="w-4 h-4 shrink-0" />
        <span>Belum Diatur</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Live Diagnostics Trigger */}
      <Card padding="xl" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Pemeriksaan Koneksi &amp; Kesiapan Sistem
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Menguji berkas lingkungan .env, MariaDB live ping, akun Admin aktif, Gateway WhatsApp, dan Cloudflare Tunnel.
            </p>
            {settings?.envSourceSummary && (
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1">
                Sumber .env: {settings.envSourceSummary}
              </p>
            )}
          </div>

          <Button
            variant="primary"
            size="md"
            loading={isChecking}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => onRunCheck(publicUrlInput.trim() || undefined)}
          >
            <span>{isChecking ? 'Memeriksa Koneksi...' : 'Cek Semua Koneksi'}</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-600/50 items-end">
          <div className="sm:col-span-8">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Uji Jangkauan URL Publik Cloudflare Tunnel (Opsional)
            </label>
            <div className="relative">
              <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                type="url"
                mono
                value={publicUrlInput}
                onChange={(e) => setPublicUrlInput(e.target.value)}
                placeholder="https://stok.domainanda.com"
                className="pl-9 pr-3"
              />
            </div>
          </div>
          <div className="sm:col-span-4 flex items-center justify-between sm:justify-end gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums py-2">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {report?.checkedAt
                  ? `Terakhir dicek: ${new Date(report.checkedAt).toLocaleTimeString('id-ID')}`
                  : 'Belum dicek'}
              </span>
            </span>
          </div>
        </div>

        {/* Diagnostics Table */}
        <Table framed>
          <THead>
            <Tr hoverable={false} className="text-xs">
              <Th>Komponen Sistem</Th>
              <Th>Status</Th>
              <Th>Ringkasan &amp; Detail</Th>
              <Th align="right">Perintah CLI</Th>
            </Tr>
          </THead>
          <TBody>
            {(report?.checks || []).map((item) => (
              <Tr key={item.key}>
                <Td className="font-semibold text-slate-900 dark:text-slate-100 align-top">
                  {item.label}
                </Td>
                <Td nowrap className="align-top">
                  {getStatusBadge(item.status)}
                  {item.latencyMs !== undefined && (
                    <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.latencyMs} ms
                    </div>
                  )}
                </Td>
                <Td className="text-slate-700 dark:text-slate-300 align-top space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">{item.summary}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {item.details}
                  </div>
                  {item.hint && (
                    <div className="text-xs text-amber-700 dark:text-amber-400">
                      Saran: {item.hint}
                    </div>
                  )}
                </Td>
                <Td align="right" nowrap className="align-top">
                  {item.cliCommand ? (
                    <Button
                      variant="outline"
                      size="xs"
                      leftIcon={
                        copiedCmd === item.cliCommand ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )
                      }
                      onClick={() => handleCopyCommand(item.cliCommand!)}
                      className="font-mono"
                      title="Salin perintah setup CLI"
                    >
                      <span>{item.cliCommand}</span>
                    </Button>
                  ) : (
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">-</span>
                  )}
                </Td>
              </Tr>
            ))}
            {(!report || report.checks.length === 0) && (
              <Tr hoverable={false}>
                <Td colSpan={4} align="center" className="py-6 text-slate-500 dark:text-slate-400">
                  Memuat hasil diagnostik sistem...
                </Td>
              </Tr>
            )}
          </TBody>
        </Table>
      </Card>

      {/* Mode Demo Sandbox (DEMO_MODE) Exclusive Isolation Control */}
      <Card padding="xl" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Mode Demo Sandbox (<code className="font-mono">DEMO_MODE</code>)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Saat <strong>ON</strong>, sistem hanya menampilkan dan mengubah data demo (<code className="font-mono">is_demo = 1</code>) — data contoh otomatis disiapkan jika masih kosong. Saat <strong>OFF</strong>, seluruh perubahan selama demo disembunyikan tanpa memengaruhi data asli.
              </p>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-3 self-start sm:self-center">
            <Switch
              size="md"
              checked={demoEnabled}
              disabled={!isDeveloper || isTogglingDemo || isLoadingDemo}
              statusText={isTogglingDemo ? 'Menyimpan...' : demoEnabled ? 'ON' : 'OFF'}
              statusTextClassName={
                demoEnabled
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-600 dark:text-slate-300'
              }
              aria-label="Toggle ON/OFF Mode Demo Sandbox"
              onChange={(e) => void handleToggleDemoMode(e.target.checked)}
            />
          </div>
        </div>

        {demoEnabled && (
          <AlertBanner variant="warning" className="text-xs">
            <span>
              <strong>Mode Demo Sandbox AKTIF:</strong> seluruh halaman (Katalog, Stok, Kabel, Tas, Sampah, Laporan, &amp; Webhook) kini terisolasi khusus ke data demo (<code className="font-mono">is_demo = 1</code>). Data operasional nyata tersembunyi aman dan tidak ikut berubah.
            </span>
          </AlertBanner>
        )}

        {demoStatus?.autoSeeded && demoEnabled && (
          <AlertBanner variant="info" className="text-xs">
            <span>
              Data contoh demo otomatis diisikan karena penyimpanan sandbox sebelumnya masih kosong.
            </span>
          </AlertBanner>
        )}

        {!isDeveloper && (
          <AlertBanner variant="info" className="text-xs">
            <span>
              Hanya akun dengan peran <strong>Developer</strong> yang dapat mengaktifkan atau mematikan toggle Mode Demo Sandbox.
            </span>
          </AlertBanner>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <CardInset padding="xs">
            <div className="text-xs text-slate-500 dark:text-slate-400">Status Mode Sandbox</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 mt-1">
              {demoEnabled
                ? 'ON (Hanya Data Demo Ditampilkan & Diubah)'
                : 'OFF (Data Nyata Aktif · Data Demo Disembunyikan)'}
            </div>
          </CardInset>
          <CardInset padding="xs">
            <div className="text-xs text-slate-500 dark:text-slate-400">Jumlah Data Demo (is_demo=1)</div>
            <div className="font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {demoStatus ? `${demoStatus.counts.demo.total} baris` : isLoadingDemo ? 'Memuat...' : '-'}
            </div>
            {demoStatus && (
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                Katalog: {demoStatus.counts.demo.jenis + demoStatus.counts.demo.produk} · Stok/Box: {demoStatus.counts.demo.box + demoStatus.counts.demo.item + demoStatus.counts.demo.stok_jumlah} · Log/Tas/Sampah: {demoStatus.counts.demo.transaksi + demoStatus.counts.demo.ticket_integration_logs + demoStatus.counts.demo.checklists + demoStatus.counts.demo.sampah_hapus}
              </div>
            )}
          </CardInset>
          <CardInset padding="xs">
            <div className="text-xs text-slate-500 dark:text-slate-400">Data Asli Terlindungi (is_demo=0)</div>
            <div className="font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {demoStatus ? `${demoStatus.counts.real.total} baris` : isLoadingDemo ? 'Memuat...' : '-'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Terpisah &amp; tidak pernah tersentuh demo:clean
            </div>
          </CardInset>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-600/50 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Bersihkan permanen sisa data demo via terminal: <code className="font-mono text-slate-700 dark:text-slate-200">npm run demo:clean -- --dry-run</code> lalu <code className="font-mono text-slate-700 dark:text-slate-200">npm run demo:clean</code>.
          </span>
          {demoStatus?.productionAssessment.isProduction && (
            <span className="text-amber-700 dark:text-amber-400 font-semibold">
              Proteksi Produksi Aktif ({demoStatus.productionAssessment.reasons[0]})
            </span>
          )}
        </div>
      </Card>

      {/* Account Login & Session Diagnostic */}
      <Card padding="xl" className="space-y-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Diagnostik Tes Login &amp; Kesiapan Sesi Akun
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Menguji pencarian akun di tabel <code className="font-mono">users</code>, status <code className="font-mono">ACTIVE</code>, kecocokan kata sandi PBKDF2, dan uji tulis tabel <code className="font-mono">sessions</code> / <code className="font-mono">sesi</code> MariaDB secara aman.
            </p>
          </div>
        </div>

        <form onSubmit={handleRunLoginDiagnostic} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Username Akun
            </label>
            <Input
              type="text"
              mono
              required
              value={testUsername}
              onChange={(e) => setTestUsername(e.target.value)}
              placeholder="developer"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Kata Sandi (Opsional, isi untuk cek kecocokan hash)
            </label>
            <div className="relative">
              <Input
                type={showTestPassword ? 'text' : 'password'}
                value={testPassword}
                onChange={(e) => setTestPassword(e.target.value)}
                placeholder="Kosongkan untuk cek akun & struktur sesi saja"
                className="pl-3 pr-9"
              />
              <IconButton
                variant="ghost"
                size="xs"
                onClick={() => setShowTestPassword((prev) => !prev)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2"
                title={showTestPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                aria-label={showTestPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {showTestPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </IconButton>
            </div>
          </div>
          <div className="sm:col-span-3">
            <Button
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              loading={isTestingLogin}
              leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}
            >
              <span>{isTestingLogin ? 'Menguji...' : 'Uji Login & Sesi'}</span>
            </Button>
          </div>
        </form>

        {loginDiag && (
          <CardInset padding="none" className="overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-600/50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                {loginDiag.overallSuccess ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                )}
                <span>
                  Hasil Diagnostik: @{loginDiag.username} ({loginDiag.runtimeMode === 'mariadb' ? 'MariaDB' : 'Memori Lokal'})
                </span>
              </div>
              {loginDiag.userSummary && (
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Peran: {loginDiag.userSummary.role} · Status: {loginDiag.userSummary.status}
                </div>
              )}
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-slate-600/40">
              {loginDiag.steps.map((step) => (
                <div key={step.key} className="px-4 py-2.5 flex items-start gap-2.5 text-xs">
                  {step.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{step.label}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{step.detail}</div>
                  </div>
                </div>
              ))}
            </div>

            {loginDiag.recommendation && (
              <AlertBanner
                variant="warning"
                icon={false}
                className="rounded-none border-x-0 border-b-0 px-4 py-2.5 text-xs"
              >
                <span className="font-semibold">Saran Perbaikan:</span> {loginDiag.recommendation}
              </AlertBanner>
            )}
          </CardInset>
        )}
      </Card>

      {/* CLI Command Reference */}
      <Card padding="xl" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Terminal className="w-4 h-4 text-slate-700 dark:text-slate-300" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Daftar Skrip CLI Server &amp; Setup
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jalankan perintah berikut di terminal server (atau via <code className="font-mono">docker compose exec backend ...</code>).
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-600/40 border border-slate-200 dark:border-slate-600/50 rounded-[0.75rem] overflow-hidden">
          {cliScripts.map((script) => (
            <div
              key={script.command}
              className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-[var(--color-surface-inset)] hover:bg-slate-50/70 dark:hover:bg-[var(--color-surface-elevated)]"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <code className="font-mono text-xs font-semibold text-slate-900 dark:text-emerald-400">
                    {script.command}
                  </code>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    · {script.category}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{script.summary}</p>
                {script.flags && (
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 break-all">
                    Contoh: {script.command} {script.flags}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                leftIcon={
                  copiedCmd === script.command ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )
                }
                onClick={() => handleCopyCommand(script.command)}
                className="self-start sm:self-center"
              >
                <span>Salin</span>
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
