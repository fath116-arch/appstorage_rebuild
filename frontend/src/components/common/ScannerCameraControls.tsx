/**
 * Reusable Live Camera Scanner Controls Bar
 * Flashlight (torch), beep audio toggle, and camera lens/device selector.
 */

import React from 'react';
import { Flashlight, FlashlightOff, Volume2, VolumeX, Camera } from 'lucide-react';
import type { VideoInputDeviceOption } from '../../utils/scannerUtils';

export interface ScannerCameraControlsProps {
  devices: VideoInputDeviceOption[];
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  torchSupported: boolean;
  torchEnabled: boolean;
  onToggleTorch: () => void;
  beepEnabled: boolean;
  onToggleBeep: () => void;
  compact?: boolean;
  className?: string;
}

export const ScannerCameraControls: React.FC<ScannerCameraControlsProps> = ({
  devices,
  selectedDeviceId,
  onSelectDevice,
  torchSupported,
  torchEnabled,
  onToggleTorch,
  beepEnabled,
  onToggleBeep,
  compact = false,
  className = ''
}) => {
  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-inset/90 px-2.5 py-2 ${className}`}
    >
      {/* Camera Device Selector */}
      {devices.length > 0 && (
        <div className="relative flex min-w-0 flex-1 items-center gap-1.5">
          <Camera className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
          <select
            value={selectedDeviceId}
            onChange={(e) => onSelectDevice(e.target.value)}
            aria-label="Pilih kamera scanner"
            className="h-8 w-full min-w-[120px] rounded-full border border-line bg-card px-3 text-xs font-medium text-fg focus:outline-none focus:ring-2 focus:ring-accent"
          >
            {devices.map((device, idx) => (
              <option key={device.deviceId || idx} value={device.deviceId}>
                {device.label || `Kamera ${idx + 1}`}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Torch / Flashlight Toggle */}
      <button
        type="button"
        onClick={onToggleTorch}
        disabled={!torchSupported}
        title={
          torchSupported
            ? torchEnabled
              ? 'Matikan lampu flash'
              : 'Nyalakan lampu flash'
            : 'Lampu flash tidak didukung perangkat/kamera ini'
        }
        aria-label={torchEnabled ? 'Matikan lampu flash' : 'Nyalakan lampu flash'}
        aria-pressed={torchEnabled}
        className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition duration-150 enabled:active:shadow-soft-pressed cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
          torchEnabled
            ? 'border-warning/40 bg-warning-soft text-warning'
            : 'border-line bg-card text-fg hover:bg-hover'
        }`}
      >
        {torchEnabled ? (
          <Flashlight className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <FlashlightOff className="h-3.5 w-3.5 shrink-0" />
        )}
        {!compact && <span>{torchEnabled ? 'Flash ON' : 'Flash'}</span>}
      </button>

      {/* Beep Audio Toggle */}
      <button
        type="button"
        onClick={onToggleBeep}
        title={beepEnabled ? 'Nonaktifkan suara beep scan' : 'Aktifkan suara beep scan'}
        aria-label={beepEnabled ? 'Nonaktifkan suara beep scan' : 'Aktifkan suara beep scan'}
        aria-pressed={beepEnabled}
        className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition duration-150 enabled:active:shadow-soft-pressed cursor-pointer ${
          beepEnabled
            ? 'border-accent/40 bg-accent-soft text-accent-text'
            : 'border-line bg-card text-fg-muted hover:bg-hover hover:text-fg'
        }`}
      >
        {beepEnabled ? (
          <Volume2 className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <VolumeX className="h-3.5 w-3.5 shrink-0" />
        )}
        {!compact && <span>{beepEnabled ? 'Beep ON' : 'Beep OFF'}</span>}
      </button>
    </div>
  );
};
