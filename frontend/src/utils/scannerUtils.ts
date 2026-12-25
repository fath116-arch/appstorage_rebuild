/**
 * Scanner Utility & Barcode Normalizer for Router/Modem SN Labels
 * FieldOps IT Inventory - v1.2.5 UPDATE 2
 * - Primary Pathway: Client-Side Photo File Barcode Decoding (Opsi A)
 * - Experimental Pathway: Live Camera WebRTC Stream with Flexible Fallbacks
 * - Pattern Matching: Active SN Pattern Filter (#, A, ?, *) from Settings
 * - Multi-barcode Filtering: Distinguishes Serial Number (SN) from MAC Address and PIN/WPA
 */

import { BrowserMultiFormatReader, BarcodeFormat } from '@zxing/browser';
import * as ZXingLib from '@zxing/library';
import { SNPattern, DEFAULT_SN_PATTERNS, normalizeSNString, validatePatternMatch } from './snPatternUtils';

export interface ScanResultFilter {
  isSN: boolean;
  cleanValue: string;
  rawType: 'SN' | 'MAC' | 'PIN' | 'UNKNOWN';
  originalRaw: string;
  matchedPatternName?: string;
  allRawCandidates?: string[];
}

export interface VideoInputDeviceOption {
  deviceId: string;
  label: string;
}

const FULL_ZXING_FORMATS: BarcodeFormat[] = [
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.CODE_93,
  BarcodeFormat.CODABAR,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.ITF,
  BarcodeFormat.QR_CODE,
  BarcodeFormat.DATA_MATRIX
];

const DESIRED_NATIVE_FORMATS: string[] = [
  'code_128',
  'code_39',
  'code_93',
  'codabar',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'itf',
  'qr_code',
  'data_matrix'
];

export interface RawBarcodeCandidate {
  rawValue: string;
  format?: string;
  hint: 'SN' | 'MAC' | 'PIN' | 'OTHER';
  hintLabel: string;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string; format?: string }>>;
}

interface BarcodeDetectorConstructorLike {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

let cachedNativeFormats: string[] | null = null;

async function createNativeBarcodeDetector(): Promise<BarcodeDetectorLike | null> {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
    return null;
  }
  const DetectorCtor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructorLike }).BarcodeDetector;
  if (!DetectorCtor) return null;

  try {
    if (!cachedNativeFormats) {
      if (typeof DetectorCtor.getSupportedFormats === 'function') {
        const supported = await DetectorCtor.getSupportedFormats();
        const filtered = DESIRED_NATIVE_FORMATS.filter((fmt) => supported.includes(fmt));
        cachedNativeFormats = filtered.length > 0 ? filtered : DESIRED_NATIVE_FORMATS;
      } else {
        cachedNativeFormats = DESIRED_NATIVE_FORMATS;
      }
    }
    return new DetectorCtor({ formats: cachedNativeFormats });
  } catch {
    try {
      return new DetectorCtor();
    } catch {
      return null;
    }
  }
}

let sharedAudioCtx: AudioContext | null = null;

/**
 * Play a short crisp confirmation beep via Web Audio API and subtle vibration on supported devices.
 */
export function playScanBeep(enabled: boolean = true): void {
  if (!enabled || typeof window === 'undefined') return;

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        void sharedAudioCtx.resume();
      }
      const oscillator = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(1046.5, sharedAudioCtx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(1318.5, sharedAudioCtx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.001, sharedAudioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.14, sharedAudioCtx.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, sharedAudioCtx.currentTime + 0.11);
      oscillator.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      oscillator.start(sharedAudioCtx.currentTime);
      oscillator.stop(sharedAudioCtx.currentTime + 0.12);
    }
  } catch {
    // Ignore audio context autoplay restrictions silently
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(40);
    }
  } catch {
    // Ignore vibration unsupported silently
  }
}

/**
 * Enumerate available video input cameras for lens/device switcher.
 */
export async function listVideoInputDevices(): Promise<VideoInputDeviceOption[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, index) => ({
        deviceId: d.deviceId,
        label: d.label?.trim() || `Kamera ${index + 1}`
      }));
  } catch {
    return [];
  }
}

/**
 * Detect whether the active video track supports torch (flashlight).
 */
export function getTorchCapability(stream: MediaStream | null): boolean {
  if (!stream) return false;
  const track = stream.getVideoTracks()[0];
  if (!track || typeof track.getCapabilities !== 'function') return false;
  try {
    const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
    return Boolean(caps.torch);
  } catch {
    return false;
  }
}

/**
 * Toggle flashlight (torch) on the active camera video track.
 */
