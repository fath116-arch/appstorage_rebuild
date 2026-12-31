/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  QrCode,
  Upload,
  X,
  Search
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useInventory } from '../context/InventoryContext';
import { isFeatureEnabled } from '../utils/permissions';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import { AlertBanner } from './common/AlertBanner';
import { Button, IconButton } from './common/Button';
import { ScannerCameraControls } from './common/ScannerCameraControls';

interface MobileInputScanSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenStockIn: () => void;
  onOpenStockOut: () => void;
}

export const MobileInputScanSheet: React.FC<MobileInputScanSheetProps> = ({
  isOpen,
  onClose,
  onOpenStockIn,
  onOpenStockOut
}) => {
  const { user } = useAuth();
  const {
    boxes,
    setGlobalSearchQuery,
    setCatalogJumpTarget,
    setActiveTab,
    showToast
  } = useInventory();

  const canStockIn = isFeatureEnabled(user, 'stock_in_out') || isFeatureEnabled(user, 'catalog_manage');
  const canStockOut = isFeatureEnabled(user, 'stock_in_out');

  const reduced = useReducedMotion() ?? false;
  const dragControls = useDragControls();
  // < 640px sheet naik dari bawah; 640-767px tampil sebagai modal di tengah (muncul membesar)
  const [isSheet, setIsSheet] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : true
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = () => setIsSheet(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [scanPanelOpen, setScanPanelOpen] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const handleScanDetected = (rawValue: string) => {
    const clean = rawValue.trim();
    if (!clean) return;

    const matchedBox = boxes.find(
      (b) => b.kode.toLowerCase() === clean.toLowerCase() || b.id.toLowerCase() === clean.toLowerCase()
    );

    setGlobalSearchQuery(clean);
    if (matchedBox) {
      setCatalogJumpTarget({ subTab: 'boxes', boxId: matchedBox.id });
      showToast(`Box ${matchedBox.kode} ditemukan. Membuka Catalog...`, 'success');
    } else {
      setCatalogJumpTarget({ subTab: 'produk' });
      showToast(`Hasil pindai "${clean}" diterapkan ke pencarian Catalog.`, 'success');
    }
    setActiveTab('catalog');
    onClose();
  };

  const {
    videoRef,
    isCameraActive,
    isPhotoScanning,
    devices,
    selectedDeviceId,
    switchCamera,
    torchSupported,
    torchEnabled,
    toggleTorch,
    beepEnabled,
    toggleBeep,
    startCamera,
    stopCamera,
    handlePhotoUpload
  } = useBarcodeScanner({
    stopOnDetect: true,
    onDetected: (filter) => {
      handleScanDetected(filter.cleanValue || filter.originalRaw);
    },
    onCameraStart: () => {
      setScanError(null);
    },
    onCameraError: (diag) => {
      setScanError(diag.message);
    },
    onPhotoError: (msg) => {
      setScanError(msg);
    }
  });

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScanPanelOpen(false);
      setScanError(null);
    }
  }, [isOpen, stopCamera]);

  const panelHidden = reduced ? { opacity: 0 } : isSheet ? { y: '100%' } : { opacity: 0, scale: 0.95, y: 12 };
  const panelShown = { opacity: 1, scale: 1, y: 0 };
  const panelTransition = reduced
    ? { duration: 0 }
    : isSheet
      ? { type: 'spring' as const, stiffness: 380, damping: 36, mass: 0.9 }
      : { duration: 0.2, ease: [0.32, 0.72, 0, 1] as const };

  return (
    <AnimatePresence>
      {isOpen && (
    <motion.div
      key="mobile-input-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center ui-modal-backdrop backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Menu Input dan Scan Cepat"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.22 }}
    >
      <div className="fixed inset-0" onClick={onClose} />

      <motion.div
        className="relative z-10 w-full sm:max-w-md ui-surface-modal rounded-t-3xl sm:rounded-3xl border-t sm:border border-line overflow-hidden"
        initial={panelHidden}
        animate={panelShown}
        exit={panelHidden}
        transition={panelTransition}
        // Tarik ke bawah lewat handle untuk menutup (hanya saat tampil sebagai sheet)
        drag={isSheet && !reduced ? 'y' : false}
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 100 || info.velocity.y > 500) onClose();
        }}
      >
        {/* Drag Handle */}
        <div
          className="sm:hidden pt-3 pb-1 cursor-grab touch-none"
          onPointerDown={(e) => dragControls.start(e)}
        >
          <div className="w-10 h-1.5 bg-line-strong rounded-full mx-auto" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-line/50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-fg font-display">
              Input &amp; Scan Cepat
            </h2>
            <p className="text-xs text-fg-muted truncate">
              Catat mutasi barang atau pindai barcode SN &amp; Box
            </p>
          </div>
          <IconButton
            onClick={onClose}
            aria-label="Tutup panel input"
            className="min-w-[44px] min-h-[44px] shrink-0"
          >
            <X className="w-5 h-5" />
          </IconButton>
        </div>

        {/* Body */}
        <div className="p-4 space-y-2.5 max-h-[75vh] overflow-y-auto pb-6 sm:pb-5">
          {canStockIn && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStockIn();
              }}
              className="w-full min-h-[56px] p-3 rounded-[1rem] bg-success-soft hover:bg-success-hover border border-success-line flex items-center gap-3.5 text-left transition duration-150 enabled:active:shadow-soft-pressed ui-shadow-1"
            >
              <div className="w-10 h-10 rounded-[0.25rem] bg-accent-solid text-on-solid flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-fg">
                  Catat Barang Masuk (+ Scan SN)
                </div>
                <div className="text-xs text-success truncate">
                  Tambah stok unit, roll kabel, atau pindai barcode kamera
                </div>
              </div>
            </button>
          )}

          {canStockOut && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStockOut();
              }}
              className="w-full min-h-[56px] p-3 rounded-[1rem] bg-slate-900 dark:bg-modal-elevated hover:bg-slate-800 dark:hover:bg-btn-secondary-hover border border-slate-800 dark:border-line/40 flex items-center gap-3.5 text-left transition duration-150 enabled:active:shadow-press-solid ui-shadow-1"
            >
              <div className="w-10 h-10 rounded-[0.25rem] bg-white/10 text-emerald-400 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white">
                  Catat Barang Keluar (+ Scan)
                </div>
                <div className="text-xs text-slate-300 truncate">
                  Ambil stok gudang untuk pemasangan atau tiket lapangan
                </div>
              </div>
            </button>
          )}

          {/* Universal Scan to Search Catalog / Box */}
          <div className="rounded-[1rem] border border-line bg-inset ui-surface-modal-sub overflow-hidden ui-shadow-1">
            <button
              type="button"
              onClick={() => {
                if (scanPanelOpen) {
                  stopCamera();
                  setScanPanelOpen(false);
                } else {
                  setScanPanelOpen(true);
                }
              }}
              className="w-full min-h-[56px] p-3 flex items-center gap-3.5 text-left hover:bg-slate-100/80 dark:hover:bg-btn-secondary-hover/60 transition duration-150 enabled:active:shadow-soft-pressed"
            >
              <div className="w-10 h-10 rounded-[0.25rem] bg-track-strong text-fg-label flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-fg">
                  Scan Barcode / QR Cari Barang &amp; Box
                </div>
                <div className="text-xs text-fg-muted truncate">
                  Pindai SN perangkat atau label Box langsung menuju Catalog
                </div>
              </div>
              <Search className="w-4 h-4 text-fg-muted shrink-0" />
            </button>

            {scanPanelOpen && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-line/50 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant={isCameraActive ? 'danger' : 'primary'}
                    size="md"
                    onClick={() => (isCameraActive ? stopCamera() : void startCamera())}
                    leftIcon={<Camera className="w-4 h-4" />}
                    className="min-h-[44px]"
                  >
                    {isCameraActive ? 'Matikan Kamera' : 'Buka Kamera'}
                  </Button>

                  <label className="min-h-[44px] px-3 py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 border border-line bg-control text-fg-label cursor-pointer hover:bg-inset dark:hover:bg-btn-secondary-hover transition-colors">
                    <Upload className="w-4 h-4" />
                    <span>{isPhotoScanning ? 'Memindai...' : 'Pilih Foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="hidden"
                      disabled={isPhotoScanning}
                    />
                  </label>
                </div>

                {scanError && (
                  <AlertBanner variant="danger" className="p-2.5 text-xs">
                    {scanError}
                  </AlertBanner>
                )}

                <div className={isCameraActive ? 'space-y-2' : 'hidden'}>
                  <video
                    ref={videoRef}
                    className="w-full h-44 object-cover rounded-[0.25rem] bg-black border border-line"
                    playsInline
                    muted
                  />
                  <ScannerCameraControls
                    devices={devices}
                    selectedDeviceId={selectedDeviceId}
                    onSelectDevice={(id) => void switchCamera(id)}
                    torchSupported={torchSupported}
                    torchEnabled={torchEnabled}
                    onToggleTorch={() => void toggleTorch()}
                    beepEnabled={beepEnabled}
                    onToggleBeep={toggleBeep}
                    compact
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
};
