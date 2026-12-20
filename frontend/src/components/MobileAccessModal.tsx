/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { 
  X, 
  Smartphone, 
  QrCode, 
  Copy, 
  Check, 
  Share2, 
  ExternalLink, 
  Wifi, 
  Globe, 
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  HelpCircle,
  Laptop
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { Button, IconButton } from './common/Button';
import { Card } from './common/Card';
import { Modal, ModalBody, ModalFooter } from './common/Modal';
import { Segmented } from './common/Tabs';

interface MobileAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  embedded?: boolean;
  publicTunnelUrl?: string;
}

const DEFAULT_SHARED_URL = 'https://ais-pre-2wdud2ugxodbrvaxfgwpbd-603738448697.asia-southeast1.run.app';

export const MobileAccessModal: React.FC<MobileAccessModalProps> = ({
  isOpen,
  onClose,
  embedded = false,
  publicTunnelUrl
}) => {
  const { showToast } = useInventory();
  
  // Resolve current active URL or cloud shared URL
  const [selectedUrlType, setSelectedUrlType] = useState<'cloud' | 'current' | 'custom'>('cloud');
  const [customUrl, setCustomUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isCopied, setIsCopied] = useState(false);
  const [mobileOsTab, setMobileOsTab] = useState<'android' | 'ios'>('android');

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const resolvedCloudUrl = publicTunnelUrl?.trim() || DEFAULT_SHARED_URL;
  const activeTargetUrl = 
    selectedUrlType === 'cloud' 
      ? resolvedCloudUrl 
      : selectedUrlType === 'current' 
        ? currentOrigin 
        : (customUrl || currentOrigin);

  useEffect(() => {
    if (!embedded && !isOpen) return;

    let isMounted = true;
    QRCode.toDataURL(activeTargetUrl, {
      width: 240,
      margin: 1,
      color: {
        // Pengecualian lint:colors — kontras hitam-putih QR wajib untuk keterbacaan scanner kamera
        dark: '#0f172a',
        light: '#ffffff'
      }
    })
      .then((url) => {
        if (isMounted) {
          setQrDataUrl(url);
        }
      })
      .catch((err) => {
        console.error('Error generating QR code:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [embedded, isOpen, activeTargetUrl]);

  if (!embedded && !isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeTargetUrl);
      setIsCopied(true);
      showToast('Tautan berhasil disalin.', 'success');
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      showToast('Tautan belum tersalin. Salin secara manual.', 'error');
    }
  };

  const handleShareWhatsApp = () => {
    const message = encodeURIComponent(
      `Halo Tim IT Lapangan! Silakan buka aplikasi FieldOps IT untuk cek stok & pengujian go-live:\n${activeTargetUrl}`
    );
    window.open(`https://api.whatsapp.com/send?text=${message}`, '_blank');
  };

  const innerContent = (
    <>
      {/* Modal Header */}
      <div className="bg-slate-900 dark:bg-inset border-b border-slate-800 dark:border-line px-6 py-4 text-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[0.75rem] bg-white/10 border border-white/15 dark:bg-elevated dark:border-line flex items-center justify-center text-slate-200 dark:text-fg-muted">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 id="mobile-modal-title" className="text-lg font-semibold">
                Buka &amp; Uji di HP Pengguna
              </h2>
              <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 border border-white/20 dark:bg-elevated dark:text-fg-sub dark:border-line">
                PWA Ready
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Pindai kode QR atau bagikan tautan ke teknisi untuk pengujian langsung lewat browser ponsel
            </p>
          </div>
        </div>
        {!embedded && (
          <IconButton
            size="sm"
            onClick={onClose}
            aria-label="Tutup Modal"
            className="!text-white/80 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-white [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-white/10"
          >
            <X className="w-5 h-5" />
          </IconButton>
        )}
      </div>

      {/* Modal Body */}
      <ModalBody className="space-y-6">
        {/* Top Section: QR Code & Direct Link */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          {/* Left: QR Code Box */}
          <div className="md:col-span-5 flex flex-col items-center">
            <div className="p-3 bg-white rounded-[var(--radius-inner)] border-2 border-line ui-shadow-2 relative group">
                {qrDataUrl ? (
                  <img 
                    src={qrDataUrl} 
                    alt="QR Code Akses HP" 
                    className="w-48 h-48 rounded-[0.25rem] object-contain"
                  />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center bg-inset dark:bg-elevated text-fg-muted text-xs font-mono">
                    Memuat QR...
                  </div>
                )}
                <div className="absolute inset-0 bg-slate-950/10 opacity-0 group-hover:opacity-100 transition rounded-[0.75rem] pointer-events-none flex items-center justify-center">
                  <span className="bg-slate-900/80 text-white text-xs px-2.5 py-1 rounded-full ui-shadow-1">
                    Scan via Kamera HP
                  </span>
                </div>
              </div>
              <span className="mt-2 text-xs font-medium text-fg-muted flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-fg-muted" />
                Arahkan kamera HP ke QR Code
              </span>
            </div>

            {/* Right: URL Options & Actions */}
            <div className="md:col-span-7 space-y-3">
              <div>
                <label className="text-xs font-semibold text-fg-label block mb-1">
                  Pilih Sumber Tautan Pengujian:
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedUrlType('cloud')}
                    className={`px-3 py-2 rounded-[0.75rem] border text-left flex items-start gap-2 transition ${
                      selectedUrlType === 'cloud'
                        ? 'border-accent bg-accent-soft text-accent-text font-semibold ring-1 ring-accent'
                        : 'border-line bg-card dark:bg-elevated text-fg-label hover:bg-inset dark:hover:bg-[var(--color-surface-modal-elevated)]/60'
                    }`}
                  >
                    <Globe className={`w-4 h-4 mt-0.5 shrink-0 ${selectedUrlType === 'cloud' ? 'text-accent-text' : 'text-fg-muted'}`} />
                    <div>
                      <div>Cloud Shared URL</div>
                      <div className="text-xs text-fg-muted font-normal">Siap diakses dari jaringan manapun</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedUrlType('current')}
                    className={`px-3 py-2 rounded-[0.75rem] border text-left flex items-start gap-2 transition ${
                      selectedUrlType === 'current'
                        ? 'border-accent bg-accent-soft text-accent-text font-semibold ring-1 ring-accent'
                        : 'border-line bg-card dark:bg-elevated text-fg-label hover:bg-inset dark:hover:bg-[var(--color-surface-modal-elevated)]/60'
                    }`}
                  >
                    <Laptop className={`w-4 h-4 mt-0.5 shrink-0 ${selectedUrlType === 'current' ? 'text-accent-text' : 'text-fg-muted'}`} />
                    <div>
                      <div>URL Sesi Saat Ini</div>
                      <div className="text-xs text-fg-muted font-normal">Mengikuti browser aktif</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* URL Display Box */}
              <div>
                <label className="text-xs font-semibold text-fg-sub block mb-1">
                  Tautan Akses Browser HP:
                </label>
                <div className="flex items-center gap-1.5 bg-inset dark:bg-elevated border border-line rounded-[0.75rem] p-2 font-mono text-xs text-fg break-all select-all">
                  <span className="truncate">{activeTargetUrl}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  variant="emerald"
                  onClick={handleCopy}
                  leftIcon={isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  className="flex-1 active:scale-95"
                >
                  {isCopied ? 'Tersalin.' : 'Salin Tautan'}
                </Button>

                <Button
                  variant="emerald"
                  onClick={handleShareWhatsApp}
                  leftIcon={<Share2 className="w-3.5 h-3.5" />}
                  className="active:scale-95"
                  title="Bagikan ke WhatsApp Group Teknisi"
                >
                  Kirim ke WhatsApp
                </Button>

                <a
                  href={activeTargetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Buka di tab baru"
                  className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-full border border-line bg-card dark:bg-[var(--color-surface-modal-elevated)] text-fg-label hover:bg-inset dark:hover:bg-[var(--color-btn-secondary-hover)] text-xs transition"
                  title="Buka di tab baru"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>

          <hr className="border-line" />

          {/* Guide Section: How to Add to Home Screen (PWA Style) */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-fg flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-fg-muted" />
                Cara Memasang di Layar Utama HP (Terasa Seperti Aplikasi Native)
              </h3>
              <Segmented<'android' | 'ios'>
                surface="inset"
                size="xs"
                ariaLabel="Pilih panduan sistem operasi ponsel"
                value={mobileOsTab}
                onChange={setMobileOsTab}
                itemClassName="!py-1 !text-xs !font-medium"
                items={[
                  { value: 'android', label: 'Android (Chrome)' },
                  { value: 'ios', label: 'iPhone (Safari)' },
                ]}
              />
            </div>

            {mobileOsTab === 'android' ? (
              <div className="bg-inset dark:bg-elevated border border-line rounded-[var(--radius-inner)] p-4 text-xs space-y-2 text-fg-label">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label font-semibold flex items-center justify-center shrink-0 text-xs">
                    1
                  </span>
                  <span>Buka tautan di browser <strong>Google Chrome</strong> di HP Anda.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label font-semibold flex items-center justify-center shrink-0 text-xs">
                    2
                  </span>
                  <span>Tekan menu <strong>Titik Tiga (⋮)</strong> di pojok kanan atas browser.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label font-semibold flex items-center justify-center shrink-0 text-xs">
                    3
                  </span>
                  <span>Pilih opsi <strong>"Tambahkan ke Layar Utama"</strong> atau <strong>"Instal Aplikasi"</strong>.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label font-semibold flex items-center justify-center shrink-0 text-xs">
                    4
                  </span>
                  <span>Aplikasi kini muncul di menu HP dengan ikon resmi tanpa bilah alamat browser.</span>
                </div>
              </div>
            ) : (
              <div className="bg-inset dark:bg-elevated border border-line rounded-[var(--radius-inner)] p-4 text-xs space-y-2 text-fg-label">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label font-semibold flex items-center justify-center shrink-0 text-xs">
                    1
                  </span>
                  <span>Buka tautan menggunakan browser <strong>Safari</strong> di iPhone/iPad.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label font-semibold flex items-center justify-center shrink-0 text-xs">
                    2
                  </span>
                  <span>Tekan tombol <strong>Bagikan / Share</strong> (ikon kotak dengan panah ke atas di bagian bawah).</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label font-semibold flex items-center justify-center shrink-0 text-xs">
                    3
                  </span>
                  <span>Gulir ke bawah dan pilih <strong>"Tambahkan ke Layar Utama" (Add to Home Screen)</strong>.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label font-semibold flex items-center justify-center shrink-0 text-xs">
                    4
                  </span>
                  <span>Tekan <strong>Tambah</strong> di pojok kanan atas untuk menyelesaikan.</span>
                </div>
              </div>
            )}
          </div>

          {/* Test Scenarios Checklist for Mobile Field Techs */}
          <div className="bg-inset border border-line rounded-[var(--radius-inner)] p-4">
            <h4 className="text-xs font-semibold text-fg mb-2 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-fg-muted" />
              Rekomendasi Skenario Uji di HP Teknisi:
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-fg-sub">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-fg-muted"></span>
                <span>Cari barang via Barcode / SKU dengan keyboard HP</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-fg-muted"></span>
                <span>Buka menu <strong>Bag Check</strong> sebelum berangkat</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-fg-muted"></span>
                <span>Simulasi catat barang keluar saat di lokasi tiket</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-fg-muted"></span>
                <span>Cek ketersediaan stok cadangan di mobil operasional</span>
              </div>
            </div>
          </div>
      </ModalBody>

      {!embedded && (
        <ModalFooter className="justify-between">
          <span className="text-xs text-fg-muted font-medium">
            Tidak memerlukan instalasi dari Google Play Store / App Store
          </span>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </ModalFooter>
      )}
    </>
  );

  if (embedded) {
    return (
      <Card padding="none" className="w-full overflow-hidden flex flex-col transition-colors">
        {innerContent}
      </Card>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" labelledBy="mobile-modal-title">
      {innerContent}
    </Modal>
  );
};