export async function setTorchEnabled(stream: MediaStream | null, enabled: boolean): Promise<boolean> {
  if (!stream) return false;
  const track = stream.getVideoTracks()[0];
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    await track.applyConstraints({
      advanced: [{ torch: enabled } as MediaTrackConstraintSet]
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Deteksi kandidat MAC Address (prefix MAC, format XX:XX:XX:XX:XX:XX / XX-XX-..., atau 12 karakter hex mentah)
 */
export function isMacAddressCandidate(rawToken: string): boolean {
  const trimmed = rawToken.trim();
  if (!trimmed) return false;
  return (
    /^MAC[:\s-]/i.test(trimmed) ||
    /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/.test(trimmed) ||
    /^[0-9A-Fa-f]{12}$/.test(trimmed)
  );
}

/**
 * Ekstraksi SN ketat untuk mode SCAN_SN:
 * - Memperlakukan hasil scan sebagai array kandidat, log mentah ke console.
 * - Memecah teks mentah berdasarkan spasi, baris baru, atau koma menjadi token.
 * - Jika tipePolaRegex ada, uji tiap token dengan regex ketat (^...$) tanpa menghapus anchor,
 *   kembalikan token pertama yang cocok dalam huruf kapital. Tidak pernah fallback ke hasil mentah/MAC.
 * - Jika tipePolaRegex kosong, buang kandidat berbentuk MAC, PIN/SSID, dan D-SN.
 */
export function extractSNByRule(
  rawCandidates: string | string[],
  tipePolaRegex?: string | null
): string | null {
  const candidates = (Array.isArray(rawCandidates) ? rawCandidates : [rawCandidates])
    .filter((c): c is string => typeof c === 'string')
    .map((c) => c.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim())
    .filter(Boolean);

  console.log('[ScannerDebug] Raw scan candidates:', candidates);

  if (candidates.length === 0) {
    return null;
  }

  const trimmedRegex = typeof tipePolaRegex === 'string' ? tipePolaRegex.trim() : '';

  if (trimmedRegex) {
    let strictRegex: RegExp;
    try {
      strictRegex = new RegExp(trimmedRegex, 'i');
    } catch {
      return null;
    }

    for (const candidate of candidates) {
      const tokens = candidate.split(/[\s,]+/).filter(Boolean);
      for (const rawToken of tokens) {
        const cleanToken = rawToken.replace(/^(?:S\/N|SN|SERIAL(?:\s*NO)?):/i, '').trim();
        if (!cleanToken) continue;
        if (strictRegex.test(cleanToken)) {
          return cleanToken.toUpperCase();
        }
      }
    }

    return null;
  }

  // Fallback aman saat pola regex tipe kosong: buang MAC, PIN/SSID, dan D-SN
  const ignoredLabelOnlyRegex = /^(?:MAC|PIN|WPA|WPA2|SSID|PASS|PWD|PASSWORD|D-?SN):?$/i;
  const ignoredInlinePrefixRegex = /^(?:MAC|PIN|WPA|WPA2|SSID|PASS|PWD|PASSWORD|D-?SN)[:\s-]/i;
  const dsnTokenRegex = /^D-?SN[0-9A-Za-z_-]*$/i;

  for (const candidate of candidates) {
    const tokens = candidate.split(/[\s,]+/).filter(Boolean);
    let skipNextValueToken = false;

    for (const rawToken of tokens) {
      if (skipNextValueToken) {
        skipNextValueToken = false;
        continue;
      }

      if (ignoredLabelOnlyRegex.test(rawToken)) {
        skipNextValueToken = true;
        continue;
      }

      if (ignoredInlinePrefixRegex.test(rawToken) || dsnTokenRegex.test(rawToken) || isMacAddressCandidate(rawToken)) {
        continue;
      }

      const cleanToken = rawToken.replace(/^(?:S\/N|SN|SERIAL(?:\s*NO)?):/i, '').trim();
      if (!cleanToken) {
        continue;
      }

      if (isMacAddressCandidate(cleanToken) || dsnTokenRegex.test(cleanToken)) {
        continue;
      }

      if (cleanToken.length >= 3) {
        return cleanToken.toUpperCase();
      }
    }
  }

  return null;
}

/**
 * 1. Filter Multi-Barcode Label Results (Extract SN, Ignore MAC / PIN, Match Active Patterns)
 */
export function extractSNFromBarcode(rawResult: string, activePatterns?: SNPattern[]): ScanResultFilter {
  if (!rawResult || typeof rawResult !== 'string') {
    return { isSN: false, cleanValue: '', rawType: 'UNKNOWN', originalRaw: '' };
  }

  // Normalisasi: trim spasi, hapus karakter kontrol non-printable (\x00-\x1F\x7F)
  const trimmed = rawResult.replace(/[\x00-\x1F\x7F]/g, '').trim();
  if (!trimmed) {
    return { isSN: false, cleanValue: '', rawType: 'UNKNOWN', originalRaw: rawResult };
  }

  // Debug Log
  console.log('[ScannerDebug] Evaluating barcode candidate:', trimmed);

  // A. Deteksi MAC Address
  if (isMacAddressCandidate(trimmed)) {
    return { isSN: false, cleanValue: trimmed, rawType: 'MAC', originalRaw: rawResult };
  }

  // B. Deteksi PIN / WPA Password / SSID
  const isPinPattern = /^(?:PIN|WPA|WPA2|SSID|PASS|PWD|PASSWORD)[:\s-]/i.test(trimmed);
  if (isPinPattern) {
    return { isSN: false, cleanValue: trimmed, rawType: 'PIN', originalRaw: rawResult };
  }

  // C. Ekstraksi SN dari Prefix (S/N:, SN:, SERIAL:, SERIAL NO:) & Normalisasi
  const cleanSN = normalizeSNString(trimmed, {
    auto_uppercase: true,
    strip_spaces: true,
    strip_prefixes: true
  });

  // D. Cocokkan dengan Pola SN Aktif
  const patternsToTest = activePatterns && activePatterns.length > 0 ? activePatterns : DEFAULT_SN_PATTERNS;
  const activeOnly = patternsToTest.filter(p => p.aktif);

  for (const pat of activeOnly) {
    if (pat.pola_regex && validatePatternMatch(cleanSN, pat.pola_regex)) {
      console.log(`[ScannerDebug] Matched active pattern "${pat.nama}":`, cleanSN);
      return {
        isSN: true,
        cleanValue: cleanSN,
        rawType: 'SN',
        originalRaw: rawResult,
        matchedPatternName: pat.nama
      };
    }
  }

  // Jika tidak ada pola spesifik yang cocok tetapi nilainya valid (minimal 3 karakter & bukan MAC/PIN)
  if (cleanSN.length >= 3) {
    return {
      isSN: true,
      cleanValue: cleanSN,
      rawType: 'SN',
      originalRaw: rawResult
    };
  }

  return { isSN: false, cleanValue: cleanSN, rawType: 'UNKNOWN', originalRaw: rawResult };
}

/**
 * 2. Diagnosa Akses Kamera Live (Eksperimental) & Context HTTPS dengan Kode Error Spesifik
 */
export function diagnoseCameraError(err: any): { type: 'insecure' | 'denied' | 'not_found' | 'not_readable' | 'overconstrained' | 'general'; message: string; errorName: string } {
  const errName = err?.name || (err instanceof Error ? err.name : 'UnknownError');

  if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    return {
      type: 'insecure',
      errorName: 'SecurityError',
      message: '⚠️ Kamera live (Eksperimental) membutuhkan koneksi HTTPS atau domain aman. Gunakan jalur utama "Scan dari Foto / Galeri" atau ketik SN manual.'
    };
  }

  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
    return {
      type: 'denied',
      errorName: errName,
      message: '❌ Izin akses kamera ditolak (NotAllowedError). Gunakan jalur utama "Scan dari Foto / Galeri" atau izinkan kamera di browser.'
    };
  }

  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    return {
      type: 'not_found',
      errorName: errName,
      message: '❌ Kamera tidak ditemukan pada perangkat ini (NotFoundError). Gunakan jalur utama "Scan dari Foto / Galeri".'
    };
  }

  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    return {
      type: 'not_readable',
      errorName: errName,
      message: '❌ Kamera sedang digunakan aplikasi lain (NotReadableError). Gunakan jalur utama "Scan dari Foto / Galeri".'
    };
  }

  if (errName === 'OverconstrainedError') {
    return {
      type: 'overconstrained',
      errorName: errName,
      message: '❌ Resolusi / fokus kamera tidak didukung (OverconstrainedError). Gunakan jalur utama "Scan dari Foto / Galeri".'
    };
  }

  return {
    type: 'general',
    errorName: errName,
    message: `❌ Kamera live tidak aktif (${errName}: ${err?.message || 'Izin ditolak atau HTTP non-aman'}). Gunakan jalur utama "Scan dari Foto / Galeri" atau ketik SN manual.`
  };
}

