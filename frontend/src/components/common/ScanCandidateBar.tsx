/**
 * Compact Multi-Barcode Candidate Switcher Bar
 * Shown when a photo or camera frame detects 2+ barcodes (e.g. MAC, PIN, SN)
 * so the user can verify or switch the auto-selected code in one tap.
 */

import React from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { SmartSNCandidate } from '../../utils/scannerUtils';
import { IconButton } from './Button';
import { StatusPill, Tone } from './CardKit';

export interface ScanCandidateBarProps {
  candidates: SmartSNCandidate[];
  selectedValue: string | null;
  onSelect: (candidate: SmartSNCandidate) => void;
  onDismiss: () => void;
}

function getCandidateTone(candidate: SmartSNCandidate): Tone {
  if (candidate.matchLevel === 'product_pattern' || candidate.matchLevel === 'sn_pattern') {
    return 'success';
  }
  if (candidate.hint === 'MAC' || candidate.hint === 'PIN') {
    return 'warning';
  }
  return 'neutral';
}

export const ScanCandidateBar: React.FC<ScanCandidateBarProps> = ({
  candidates,
  selectedValue,
  onSelect,
  onDismiss
}) => {
  if (candidates.length < 2) return null;

  return (
    <div className="p-2.5 bg-inset rounded-[var(--radius-inner)] border border-line space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-fg">
          {candidates.length} barcode terbaca — dipilih otomatis sesuai SN Patterns (ketuk untuk ganti)
        </span>
        <IconButton
          size="xs"
          aria-label="Tutup daftar kandidat barcode"
          onClick={onDismiss}
        >
          <X className="w-3.5 h-3.5" />
        </IconButton>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {candidates.map((cand) => {
          const isSelected = selectedValue === cand.cleanValue;
          return (
            <button
              key={`${cand.cleanValue}-${cand.rawValue}`}
              type="button"
              onClick={() => onSelect(cand)}
              aria-pressed={isSelected}
              className={`px-2.5 py-1.5 rounded-[0.65rem] border transition-colors flex items-center gap-1.5 text-left ${
                isSelected
                  ? 'bg-accent-soft border-accent text-fg'
                  : 'bg-card border-line text-fg [@media(hover:hover)_and_(pointer:fine)]:hover:bg-elevated'
              }`}
            >
              {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-accent-text shrink-0" />}
              <span className="font-mono text-xs font-semibold">{cand.cleanValue}</span>
              <StatusPill tone={getCandidateTone(cand)} bordered>
                {cand.hintLabel}
              </StatusPill>
            </button>
          );
        })}
      </div>
    </div>
  );
};
