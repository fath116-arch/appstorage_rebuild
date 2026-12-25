/**
 * Smart Unified Barcode Scanner Hook (Camera Live + Potret + Upload Foto + SN Patterns Priority)
 * Membaca seluruh barcode mentah tanpa membuang kode yang tidak cocok regex,
 * lalu menggunakan aturan SN Patterns aktif untuk memilih kode SN terbaik secara non-blocking.
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { apiFetch } from '../services/httpClient';
import { SNPattern, DEFAULT_SN_PATTERNS } from '../utils/snPatternUtils';
import {
  RawBarcodeCandidate,
  SmartSNCandidate,
  SmartSNSelectionResult,
  VideoInputDeviceOption,
  classifyRawBarcodeHint,
  scanAllBarcodesFromImageFile,
  scanAllBarcodesFromVideoElement,
  captureVideoFrameAsFile,
  selectBestSNFromCandidates,
  startCameraStream,
  diagnoseCameraError,
  listVideoInputDevices,
  getTorchCapability,
  setTorchEnabled,
  playScanBeep
} from '../utils/scannerUtils';
import { getErrorMessage } from '../utils/errorUtils';
import { CameraErrorDiagnostics } from './useBarcodeScanner';

const STORAGE_DEVICE_KEY = 'fieldops_scanner_device_id';
const STORAGE_BEEP_KEY = 'fieldops_scanner_beep_enabled';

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

export interface UseSmartBarcodeScannerOptions {
  isOpen: boolean;
  productPolaRegex?: string | null;
  productName?: string;
  isProductContext?: boolean;
  stopOnDetect?: boolean;
  onSelectResult: (result: SmartSNSelectionResult, source: 'camera' | 'photo') => void | Promise<void>;
  onCameraStart?: () => void;
  onCameraError?: (diag: CameraErrorDiagnostics) => void;
  onPhotoStart?: () => void;
  onScanError?: (message: string, source: 'camera' | 'photo') => void;
}

export function useSmartBarcodeScanner(options: UseSmartBarcodeScannerOptions) {
  const [activePatterns, setActivePatterns] = useState<SNPattern[]>(DEFAULT_SN_PATTERNS);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isPhotoScanning, setIsPhotoScanning] = useState(false);
  const [isCapturingFrame, setIsCapturingFrame] = useState(false);
  const [devices, setDevices] = useState<VideoInputDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceIdState] = useState<string>(readStoredDeviceId);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabledState] = useState(false);
  const [beepEnabled, setBeepEnabledState] = useState<boolean>(readStoredBeepEnabled);
  const [lastCandidates, setLastCandidates] = useState<SmartSNCandidate[]>([]);
  const [selectedCandidateValue, setSelectedCandidateValue] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const isDetectingRef = useRef<boolean>(false);
  const lastLiveDetectRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const patternsRef = useRef(activePatterns);
  patternsRef.current = activePatterns;
  const beepRef = useRef(beepEnabled);
  beepRef.current = beepEnabled;
  const torchRef = useRef(torchEnabled);
  torchRef.current = torchEnabled;
  const selectedDeviceRef = useRef(selectedDeviceId);
  selectedDeviceRef.current = selectedDeviceId;

  // Muat daftar SN Patterns aktif dari server saat modal dibuka
  useEffect(() => {
    if (!options.isOpen) return;
    let cancelled = false;
    void apiFetch<{ success: boolean; patterns?: SNPattern[] }>('/api/sn-patterns')
      .then((data) => {
        if (!cancelled && Array.isArray(data.patterns) && data.patterns.length > 0) {
          setActivePatterns(data.patterns);
        }
      })
      .catch(() => {
        // Pertahankan DEFAULT_SN_PATTERNS sebagai fallback aman
      });
    return () => {
      cancelled = true;
    };
  }, [options.isOpen]);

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
      // Abaikan error storage browser
    }
  }, []);

  const toggleBeep = useCallback(() => {
    setBeepEnabledState((prev) => {
      const next = !prev;
      beepRef.current = next;
      try {
        window.localStorage.setItem(STORAGE_BEEP_KEY, next ? '1' : '0');
      } catch {
        // Abaikan error storage browser
      }
      if (next) {
        playScanBeep(true);
      }
      return next;
    });
  }, []);

  const clearCandidates = useCallback(() => {
    setLastCandidates([]);
    setSelectedCandidateValue(null);
  }, []);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    isDetectingRef.current = false;
    if (activeStreamRef.current) {
      if (torchRef.current) {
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
  }, []);

  const evaluateCandidates = useCallback(
    (rawCandidates: RawBarcodeCandidate[]): SmartSNSelectionResult | null => {
      const opts = optionsRef.current;
      return selectBestSNFromCandidates(rawCandidates, {
        productPolaRegex: opts.productPolaRegex,
        productName: opts.productName,
        activePatterns: patternsRef.current,
        isProductContext: opts.isProductContext
      });
    },
    []
  );

  const evaluateRawCode = useCallback(
    (rawCode: string): SmartSNSelectionResult | null => {
      const trimmed = rawCode.trim();
      if (!trimmed) return null;
      const hint = classifyRawBarcodeHint(trimmed);
      return evaluateCandidates([
        {
          rawValue: trimmed,
          hint: hint.hint,
          hintLabel: hint.hintLabel
        }
      ]);
    },
    [evaluateCandidates]
  );

  const handleDetectedCandidates = useCallback(
    async (
      rawCandidates: RawBarcodeCandidate[],
      source: 'camera' | 'photo',
      isLiveLoop: boolean
    ): Promise<boolean> => {
      const result = evaluateCandidates(rawCandidates);
      if (!result) return false;

      if (isLiveLoop) {
        const now = Date.now();
        if (
          lastLiveDetectRef.current.code === result.selected.cleanValue &&
          now - lastLiveDetectRef.current.at < 1400
        ) {
          return false;
        }
        lastLiveDetectRef.current = { code: result.selected.cleanValue, at: now };
      }

      playScanBeep(beepRef.current);
      setLastCandidates(result.candidates);
      setSelectedCandidateValue(result.selected.cleanValue);

      if (isLiveLoop && optionsRef.current.stopOnDetect) {
        stopCamera();
      }

      await optionsRef.current.onSelectResult(result, source);
      return true;
    },
    [evaluateCandidates, stopCamera]
  );

  const startLiveLoop = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
    }
    scanTimerRef.current = window.setInterval(async () => {
      if (isDetectingRef.current || !videoRef.current || videoRef.current.readyState < 2) {
        return;
      }
      isDetectingRef.current = true;
      try {
        const found = await scanAllBarcodesFromVideoElement(videoRef.current);
        if (found.length > 0) {
          await handleDetectedCandidates(found, 'camera', true);
        }
      } catch {
        // Biarkan loop terus membaca frame berikutnya
      } finally {
        isDetectingRef.current = false;
      }
    }, 280);
  }, [handleDetectedCandidates]);

  const startCameraWithDevice = useCallback(
    async (deviceIdOverride?: string) => {
      const opts = optionsRef.current;
      try {
        if (scanTimerRef.current !== null) {
          window.clearInterval(scanTimerRef.current);
          scanTimerRef.current = null;
        }
        if (activeStreamRef.current) {
          activeStreamRef.current.getTracks().forEach((track) => track.stop());
          activeStreamRef.current = null;
        }

        opts.onCameraStart?.();
        setIsCameraActive(true);
        setTorchEnabledState(false);

        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
        if (!videoRef.current) return;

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
          setSelectedDeviceIdState(activeSettings.deviceId);
          selectedDeviceRef.current = activeSettings.deviceId;
        }

        startLiveLoop();
      } catch (err: unknown) {
        const diag = diagnoseCameraError(err);
        optionsRef.current.onCameraError?.(diag);
        setTorchSupported(false);
        setTorchEnabledState(false);
        setIsCameraActive(false);
      }
    },
    [startLiveLoop]
  );

  const startCamera = useCallback(async () => {
    await startCameraWithDevice();
  }, [startCameraWithDevice]);

  const switchCamera = useCallback(
    async (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      if (isCameraActive) {
        await startCameraWithDevice(deviceId);
      }
    },
    [isCameraActive, setSelectedDeviceId, startCameraWithDevice]
  );

  const toggleTorch = useCallback(async () => {
    if (!activeStreamRef.current || !torchSupported) return;
    const next = !torchEnabled;
    const ok = await setTorchEnabled(activeStreamRef.current, next);
    if (ok) {
      setTorchEnabledState(next);
    }
  }, [torchEnabled, torchSupported]);

  const handlePhotoUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      const opts = optionsRef.current;
      setIsPhotoScanning(true);
      opts.onPhotoStart?.();

      try {
        const found = await scanAllBarcodesFromImageFile(file);
        if (found.length === 0) {
          clearCandidates();
          throw new Error(
            'Barcode tidak terbaca dari foto. Coba foto lebih dekat, tegak lurus, dan pencahayaan cukup.'
          );
        }
        await handleDetectedCandidates(found, 'photo', false);
      } catch (err: unknown) {
        const msg = getErrorMessage(
          err,
          'Barcode tidak terbaca dari foto. Coba foto lebih dekat, tegak lurus, dan pencahayaan cukup.'
        );
        opts.onScanError?.(msg, 'photo');
      } finally {
        setIsPhotoScanning(false);
      }
    },
    [clearCandidates, handleDetectedCandidates]
  );

  const captureFrameAndScan = useCallback(async () => {
    if (!videoRef.current || isCapturingFrame || isPhotoScanning) return;
    setIsCapturingFrame(true);
    optionsRef.current.onPhotoStart?.();
    try {
      const file = await captureVideoFrameAsFile(videoRef.current);
      const found = await scanAllBarcodesFromImageFile(file);
      if (found.length === 0) {
        const msg =
          'Barcode tidak terbaca dari bingkai kamera. Dekatkan kamera ke label dengan pencahayaan cukup.';
        optionsRef.current.onScanError?.(msg, 'camera');
        return;
      }
      if (optionsRef.current.stopOnDetect) {
        stopCamera();
      }
      await handleDetectedCandidates(found, 'camera', false);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Gagal memotret bingkai kamera. Coba lagi.');
      optionsRef.current.onScanError?.(msg, 'camera');
    } finally {
      setIsCapturingFrame(false);
    }
  }, [handleDetectedCandidates, isCapturingFrame, isPhotoScanning, stopCamera]);

  useEffect(() => {
    if (!options.isOpen) {
      stopCamera();
      clearCandidates();
    }
  }, [options.isOpen, stopCamera, clearCandidates]);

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
    };
  }, []);

  return {
    videoRef,
    activePatterns,
    isCameraActive,
    isPhotoScanning,
    isCapturingFrame,
    devices,
    selectedDeviceId,
    switchCamera,
    torchSupported,
    torchEnabled,
    toggleTorch,
    beepEnabled,
    toggleBeep,
    lastCandidates,
    setLastCandidates,
    selectedCandidateValue,
    setSelectedCandidateValue,
    clearCandidates,
    evaluateCandidates,
    evaluateRawCode,
    startCamera,
    stopCamera,
    captureFrameAndScan,
    handlePhotoUpload
  };
}