/**
 * 3. Setup Kamera Stream dengan Constraint Ideal, Pilihan Device ID & Fallback
 */
export async function startCameraStream(
  videoElement: HTMLVideoElement,
  deviceId?: string | null
): Promise<MediaStream> {
  if (videoElement.srcObject) {
    const oldStream = videoElement.srcObject as MediaStream;
    oldStream.getTracks().forEach(track => track.stop());
    videoElement.srcObject = null;
  }

  if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    const diag = diagnoseCameraError(null);
    throw new Error(diag.message);
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('API Kamera tidak didukung oleh browser ini. Gunakan jalur utama "Scan dari Foto / Galeri".');
  }

  let stream: MediaStream | null = null;
  const videoTargetConstraint: MediaTrackConstraints = deviceId
    ? {
        deviceId: { exact: deviceId },
        width: { ideal: 1920, min: 640 },
        height: { ideal: 1080, min: 480 }
      }
    : {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920, min: 1280 },
        height: { ideal: 1080, min: 720 }
      };

  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: videoTargetConstraint });
  } catch {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: deviceId
          ? { deviceId: { ideal: deviceId } }
          : { facingMode: { ideal: 'environment' } }
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({
        video: true
      });
    }
  }

  videoElement.srcObject = stream;
  await videoElement.play();

  try {
    const track = stream.getVideoTracks()[0];
    if (track && 'applyConstraints' in track) {
      const caps = (track.getCapabilities ? track.getCapabilities() : {}) as MediaTrackCapabilities & { focusMode?: string[] };
      if (caps.focusMode && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
        await track.applyConstraints({
          advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet]
        });
      }
    }
  } catch {
    // Focus constraint optional across browsers
  }

  return stream;
}

/**
 * 4. Live Camera Scanner Controller (Eksperimental)
 */
export class UniversalBarcodeScanner {
  private videoElement: HTMLVideoElement;
  private scanInterval: number | null = null;
  private zxingReader: BrowserMultiFormatReader | null = null;
  private isScanning: boolean = false;
  private onDetectedCallback: (filter: ScanResultFilter) => void;
  private onIgnoredCallback?: (filter: ScanResultFilter) => void;
  private activePatterns?: SNPattern[];
  private tipePolaRegex?: string | null;
  private onRawCandidatesCallback?: (candidates: RawBarcodeCandidate[]) => void;

  constructor(
    videoElement: HTMLVideoElement,
    onDetected: (filter: ScanResultFilter) => void,
    onIgnored?: (filter: ScanResultFilter) => void,
    activePatterns?: SNPattern[],
    tipePolaRegex?: string | null,
    onRawCandidates?: (candidates: RawBarcodeCandidate[]) => void
  ) {
    this.videoElement = videoElement;
    this.onDetectedCallback = onDetected;
    this.onIgnoredCallback = onIgnored;
    this.activePatterns = activePatterns;
    this.tipePolaRegex = tipePolaRegex;
    this.onRawCandidatesCallback = onRawCandidates;
  }

