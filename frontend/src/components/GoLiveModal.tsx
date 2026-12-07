/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { SlidingTab, SlidingTabsTrack } from './common/SlidingTabs';
import { useInventory } from '../context/InventoryContext';
import { APP_VERSION } from '../constants/version';
import { 
  X, 
  Rocket, 
  CheckCircle2, 
  Circle, 
  Server, 
  ShieldCheck, 
  FileText, 
  Webhook, 
  Briefcase, 
  Database,
  Terminal,
  ExternalLink,
  ChevronRight,
  Printer,
  Globe,
  Smartphone,
  FileSpreadsheet,
  Lock,
  Sparkles,
  UserCheck
} from 'lucide-react';

import type { TabType } from '../context/InventoryContext';

interface GoLiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: TabType) => void;
}

import { useAuth } from '../context/AuthContext';
import { Button, IconButton } from './common/Button';

export const GoLiveModal: React.FC<GoLiveModalProps> = ({
  isOpen,
  onClose,
  onNavigateTab
}) => {
  const { user } = useAuth();
  const { products, transactions, showToast } = useInventory();

  // Test scenario completion states
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({
    'step-1': true, // Master data ready
    'step-2': true, // Mobile & dropdown UI ready
    'step-3': true, // Excel export ready
    'step-4': true, // SHA-256 encryption ready
    'step-5': false, // Cloudflare tunnel verified
    'step-6': false, // Multi-user RBAC verified
  });

  const [activeTabSection, setActiveTabSection] = useState<'checklist' | 'cloudflare' | 'deployment' | 'changelog' | 'architecture'>('checklist');

  if (!isOpen) return null;

  const toggleStep = (stepId: string) => {
    setCompletedSteps(prev => {
      const nextState = { ...prev, [stepId]: !prev[stepId] };
      const allDone = Object.values(nextState).filter(Boolean).length === 6;
      if (allDone) {
        showToast('Semua skenario pengujian berhasil diverifikasi.', 'success');
      }
      return nextState;
    });
  };

  const completedCount = Object.values(completedSteps).filter(Boolean).length;
  const readinessPercent = Math.round((completedCount / 6) * 100);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
      <div className="ui-surface-modal rounded-3xl border border-slate-200 w-full max-w-3xl overflow-hidden animate-in fade-in zoom-in-95 transition-colors">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-600/50 flex items-center justify-between bg-slate-900 dark:bg-[#252e3c] text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[0.75rem] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">
                  Panduan Peluncuran, Akses Jarak Jauh & Keamanan v{APP_VERSION}
                </h2>
                <span className="font-mono text-[10px] font-bold bg-emerald-500/30 text-emerald-300 border border-emerald-400/40 px-2 py-0.5 rounded-full">
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Panduan akses smartphone, Cloudflare Tunnel remote, ekspor Excel, dan enkripsi akun SHA-256
              </p>
            </div>
          </div>
          <IconButton
            size="sm"
            onClick={onClose}
            aria-label="Tutup"
            className="!text-slate-300 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-white [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-white/10"
          >
            <X className="w-5 h-5" />
          </IconButton>
        </div>

        {/* Tab switcher inside modal */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-200 dark:border-slate-600/50 bg-slate-50 dark:bg-[#2c3648] flex flex-wrap items-center justify-between gap-2">
          <SlidingTabsTrack role="tablist" ariaLabel="Go-Live tabs" highlightClassName="bg-white dark:bg-[#3a465c] ui-shadow-1" className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto">
            <SlidingTab
              role="tab"
              ariaSelected={activeTabSection === 'checklist'}
              active={activeTabSection === 'checklist'}
              onClick={() => setActiveTabSection('checklist')}
              className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap"
              activeClassName="text-slate-900 dark:text-white"
              inactiveClassName="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              Test Checklist ({completedCount}/6)
            </SlidingTab>
            <SlidingTab
              role="tab"
              ariaSelected={activeTabSection === 'cloudflare'}
              active={activeTabSection === 'cloudflare'}
              onClick={() => setActiveTabSection('cloudflare')}
              className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap"
              activeClassName="text-teal-800 dark:text-teal-300 font-bold"
              inactiveClassName="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              Cloudflare Tunnel
            </SlidingTab>
            <SlidingTab
              role="tab"
              ariaSelected={activeTabSection === 'deployment'}
              active={activeTabSection === 'deployment'}
              onClick={() => setActiveTabSection('deployment')}
              className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap"
              activeClassName="text-slate-900 dark:text-white"
              inactiveClassName="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              Setup &amp; .env
            </SlidingTab>
            <SlidingTab
              role="tab"
              ariaSelected={activeTabSection === 'changelog'}
              active={activeTabSection === 'changelog'}
              onClick={() => setActiveTabSection('changelog')}
              className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap"
              activeClassName="text-emerald-800 dark:text-emerald-300 font-bold"
              inactiveClassName="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              Changelog
            </SlidingTab>
            <SlidingTab
              role="tab"
              ariaSelected={activeTabSection === 'architecture'}
              active={activeTabSection === 'architecture'}
              onClick={() => setActiveTabSection('architecture')}
              className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap"
              activeClassName="text-slate-900 dark:text-white"
              inactiveClassName="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              System Readiness
            </SlidingTab>
          </SlidingTabsTrack>

          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="text-slate-500 dark:text-slate-400">Kesiapan:</span>
            <span className={`font-bold ${readinessPercent === 100 ? 'text-emerald-700 dark:text-emerald-400' : 'text-blue-700 dark:text-blue-400'}`}>
              {readinessPercent}%
            </span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto text-xs">
          {/* SECTION 1: CHECKLIST SKENARIO PENGUJIAN */}
          {activeTabSection === 'checklist' && (
            <div className="space-y-3">
              <div className="p-3 ui-surface-modal-sub rounded-[0.75rem] border border-slate-200 text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                Centang setiap skenario setelah tim IT Anda menguji alurnya di smartphone maupun PC.
              </div>

              {/* Step 1 */}
              <div className="p-3.5 rounded-[0.75rem] border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] hover:border-slate-300 dark:hover:border-slate-500 transition-all flex items-start gap-3">
                <IconButton
                  size="xs"
                  onClick={() => toggleStep('step-1')}
                  aria-label="Tandai langkah 1 selesai"
                  className="mt-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-400"
                >
                  {completedSteps['step-1'] ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5" />
                  )}
                </IconButton>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 dark:text-white text-xs">
                      1. Uji UI Smartphone & Navigasi Menu Dropdown Compact
                    </h3>
                    <Button
                      variant="link"
                      size="xs"
                      onClick={() => { onClose(); onNavigateTab('catalog'); }}
                      rightIcon={<ChevronRight className="w-3 h-3" />}
                      className="!text-blue-600 dark:!text-blue-400"
                    >
                      Uji Katalog HP
                    </Button>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                    Pastikan navigasi dropdown di header seluler & menu drawer slide-over berjalan responsif pada layar smartphone (320px–480px).
                  </p>
                </div>
              </div>

              {/* Step 2 */}
              <div className="p-3.5 rounded-[0.75rem] border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] hover:border-slate-300 dark:hover:border-slate-500 transition-all flex items-start gap-3">
                <IconButton
                  size="xs"
                  onClick={() => toggleStep('step-2')}
                  aria-label="Tandai langkah 2 selesai"
                  className="mt-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-400"
                >
                  {completedSteps['step-2'] ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5" />
                  )}
                </IconButton>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 dark:text-white text-xs">
                      2. Uji Ekspor Data Katalog & Laporan ke Format Excel (.xlsx)
                    </h3>
                    <Button
                      variant="link"
                      size="xs"
                      onClick={() => { onClose(); onNavigateTab('reports-activity'); }}
                      rightIcon={<ChevronRight className="w-3 h-3" />}
                    >
                      Uji Ekspor Excel
                    </Button>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                    Unduh file Excel <code>.xlsx</code> untuk katalog dan laporan mingguan. Verifikasi header berwarna, autowidth, dan formula total nilai aset.
                  </p>
                </div>
              </div>

              {/* Step 3 */}
              <div className="p-3.5 rounded-[0.75rem] border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] hover:border-slate-300 dark:hover:border-slate-500 transition-all flex items-start gap-3">
                <IconButton
                  size="xs"
                  onClick={() => toggleStep('step-3')}
                  aria-label="Tandai langkah 3 selesai"
                  className="mt-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-400"
                >
                  {completedSteps['step-3'] ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5" />
                  )}
                </IconButton>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 dark:text-white text-xs">
                      3. Uji Keamanan Akun & Hashing Kata Sandi SHA-256 (Web Crypto)
                    </h3>
                    <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/60 px-2.5 py-0.5 rounded-full">
                      SHA-256 Active
                    </span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                    Verifikasi autentikasi berbasis Web Crypto API + Salt untuk peran akun Teknisi, Admin, dan Developer.
                  </p>
                </div>
              </div>

              {/* Step 4 */}
              <div className="p-3.5 rounded-[0.75rem] border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] hover:border-slate-300 dark:hover:border-slate-500 transition-all flex items-start gap-3">
                <IconButton
                  size="xs"
                  onClick={() => toggleStep('step-4')}
                  aria-label="Tandai langkah 4 selesai"
                  className="mt-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-400"
                >
                  {completedSteps['step-4'] ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5" />
                  )}
                </IconButton>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 dark:text-white text-xs">
                      4. Uji Pengambilan Data Barang Lapangan via Barcode HP
                    </h3>
                    <Button
                      variant="link"
                      size="xs"
                      onClick={() => { onClose(); onNavigateTab('catalog'); }}
                      rightIcon={<ChevronRight className="w-3 h-3" />}
                      className="!text-blue-600 dark:!text-blue-400"
                    >
                      Uji Ambil Barang
                    </Button>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                    Uji pemakaian barang langsung dari smartphone dengan scanning barcode 899.. untuk tiket insiden lapangan.
                  </p>
                </div>
              </div>

              {/* Step 5 */}
              <div className="p-3.5 rounded-[0.75rem] border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] hover:border-slate-300 dark:hover:border-slate-500 transition-all flex items-start gap-3">
                <IconButton
                  size="xs"
                  onClick={() => toggleStep('step-5')}
                  aria-label="Tandai langkah 5 selesai"
                  className="mt-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-400"
                >
                  {completedSteps['step-5'] ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5" />
                  )}
                </IconButton>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 dark:text-white text-xs">
                      5. Uji Sambung Cloudflare Tunnel Remote (`cloudflared`)
                    </h3>
                    <Button
                      variant="link"
                      size="xs"
                      onClick={() => setActiveTabSection('cloudflare')}
                      rightIcon={<ChevronRight className="w-3 h-3" />}
                      className="!text-teal-700 dark:!text-teal-400"
                    >
                      Panduan Tunnel
                    </Button>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                    Verifikasi rute tunnel HTTPS aman dari Cloudflare menuju <code>http://localhost:3000</code> agar aplikasi dapat diakses teknisi di luar kantor.
                  </p>
                </div>
              </div>

              {/* Step 6 */}
              <div className="p-3.5 rounded-[0.75rem] border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] hover:border-slate-300 dark:hover:border-slate-500 transition-all flex items-start gap-3">
                <IconButton
                  size="xs"
                  onClick={() => toggleStep('step-6')}
                  aria-label="Tandai langkah 6 selesai"
                  className="mt-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-emerald-400"
                >
                  {completedSteps['step-6'] ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5" />
                  )}
                </IconButton>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 dark:text-white text-xs">
                      6. Uji Integrasi Tiket Jira / Webhook Auto-Deduct
                    </h3>
                    <Button
                      variant="link"
                      size="xs"
                      onClick={() => { onClose(); onNavigateTab('settings'); }}
                      rightIcon={<ChevronRight className="w-3 h-3" />}
                      className="!text-blue-600 dark:!text-blue-400"
                    >
                      Uji Webhook
                    </Button>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                    Verifikasi pengurangan stok otomatis saat tiket diselesaikan melalui API Key yang terenkripsi.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: CLOUDFLARE TUNNEL SETUP GUIDE */}
          {activeTabSection === 'cloudflare' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/80 rounded-[0.75rem] space-y-2 text-teal-900 dark:text-teal-200">
                <div className="font-bold text-xs flex items-center gap-2 text-teal-800 dark:text-teal-300">
                  <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>Panduan Menyambungkan ke Cloudflare Tunnel (Akses Dimana Saja)</span>
                </div>
                <p className="text-[11px] leading-relaxed opacity-90">
                  Karena Anda sudah membuat tunnel di Cloudflare, gunakan perintah <code>cloudflared</code> di bawah ini untuk menghubungkan aplikasi lokal ke domain/URL HTTPS publik Cloudflare Anda.
                </p>
              </div>

              <div className="p-3.5 bg-slate-900 dark:bg-[#252e3c] text-white rounded-[0.75rem] space-y-3 border border-slate-800 dark:border-slate-600/50">
                <div className="flex items-center justify-between border-b border-slate-800 dark:border-slate-600/50 pb-2">
                  <span className="font-bold text-xs text-teal-400 font-mono flex items-center gap-2">
                    <Terminal className="w-4 h-4" />
                    Perintah Terminal Cloudflare Tunnel Run
                  </span>
                  <span className="text-[10px] text-slate-300 font-mono">cloudflared CLI</span>
                </div>

                <div className="space-y-2 text-[11px]">
                  <div>
                    <span className="text-slate-300 text-[10px] block mb-1">Cara Quick Tunnel (Seketika Tanpa Login Cloudflare):</span>
                    <pre className="p-3 bg-slate-950 dark:bg-[#1b222c] rounded-[0.25rem] text-emerald-400 font-mono overflow-x-auto border border-slate-800 dark:border-slate-600/50">
cloudflared tunnel --url http://localhost:3000
                    </pre>
                  </div>

                  <div>
                    <span className="text-slate-300 text-[10px] block mb-1">Cara dengan Named Tunnel / Domain Cloudflare yang Sudah Dibuat:</span>
                    <pre className="p-3 bg-slate-950 dark:bg-[#1b222c] rounded-[0.25rem] text-emerald-400 font-mono overflow-x-auto border border-slate-800 dark:border-slate-600/50">
# 1. Jalankan tunnel yang sudah ada (ganti NAMA_TUNNEL dengan nama tunnel Anda)
cloudflared tunnel run NAMA_TUNNEL

# 2. Atau jika menggunakan config.yml:
cloudflared tunnel run --config /path/to/config.yml
                    </pre>
                  </div>
                </div>
              </div>

              <div className="p-3.5 ui-surface-modal-sub border border-slate-200 rounded-[0.75rem] space-y-2 text-slate-700 dark:text-slate-300">
                <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                  <span>Petunjuk Akses di Smartphone Teknisi Lapangan</span>
                </h4>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px] leading-relaxed">
                  <li>Jalankan aplikasi di komputer lokal: <code>npm run dev</code> (port 3000).</li>
                  <li>Jalankan Cloudflare Tunnel: <code>cloudflared tunnel run NAMA_TUNNEL</code> atau <code>cloudflared tunnel --url http://localhost:3000</code>.</li>
                  <li>Salin URL HTTPS publik yang dihasilkan (contoh <code>https://inventori-it.domain-anda.com</code>) atau bagikan QR Code ke smartphone teknisi.</li>
                  <li>Teknisi lapangan dapat langsung membuka browser HP, login dengan role masing-masing, dan melakukan pencatatan barang secara real-time.</li>
                </ol>
              </div>
            </div>
          )}

          {/* SECTION 3: DEPLOYMENT & PRODUCTION SETUP GUIDE */}
          {activeTabSection === 'deployment' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-700/50 rounded-[0.75rem] space-y-2 text-blue-900 dark:text-blue-200">
                <div className="font-bold text-xs flex items-center gap-1.5 text-blue-800 dark:text-blue-300">
                  <Terminal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Apakah Cara Setup Berubah di Versi 0.2.0?</span>
                </div>
                <p className="text-[11px] leading-relaxed opacity-90">
                  <strong>Perintah dasar TETAP SAMA:</strong> <code>npm install</code>, <code>npm run dev</code>, dan <code>npm run build</code>. 
                  Di v0.2.2 telah ditambahkan dukungan <strong>ekspor Excel (.xlsx)</strong>, <strong>enkripsi akun SHA-256 Web Crypto</strong>, serta <strong>navigasi smartphone dropdown</strong>.
                </p>
              </div>

              {/* Panduan Salin .env & Menjalankan Salinan */}
              <div className="p-3.5 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/50 rounded-[0.75rem] space-y-2 text-amber-900 dark:text-amber-200">
                <div className="font-bold text-xs flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Panduan Menggunakan File .env & Menjalankan Salinan (Multi-Instance)</span>
                </div>
                <div className="space-y-1.5 font-mono text-[11px]">
                  <div className="p-2 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-amber-200 dark:border-amber-700/50 text-slate-800 dark:text-slate-200">
                    <span className="text-slate-500 dark:text-slate-400 font-sans text-[10px] block font-semibold mb-0.5">1. Cara menyalin file environment:</span>
                    <code>copy .env.example .env</code> <span className="text-slate-500 dark:text-slate-400 font-sans text-[10px]">(Windows CMD)</span><br />
                    <code>cp .env.example .env</code> <span className="text-slate-500 dark:text-slate-400 font-sans text-[10px]">(macOS / Linux / Git Bash)</span>
                  </div>
                  <div className="p-2 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-amber-200 dark:border-amber-700/50 text-slate-800 dark:text-slate-200">
                    <span className="text-slate-500 dark:text-slate-400 font-sans text-[10px] block font-semibold mb-0.5">2. Menjalankan salinan port berbeda (contoh 3001):</span>
                    <code>npm run dev -- --port=3001</code>
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-slate-900 dark:bg-[#252e3c] text-white rounded-[0.75rem] space-y-2 border border-slate-800 dark:border-slate-600/50">
                <div className="flex items-center gap-2 font-bold text-xs text-emerald-400">
                  <Terminal className="w-4 h-4" />
                  <span>Langkah Lengkap Eksekusi Lokal & Jaringan HP</span>
                </div>
                <pre className="p-3 bg-slate-950 dark:bg-[#1b222c] rounded-[0.25rem] text-emerald-400 font-mono text-[11px] overflow-x-auto leading-relaxed border border-slate-800 dark:border-slate-600/50">
# 1. Install seluruh dependensi (.npmrc legacy-peer-deps aktif)
npm install

# 2. Salin file lingkungan
cp .env.example .env

# 3. Jalankan server lokal (siap untuk Cloudflare Tunnel & HP)
npm run dev

# 4. Jika ingin build static dist/:
npm run build
                </pre>
              </div>
            </div>
          )}

          {/* SECTION 4: CHANGELOG v0.2.2 & RIWAYAT UPDATE */}
          {activeTabSection === 'changelog' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/50 rounded-[0.75rem] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold bg-emerald-600 text-white px-2.5 py-0.5 rounded-full">
                      v0.2.9
                    </span>
                    <span className="font-bold text-emerald-950 dark:text-emerald-200 text-xs">Penyempurnaan Tema Gelap (Dark Mode), Perbaikan Divider & Pop-up Profil</span>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2.5 py-0.5 rounded-full">Rilis v0.2.9</span>
                </div>
                <p className="text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  Fitur baru dan penyempurnaan visual yang diselesaikan dalam rilis versi 0.2.9:
                </p>

                <div className="space-y-2 pt-1">
                  <div className="p-2.5 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-emerald-200/80 dark:border-emerald-700/50">
                    <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      1. Dark Mode Harmony untuk Master Dropdown & Sub-Dropdown
                    </span>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] mt-0.5">
                      Menghilangkan garis putih terang yang mencolok pada pembatas antar kelompok dan sub-menu dengan menambahkan styling <code>dark:divide-slate-700</code> dan border yang selaras.
                    </p>
                  </div>

                  <div className="p-2.5 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-emerald-200/80 dark:border-emerald-700/50">
                    <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      2. Dark Mode Pop-up Profil Pengguna & Header Badge
                    </span>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] mt-0.5">
                      Memperbarui pop-up profil pengguna di header (`userDropdownOpen`), tombol avatar badge, serta seluruh kartu info akun agar otomatis menyesuaikan tema gelap secara mulus tanpa bentrok visual putih.
                    </p>
                  </div>

                  <div className="p-2.5 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-emerald-200/80 dark:border-emerald-700/50">
                    <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      3. Responsive Smartphone UI & Menu Dropdown Compact Header
                    </span>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] mt-0.5">
                      Navigasi khusus smartphone dengan selector dropdown di header dan touch drawer slide-over untuk pengoperasian dengan satu jempol di lokasi perbaikan.
                    </p>
                  </div>

                  <div className="p-2.5 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-emerald-200/80 dark:border-emerald-700/50">
                    <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      4. Ekspor Data ke Format Excel (.xlsx) & Enkripsi SHA-256
                    </span>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] mt-0.5">
                      Kemampuan mengunduh katalog inventori ke Excel (.xlsx) serta enkripsi kata sandi akun berbasis Web Crypto API SHA-256.
                    </p>
                  </div>
                </div>
              </div>

              {/* Previous versions */}
              <div className="p-3 ui-surface-modal-sub border border-slate-200 rounded-[0.75rem] space-y-1.5 text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold bg-slate-200 dark:bg-[#3a465c] text-slate-800 dark:text-slate-200 px-2.5 py-0.5 rounded-full">
                    v0.1.2
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">Fix npm ERESOLVE, react-is & multi-instance .env</span>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5: ARCHITECTURE READINESS MATRIX */}
          {activeTabSection === 'architecture' && (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] rounded-[0.75rem]">
                <table className="w-full text-left text-xs overflow-hidden">
                  <thead className="bg-slate-50 dark:bg-[#2c3648] text-slate-600 dark:text-slate-300 font-medium border-b border-slate-200 dark:border-slate-600/50">
                    <tr>
                      <th className="py-2.5 px-3">Komponen Sistem</th>
                      <th className="py-2.5 px-3">Status v0.2.4</th>
                      <th className="py-2.5 px-3">Catatan Verifikasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40">
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">UI Smartphone & Dropdown</td>
                      <td className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400 font-bold">READY (PASS)</td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px]">Compact dropdown & touch drawer active</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">Ekspor Format Excel (.xlsx)</td>
                      <td className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400 font-bold">READY (PASS)</td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px]">Styled spreadsheet exporter active</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">Enkripsi SHA-256 Web Crypto</td>
                      <td className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400 font-bold">READY (PASS)</td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px]">Salted password hashing enabled</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">Cloudflare Tunnel Integration</td>
                      <td className="py-2.5 px-3 text-teal-700 dark:text-teal-400 font-bold">READY (PASS)</td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px]">cloudflared CLI setup guide verified</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">Auto-Deduct Webhook API</td>
                      <td className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400 font-bold">READY (PASS)</td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px]">Jira/Zendesk webhook simulator active</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-600/50 bg-slate-50 dark:bg-[#2c3648] flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400 text-xs">
            Versi Rilis Saat Ini: <strong className="text-slate-900 dark:text-white font-mono">v{APP_VERSION} (Security Remediation & Hardening Release)</strong>
          </span>
          <Button variant="secondary" onClick={onClose}>
            Tutup &amp; Lanjutkan Pengujian
          </Button>
        </div>
      </div>
    </div>
  );
};
