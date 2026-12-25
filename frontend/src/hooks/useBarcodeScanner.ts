/**
 * Shared Barcode & Camera Scanner Hook
 * Encapsulates WebRTC camera stream lifecycle, UniversalBarcodeScanner, and photo file decoding.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import {
  UniversalBarcodeScanner,
  ScanResultFilter,
  RawBarcodeCandidate,
  VideoInputDeviceOption,
  startCameraStream,
  diagnoseCameraError,
  scanBarcodeFromImageFile,
  listVideoInputDevices,
  getTorchCapability,
  setTorchEnabled,
  playScanBeep
} from '../utils/scannerUtils';
import { SNPattern } from '../utils/snPatternUtils';
import { getErrorMessage } from '../utils/errorUtils';

const STORAGE_DEVICE_KEY = 'fieldops_scanner_device_id';
const STORAGE_BEEP_KEY = 'fieldops_scanner_beep_enabled';

export interface CameraErrorDiagnostics {
  type: 'insecure' | 'denied' | 'not_found' | 'not_readable' | 'overconstrained' | 'general';
  message: string;
  errorName: string;
}

export interface UseBarcodeScannerOptions {
  activePatterns?: SNPattern[];
  tipePolaRegex?: string | null;
  stopOnDetect?: boolean;
  onDetected: (filter: ScanResultFilter) => void | Promise<void>;
  onRawCandidates?: (candidates: RawBarcodeCandidate[]) => void | Promise<void>;
  onIgnored?: (filter: ScanResultFilter) => void;
  onCameraStart?: () => void;
  onCameraError?: (diag: CameraErrorDiagnostics) => void;
  onPhotoStart?: () => void;
  onPhotoDetected?: (filter: ScanResultFilter) => void | Promise<void>;
  onPhotoError?: (message: string) => void;
}

function readStoredDeviceId(): string {
  try {
    return window.localStorage.getItem(STORAGE_DEVICE_KEY) || '';
  } catch {
    return '';
  }
}

function readStoredBeepEnabled(): boolean {
  try {
    const val = window.localStorage.getItem(STORAGE_BEEP_KEY);
    return val === null ? true : val !== '0';
  } catch {
    return true;
  }
}

export function useBarcodeScanner(options: UseBarcodeScannerOptions) {
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isPhotoScanning, setIsPhotoScanning] = useState(false);
  const [devices, setDevices] = useState<VideoInputDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceIdState] = useState<string>(readStoredDeviceId);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabledState] = useState(false);
  const [beepEnabled, setBeepEnabledState] = useState<boolean>(readStoredBeepEnabled);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const scannerRef = useRef<UniversalBarcodeScanner | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const beepRef = useRef(beepEnabled);
  beepRef.current = beepEnabled;
  const selectedDeviceRef = useRef(selectedDeviceId);
  selectedDeviceRef.current = selectedDeviceId;

  const setSelectedDeviceId = useCallback((deviceId: string) => {
    setSelectedDeviceIdState(deviceId);
    selectedDeviceRef.current = deviceId;
    try {
      if (deviceId) {
        window.localStorage.setItem(STORAGE_DEVICE_KEY, deviceId);
      } else {
        window.localStorage.removeItem(STORAGE_DEVICE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleBeep = useCallback(() => {
    setBeepEnabledState((prev) => {
      const next = !prev;
      beepRef.current = next;
      try {
        window.localStorage.setItem(STORAGE_BEEP_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      if (next) {
        playScanBeep(true);
      }
      return next;
    });
  }, []);

  const stopCamera = useCallback(() => {
    if (scannerRef.current) {
      scannerRef.current.stopScanning();
      scannerRef.current = null;
    }
    if (activeStreamRef.current) {
      if (torchEnabled) {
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
  }, [torchEnabled]);

  const startCameraWithDevice = useCallback(async (deviceIdOverride?: string) => {
    const opts = optionsRef.current;
    try {
      if (scannerRef.current) {
        scannerRef.current.stopScanning();
        scannerRef.current = null;
      }
      opts.onCameraStart?.();
      setIsCameraActive(true);
      setTorchEnabledState(false);

      if (!videoRef.current) return;

      const targetDevice = deviceIdOverride !== undefined ? deviceIdOverride : selectedDeviceRef.current;
      const stream = await startCameraStream(videoRef.current, targetDevice || null);
      activeStreamRef.current = stream;

      const canTorch = getTorchCapability(stream);
      setTorchSupported(canTorch);

      // Enumerate devices AFTER permission granted so labels are populated
      const available = await listVideoInputDevices();
      setDevices(available);

      const activeTrack = stream.getVideoTracks()[0];
      const activeSettings = activeTrack?.getSettings?.();
      if (activeSettings?.deviceId && !targetDevice) {
        setSelectedDeviceIdState(activeSettings.deviceId);
        selectedDeviceRef.current = activeSettings.deviceId;
      }

      scannerRef.current = new UniversalBarcodeScanner(
        videoRef.current,
        (filter) => {
          playScanBeep(beepRef.current);
          if (optionsRef.current.stopOnDetect) {
            stopCamera();
          }
          void optionsRef.current.onDetected(filter);
        },
        (ignored) => {
          optionsRef.current.onIgnored?.(ignored);
        },
        opts.activePatterns,
        opts.tipePolaRegex,
        opts.onRawCandidates
          ? (candidates) => {
              playScanBeep(beepRef.current);
              if (optionsRef.current.stopOnDetect) {
                stopCamera();
              }
              void optionsRef.current.onRawCandidates?.(candidates);
            }
          : undefined
      );

      scannerRef.current.startScanning();
    } catch (err: unknown) {
      const diag = diagnoseCameraError(err);
      optionsRef.current.onCameraError?.(diag);
      setTorchSupported(false);
      setTorchEnabledState(false);
      setIsCameraActive(false);
    }
  }, [stopCamera]);

  const startCamera = useCallback(async () => {
    await startCameraWithDevice();
  }, [startCameraWithDevice]);

  const switchCamera = useCallback(async (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    if (isCameraActive) {
      await startCameraWithDevice(deviceId);
    }
  }, [isCameraActive, setSelectedDeviceId, startCameraWithDevice]);

  const toggleTorch = useCallback(async () => {
    if (!activeStreamRef.current || !torchSupported) return;
    const next = !torchEnabled;
    const ok = await setTorchEnabled(activeStreamRef.current, next);
    if (ok) {
      setTorchEnabledState(next);
    }
  }, [torchEnabled, torchSupported]);

  const handlePhotoUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const opts = optionsRef.current;
    setIsPhotoScanning(true);
    opts.onPhotoStart?.();

    try {
      const filter = await scanBarcodeFromImageFile(
        file,
        opts.activePatterns,
        opts.tipePolaRegex
      );
      if (!filter.isSN || !filter.cleanValue.trim()) {
        throw new Error('SN tidak terbaca. Foto ulang dengan pencahayaan yang cukup.');
      }
      playScanBeep(beepRef.current);
      if (opts.onPhotoDetected) {
        await opts.onPhotoDetected(filter);
      } else {
        await opts.onDetected(filter);
      }
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'SN tidak terbaca. Foto ulang dengan pencahayaan yang cukup.');
      opts.onPhotoError?.(msg);
    } finally {
      setIsPhotoScanning(false);
      e.target.value = '';
    }
  }, []);

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stopScanning();
        scannerRef.current = null;
      }
      if (activeStreamRef.current) {
        activeStreamRef.current.getTracks().forEach((track) => track.stop());
        activeStreamRef.current = null;
      }
    };
  }, []);

  return {
    videoRef,
    isCameraActive,
    isPhotoScanning,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    switchCamera,
    torchSupported,
    torchEnabled,
    toggleTorch,
    beepEnabled,
    toggleBeep,
    startCamera,
    stopCamera,
    handlePhotoUpload
  };
}