  public startScanning() {
    if (this.isScanning) return;
    this.isScanning = true;

    const hints = new Map();
    hints.set(ZXingLib.DecodeHintType.POSSIBLE_FORMATS, FULL_ZXING_FORMATS);
    hints.set(ZXingLib.DecodeHintType.TRY_HARDER, true);

    this.zxingReader = new BrowserMultiFormatReader(hints);

    let nativeDetector: BarcodeDetectorLike | null = null;
    void createNativeBarcodeDetector().then((det) => {
      if (this.isScanning) {
        nativeDetector = det;
      }
    });

    this.scanInterval = window.setInterval(async () => {
      if (!this.isScanning || !this.videoElement || this.videoElement.readyState < 2) {
        return;
      }

      const frameCandidates: string[] = [];
      const rawCandidateBucket = new Map<string, RawBarcodeCandidate>();
      let detectedText: string | null = null;

      if (nativeDetector) {
        try {
          const barcodes = await nativeDetector.detect(this.videoElement);
          if (barcodes && barcodes.length > 0) {
            for (const b of barcodes) {
              if (b.rawValue && !frameCandidates.includes(b.rawValue)) {
                frameCandidates.push(b.rawValue);
              }
              upsertRawCandidate(rawCandidateBucket, b.rawValue, b.format);
            }
            if (!this.onRawCandidatesCallback && this.tipePolaRegex === undefined) {
              for (const b of barcodes) {
                if (b.rawValue) {
                  const filter = extractSNFromBarcode(b.rawValue, this.activePatterns);
                  if (filter.isSN) {
                    detectedText = filter.originalRaw;
                    break;
                  } else if (filter.rawType === 'MAC' || filter.rawType === 'PIN') {
                    if (this.onIgnoredCallback) this.onIgnoredCallback(filter);
                  }
                }
              }
            }
          }
        } catch {}
      }

      if (frameCandidates.length === 0 && !detectedText && this.zxingReader) {
        try {
          const reader = this.zxingReader as any;
          const result = await reader.decodeFromVideoElement(this.videoElement);
          const zxingText =
            result && typeof result.getText === 'function'
              ? result.getText()
              : result?.text || '';
          if (zxingText) {
            frameCandidates.push(zxingText);
            detectedText = zxingText;
            const zxingFormat =
              result && typeof result.getBarcodeFormat === 'function'
                ? formatZxingBarcodeFormat(result.getBarcodeFormat())
                : undefined;
            upsertRawCandidate(rawCandidateBucket, zxingText, zxingFormat);
          }
        } catch {}
      }

      if (this.onRawCandidatesCallback) {
        if (rawCandidateBucket.size > 0) {
          const order: Record<RawBarcodeCandidate['hint'], number> = {
            SN: 0,
            OTHER: 1,
            MAC: 2,
            PIN: 3
          };
          const list = Array.from(rawCandidateBucket.values()).sort(
            (a, b) => order[a.hint] - order[b.hint]
          );
          this.onRawCandidatesCallback(list);
        }
        return;
      }

      if (this.tipePolaRegex !== undefined) {
        if (frameCandidates.length > 0) {
          const extracted = extractSNByRule(frameCandidates, this.tipePolaRegex);
          if (extracted) {
            this.onDetectedCallback({
              isSN: true,
              cleanValue: extracted,
              rawType: 'SN',
              originalRaw: frameCandidates.join(' | '),
              allRawCandidates: frameCandidates
            });
          } else if (this.onIgnoredCallback) {
            this.onIgnoredCallback({
              isSN: false,
              cleanValue: '',
              rawType: 'UNKNOWN',
              originalRaw: frameCandidates.join(' | '),
              allRawCandidates: frameCandidates
            });
          }
        }
        return;
      }

      if (detectedText) {
        const filter = extractSNFromBarcode(detectedText, this.activePatterns);
        if (filter.isSN) {
          this.onDetectedCallback(filter);
        } else if (filter.rawType === 'MAC' || filter.rawType === 'PIN') {
          if (this.onIgnoredCallback) {
            this.onIgnoredCallback(filter);
          }
        }
      }
    }, 200);
  }

  public stopScanning() {
    this.isScanning = false;
    if (this.scanInterval !== null) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
    }
    if (this.zxingReader) {
      try {
        if (typeof (this.zxingReader as any).reset === 'function') {
          (this.zxingReader as any).reset();
        }
      } catch {}
      this.zxingReader = null;
    }
  }
}

/**
 * 5. Decode Barcode 1D / QR dari Foto (Jalur Utama - Client Side Opsi A)
 * Ekstraksi Barcode & Cocokkan dengan Pola SN Aktif
 */
export async function scanBarcodeFromImageFile(
  file: File,
  activePatterns?: SNPattern[],
  tipePolaRegex?: string | null
): Promise<ScanResultFilter> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('File yang dipilih bukan berkas gambar yang valid.');
  }

  console.log('[ScannerDebug] Processing primary photo scan:', file.name, 'Size:', file.size);
  const rawCandidates: string[] = [];

  // A. Native BarcodeDetector (supports full supported 1D & 2D formats)
  const nativeDetector = await createNativeBarcodeDetector();
  if (nativeDetector) {
    try {
      const imageBitmap = await createImageBitmap(file);
      const barcodes = await nativeDetector.detect(imageBitmap);

      if (barcodes && barcodes.length > 0) {
        for (const b of barcodes) {
          if (b.rawValue && !rawCandidates.includes(b.rawValue)) {
            rawCandidates.push(b.rawValue);
          }
        }
      }
    } catch {
      // Fall through to ZXing
    }
  }

  // B. Fallback Canvas & ZXing
  const imageUrl = URL.createObjectURL(file);
  try {
    const hints = new Map();
    hints.set(ZXingLib.DecodeHintType.POSSIBLE_FORMATS, FULL_ZXING_FORMATS);
    hints.set(ZXingLib.DecodeHintType.TRY_HARDER, true);

    const zxingReader = new BrowserMultiFormatReader(hints);
    try {
      const result = await zxingReader.decodeFromImageUrl(imageUrl);
      if (result && result.getText() && !rawCandidates.includes(result.getText())) {
        rawCandidates.push(result.getText());
      }
    } catch {
      const preprocessResults = await preprocessCanvasAndScanAll(imageUrl);
      for (const resStr of preprocessResults) {
        if (resStr && !rawCandidates.includes(resStr)) {
          rawCandidates.push(resStr);
        }
      }
    }
  } finally {
    URL.revokeObjectURL(imageUrl);
  }

  console.log('[ScannerDebug] All raw detected barcode candidates from image:', rawCandidates);

  if (tipePolaRegex !== undefined) {
    const extractedSN = extractSNByRule(rawCandidates, tipePolaRegex);
    if (!extractedSN) {
      throw new Error('SN tidak terbaca. Foto ulang dengan pencahayaan yang cukup.');
    }
    return {
      isSN: true,
      cleanValue: extractedSN,
      rawType: 'SN',
      originalRaw: rawCandidates.join(' | '),
      allRawCandidates: rawCandidates
    };
  }

  if (rawCandidates.length === 0) {
    throw new Error('Barcode 1D (SN) tidak terbaca dari foto. Coba foto lebih dekat, tegak lurus, dan terang, atau gunakan input manual.');
  }

  // C. Evaluasi Candidate Terhadap Pola SN Aktif
  for (const candidate of rawCandidates) {
    const filter = extractSNFromBarcode(candidate, activePatterns);
    if (filter.isSN) {
      filter.allRawCandidates = rawCandidates;
      return filter;
    }
  }

  throw new Error('SN tidak terbaca. Foto ulang dengan pencahayaan yang cukup.');
}

