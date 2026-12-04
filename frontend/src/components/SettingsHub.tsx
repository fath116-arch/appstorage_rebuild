/**
 * Centralized Settings Hub (Tab Setting)
 * - Every module card is governed dynamically by FeatureKey (per-role defaults + Developer feature sliders)
 * - Unified roles: Developer, Admin, Technician
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { FeatureKey, isDeveloperRole, isFeatureEnabled } from '../utils/permissions';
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

interface SettingCardConfig {
  id: SettingsSectionId;
  featureKey: FeatureKey;
  title: string;
  description: string;
  icon: LucideIcon;
  metaLabel: string;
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
    developerOnly: true
  },
  {
    id: 'database',
    featureKey: 'setup_database',
    title: 'Database & Backup',
    description: 'Pengaturan koneksi .env MariaDB, uji ping dan muat ulang pool runtime, serta unduh berkas cadangan inventaris JSON.',
    icon: Database,
    metaLabel: 'setup:db · Cadangan',
    developerOnly: true
  },
  {
    id: 'tunnel',
    featureKey: 'setup_tunnel',
    title: 'Cloudflare Tunnel',
    description: 'Kelola token Cloudflare Tunnel di .env, validasi struktur token, uji URL publik, dan bagikan QR Code PWA ponsel.',
    icon: Cloud,
    metaLabel: 'setup:tunnel · QR',
    developerOnly: true
  },
  {
    id: 'whatsapp',
    featureKey: 'wa_alert_recipients',
    title: 'WhatsApp Alerts',
    description: 'Atur 4 slot nomor penerima dengan saklar aktif/nonaktif, jam aktif, ambang batas berjenjang, daftar pantauan, dan log pengiriman.',
    icon: BellRing,
    metaLabel: 'WA Alert · 4 Slot'
  },
  {
    id: 'integration',
    featureKey: 'integration_tickets',
    title: 'Ticket Integration',
    description: 'Kelola API Key webhook sistem tiket lapangan, jalankan simulator potong stok otomatis, dan tinjau log sinkronisasi.',
    icon: Webhook,
    metaLabel: 'Webhook & Key',
    developerOnly: true
  },
  {
    id: 'users',
    featureKey: 'users_manage',
    title: 'User Accounts',
    description: 'Buat dan setujui akun Admin/Teknisi, reset kata sandi, ubah status akun, matriks hak akses, serta pengatur fitur per akun (Developer).',
    icon: Users,
    metaLabel: 'setup:admin · RBAC'
  },
  {
    id: 'sn-patterns',
    featureKey: 'sn_patterns',
    title: 'SN Patterns',
    description: 'Konfigurasi pola identifikasi (#, A, ?, *) dan normalisasi kode batang Nomor Seri (SN) untuk perangkat gudang.',
    icon: QrCode,
    metaLabel: 'Barcode SN'
  },
  {
    id: 'security',
    featureKey: 'security_audit',
    title: 'Security & Trash',
    description: 'Tinjauan temuan keamanan aplikasi, tempat sampah retensi 14 hari, serta catatan optimasi performa server.',
    icon: ShieldAlert,
    metaLabel: 'Audit & Sampah',
    developerOnly: true
  }
];

export const SettingsHub: React.FC = () => {
  const { user } = useAuth();
  const { activeSettingsSection, setActiveSettingsSection } = useInventory();

  const isDeveloper = isDeveloperRole(user?.role);
  const canViewSetupDiagnostics = isFeatureEnabled(user, 'setup_check');

  const visibleCards = useMemo(
    () => SETTING_CARDS.filter((card) => isFeatureEnabled(user, card.featureKey)),
    [user]
  );

  const canAccessSettings = visibleCards.length > 0;

  const [settings, setSettings] = useState<SystemMaskedSettings | null>(null);
  const [report, setReport] = useState<SystemCheckReport | null>(null);
  const [cliScripts, setCliScripts] = useState<CliScriptEntry[]>([]);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);

  const loadSetupStatus = useCallback(async () => {
    if (!canViewSetupDiagnostics) return;
    setIsLoadingStatus(true);
    try {
      const res = await setupApi.getStatus();
      setSettings(res.settings);
      setReport(res.report);
      setCliScripts(res.cliScripts);
    } catch {
      // Non-fatal; individual panels remain usable
    } finally {
      setIsLoadingStatus(false);
    }
  }, [canViewSetupDiagnostics]);

  useEffect(() => {
    loadSetupStatus();
  }, [loadSetupStatus]);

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

  if (!canAccessSettings) {
    return (
      <div className="glass p-6 sm:p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Akses Halaman Settings Dibatasi
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Menu Settings hanya tersedia untuk modul yang diaktifkan pada peran Anda oleh Developer atau Admin.
        </p>
      </div>
    );
  }

  const activeCard = visibleCards.find((c) => c.id === activeSettingsSection) || null;

  // Full inline view when a card is selected
  if (activeSettingsSection) {
    if (!activeCard) {
      return (
        <div className="glass p-6 space-y-4">
          <button
            type="button"
            onClick={() => setActiveSettingsSection(null)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-600/70 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#2c3648]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Settings</span>
          </button>
          <div className="text-xs text-amber-700 dark:text-amber-300">
            Modul pengaturan ini tidak aktif pada hak akses akun Anda saat ini.
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {/* Top Workspace Navigation Bar with Back Button */}
        <div className="glass px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveSettingsSection(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-[#2c3648] hover:bg-slate-200 dark:hover:bg-[#354053] text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali</span>
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setActiveSettingsSection(null)}
                className="hover:text-slate-900 dark:hover:text-slate-100 font-medium"
              >
                Settings
              </button>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="font-bold text-slate-900 dark:text-slate-100">{activeCard.title}</span>
            </div>
          </div>

          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {activeCard.metaLabel}
          </div>
        </div>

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
            <DatabaseSetupPanel settings={settings} onUpdated={loadSetupStatus} />
          )}

          {activeSettingsSection === 'tunnel' && isFeatureEnabled(user, 'setup_tunnel') && (
            <TunnelSetupPanel settings={settings} onUpdated={loadSetupStatus} />
          )}

          {activeSettingsSection === 'whatsapp' && isFeatureEnabled(user, 'wa_alert_recipients') && (
            <WhatsAppConfigModal embedded isOpen onClose={() => setActiveSettingsSection(null)} />
          )}

          {activeSettingsSection === 'integration' && isFeatureEnabled(user, 'integration_tickets') && (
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 font-display">
            Pengaturan Sistem &amp; Operasional
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isDeveloper
              ? 'Akses penuh Developer: konfigurasi infrastruktur (.env), Gateway WhatsApp ganda, pengatur fitur per akun, integrasi, dan audit.'
              : 'Pusat pengaturan sesuai wewenang akun Anda: kelola pengguna Admin/Teknisi, 4 slot WA Alert, dan pola Nomor Seri (SN).'}
          </p>
        </div>

        {canViewSetupDiagnostics && (
          <button
            type="button"
            onClick={() => handleRunCheck()}
            disabled={isLoadingStatus}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 ui-shadow-1 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStatus ? 'animate-spin' : ''}`} />
            <span>{isLoadingStatus ? 'Memeriksa...' : 'Cek Status Koneksi'}</span>
          </button>
        )}
      </div>

      {/* System Health Quick Strip (Only when setup_check enabled) */}
      {canViewSetupDiagnostics && report && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {report.checks
            .filter((c) => c.key !== 'admin')
            .map((chk) => (
              <button
                key={chk.key}
                type="button"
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
                className="text-left ui-card-interactive p-4 space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>{chk.label}</span>
                  <span
                    className={`font-semibold ${
                      chk.status === 'connected'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : chk.status === 'warning'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {chk.status === 'connected' ? 'Siap' : chk.status === 'warning' ? 'Perhatian' : 'Belum'}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate font-mono tabular-nums">
                  {chk.summary}
                </div>
              </button>
            ))}
        </div>
      )}

      {/* Setting Module Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleCards.map((card) => {
          const Icon = card.icon;
          const liveSummary = getCardLiveSummary(card.id);

          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveSettingsSection(card.id)}
              className="group text-left ui-card-interactive hover:border-slate-400 dark:hover:border-emerald-500/60 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-[0.75rem] bg-slate-100 dark:bg-[#2c3648] text-slate-800 dark:text-slate-200 flex items-center justify-center group-hover:bg-slate-900 group-hover:text-white dark:group-hover:bg-emerald-600 transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {card.metaLabel}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {card.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {card.description}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between text-xs">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate pr-2">
                  {liveSummary || (card.developerOnly ? 'Khusus Developer' : 'Admin & Developer')}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-emerald-400 shrink-0">
                  <span>Buka</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

