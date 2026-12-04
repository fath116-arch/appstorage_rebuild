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
  AlertCircle,
  Search
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useInventory } from '../context/InventoryContext';
import { isFeatureEnabled } from '../utils/permissions';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';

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
        className="relative z-10 w-full sm:max-w-md ui-surface-modal rounded-t-3xl sm:rounded-3xl border-t sm:border border-slate-200 overflow-hidden"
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
          <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-500 rounded-full mx-auto" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-600/50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              Input &amp; Scan Cepat
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Catat mutasi barang atau pindai barcode SN &amp; Box
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel input"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#3a465c] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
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
              className="w-full min-h-[56px] p-3 rounded-[1rem] bg-emerald-50 dark:bg-emerald-950/45 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800/80 flex items-center gap-3.5 text-left transition-colors ui-shadow-1"
            >
              <div className="w-10 h-10 rounded-[0.25rem] bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                  Catat Barang Masuk (+ Scan SN)
                </div>
                <div className="text-[11px] text-emerald-800/85 dark:text-emerald-300/90 truncate">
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
              className="w-full min-h-[56px] p-3 rounded-[1rem] bg-slate-900 dark:bg-[#3a465c] hover:bg-slate-800 dark:hover:bg-[#44526b] border border-slate-800 dark:border-slate-500/40 flex items-center gap-3.5 text-left transition-colors ui-shadow-1"
            >
              <div className="w-10 h-10 rounded-[0.25rem] bg-white/10 text-emerald-400 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white">
                  Catat Barang Keluar (+ Scan)
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  Ambil stok gudang untuk pemasangan atau tiket lapangan
                </div>
              </div>
            </button>
          )}

          {/* Universal Scan to Search Catalog / Box */}
          <div className="rounded-[1rem] border border-slate-200 bg-slate-50 ui-surface-modal-sub overflow-hidden ui-shadow-1">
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
              className="w-full min-h-[56px] p-3 flex items-center gap-3.5 text-left hover:bg-slate-100/80 dark:hover:bg-[#44526b]/60 transition-colors"
            >
              <div className="w-10 h-10 rounded-[0.25rem] bg-slate-200 dark:bg-[#2a3445] text-slate-800 dark:text-slate-200 flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Scan Barcode / QR Cari Barang &amp; Box
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Pindai SN perangkat atau label Box langsung menuju Catalog
                </div>
              </div>
              <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            </button>

            {scanPanelOpen && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200 dark:border-slate-600/50 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => (isCameraActive ? stopCamera() : void startCamera())}
                    className={`min-h-[44px] px-3 py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ui-shadow-1 ${
                      isCameraActive
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                    }`}
                  >
                    <Camera className="w-4 h-4" />
                    <span>{isCameraActive ? 'Matikan Kamera' : 'Buka Kamera'}</span>
                  </button>

                  <label className="min-h-[44px] px-3 py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-300 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-100 dark:hover:bg-[#44526b] transition-colors">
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
                  <div className="p-2.5 rounded-[0.25rem] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{scanError}</span>
                  </div>
                )}

                <div className={isCameraActive ? 'block' : 'hidden'}>
                  <video
                    ref={videoRef}
                    className="w-full h-44 object-cover rounded-[0.25rem] bg-black border border-slate-300 dark:border-slate-700"
                    playsInline
                    muted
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