/**
 * Helper: Pra-pemrosesan Canvas (Grayscale, Kontras & Rotasi) mengembalikan seluruh hasil kandidat
 */
async function preprocessCanvasAndScanAll(imageUrl: string): Promise<string[]> {
  return new Promise((resolve) => {
    const results: string[] = [];
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(results);

        let w = img.width;
        let h = img.height;
        const maxDim = 1920;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }

        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const avg = (d[i] + d[i + 1] + d[i + 2]) / 3;
          const contrastVal = avg > 128 ? Math.min(255, avg * 1.2) : Math.max(0, avg * 0.8);
          d[i] = contrastVal;
          d[i + 1] = contrastVal;
          d[i + 2] = contrastVal;
        }
        ctx.putImageData(imgData, 0, 0);

        const processedUrl = canvas.toDataURL('image/jpeg', 0.9);
        const hints = new Map();
        hints.set(ZXingLib.DecodeHintType.POSSIBLE_FORMATS, FULL_ZXING_FORMATS);
        hints.set(ZXingLib.DecodeHintType.TRY_HARDER, true);

        const reader = new BrowserMultiFormatReader(hints);
        try {
          const res = await reader.decodeFromImageUrl(processedUrl);
          if (res && res.getText()) {
            results.push(res.getText());
          }
        } catch {}

        // Rotasi 90 Derajat
        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = h;
        rotCanvas.height = w;
        const rotCtx = rotCanvas.getContext('2d');
        if (rotCtx) {
          rotCtx.translate(h / 2, w / 2);
          rotCtx.rotate((90 * Math.PI) / 180);
          rotCtx.drawImage(canvas, -w / 2, -h / 2);
          const rotUrl = rotCanvas.toDataURL('image/jpeg', 0.9);
          try {
            const rotRes = await reader.decodeFromImageUrl(rotUrl);
            if (rotRes && rotRes.getText() && !results.includes(rotRes.getText())) {
              results.push(rotRes.getText());
            }
          } catch {}
        }

        resolve(results);
      } catch {
        resolve(results);
      }
    };
    img.onerror = () => resolve(results);
    img.src = imageUrl;
  });
}

function formatZxingBarcodeFormat(format: BarcodeFormat | undefined): string | undefined {
  if (format === undefined) return undefined;
  const label = BarcodeFormat[format];
  return typeof label === 'string' && label.length > 0 ? label : undefined;
}

/**
 * Klasifikasi non-blocking untuk membantu pengguna memilih barcode SN dari label multi-barcode.
 * Tidak pernah menyembunyikan atau membuang kandidat barcode.
 */
export function classifyRawBarcodeHint(rawValue: string): {
  hint: 'SN' | 'MAC' | 'PIN' | 'OTHER';
  hintLabel: string;
} {
  const cleaned = rawValue.replace(/[\x00-\x1F\x7F]/g, '').trim();
  if (!cleaned) {
    return { hint: 'OTHER', hintLabel: 'Kode Lain' };
  }

  if (isMacAddressCandidate(cleaned)) {
    return { hint: 'MAC', hintLabel: 'Mirip MAC' };
  }

  if (/^(?:PIN|WPA|WPA2|SSID|PASS|PWD|PASSWORD)[:\s-]/i.test(cleaned)) {
    return { hint: 'PIN', hintLabel: 'Mirip PIN / WiFi' };
  }

  const strippedPrefix = cleaned.replace(/^(?:S\/N|SN|SERIAL\s*NO|SERIAL)[:\s-]*/i, '').trim();
  if (/^[A-Za-z0-9][A-Za-z0-9_-]{3,}$/.test(strippedPrefix)) {
    return { hint: 'SN', hintLabel: 'Kandidat SN' };
  }

  return { hint: 'OTHER', hintLabel: 'Kode Lain' };
}

function upsertRawCandidate(
  bucket: Map<string, RawBarcodeCandidate>,
  rawValue: string | undefined,
  format?: string
): void {
  if (!rawValue) return;
  const cleaned = rawValue.replace(/[\x00-\x1F\x7F]/g, '').trim();
  if (!cleaned) return;
  const existing = bucket.get(cleaned);
  if (existing) {
    if (!existing.format && format) {
      existing.format = format.toUpperCase();
    }
    return;
  }
  const { hint, hintLabel } = classifyRawBarcodeHint(cleaned);
  bucket.set(cleaned, {
    rawValue: cleaned,
    format: format ? format.toUpperCase() : undefined,
    hint,
    hintLabel
  });
}

function decodeSingleFromCanvasRegion(
  sourceCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  baseReader: ZXingLib.MultiFormatReader,
  bucket: Map<string, RawBarcodeCandidate>
): void {
  if (sw < 24 || sh < 24) return;
  try {
    let targetCanvas = sourceCanvas;
    if (sx !== 0 || sy !== 0 || sw !== sourceCanvas.width || sh !== sourceCanvas.height) {
      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = Math.round(sw);
      cropCanvas.height = Math.round(sh);
      const cropCtx = cropCanvas.getContext('2d');
      if (!cropCtx) return;
      cropCtx.drawImage(
        sourceCanvas,
        sx,
        sy,
        sw,
        sh,
        0,
        0,
        cropCanvas.width,
        cropCanvas.height
      );
      targetCanvas = cropCanvas;
    }

    const luminance = new ZXingLib.HTMLCanvasElementLuminanceSource(targetCanvas);
    const bitmap = new ZXingLib.BinaryBitmap(new ZXingLib.HybridBinarizer(luminance));
    const single = baseReader.decode(bitmap);
    upsertRawCandidate(bucket, single.getText(), formatZxingBarcodeFormat(single.getBarcodeFormat()));
  } catch {
    // Ignore NotFoundException for this region
  } finally {
    try {
      baseReader.reset();
    } catch {
      // Ignore reset errors
    }
  }
}

