/**
 * USB / Bluetooth HID Keyboard-Wedge Barcode Scanner Hook
 * Detects rapid consecutive keystrokes terminated by Enter without interfering with normal typing.
 */

import { useEffect, useRef } from 'react';
import { playScanBeep } from '../utils/scannerUtils';

export interface UseHardwareBarcodeScannerOptions {
  enabled?: boolean;
  onScan: (code: string) => void;
  minLength?: number;
  maxIntervalMs?: number;
  ignoreInsideInputs?: boolean;
  beepOnScan?: boolean;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export function useHardwareBarcodeScanner({
  enabled = true,
  onScan,
  minLength = 3,
  maxIntervalMs = 70,
  ignoreInsideInputs = true,
  beepOnScan = true
}: UseHardwareBarcodeScannerOptions): void {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const bufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);
  const fastCountRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) return;

    const resetBuffer = () => {
      bufferRef.current = '';
      lastKeyTimeRef.current = 0;
      fastCountRef.current = 0;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) {
        return;
      }

      const now = performance.now();
      const delta = lastKeyTimeRef.current > 0 ? now - lastKeyTimeRef.current : 0;
      const inEditable = isEditableElement(event.target);

      if (event.key === 'Enter' || event.key === 'Tab') {
        const candidate = bufferRef.current.replace(/[\x00-\x1F\x7F]/g, '').trim();
        const isFastBurst = candidate.length >= minLength && fastCountRef.current >= Math.max(2, minLength - 2);

        if (isFastBurst && (!ignoreInsideInputs || !inEditable)) {
          event.preventDefault();
          event.stopPropagation();
          playScanBeep(beepOnScan);
          onScanRef.current(candidate);
        }
        resetBuffer();
        return;
      }

      if (event.key.length !== 1) {
        return;
      }

      if (lastKeyTimeRef.current > 0 && delta > maxIntervalMs) {
        bufferRef.current = event.key;
        fastCountRef.current = 0;
      } else {
        if (lastKeyTimeRef.current > 0 && delta <= maxIntervalMs) {
          fastCountRef.current += 1;
        }
        bufferRef.current += event.key;
      }
      lastKeyTimeRef.current = now;
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      resetBuffer();
    };
  }, [enabled, minLength, maxIntervalMs, ignoreInsideInputs, beepOnScan]);
}
