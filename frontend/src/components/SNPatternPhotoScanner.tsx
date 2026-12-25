/**
 * Pemindai Foto & Kamera Barcode/SN untuk Pembuat Pola SN
 * Membaca seluruh barcode mentah pada label tanpa memfilter terhadap pola SN lama,
 * lalu menampilkannya sebagai daftar kandidat agar pengguna memilih kode SN yang tepat.
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  CameraOff,
  Upload,
  Zap,
  ZapOff,
  Volume2,
  VolumeX,
  Aperture,
  CheckCircle2,
  X,
  AlertCircle,
  Loader2,
  Image as ImageIcon
} from 'lucide-react';
import {
  RawBarcodeCandidate,
  scanAllBarcodesFromImageFile,
  scanAllBarcodesFromVideoElement,
  captureVideoFrameAsFile,
  startCameraStream,
  diagnoseCameraError,
  listVideoInputDevices,
  getTorchCapability,
  setTorchEnabled,
  playScanBeep,
  VideoInputDeviceOption
} from '../utils/scannerUtils';
import { normalizeSNString } from '../utils/snPatternUtils';
import { getErrorMessage } from '../utils/errorUtils';
import { AlertBanner } from './common/AlertBanner';
import { Button, IconButton } from './common/Button';
import { StatusPill, Tone } from './common/CardKit';
import { Select } from './common/FormControls';

export interface NormalizationFlags {
  auto_uppercase: boolean;
  strip_spaces: boolean;
  strip_prefixes: boolean;
}

interface SNPatternPhotoScannerProps {
  normalization: NormalizationFlags;
  selectedRawValue: string | null;
  resetSignal: number;
  disabled?: boolean;
  onSelectCandidate: (rawValue: string, source: 'photo' | 'camera') => void;
  onClearSelection?: () => void;
  onNotify?: (message: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

const STORAGE_BEEP_KEY = 'fieldops_scanner_beep_enabled';
const STORAGE_DEVICE_KEY = 'fieldops_scanner_device_id';

function readStoredBeep(): boolean {
  try {
    const val = window.localStorage.getItem(STORAGE_BEEP_KEY);
    return val === null ? true : val !== '0';
  } catch {
    return true;
  }
}

function readStoredDeviceId(): string {
  try {
    return window.localStorage.getItem(STORAGE_DEVICE_KEY) || '';
  } catch {
    return '';
  }
}

function getHintTone(hint: RawBarcodeCandidate['hint']): Tone {
  if (hint === 'SN') return 'success';
  if (hint === 'MAC' || hint === 'PIN') return 'warning';
  return 'neutral';
}

export const SNPatternPhotoScanner: React.FC<SNPatternPhotoScannerProps> = ({
  normalization,
  selectedRawValue,
  resetSignal,
  disabled = false,
  onSelectCandidate,
  onClearSelection,
  onNotify
}) => {
  const [candidates, setCandidates] = useState<RawBarcodeCandidate[]>([]);
  const [sourceType, setSourceType] = useState<'photo' | 'camera' | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [isStartingCamera, setIsStartingCamera] = useState<boolean>(false);
  const [isCapturingFrame, setIsCapturingFrame] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<VideoInputDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(readStoredDeviceId);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchEnabled, setTorchEnabledState] = useState<boolean>(false);
  const [beepEnabled, setBeepEnabled] = useState<boolean>(readStoredBeep);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const isDetectingFrameRef = useRef<boolean>(false);
  const torchEnabledRef = useRef<boolean>(false);
  const beepRef = useRef<boolean>(beepEnabled);
  const selectedDeviceRef = useRef<string>(selectedDeviceId);
  const previewUrlRef = useRef<string | null>(null);

  torchEnabledRef.current = torchEnabled;
  beepRef.current = beepEnabled;
  selectedDeviceRef.current = selectedDeviceId;

  const replacePreviewUrl = useCallback((nextUrl: string | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }, []);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    isDetectingFrameRef.current = false;
    if (activeStreamRef.current) {
      if (torchEnabledRef.current) {
        void setTorchEnabled(activeStreamRef.current, false);
      }
      activeStreamRef.current.getTracks().forEach((track) => track.stop());
      activeStreamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
    setTorchEnabledState(false);
    setIsCameraActive(false);
    setIsStartingCamera(false);
  }, []);

  const clearScannerState = useCallback(() => {
    stopCamera();
    replacePreviewUrl(null);
    setCandidates([]);
    setSourceType(null);
    setScanError(null);
    setCameraError(null);
    if (onClearSelection) {
      onClearSelection();
    }
  }, [onClearSelection, replacePreviewUrl, stopCamera]);

  // Reset saat parent me-reset formulir atau berganti item edit
  const prevResetRef = useRef<number>(resetSignal);
  useEffect(() => {
    if (prevResetRef.current !== resetSignal) {
      prevResetRef.current = resetSignal;
      stopCamera();
      replacePreviewUrl(null);
      setCandidates([]);
      setSourceType(null);
      setScanError(null);
      setCameraError(null);
    }
  }, [replacePreviewUrl, resetSignal, stopCamera]);

  // Cleanup kamera & preview URL saat unmount
  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
      }
      if (activeStreamRef.current) {
        activeStreamRef.current.getTracks().forEach((track) => track.stop());
        activeStreamRef.current = null;
      }
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const applyDetectedCandidates = useCallback(
    (found: RawBarcodeCandidate[], source: 'photo' | 'camera') => {
      setCandidates(found);
      setSourceType(source);

      if (found.length === 0) {
        const msg =
          'Barcode tidak terbaca dari gambar. Coba foto lebih dekat, tegak lurus, dan cukup cahaya, atau ketik contoh SN secara manual.';
        setScanError(msg);
        onNotify?.(msg, 'warning');
        return;
      }

      setScanError(null);
      playScanBeep(beepRef.current);

      if (found.length === 1) {
        onSelectCandidate(found[0].rawValue, source);
        onNotify?.('1 barcode terbaca dan langsung dimasukkan ke formulir.', 'success');
      } else {
        onNotify?.(
          `${found.length} barcode ditemukan. Pilih kode yang merupakan SN produk.`,
          'info'
        );
      }
    },
    [onNotify, onSelectCandidate]
  );

  const processImageFile = useCallback(
    async (file: File, source: 'photo' | 'camera') => {
      setScanError(null);
      setIsProcessingPhoto(true);
      replacePreviewUrl(URL.createObjectURL(file));

      try {
        const found = await scanAllBarcodesFromImageFile(file);
        applyDetectedCandidates(found, source);
      } catch (err: unknown) {
        const msg = getErrorMessage(
          err,
          'Gagal membaca gambar barcode. Coba pilih file gambar lain yang lebih jelas.'
        );
        setCandidates([]);
        setSourceType(source);
        setScanError(msg);
        onNotify?.(msg, 'error');
      } finally {
        setIsProcessingPhoto(false);
      }
    },
    [applyDetectedCandidates, onNotify, replacePreviewUrl]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (isCameraActive) {
      stopCamera();
    }
    await processImageFile(file, 'photo');
  };

  const startLiveScanLoop = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
    }
    scanTimerRef.current = window.setInterval(async () => {
      if (isDetectingFrameRef.current || !videoRef.current || videoRef.current.readyState < 2) {
        return;
      }
      isDetectingFrameRef.current = true;
      try {
        const found = await scanAllBarcodesFromVideoElement(videoRef.current);
        if (found.length > 0) {
          // Tangkap pratinjau frame sebelum menutup kamera agar pengguna melihat gambar sumbernya
          try {
            const snapFile = await captureVideoFrameAsFile(videoRef.current);
            replacePreviewUrl(URL.createObjectURL(snapFile));
          } catch {
            // Tidak menghalangi hasil deteksi jika pratinjau gagal dibuat
          }
          stopCamera();
          applyDetectedCandidates(found, 'camera');
        }
      } catch {
        // Biarkan loop terus mencoba frame berikutnya
      } finally {
        isDetectingFrameRef.current = false;
      }
    }, 320);
  }, [applyDetectedCandidates, replacePreviewUrl, stopCamera]);

  const startCameraWithDevice = useCallback(
    async (deviceIdOverride?: string) => {
      setCameraError(null);
      setScanError(null);
      setIsStartingCamera(true);
      setIsCameraActive(true);
      setTorchEnabledState(false);

      // Tunggu elemen <video> terpasang pada frame berikutnya
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

      try {
        if (scanTimerRef.current !== null) {
          window.clearInterval(scanTimerRef.current);
          scanTimerRef.current = null;
        }
        if (activeStreamRef.current) {
          activeStreamRef.current.getTracks().forEach((track) => track.stop());
          activeStreamRef.current = null;
        }
        if (!videoRef.current) {
          throw new Error('Elemen tampilan kamera belum siap. Coba tekan tombol kamera lagi.');
        }

        const targetDevice =
          deviceIdOverride !== undefined ? deviceIdOverride : selectedDeviceRef.current;
        const stream = await startCameraStream(videoRef.current, targetDevice || null);
        activeStreamRef.current = stream;

        setTorchSupported(getTorchCapability(stream));
        const available = await listVideoInputDevices();
        setDevices(available);

        const activeTrack = stream.getVideoTracks()[0];
        const activeSettings = activeTrack?.getSettings?.();
        if (activeSettings?.deviceId && !targetDevice) {
          setSelectedDeviceId(activeSettings.deviceId);
          selectedDeviceRef.current = activeSettings.deviceId;
        }

        setIsStartingCamera(false);
        startLiveScanLoop();
      } catch (err: unknown) {
        const diag = diagnoseCameraError(err);
        setCameraError(diag.message);
        setTorchSupported(false);
        setTorchEnabledState(false);
        setIsCameraActive(false);
        setIsStartingCamera(false);
        onNotify?.(diag.message, 'error');
      }
    },
    [onNotify, startLiveScanLoop]
  );

  const handleToggleCamera = async () => {
    if (isCameraActive) {
      stopCamera();
      return;
    }
    await startCameraWithDevice();
  };

  const handleSwitchCamera = async (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    selectedDeviceRef.current = deviceId;
    try {
      if (deviceId) {
        window.localStorage.setItem(STORAGE_DEVICE_KEY, deviceId);
      } else {
        window.localStorage.removeItem(STORAGE_DEVICE_KEY);
      }
    } catch {
      // Abaikan kegagalan storage browser
    }
    if (isCameraActive) {
      await startCameraWithDevice(deviceId);
    }
  };

  const handleToggleTorch = async () => {
    if (!activeStreamRef.current || !torchSupported) return;
    const next = !torchEnabled;
    const ok = await setTorchEnabled(activeStreamRef.current, next);
    if (ok) {
      setTorchEnabledState(next);
    }
  };

  const handleToggleBeep = () => {
    setBeepEnabled((prev) => {
      const next = !prev;
      beepRef.current = next;
      try {
        window.localStorage.setItem(STORAGE_BEEP_KEY, next ? '1' : '0');
      } catch {
        // Abaikan kegagalan storage browser
      }
      if (next) {
        playScanBeep(true);
      }
      return next;
    });
  };

  const handleCaptureSnapshot = async () => {
    if (!videoRef.current || isCapturingFrame || isProcessingPhoto) return;
    setIsCapturingFrame(true);
    try {
      const file = await captureVideoFrameAsFile(videoRef.current);
      stopCamera();
      await processImageFile(file, 'camera');
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Gagal memotret dari kamera. Coba lagi.');
      setCameraError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setIsCapturingFrame(false);
    }
  };

  const hasResultOrPreview = Boolean(previewUrl || candidates.length > 0 || scanError);

  return (
    <div className="p-3 bg-inset rounded-[var(--radius-inner)] border border-line space-y-3">
      {/* Bar Aksi Utama: Upload Foto & Kamera Langsung */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-fg flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-accent-text" />
            <span>Ambil dari Foto atau Kamera Barcode</span>
          </div>
          <p className="text-xs text-fg-muted">
            Diproses lokal di perangkat Anda. Jika label memiliki banyak barcode, semua kode akan ditampilkan untuk Anda pilih.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
            disabled={disabled || isProcessingPhoto}
          />
          <Button
            type="button"
            variant="secondary"
            size="xs"
            loading={isProcessingPhoto}
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            leftIcon={<Upload className="w-3.5 h-3.5" />}
          >
            {isProcessingPhoto ? 'Membaca Foto...' : 'Upload Foto Barcode'}
          </Button>
          <Button
            type="button"
            variant={isCameraActive ? 'danger-soft' : 'accent-soft'}
            size="xs"
            disabled={disabled || isProcessingPhoto}
            onClick={handleToggleCamera}
            leftIcon={
              isCameraActive ? (
                <CameraOff className="w-3.5 h-3.5" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )
            }
          >
            {isCameraActive ? 'Tutup Kamera' : 'Kamera Langsung'}
          </Button>
        </div>
      </div>

      {/* Pesan Error Kamera */}
      {cameraError && (
        <AlertBanner
          variant="danger"
          icon={<AlertCircle className="w-4 h-4" />}
          action={
            <IconButton
              size="xs"
              aria-label="Tutup pesan kesalahan kamera"
              onClick={() => setCameraError(null)}
            >
              <X className="w-3.5 h-3.5" />
            </IconButton>
          }
        >
          {cameraError}
        </AlertBanner>
      )}

      {/* Panel Kamera Inline */}
      {isCameraActive && (
        <div className="space-y-2.5 p-2.5 bg-card rounded-[var(--radius-inner)] border border-line">
          <div className="relative w-full aspect-video max-h-[260px] bg-elevated rounded-[calc(var(--radius-inner)-0.25rem)] overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {isStartingCamera && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-card/85 text-fg text-xs font-medium">
                <Loader2 className="w-5 h-5 animate-spin text-accent-text" />
                <span>Menyiapkan kamera...</span>
              </div>
            )}
            {!isStartingCamera && (
              <div className="pointer-events-none absolute inset-6 sm:inset-x-16 sm:inset-y-8 border-2 border-accent/80 rounded-[0.75rem]" />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="primary"
                size="xs"
                loading={isCapturingFrame}
                disabled={isStartingCamera}
                onClick={handleCaptureSnapshot}
                leftIcon={<Aperture className="w-3.5 h-3.5" />}
              >
                Potret &amp; Baca
              </Button>
              {torchSupported && (
                <Button
                  type="button"
                  variant={torchEnabled ? 'accent-soft' : 'secondary'}
                  size="xs"
                  onClick={handleToggleTorch}
                  leftIcon={
                    torchEnabled ? (
                      <Zap className="w-3.5 h-3.5" />
                    ) : (
                      <ZapOff className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {torchEnabled ? 'Flash Aktif' : 'Flash'}
                </Button>
              )}
              <Button
                type="button"
                variant={beepEnabled ? 'secondary' : 'ghost'}
                size="xs"
                onClick={handleToggleBeep}
                leftIcon={
                  beepEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )
                }
              >
                {beepEnabled ? 'Beep On' : 'Beep Off'}
              </Button>
            </div>

            {devices.length > 1 && (
              <div className="w-full sm:w-52">
                <Select
                  size="sm"
                  aria-label="Pilih Kamera"
                  value={selectedDeviceId}
                  onChange={(e) => void handleSwitchCamera(e.target.value)}
                >
                  {devices.map((dev) => (
                    <option key={dev.deviceId} value={dev.deviceId}>
                      {dev.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
          <p className="text-xs text-fg-muted">
            Arahkan label ke dalam kotak. Kamera akan mendeteksi otomatis, atau tekan <strong>Potret &amp; Baca</strong> untuk label dengan banyak barcode.
          </p>
        </div>
      )}

      {/* Hasil Pemindaian: Thumbnail + Pesan Status + Daftar Semua Kandidat Barcode */}
      {hasResultOrPreview && (
        <div className="space-y-2.5 p-2.5 bg-card rounded-[var(--radius-inner)] border border-line">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Pratinjau foto barcode"
                  className="w-12 h-12 rounded-[0.5rem] object-cover border border-line shrink-0 bg-inset"
                />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-fg">
                  {isProcessingPhoto
                    ? 'Memindai barcode dari gambar...'
                    : candidates.length > 0
                    ? `${candidates.length} barcode terbaca dari ${
                        sourceType === 'camera' ? 'kamera' : 'foto'
                      }`
                    : 'Tidak ada barcode yang terbaca'}
                </div>
                <p className="text-xs text-fg-muted">
                  {isProcessingPhoto
                    ? 'Memeriksa berbagai sudut dan kontras gambar.'
                    : candidates.length > 1
                    ? 'Pilih satu kode yang merupakan nomor seri (SN) produk ini.'
                    : candidates.length === 1
                    ? 'Kode sudah terpilih otomatis. Anda dapat memberi nama pola lalu simpan.'
                    : 'Gunakan foto yang lebih jelas atau ketik contoh SN secara manual di bawah.'}
                </p>
              </div>
            </div>
            <IconButton
              size="xs"
              aria-label="Hapus hasil pindai"
              title="Hapus hasil pindai"
              onClick={clearScannerState}
            >
              <X className="w-3.5 h-3.5" />
            </IconButton>
          </div>

          {scanError && !isProcessingPhoto && (
            <AlertBanner variant="warning" icon={<AlertCircle className="w-4 h-4" />}>
              {scanError}
            </AlertBanner>
          )}

          {candidates.length > 0 && !isProcessingPhoto && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {candidates.map((cand) => {
                const isSelected = selectedRawValue === cand.rawValue;
                const normalizedPreview = normalizeSNString(cand.rawValue, normalization);
                const showRawDifferent =
                  normalizedPreview.length > 0 && normalizedPreview !== cand.rawValue;

                return (
                  <button
                    key={cand.rawValue}
                    type="button"
                    onClick={() => onSelectCandidate(cand.rawValue, sourceType || 'photo')}
                    aria-pressed={isSelected}
                    className={`w-full text-left p-2.5 rounded-[0.75rem] border transition-colors flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'bg-accent-soft border-accent text-fg'
                        : 'bg-elevated border-line text-fg [@media(hover:hover)_and_(pointer:fine)]:hover:bg-inset'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="font-mono text-xs font-semibold text-fg break-all">
                        {normalizedPreview || cand.rawValue}
                      </div>
                      {showRawDifferent && (
                        <div className="font-mono text-xs text-fg-muted break-all">
                          Mentah: {cand.rawValue}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusPill tone={getHintTone(cand.hint)} bordered>
                          {cand.hintLabel}
                        </StatusPill>
                        {cand.format && (
                          <StatusPill tone="info" bordered>
                            {cand.format}
                          </StatusPill>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 pt-0.5">
                      {isSelected ? (
                        <CheckCircle2 className="w-4 h-4 text-accent-text" />
                      ) : (
                        <span className="inline-block w-4 h-4 rounded-full border border-line bg-card" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