function extractMultipleBarcodesFromCanvas(
  canvas: HTMLCanvasElement,
  hints: Map<ZXingLib.DecodeHintType, unknown>,
  bucket: Map<string, RawBarcodeCandidate>,
  scanBands: boolean = false
): void {
  try {
    const baseReader = new ZXingLib.MultiFormatReader();
    baseReader.setHints(hints);

    const w = canvas.width;
    const h = canvas.height;

    // 1. Full canvas pass
    decodeSingleFromCanvasRegion(canvas, 0, 0, w, h, baseReader, bucket);

    // 2. Overlapping horizontal bands to catch stacked multi-barcode labels (SN, MAC, PIN)
    if (scanBands && h >= 120) {
      const bands: Array<[number, number]> = [
        [0, 0.5],
        [0.5, 0.5],
        [0, 0.38],
        [0.31, 0.38],
        [0.62, 0.38]
      ];
      for (const [startRatio, heightRatio] of bands) {
        decodeSingleFromCanvasRegion(
          canvas,
          0,
          Math.floor(h * startRatio),
          w,
          Math.floor(h * heightRatio),
          baseReader,
          bucket
        );
      }
    }
  } catch {
    // Ignore canvas decode errors
  }
}

async function scanAllBarcodesWithCanvasPasses(imageUrl: string): Promise<RawBarcodeCandidate[]> {
  return new Promise((resolve) => {
    const bucket = new Map<string, RawBarcodeCandidate>();
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      try {
        const maxDim = 1920;
        let w = img.width;
        let h = img.height;
        if (w <= 0 || h <= 0) {
          resolve([]);
          return;
        }
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }

        const baseCanvas = document.createElement('canvas');
        baseCanvas.width = w;
        baseCanvas.height = h;
        const baseCtx = baseCanvas.getContext('2d');
        if (!baseCtx) {
          resolve([]);
          return;
        }
        baseCtx.drawImage(img, 0, 0, w, h);

        const hints = new Map<ZXingLib.DecodeHintType, unknown>();
        hints.set(ZXingLib.DecodeHintType.POSSIBLE_FORMATS, FULL_ZXING_FORMATS);
        hints.set(ZXingLib.DecodeHintType.TRY_HARDER, true);

        // 1. Original canvas (full + overlapping bands for stacked multi-barcode labels)
        extractMultipleBarcodesFromCanvas(baseCanvas, hints, bucket, true);

        // 2. High-contrast grayscale pass
        const contrastCanvas = document.createElement('canvas');
        contrastCanvas.width = w;
        contrastCanvas.height = h;
        const contrastCtx = contrastCanvas.getContext('2d');
        if (contrastCtx) {
          contrastCtx.drawImage(baseCanvas, 0, 0);
          const imgData = contrastCtx.getImageData(0, 0, w, h);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const avg = (d[i] + d[i + 1] + d[i + 2]) / 3;
            const contrastVal = avg > 128 ? Math.min(255, avg * 1.25) : Math.max(0, avg * 0.78);
            d[i] = contrastVal;
            d[i + 1] = contrastVal;
            d[i + 2] = contrastVal;
          }
          contrastCtx.putImageData(imgData, 0, 0);
          extractMultipleBarcodesFromCanvas(contrastCanvas, hints, bucket, true);
        }

        // 3. Rotations (90°, 180°, 270°) to catch vertical/upside-down labels
        const sourceForRotation = contrastCanvas.width > 0 ? contrastCanvas : baseCanvas;
        for (const deg of [90, 180, 270]) {
          const rotCanvas = document.createElement('canvas');
          const swap = deg === 90 || deg === 270;
          rotCanvas.width = swap ? h : w;
          rotCanvas.height = swap ? w : h;
          const rotCtx = rotCanvas.getContext('2d');
          if (!rotCtx) continue;
          rotCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
          rotCtx.rotate((deg * Math.PI) / 180);
          rotCtx.drawImage(sourceForRotation, -w / 2, -h / 2);
          extractMultipleBarcodesFromCanvas(rotCanvas, hints, bucket, deg === 90 || deg === 270);
        }

        // 4. Native fallback on rotated canvas? Skip for speed; return sorted candidates
        resolve(Array.from(bucket.values()));
      } catch {
        resolve(Array.from(bucket.values()));
      }
    };
    img.onerror = () => resolve([]);
    img.src = imageUrl;
  });
}

/**
 * Baca SEMUA barcode mentah dari file foto tanpa memfilter terhadap pola SN lama.
 * Digunakan oleh pembuat pola di menu SN Patterns.
 */
