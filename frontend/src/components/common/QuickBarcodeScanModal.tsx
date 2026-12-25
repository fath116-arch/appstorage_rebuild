/**
 * Quick Barcode Scan Modal (Unified Camera Popup)
 * Launched from Catalog search bar, Barang Masuk, Barang Keluar, and SN Patterns.
 * Uses always-mounted <video> + UniversalBarcodeScanner + optional Potret & Baca multi-barcode capture.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Aperture, Camera, QrCode, Upload, X } from 'lucide-react';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import { useHardwareBarcodeScanner } from '../../hooks/useHardwareBarcodeScanner';
import {
  RawBarcodeCandidate,
  captureVideoFrameAsFile,
  classifyRawBarcodeHint,
  playScanBeep,
  scanAllBarcodesFromImageFile
} from '../../utils/scannerUtils';
import { getErrorMessage } from '../../utils/errorUtils';
import { AlertBanner } from './AlertBanner';
import { Button } from './Button';
import { Modal, ModalBody, ModalFooter, ModalHeader } from './Modal';
import { ScannerCameraControls } from './ScannerCameraControls';

export interface QuickBarcodeScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected?: (code: string) => void;
  onDetectedCandidates?: (
    candidates: RawBarcodeCandidate[],
    source: 'camera' | 'photo',
    previewFile?: File
  ) => void;
  captureRawMode?: boolean;
  autoStartCamera?: boolean;
  showSnapshotButton?: boolean;
  allowHardwareScanner?: boolean;
  title?: string;
  subtitle?: string;
}

export const QuickBarcodeScanModal: React.FC<QuickBarcodeScanModalProps> = ({
  isOpen,
  onClose,
  onDetected,
  onDetectedCandidates,
  captureRawMode = false,
  autoStartCamera = false,
  showSnapshotButton = false,
  allowHardwareScanner = true,
  title = 'Scan Barcode / QR Cepat',
  subtitle = 'Mendukung EAN, UPC, Code128/39/93, ITF, Codabar, QR, & scanner USB/Bluetooth'
}) => {
  const [scanError, setScanError] = useState<string | null>(null);
  const [isRawPhotoScanning, setIsRawPhotoScanning] = useState<boolean>(false);
  const [isCapturingSnapshot, setIsCapturingSnapshot] = useState<boolean>(false);
  const autoStartedRef = useRef<boolean>(false);

  const emitRawResult = (
    candidates: RawBarcodeCandidate[],
    source: 'camera' | 'photo',
    previewFile?: File
  ) => {
    if (candidates.length === 0) return;
    if (onDetectedCandidates) {
      onDetectedCandidates(candidates, source, previewFile);
    } else if (onDetected) {
      onDetected(candidates[0].rawValue);
    }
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
    onCameraStart: () => setScanError(null),
    onDetected: (filter) => {
      const value = (filter.cleanValue || filter.originalRaw || '').trim();
      if (value) {
        onDetected?.(value);
        onClose();
      }
    },
    onRawCandidates: captureRawMode
      ? async (candidates) => {
          let snapFile: File | undefined;
          if (videoRef.current && videoRef.current.videoWidth > 0) {
            try {
              snapFile = await captureVideoFrameAsFile(videoRef.current);
            } catch {
              // Opsional: abaikan bila frame pratinjau gagal dibuat
            }
          }
          emitRawResult(candidates, 'camera', snapFile);
        }
      : undefined,
    onCameraError: (diag) => {
      setScanError(diag.message);
    },
    onPhotoStart: () => setScanError(null),
    onPhotoDetected: (filter) => {
      const value = (filter.cleanValue || filter.originalRaw || '').trim();
      if (value) {
        onDetected?.(value);
        onClose();
      }
    },
    onPhotoError: (msg) => {
      setScanError(msg);
    }
  });

  useHardwareBarcodeScanner({
    enabled: isOpen && allowHardwareScanner,
    beepOnScan: beepEnabled,
    ignoreInsideInputs: false,
    onScan: (code) => {
      const value = code.trim();
      if (!value) return;
      stopCamera();
      if (captureRawMode && onDetectedCandidates) {
        const hint = classifyRawBarcodeHint(value);
        emitRawResult([{ rawValue: value, hint: hint.hint, hintLabel: hint.hintLabel }], 'camera');
      } else {
        onDetected?.(value);
        onClose();
      }
    }
  });

  // Mulai kamera otomatis saat dibuka dari tombol Kamera Live, dan hentikan saat ditutup
  useEffect(() => {
    if (!isOpen) {
      autoStartedRef.current = false;
      stopCamera();
      setScanError(null);
      return;
    }

    if (autoStartCamera && !autoStartedRef.current) {
      autoStartedRef.current = true;
      const timer = window.setTimeout(() => {
        void startCamera();
      }, 40);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, autoStartCamera, startCamera, stopCamera]);

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  const handleUnifiedPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!captureRawMode) {
      await handlePhotoUpload(e);
      return;
    }
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError(null);
    setIsRawPhotoScanning(true);
    try {
      const found = await scanAllBarcodesFromImageFile(file);
      if (found.length === 0) {
        throw new Error(
          'Barcode tidak terbaca dari foto. Coba foto lebih dekat, tegak lurus, dan cukup cahaya.'
        );
      }
      playScanBeep(beepEnabled);
      stopCamera();
      emitRawResult(found, 'photo', file);
    } catch (err: unknown) {
      setScanError(
        getErrorMessage(
          err,
          'Barcode tidak terbaca dari foto. Coba foto lebih dekat, tegak lurus, dan cukup cahaya.'
        )
      );
    } finally {
      setIsRawPhotoScanning(false);
    }
  };

  const handleCaptureSnapshot = async () => {
    if (!videoRef.current || isCapturingSnapshot || isRawPhotoScanning) return;
    setScanError(null);
    setIsCapturingSnapshot(true);
    try {
      const file = await captureVideoFrameAsFile(videoRef.current);
      const found = await scanAllBarcodesFromImageFile(file);
      if (found.length === 0) {
        setScanError(
          'Barcode tidak terbaca dari bingkai kamera. Dekatkan kamera ke label dengan pencahayaan cukup.'
        );
        return;
      }
      playScanBeep(beepEnabled);
      stopCamera();
      emitRawResult(found, 'camera', file);
    } catch (err: unknown) {
      setScanError(getErrorMessage(err, 'Gagal memotret bingkai kamera. Coba lagi.'));
    } finally {
      setIsCapturingSnapshot(false);
    }
  };

  const photoBusy = isPhotoScanning || isRawPhotoScanning;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      size="md"
      labelledBy="quick-barcode-scan-title"
    >
      <ModalHeader onClose={handleClose}>
        <div className="flex items-center gap-2.5">
          <div className="p-2 ui-icon-tile border rounded-[0.75rem]">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h3 id="quick-barcode-scan-title" className="font-semibold text-fg text-base">
              {title}
            </h3>
            <p className="text-xs text-fg-muted">{subtitle}</p>
          </div>
        </div>
      </ModalHeader>

      <ModalBody className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Button
            type="button"
            variant={isCameraActive ? 'danger' : 'primary'}
            size="md"
            onClick={() => (isCameraActive ? stopCamera() : void startCamera())}
            leftIcon={isCameraActive ? <X className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            className="min-h-[42px]"
          >
            {isCameraActive ? 'Matikan Kamera' : 'Buka Kamera Live'}
          </Button>

          <label className="min-h-[42px] px-3 py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 border border-line bg-control text-fg-label cursor-pointer hover:bg-hover transition-colors">
            <Upload className="w-4 h-4" />
            <span>{photoBusy ? 'Membaca Foto...' : 'Scan dari Foto / Galeri'}</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleUnifiedPhotoUpload(e)}
              disabled={photoBusy}
              className="hidden"
            />
          </label>
        </div>

        {scanError && (
          <AlertBanner variant="danger" className="text-xs">
            {scanError}
          </AlertBanner>
        )}

        <div className={isCameraActive ? 'space-y-2.5' : 'hidden'}>
          <div className="relative aspect-video bg-black rounded-2xl overflow-hidden border border-line">
            <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
            <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
              <div className="w-full max-w-[260px] h-24 border-2 border-accent rounded-xl relative overflow-hidden bg-accent/10">
                <div className="w-full h-0.5 bg-accent absolute top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {showSnapshotButton && (
              <Button
                type="button"
                variant="primary"
                size="xs"
                loading={isCapturingSnapshot}
                onClick={() => void handleCaptureSnapshot()}
                leftIcon={<Aperture className="w-3.5 h-3.5" />}
              >
                Potret &amp; Baca
              </Button>
            )}
            <div className={showSnapshotButton ? 'flex-1 min-w-0' : 'w-full'}>
              <ScannerCameraControls
                devices={devices}
                selectedDeviceId={selectedDeviceId}
                onSelectDevice={(id) => void switchCamera(id)}
                torchSupported={torchSupported}
                torchEnabled={torchEnabled}
                onToggleTorch={() => void toggleTorch()}
                beepEnabled={beepEnabled}
                onToggleBeep={toggleBeep}
              />
            </div>
          </div>
        </div>

        {!isCameraActive && (
          <div className="p-3 rounded-2xl border border-dashed border-line bg-inset text-fg-muted leading-relaxed">
            Arahkan scanner USB/Bluetooth langsung saat jendela ini terbuka, buka kamera live untuk memindai barcode 1D/2D, atau unggah foto label perangkat.
          </div>
        )}
      </ModalBody>

      <ModalFooter>
        <Button type="button" variant="secondary" size="md" onClick={handleClose}>
          Tutup
        </Button>
      </ModalFooter>
    </Modal>
  );
};
