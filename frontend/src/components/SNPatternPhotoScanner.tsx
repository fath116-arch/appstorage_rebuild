/**
 * Pemindai Foto & Kamera Barcode/SN untuk Pembuat Pola SN
 * Membuka pop-up Scan QR/Barcode terpadu untuk Kamera Langsung (termasuk Potret & Baca),
 * lalu menampilkan seluruh barcode mentah tanpa memfilter terhadap pola SN lama.
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Upload,
  CheckCircle2,
  X,
  AlertCircle,
  Image as ImageIcon
} from 'lucide-react';
import {
  RawBarcodeCandidate,
  scanAllBarcodesFromImageFile,
  playScanBeep
} from '../utils/scannerUtils';
import { normalizeSNString } from '../utils/snPatternUtils';
import { getErrorMessage } from '../utils/errorUtils';
import { AlertBanner } from './common/AlertBanner';
import { Button, IconButton } from './common/Button';
import { StatusPill, Tone } from './common/CardKit';
import { QuickBarcodeScanModal } from './common/QuickBarcodeScanModal';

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

function readStoredBeep(): boolean {
  try {
    const val = window.localStorage.getItem(STORAGE_BEEP_KEY);
    return val === null ? true : val !== '0';
  } catch {
    return true;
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
  const [isCameraModalOpen, setIsCameraModalOpen] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const replacePreviewUrl = useCallback((nextUrl: string | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }, []);

  const clearScannerState = useCallback(() => {
    setIsCameraModalOpen(false);
    replacePreviewUrl(null);
    setCandidates([]);
    setSourceType(null);
    setScanError(null);
    if (onClearSelection) {
      onClearSelection();
    }
  }, [onClearSelection, replacePreviewUrl]);

  // Reset saat parent me-reset formulir atau berganti item edit
  const prevResetRef = useRef<number>(resetSignal);
  useEffect(() => {
    if (prevResetRef.current !== resetSignal) {
      prevResetRef.current = resetSignal;
      setIsCameraModalOpen(false);
      replacePreviewUrl(null);
      setCandidates([]);
      setSourceType(null);
      setScanError(null);
    }
  }, [replacePreviewUrl, resetSignal]);

  // Cleanup preview URL saat unmount
  useEffect(() => {
    return () => {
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError(null);
    setIsProcessingPhoto(true);
    replacePreviewUrl(URL.createObjectURL(file));

    try {
      const found = await scanAllBarcodesFromImageFile(file);
      if (found.length > 0) {
        playScanBeep(readStoredBeep());
      }
      applyDetectedCandidates(found, 'photo');
    } catch (err: unknown) {
      const msg = getErrorMessage(
        err,
        'Gagal membaca gambar barcode. Coba pilih file gambar lain yang lebih jelas.'
      );
      setCandidates([]);
      setSourceType('photo');
      setScanError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleCameraCandidates = useCallback(
    (found: RawBarcodeCandidate[], source: 'camera' | 'photo', previewFile?: File) => {
      if (previewFile) {
        replacePreviewUrl(URL.createObjectURL(previewFile));
      } else {
        replacePreviewUrl(null);
      }
      applyDetectedCandidates(found, source);
    },
    [applyDetectedCandidates, replacePreviewUrl]
  );

  const hasResultOrPreview = Boolean(previewUrl || candidates.length > 0 || scanError);

  return (
    <div className="p-3 bg-inset rounded-[var(--radius-inner)] border border-line space-y-3">
      {/* Bar Aksi Utama: Upload Foto & Kamera Langsung (Pop-Up Scan QR/Barcode) */}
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
            onChange={(e) => void handleFileChange(e)}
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
            variant="accent-soft"
            size="xs"
            disabled={disabled || isProcessingPhoto}
            onClick={() => setIsCameraModalOpen(true)}
            leftIcon={<Camera className="w-3.5 h-3.5" />}
          >
            Kamera Langsung
          </Button>
        </div>
      </div>

      {/* Pop-Up Kamera Live Terpadu (sama dengan Scan QR/Barcode Cepat) */}
      <QuickBarcodeScanModal
        isOpen={isCameraModalOpen}
        onClose={() => setIsCameraModalOpen(false)}
        captureRawMode
        autoStartCamera
        showSnapshotButton
        title="Kamera Live — SN Patterns"
        subtitle="Arahkan label ke kamera atau tekan Potret & Baca untuk label banyak barcode"
        onDetectedCandidates={handleCameraCandidates}
      />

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