export async function scanAllBarcodesFromImageFile(file: File): Promise<RawBarcodeCandidate[]> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Berkas yang dipilih bukan gambar yang valid. Pilih file foto JPG, PNG, atau WebP.');
  }

  const bucket = new Map<string, RawBarcodeCandidate>();

  // A. Native BarcodeDetector (sangat cepat dan akurat untuk multi-barcode di Chrome/Android)
  const nativeDetector = await createNativeBarcodeDetector();
  if (nativeDetector) {
    try {
      const imageBitmap = await createImageBitmap(file);
      try {
        const barcodes = await nativeDetector.detect(imageBitmap);
        for (const b of barcodes) {
          upsertRawCandidate(bucket, b.rawValue, b.format);
        }
      } finally {
        if (typeof imageBitmap.close === 'function') {
          imageBitmap.close();
        }
      }
    } catch {
      // Lanjut ke jalur ZXing
    }
  }

  // B. ZXing multi-barcode + multi-rotation grayscale pass (menjamin label padat & browser non-native tetap terbaca)
  const imageUrl = URL.createObjectURL(file);
  try {
    const canvasCandidates = await scanAllBarcodesWithCanvasPasses(imageUrl);
    for (const cand of canvasCandidates) {
      upsertRawCandidate(bucket, cand.rawValue, cand.format);
    }

    if (bucket.size === 0) {
      const hints = new Map<ZXingLib.DecodeHintType, unknown>();
      hints.set(ZXingLib.DecodeHintType.POSSIBLE_FORMATS, FULL_ZXING_FORMATS);
      hints.set(ZXingLib.DecodeHintType.TRY_HARDER, true);
      const reader = new BrowserMultiFormatReader(hints);
      try {
        const res = await reader.decodeFromImageUrl(imageUrl);
        upsertRawCandidate(bucket, res?.getText(), formatZxingBarcodeFormat(res?.getBarcodeFormat()));
      } catch {
        // Ignore NotFoundException
      }
    }
  } finally {
    URL.revokeObjectURL(imageUrl);
  }

  const order: Record<RawBarcodeCandidate['hint'], number> = {
    SN: 0,
    OTHER: 1,
    MAC: 2,
    PIN: 3
  };

  return Array.from(bucket.values()).sort((a, b) => order[a.hint] - order[b.hint]);
}

/**
 * Deteksi cepat seluruh barcode mentah dari frame video kamera aktif (tanpa filter pola lama).
 */
export async function scanAllBarcodesFromVideoElement(
  videoElement: HTMLVideoElement
): Promise<RawBarcodeCandidate[]> {
  if (!videoElement || videoElement.readyState < 2) {
    return [];
  }

  const bucket = new Map<string, RawBarcodeCandidate>();

  const nativeDetector = await createNativeBarcodeDetector();
  if (nativeDetector) {
    try {
      const barcodes = await nativeDetector.detect(videoElement);
      for (const b of barcodes) {
        upsertRawCandidate(bucket, b.rawValue, b.format);
      }
    } catch {
      // Fall through to canvas ZXing pass
    }
  }

  if (bucket.size === 0 && videoElement.videoWidth > 0 && videoElement.videoHeight > 0) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoElement.videoWidth;
      canvas.height = videoElement.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
        const hints = new Map<ZXingLib.DecodeHintType, unknown>();
        hints.set(ZXingLib.DecodeHintType.POSSIBLE_FORMATS, FULL_ZXING_FORMATS);
        hints.set(ZXingLib.DecodeHintType.TRY_HARDER, true);
        extractMultipleBarcodesFromCanvas(canvas, hints, bucket);
      }
    } catch {
      // Ignore frame capture errors
    }
  }

  const order: Record<RawBarcodeCandidate['hint'], number> = {
    SN: 0,
    OTHER: 1,
    MAC: 2,
    PIN: 3
  };

  return Array.from(bucket.values()).sort((a, b) => order[a.hint] - order[b.hint]);
}

/**
 * Tangkap bingkai video kamera aktif menjadi berkas gambar JPEG agar dapat diproses dengan pipeline resolusi penuh.
 */
export async function captureVideoFrameAsFile(videoElement: HTMLVideoElement): Promise<File> {
  if (!videoElement || videoElement.videoWidth === 0 || videoElement.videoHeight === 0) {
    throw new Error('Kamera belum siap memotret. Tunggu sebentar lalu coba lagi.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = videoElement.videoWidth;
  canvas.height = videoElement.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tidak dapat mengambil gambar dari kamera di perangkat ini.');
  }
  ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.92);
  });
  if (!blob) {
    throw new Error('Gagal menyimpan bingkai foto dari kamera.');
  }

  return new File([blob], `sn-capture-${Date.now()}.jpg`, { type: 'image/jpeg' });
}

export type SmartSNMatchLevel =
  | 'product_pattern'
  | 'sn_pattern'
  | 'heuristic_sn'
  | 'fallback_raw';

export interface SmartSNCandidate {
  rawValue: string;
  cleanValue: string;
  format?: string;
  hint: 'SN' | 'MAC' | 'PIN' | 'OTHER';
  hintLabel: string;
  matchLevel: SmartSNMatchLevel;
  matchedPatternName?: string;
}

export interface SmartSNSelectionOptions {
  productPolaRegex?: string | null;
  productName?: string;
  activePatterns?: SNPattern[];
  isProductContext?: boolean;
}

export interface SmartSNSelectionResult {
  selected: SmartSNCandidate;
  candidates: SmartSNCandidate[];
  warningMessage?: string;
}

function testRegexCaseInsensitive(value: string, regexStr: string): boolean {
  const trimmed = regexStr.trim();
  if (!trimmed) return false;
  try {
    return new RegExp(trimmed, 'i').test(value);
  } catch {
    return false;
  }
}

function extractMatchingToken(rawValue: string, regexStr: string): string | null {
  const cleanedFull = normalizeSNString(rawValue);
  if (cleanedFull && testRegexCaseInsensitive(cleanedFull, regexStr)) {
    return cleanedFull;
  }
  const tokens = rawValue
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .split(/[\s,]+/)
    .filter(Boolean);
  for (const tok of tokens) {
    const stripped = normalizeSNString(tok);
    if (stripped && testRegexCaseInsensitive(stripped, regexStr)) {
      return stripped;
    }
  }
  return null;
}

const MATCH_LEVEL_PRIORITY: Record<SmartSNMatchLevel, number> = {
  product_pattern: 0,
  sn_pattern: 1,
  heuristic_sn: 2,
  fallback_raw: 3
};

