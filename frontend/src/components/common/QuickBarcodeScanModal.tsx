/**
 * Quick Barcode Scan Modal
 * Launched from the global / Catalog search bar to scan 1D/2D barcodes via camera or photo upload.
 */

import React, { useEffect, useState } from 'react';
import { Camera, QrCode, Upload, X } from 'lucide-react';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import { useHardwareBarcodeScanner } from '../../hooks/useHardwareBarcodeScanner';
import { AlertBanner } from './AlertBanner';
import { Button } from './Button';
import { Modal, ModalBody, ModalFooter, ModalHeader } from './Modal';
import { ScannerCameraControls } from './ScannerCameraControls';

export interface QuickBarcodeScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

export const QuickBarcodeScanModal: React.FC<QuickBarcodeScanModalProps> = ({
  isOpen,
  onClose,
  onDetected
}) => {
  const [scanError, setScanError] = useState<string | null>(null);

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
        onDetected(value);
        onClose();
      }
    },
    onCameraError: (diag) => {
      setScanError(diag.message);
    },
    onPhotoStart: () => setScanError(null),
    onPhotoDetected: (filter) => {
      const value = (filter.cleanValue || filter.originalRaw || '').trim();
      if (value) {
        onDetected(value);
        onClose();
      }
    },
    onPhotoError: (msg) => {
      setScanError(msg);
    }
  });

  useHardwareBarcodeScanner({
    enabled: isOpen,
    beepOnScan: beepEnabled,
    ignoreInsideInputs: false,
    onScan: (code) => {
      const value = code.trim();
      if (value) {
        stopCamera();
        onDetected(value);
        onClose();
      }
    }
  });

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScanError(null);
    }
  }, [isOpen, stopCamera]);

  const handleClose = () => {
    stopCamera();
    onClose();
  };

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
              Scan Barcode / QR Cepat
            </h3>
            <p className="text-xs text-fg-muted">
              Mendukung EAN, UPC, Code128/39/93, ITF, Codabar, QR, &amp; scanner USB/Bluetooth
            </p>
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
            <span>{isPhotoScanning ? 'Membaca Foto...' : 'Scan dari Foto / Galeri'}</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoUpload}
              disabled={isPhotoScanning}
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
