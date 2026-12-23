/**
 * Centralized Settings Hub (Tab Setting)
 * - Every module card is governed dynamically by FeatureKey (per-role defaults + Developer feature sliders)
 * - Unified roles: Developer, Admin, Technician
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BellRing,
  ChevronRight,
  Cloud,
  Database,
  Lock,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Users,
  Webhook,
  LucideIcon
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SettingsSectionId, useInventory } from '../context/InventoryContext';
import { FeatureKey, isAdminOrDev, isDeveloperRole, isFeatureEnabled } from '../utils/permissions';
import {
  CliScriptEntry,
  SystemCheckReport,
  SystemMaskedSettings,
  setupApi
} from '../services/setupApi';
import { SystemCheckPanel } from './settings/SystemCheckPanel';
import { DatabaseSetupPanel } from './settings/DatabaseSetupPanel';
import { TunnelSetupPanel } from './settings/TunnelSetupPanel';
import { WhatsAppConfigModal } from './WhatsAppConfigModal';
import { TicketIntegrationHub } from './TicketIntegrationHub';
import { UserRoleSwitcher } from './UserRoleSwitcher';
import { SNPatternSettingsModal } from './SNPatternSettingsModal';
import { SecurityReportModal } from './SecurityReportModal';
import { IconCircle, PageHeroCard, StatusPill, Tone } from './common/CardKit';
import { Button } from './common/Button';
import { Card, CardInset } from './common/Card';
import { EmptyState } from './common/EmptyState';
import { useStaggerIn } from '../hooks/useStaggerIn';
import { MobileStaggeredGrid } from './common/MobileStaggeredGrid';

interface SettingCardConfig {
  id: SettingsSectionId;
  featureKey: FeatureKey;
  title: string;
  description: string;
  icon: LucideIcon;
  metaLabel: string;
  tone: Tone;
  developerOnly?: boolean;
}

const SETTING_CARDS: SettingCardConfig[] = [
  {
    id: 'check',
    featureKey: 'setup_check',
    title: 'System Check',
    description: 'Diagnostik langsung berkas .env, koneksi MariaDB, akun Admin, Gateway WhatsApp, Cloudflare Tunnel, serta daftar perintah CLI setup.',
    icon: Activity,
    metaLabel: 'Diagnostik & CLI',
    tone: 'accent',
    developerOnly: true
  },
  {
    id: 'database',
    featureKey: 'setup_database',
    title: 'Database',
    description: 'Pantau status koneksi, latensi, jumlah tabel, dan kelengkapan skema database secara baca-saja (dikelola melalui server).',
    icon: Database,
    metaLabel: 'Status · Read-Only',
    tone: 'inverse',
    developerOnly: true
  },
  {
    id: 'tunnel',
    featureKey: 'setup_tunnel',
    title: 'Cloudflare Tunnel',
    description: 'Pantau status token, URL publik HTTPS, dan bagikan QR Code PWA ponsel secara baca-saja (dikelola melalui server).',
    icon: Cloud,
    metaLabel: 'Status · Read-Only',
    tone: 'accent',
    developerOnly: true
  },
  {
    id: 'whatsapp',
    featureKey: 'wa_alert_recipients',
    title: 'WhatsApp Alerts',
    description: 'Atur 4 slot nomor penerima dengan saklar aktif/nonaktif, jam aktif, ambang batas berjenjang, daftar pantauan, dan log pengiriman.',
    icon: BellRing,
    metaLabel: 'WA Alert · 4 Slot',
    tone: 'accent'
  },
  {
    id: 'integration',
    featureKey: 'integration_tickets',
    title: 'Ticket Integration',
    description: 'Kelola API Key webhook sistem tiket lapangan, jalankan simulator potong stok otomatis, dan tinjau log sinkronisasi.',
    icon: Webhook,
    metaLabel: 'Webhook & Key',
    tone: 'neutral',
    developerOnly: true
  },
  {
    id: 'users',
    featureKey: 'users_manage',
    title: 'User Accounts',
    description: 'Buat dan setujui akun Admin/Teknisi, reset kata sandi, ubah status akun, matriks hak akses, serta pengatur fitur per akun (Developer).',
    icon: Users,
    metaLabel: 'setup:admin · RBAC',
    tone: 'inverse'
  },
  {
    id: 'sn-patterns',
    featureKey: 'sn_patterns',
    title: 'SN Patterns',
    description: 'Konfigurasi pola identifikasi (#, A, ?, *) dan normalisasi kode batang Nomor Seri (SN) untuk perangkat gudang.',
    icon: QrCode,
    metaLabel: 'Barcode SN',
    tone: 'warning'
  },
  {
    id: 'security',
    featureKey: 'security_audit',
    title: 'Security & Trash',
    description: 'Tinjauan temuan keamanan aplikasi, tempat sampah retensi 14 hari, serta catatan optimasi performa server.',
    icon: ShieldAlert,
    metaLabel: 'Audit & Sampah',
    tone: 'danger',
    developerOnly: true
  }
];

export const SettingsHub: React.FC = () => {
  const { user } = useAuth();
  const { activeSettingsSection, setActiveSettingsSection, syncRevision } = useInventory();

  const isDeveloper = isDeveloperRole(user?.role);
  const canViewIntegrationLogs = isAdminOrDev(user?.role);
  const canViewSetupDiagnostics = isFeatureEnabled(user, 'setup_check');

  const visibleCards = useMemo(
    () =>
      SETTING_CARDS.filter((card) => {
        if (card.id === 'integration') {
          return isFeatureEnabled(user, card.featureKey) || canViewIntegrationLogs;
        }
        return isFeatureEnabled(user, card.featureKey);
      }).map((card) => {
        if (card.id === 'integration' && !isFeatureEnabled(user, card.featureKey) && canViewIntegrationLogs) {
          return {
            ...card,
            title: 'Integration Logs',
            description: 'Tinjau Activity Logs permintaan API, peringatan parameter, galat server, dan sumber data aktif (baca-saja).',
            metaLabel: 'Activity Logs · Read-Only',
          };
        }
        return card;
      }),
    [user, canViewIntegrationLogs]
  );

  const canAccessSettings = visibleCards.length > 0;

  const rootRef = useRef<HTMLDivElement>(null);

  const [settings, setSettings] = useState<SystemMaskedSettings | null>(null);
  const [report, setReport] = useState<SystemCheckReport | null>(null);
  const [cliScripts, setCliScripts] = useState<CliScriptEntry[]>([]);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);

  const loadSetupStatus = useCallback(async (options?: { silent?: boolean }) => {
    if (!canViewSetupDiagnostics) return;
    const silent = Boolean(options?.silent);
    if (!silent) {
      setIsLoadingStatus(true);
    }
    try {
      const res = await setupApi.getStatus();
      setSettings(res.settings);
      setReport(res.report);
      setCliScripts(res.cliScripts);
    } catch {
      // Non-fatal; individual panels remain usable
    } finally {
      if (!silent) {
        setIsLoadingStatus(false);
      }
    }
  }, [canViewSetupDiagnostics]);

  useEffect(() => {
    void loadSetupStatus();
  }, [loadSetupStatus]);

  const prevSyncRevisionRef = useRef<number>(syncRevision);
  useEffect(() => {
    if (syncRevision > 0 && syncRevision !== prevSyncRevisionRef.current) {
      prevSyncRevisionRef.current = syncRevision;
      void loadSetupStatus({ silent: true });
    }
  }, [syncRevision, loadSetupStatus]);

  const handleRunCheck = async (publicUrl?: string) => {
    if (!canViewSetupDiagnostics) return;
    setIsLoadingStatus(true);
    try {
      const res = await setupApi.runCheck(publicUrl);
      setSettings(res.settings);
      setReport(res.report);
    } finally {
      setIsLoadingStatus(false);
    }
  };

  const isListView = !activeSettingsSection;
  // Kartu daftar menu muncul bertahap seperti Dashboard (dilewati bila kurangi gerakan).
  useStaggerIn(rootRef, '[data-anim-item]', [isListView, visibleCards.length], { y: 18 });

  if (!canAccessSettings) {
    return (
      <EmptyState
        size="md"
        className="glass p-6 sm:p-8"
        icon={
          <div className="w-12 h-12 rounded-full bg-warning-soft text-warning flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
        }
        title={<h2 className="text-base font-semibold text-fg">Akses Halaman Settings Dibatasi</h2>}
        description="Menu Settings hanya tersedia untuk modul yang diaktifkan pada peran Anda oleh Developer atau Admin."
      />
    );
  }

  const activeCard = visibleCards.find((c) => c.id === activeSettingsSection) || null;

  // Full inline view when a card is selected
  if (activeSettingsSection) {
    if (!activeCard) {
      return (
        <Card padding="none" className="p-6 space-y-4">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="w-4 h-4" />}
            onClick={() => setActiveSettingsSection(null)}
          >
            <span>Kembali ke Setting</span>
          </Button>
          <div className="text-xs text-warning">
            Modul pengaturan ini tidak aktif pada hak akses akun Anda saat ini.
          </div>
        </Card>
      );
    }

    return (
      <div ref={rootRef} className="space-y-4">
        {/* Top Workspace Navigation Bar with Back Button */}
        <Card padding="none" className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
              onClick={() => setActiveSettingsSection(null)}
            >
              <span>Kembali</span>
            </Button>
            <div className="flex items-center gap-1.5 text-xs text-fg-muted">
              <Button
                variant="link"
                size="xs"
                onClick={() => setActiveSettingsSection(null)}
                className="!px-0 !text-fg-muted [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-fg font-medium"
              >
                Setting
              </Button>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="font-semibold text-fg">{activeCard.title}</span>
            </div>
          </div>

          <div className="text-xs font-mono text-fg-muted">
            {activeCard.metaLabel}
          </div>
        </Card>

        {/* Full-Width Inline Module Content */}
        <div>
          {activeSettingsSection === 'check' && isFeatureEnabled(user, 'setup_check') && (
            <SystemCheckPanel
              settings={settings}
              report={report}
              cliScripts={cliScripts}
              isChecking={isLoadingStatus}
              onRunCheck={handleRunCheck}
            />
          )}

          {activeSettingsSection === 'database' && isFeatureEnabled(user, 'setup_database') && (
            <DatabaseSetupPanel
              settings={settings}
              report={report}
              isChecking={isLoadingStatus}
              onRunCheck={() => handleRunCheck()}
              canRefresh={canViewSetupDiagnostics}
            />
          )}

          {activeSettingsSection === 'tunnel' && isFeatureEnabled(user, 'setup_tunnel') && (
            <TunnelSetupPanel
              settings={settings}
              report={report}
              isChecking={isLoadingStatus}
              onRunCheck={handleRunCheck}
              canRefresh={canViewSetupDiagnostics}
            />
          )}

          {activeSettingsSection === 'whatsapp' && isFeatureEnabled(user, 'wa_alert_recipients') && (
            <WhatsAppConfigModal embedded isOpen onClose={() => setActiveSettingsSection(null)} />
          )}

          {activeSettingsSection === 'integration' && (isFeatureEnabled(user, 'integration_tickets') || canViewIntegrationLogs) && (
            <TicketIntegrationHub />
          )}

          {activeSettingsSection === 'users' && isFeatureEnabled(user, 'users_manage') && (
            <UserRoleSwitcher embedded isOpen onClose={() => setActiveSettingsSection(null)} />
          )}

          {activeSettingsSection === 'sn-patterns' && isFeatureEnabled(user, 'sn_patterns') && (
            <SNPatternSettingsModal embedded isOpen onClose={() => setActiveSettingsSection(null)} />
          )}

          {activeSettingsSection === 'security' && isFeatureEnabled(user, 'security_audit') && (
            <SecurityReportModal embedded isOpen onClose={() => setActiveSettingsSection(null)} />
          )}
        </div>
      </div>
    );
  }

  const getCardLiveSummary = (cardId: SettingsSectionId): string | null => {
    if (!canViewSetupDiagnostics || !report) return null;
    if (cardId === 'check') {
      return report.overallStatus === 'ready'
        ? 'Semua koneksi utama terhubung'
        : report.overallStatus === 'partial'
        ? 'Sebagian komponen perlu perhatian'
        : 'Perlu konfigurasi awal';
    }
    if (cardId === 'database') {
      return report.checks.find((c) => c.key === 'database')?.summary || null;
    }
    if (cardId === 'tunnel') {
      return report.checks.find((c) => c.key === 'tunnel')?.summary || null;
    }
    if (cardId === 'whatsapp') {
      return report.checks.find((c) => c.key === 'whatsapp')?.summary || null;
    }
    if (cardId === 'users') {
      return report.checks.find((c) => c.key === 'admin')?.summary || null;
    }
    return null;
  };

  const statusTone = (status: string): Tone =>
    status === 'connected' ? 'success' : status === 'warning' ? 'warning' : 'danger';
  const statusLabel = (status: string) =>
    status === 'connected' ? 'Siap' : status === 'warning' ? 'Perhatian' : 'Belum';

  return (
    <div ref={rootRef} className="space-y-5">
      {/* Hero Banner */}
      <PageHeroCard
        animated
        eyebrow={
          <>
            <span>Setting</span>
            <span aria-hidden="true">·</span>
            <span>{visibleCards.length} modul aktif</span>
          </>
        }
        title="Pengaturan Sistem & Operasional"
        subtitle={
          isDeveloper
            ? 'Akses penuh Developer: konfigurasi infrastruktur (.env), Gateway WhatsApp ganda, pengatur fitur per akun, integrasi, dan audit.'
            : 'Pusat pengaturan sesuai wewenang akun Anda: kelola pengguna Admin/Teknisi, 4 slot WA Alert, dan pola Nomor Seri (SN).'
        }
        actions={
          canViewSetupDiagnostics ? (
            <Button
              variant="primary"
              size="md"
              loading={isLoadingStatus}
              leftIcon={<RefreshCw className="w-4 h-4" />}
              onClick={() => handleRunCheck()}
              className="min-h-[40px]"
            >
              <span>{isLoadingStatus ? 'Memeriksa...' : 'Cek Status Koneksi'}</span>
            </Button>
          ) : undefined
        }
      />

      {/* Strip kesehatan sistem (hanya bila setup_check aktif) */}
      {canViewSetupDiagnostics && report && (
        <MobileStaggeredGrid
          breakpoint="sm"
          desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {report.checks
            .filter((c) => c.key !== 'admin')
            .map((chk) => (
              <button
                key={chk.key}
                type="button"
                data-anim-item
                onClick={() =>
                  setActiveSettingsSection(
                    chk.key === 'database'
                      ? 'database'
                      : chk.key === 'whatsapp'
                      ? 'whatsapp'
                      : chk.key === 'tunnel'
                      ? 'tunnel'
                      : 'check'
                  )
                }
                className="text-left w-full glass p-3.5 sm:p-5 flex flex-col gap-2.5 sm:gap-3 transition-all hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div className="text-xs font-medium text-fg-muted leading-snug line-clamp-2">
                    {chk.label}
                  </div>
                  <StatusPill tone={statusTone(chk.status)}>{statusLabel(chk.status)}</StatusPill>
                </div>
                <CardInset padding="xs" className="sm:p-3 flex items-center gap-2 sm:gap-3 w-full">
                  <IconCircle tone={statusTone(chk.status)} size="sm">
                    <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </IconCircle>
                  <div className="min-w-0 text-xs font-semibold text-fg truncate font-mono tabular-nums">
                    {chk.summary}
                  </div>
                </CardInset>
              </button>
            ))}
        </MobileStaggeredGrid>
      )}

      {/* Kartu modul Setting */}
      <MobileStaggeredGrid
        breakpoint="md"
        desktopClassName="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        {visibleCards.map((card) => {
          const Icon = card.icon;
          const liveSummary = getCardLiveSummary(card.id);

          return (
            <button
              key={card.id}
              type="button"
              data-anim-item
              onClick={() => setActiveSettingsSection(card.id)}
              className="group text-left w-full glass p-3.5 md:p-5 flex flex-col justify-between gap-3 md:gap-4 transition-all hover:-translate-y-0.5"
            >
              <div className="flex items-center md:items-start justify-between gap-2 w-full">
                <div className="md:hidden">
                  <IconCircle tone={card.tone} size="sm">
                    <Icon className="w-4 h-4" />
                  </IconCircle>
                </div>
                <div className="hidden md:block text-xs font-mono text-fg-muted leading-snug">
                  {card.metaLabel}
                </div>
                <StatusPill tone={card.developerOnly ? 'info' : 'accent'}>
                  <span className="md:hidden">{card.developerOnly ? 'Dev' : 'Admin+'}</span>
                  <span className="hidden md:inline">{card.developerOnly ? 'Developer' : 'Admin & Developer'}</span>
                </StatusPill>
              </div>

              <div className="md:hidden min-w-0 space-y-1">
                <div className="text-xs font-mono text-fg-muted truncate">
                  {card.metaLabel}
                </div>
                <h3 className="text-sm font-semibold text-fg font-display tracking-tight leading-snug">
                  {card.title}
                </h3>
                <p className="text-xs text-fg-muted leading-relaxed line-clamp-3">
                  {card.description}
                </p>
              </div>

              <CardInset padding="sm" className="hidden md:flex items-start gap-3 w-full">
                <IconCircle tone={card.tone}>
                  <Icon className="w-4 h-4" />
                </IconCircle>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-fg font-display tracking-tight leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-xs text-fg-muted mt-1 leading-relaxed">
                    {card.description}
                  </p>
                </div>
              </CardInset>

              <div className="flex items-center justify-between gap-2 w-full text-xs pt-2 md:pt-0 border-t md:border-t-0 border-line-subtle dark:border-line">
                <span className="text-xs font-medium text-fg-muted truncate">
                  {liveSummary || 'Buka modul'}
                </span>
                <span className="inline-flex items-center gap-0.5 md:gap-1 font-semibold text-fg dark:text-accent-text shrink-0">
                  <span>Buka</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>
          );
        })}
      </MobileStaggeredGrid>
    </div>
  );
};