/**
 * Pemilih cerdas non-blocking atas seluruh barcode yang terbaca.
 * Prioritas:
 * 1) Cocok dengan pola SN produk terpilih (tanpa peringatan)
 * 2) Cocok dengan salah satu pola aktif di menu SN Patterns
 * 3) Bukan MAC / PIN / WPA / SSID / D-SN (peringatan beda pola)
 * 4) Fallback ke kode pertama agar scan tidak pernah terblokir diam-diam
 */
export function selectBestSNFromCandidates(
  rawCandidates: RawBarcodeCandidate[],
  options?: SmartSNSelectionOptions
): SmartSNSelectionResult | null {
  const validRaw = rawCandidates.filter((c) => c.rawValue && c.rawValue.trim().length > 0);
  if (validRaw.length === 0) return null;

  const productRegex =
    typeof options?.productPolaRegex === 'string' ? options.productPolaRegex.trim() : '';
  const patternsList = (
    options?.activePatterns && options.activePatterns.length > 0
      ? options.activePatterns
      : DEFAULT_SN_PATTERNS
  ).filter((p) => p.aktif !== false && p.pola_regex && p.pola_regex.trim().length > 0);

  const isProductContext = options?.isProductContext ?? Boolean(productRegex);
  const dsnRegex = /^D-?SN[0-9A-Za-z_-]*$/i;

  const scored: SmartSNCandidate[] = validRaw.map((cand) => {
    const hintInfo = classifyRawBarcodeHint(cand.rawValue);
    const defaultClean = normalizeSNString(cand.rawValue) || cand.rawValue.trim();

    // 1. Cek pola SN produk terpilih
    if (productRegex) {
      const matchedProductToken = extractMatchingToken(cand.rawValue, productRegex);
      if (matchedProductToken) {
        return {
          rawValue: cand.rawValue,
          cleanValue: matchedProductToken,
          format: cand.format,
          hint: 'SN',
          hintLabel: 'Cocok Pola Produk',
          matchLevel: 'product_pattern',
          matchedPatternName: options?.productName ? `Pola ${options.productName}` : 'Pola Produk'
        };
      }
    }

    // 2. Cek seluruh pola aktif dari menu SN Patterns
    for (const pat of patternsList) {
      const normForPat = normalizeSNString(cand.rawValue, {
        auto_uppercase: pat.auto_uppercase !== false,
        strip_spaces: pat.strip_spaces !== false,
        strip_prefixes: pat.strip_prefixes !== false
      });
      if (normForPat && testRegexCaseInsensitive(normForPat, pat.pola_regex)) {
        return {
          rawValue: cand.rawValue,
          cleanValue: normForPat,
          format: cand.format,
          hint: 'SN',
          hintLabel: pat.nama,
          matchLevel: 'sn_pattern',
          matchedPatternName: pat.nama
        };
      }
      const tokenMatch = extractMatchingToken(cand.rawValue, pat.pola_regex);
      if (tokenMatch) {
        const finalClean = normalizeSNString(tokenMatch, {
          auto_uppercase: pat.auto_uppercase !== false,
          strip_spaces: pat.strip_spaces !== false,
          strip_prefixes: pat.strip_prefixes !== false
        });
        return {
          rawValue: cand.rawValue,
          cleanValue: finalClean || tokenMatch,
          format: cand.format,
          hint: 'SN',
          hintLabel: pat.nama,
          matchLevel: 'sn_pattern',
          matchedPatternName: pat.nama
        };
      }
    }

    // 3. Heuristik non-MAC / non-PIN / non-D-SN
    const isNoise =
      hintInfo.hint === 'MAC' ||
      hintInfo.hint === 'PIN' ||
      dsnRegex.test(defaultClean) ||
      defaultClean.length < 4;

    if (!isNoise) {
      return {
        rawValue: cand.rawValue,
        cleanValue: defaultClean,
        format: cand.format,
        hint: hintInfo.hint,
        hintLabel: hintInfo.hintLabel,
        matchLevel: 'heuristic_sn'
      };
    }

    // 4. Fallback aman (tidak membuang kode)
    return {
      rawValue: cand.rawValue,
      cleanValue: defaultClean,
      format: cand.format,
      hint: hintInfo.hint,
      hintLabel: hintInfo.hintLabel,
      matchLevel: 'fallback_raw'
    };
  });

  // Deduplikasi berdasarkan cleanValue, simpan prioritas terbaik
  const deduped = new Map<string, SmartSNCandidate>();
  for (const item of scored) {
    const key = item.cleanValue.toUpperCase();
    const existing = deduped.get(key);
    if (!existing || MATCH_LEVEL_PRIORITY[item.matchLevel] < MATCH_LEVEL_PRIORITY[existing.matchLevel]) {
      deduped.set(key, item);
    }
  }

  const ordered = Array.from(deduped.values()).sort(
    (a, b) => MATCH_LEVEL_PRIORITY[a.matchLevel] - MATCH_LEVEL_PRIORITY[b.matchLevel]
  );

  const selected = ordered[0];
  let warningMessage: string | undefined;

  if (selected.matchLevel === 'product_pattern') {
    warningMessage = undefined;
  } else if (selected.matchLevel === 'sn_pattern') {
    if (isProductContext && productRegex) {
      warningMessage = `Barcode "${selected.cleanValue}" cocok dengan pola "${selected.matchedPatternName}", berbeda dari pola produk ini — tetap diterima.`;
    }
  } else if (selected.matchLevel === 'heuristic_sn') {
    warningMessage =
      isProductContext && productRegex
        ? `Barcode "${selected.cleanValue}" berbeda dari pola SN produk — tetap diterima. Periksa kembali kode sebelum menyimpan.`
        : `Barcode "${selected.cleanValue}" belum cocok dengan pola aktif di SN Patterns — tetap diterima.`;
  } else {
    warningMessage = `Barcode "${selected.cleanValue}" terlihat seperti ${selected.hintLabel.toLowerCase()}, namun tetap diterima. Pastikan ini memang SN produk.`;
  }

  return {
    selected,
    candidates: ordered,
    warningMessage
  };
}


