/**
 * Transaction Attribution & Time Fields (Atas Nama, Alasan, & Waktu Kejadian WIB)
 * Shared by StockInputModal and StockInOutModal
 */

import React, { useEffect, useRef } from 'react';
import { UserCheck, Clock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInventory } from '../../context/InventoryContext';
import { canActOnBehalf, canOverrideOccurredAtLimit } from '../../utils/permissions';
import { wibLocalInputToUtcIso } from '../../utils/timezone';

interface TransactionAttributionFieldsProps {
  mode: 'IN' | 'OUT';
  actorId: string;
  onActorIdChange: (id: string) => void;
  onBehalfReason: string;
  onBehalfReasonChange: (val: string) => void;
  occurredAtLocal: string;
  onOccurredAtLocalChange: (val: string) => void;
  onTimeValidationChange?: (errorMsg: string | null) => void;
}

export const TransactionAttributionFields: React.FC<TransactionAttributionFieldsProps> = ({
  mode: _mode,
  actorId,
  onActorIdChange,
  onBehalfReason,
  onBehalfReasonChange,
  occurredAtLocal,
  onOccurredAtLocalChange,
  onTimeValidationChange
}) => {
  const { user } = useAuth();
  const { actors } = useInventory();
  const occurredInputRef = useRef<HTMLInputElement>(null);
  const onBehalfReasonRef = useRef<HTMLInputElement>(null);

  const allowOnBehalf = canActOnBehalf(user?.role);
  const allowBackdateOverride = canOverrideOccurredAtLimit(user?.role);
  const isOnBehalf = Boolean(user && actorId && actorId !== user.id);

  // Validate occurredAtLocal on change
  const timeError = React.useMemo(() => {
    if (!occurredAtLocal) return 'Waktu kejadian wajib diisi.';
    const utcIso = wibLocalInputToUtcIso(occurredAtLocal);
    const parsed = new Date(utcIso);
    if (Number.isNaN(parsed.getTime())) return 'Format waktu kejadian tidak valid.';
    const now = Date.now();
    if (parsed.getTime() > now + 2 * 60 * 1000) {
      return 'Waktu kejadian tidak boleh di masa depan.';
    }
    const maxPastMs = 7 * 24 * 60 * 60 * 1000;
    if (!allowBackdateOverride && now - parsed.getTime() > maxPastMs) {
      return 'Maksimal mencatat mundur 7 hari. Gunakan akun Admin/Developer untuk koreksi lebih lama.';
    }
    return null;
  }, [occurredAtLocal, allowBackdateOverride]);

  useEffect(() => {
    onTimeValidationChange?.(timeError);
  }, [timeError, onTimeValidationChange]);

  useEffect(() => {
    occurredInputRef.current?.setCustomValidity(timeError || '');
  }, [timeError]);

  useEffect(() => {
    const el = onBehalfReasonRef.current;
    if (!el) return;
    if (isOnBehalf && onBehalfReason.length > 0 && onBehalfReason.trim().length < 3) {
      el.setCustomValidity('Alasan minimal 3 karakter.');
    } else {
      el.setCustomValidity('');
    }
  }, [isOnBehalf, onBehalfReason]);

  const actorOptions = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string; role: string; username: string }>();
    if (user) {
      map.set(user.id, {
        id: user.id,
        name: user.name,
        role: user.role,
        username: user.username
      });
    }
    for (const a of actors) {
      map.set(a.id, a);
    }
    return Array.from(map.values());
  }, [actors, user]);

  return (
    <div className="p-3.5 rounded-2xl ui-surface-modal-sub space-y-3 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Pelaku / Atas Nama */}
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Atas Nama (Pelaku Lapangan) *</span>
          </label>
          {allowOnBehalf ? (
            <select
              required
              value={actorId}
              onChange={(e) => {
                onActorIdChange(e.target.value);
              }}
              className="w-full px-4 py-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-slate-900 dark:text-slate-100 font-medium"
            >
              {actorOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.role}){user && a.id === user.id ? ' — Diri Sendiri' : ''}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              readOnly
              disabled
              value={`${user?.name || '-'} (${user?.role || 'technician'})`}
              className="w-full px-4 py-2 bg-slate-100 dark:bg-[#252e3c] border border-slate-200 dark:border-slate-600/50 rounded-full text-slate-600 dark:text-slate-300 cursor-not-allowed"
            />
          )}
          <span className="px-4 text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
            Dicatat oleh: <strong className="text-slate-700 dark:text-slate-300">{user?.name}</strong>
          </span>
        </div>

        {/* Waktu Kejadian (WIB) */}
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Waktu Kejadian (WIB) *</span>
          </label>
          <input
            ref={occurredInputRef}
            type="datetime-local"
            required
            aria-invalid={Boolean(timeError)}
            value={occurredAtLocal}
            onChange={(e) => onOccurredAtLocalChange(e.target.value)}
            className={`w-full px-4 py-2 bg-white dark:bg-[#2a3445] border rounded-full font-mono text-slate-900 dark:text-slate-100 ${
              timeError
                ? 'border-rose-500 focus:ring-rose-500'
                : 'border-slate-200 dark:border-slate-600/60'
            }`}
          />
          {timeError ? (
            <span className="px-4 text-[10px] text-rose-600 dark:text-rose-400 font-medium mt-1 block">
              {timeError}
            </span>
          ) : (
            <span className="px-4 text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
              Disimpan UTC, ditampilkan WIB · Maks {allowBackdateOverride ? 'tak terbatas' : '7 hari'}
            </span>
          )}
        </div>
      </div>

      {/* Alasan Atas Nama (Wajib jika berbeda dengan user login) */}
      {isOnBehalf && (
        <div>
          <label className="block font-semibold text-amber-800 dark:text-amber-300 mb-1">
            Alasan Mencatat Atas Nama Orang Lain * (Wajib min. 3 karakter)
          </label>
          <input
            ref={onBehalfReasonRef}
            type="text"
            required
            minLength={3}
            placeholder="Contoh: Teknisi sedang berada di lokasi pemasangan / serah terima gudang..."
            value={onBehalfReason}
            onChange={(e) => onBehalfReasonChange(e.target.value)}
            className="w-full px-4 py-2 bg-white dark:bg-[#2a3445] border border-amber-300 dark:border-amber-700 rounded-full text-slate-900 dark:text-slate-100"
          />
        </div>
      )}
    </div>
  );
};
