/**
 * ActiveSessionsPanel.tsx
 * Daftar perangkat/sesi aktif dengan kontrol cabut per perangkat atau seluruh perangkat.
 * Mendukung mode mandiri (pengguna sendiri) dan mode admin (manajemen akun).
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  Globe,
  Laptop,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2
} from 'lucide-react';
import { ActiveSessionItem, SessionPolicyInfo, api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatWibDateTime } from '../../utils/timezone';
import { getErrorMessage } from '../../utils/errorUtils';
import { AlertBanner } from '../common/AlertBanner';
import { Button } from '../common/Button';
import { StatusPill } from '../common/CardKit';
import { EmptyState } from '../common/EmptyState';
import { Skeleton } from '../common/Skeleton';

interface ActiveSessionsPanelProps {
  mode: 'self' | 'admin';
  targetUserId?: string;
  targetUsername?: string;
  onNotice?: (type: 'error' | 'success', text: string) => void;
  onSignedOut?: () => void;
}

function parseUserAgentLabel(uaRaw: string): { label: string; isMobile: boolean } {
  const ua = (uaRaw || '').trim();
  if (!ua || ua === 'Unknown' || ua === 'Unknown Client') {
    return { label: 'Perangkat tidak diketahui', isMobile: false };
  }

  let browser = 'Browser Web';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Google Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Mozilla Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let os = 'Perangkat Lain';
  let isMobile = false;
  if (/iPhone/i.test(ua)) {
    os = 'iPhone';
    isMobile = true;
  } else if (/iPad/i.test(ua)) {
    os = 'iPad';
    isMobile = true;
  } else if (/Android/i.test(ua)) {
    os = 'Android';
    isMobile = true;
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  } else if (/Mobile/i.test(ua)) {
    isMobile = true;
  }

  return { label: `${browser} di ${os}`, isMobile };
}

function formatIdleLabel(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    return `${minutes / 60} jam`;
  }
  return `${minutes} menit`;
}

function formatRemainingTime(isoExpiry: string): string {
  const target = new Date(isoExpiry).getTime();
  if (!Number.isFinite(target)) return '-';
  const diffMs = target - Date.now();
  if (diffMs <= 0) return 'Segera berakhir';
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours} jam ${mins} mnt lagi` : `${hours} jam lagi`;
  }
  return `${Math.max(1, mins)} menit lagi`;
}

export const ActiveSessionsPanel: React.FC<ActiveSessionsPanelProps> = ({
  mode,
  targetUserId,
  targetUsername,
  onNotice,
  onSignedOut
}) => {
  const { forceSignedOut } = useAuth();
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [policy, setPolicy] = useState<SessionPolicyInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [isRevokingBulk, setIsRevokingBulk] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'none' | 'all' | 'others'>('none');
  const [localNotice, setLocalNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const emitNotice = useCallback(
    (type: 'error' | 'success', text: string) => {
      setLocalNotice({ type, text });
      onNotice?.(type, text);
    },
    [onNotice]
  );

  const loadSessions = useCallback(async () => {
    setIsLoading(true);
    setLocalNotice(null);
    try {
      const res = mode === 'admin' && targetUserId
        ? await api.getUserSessions(targetUserId)
        : await api.getMySessions();
      setSessions(res.sessions);
      if (res.policy) setPolicy(res.policy);
    } catch (err: unknown) {
      setLocalNotice({
        type: 'error',
        text: getErrorMessage(err, 'Daftar sesi aktif belum bisa dimuat.')
      });
    } finally {
      setIsLoading(false);
    }
  }, [mode, targetUserId]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleRevokeSingle = async (session: ActiveSessionItem) => {
    setBusySessionId(session.id);
    setLocalNotice(null);
    try {
      if (mode === 'admin' && targetUserId) {
        const res = await api.revokeUserSession(targetUserId, session.id);
        emitNotice('success', res.message);
        if (session.is_current) {
          onSignedOut?.();
          forceSignedOut('Sesi perangkat ini telah dicabut.');
          return;
        }
      } else {
        const res = await api.revokeMySession(session.id);
        if (res.revokedCurrent) {
          onSignedOut?.();
          forceSignedOut('Anda telah menutup sesi perangkat ini.');
          return;
        }
        emitNotice('success', res.message);
      }
      await loadSessions();
    } catch (err: unknown) {
      emitNotice('error', getErrorMessage(err, 'Sesi perangkat belum bisa dicabut.'));
    } finally {
      setBusySessionId(null);
    }
  };

  const handleConfirmBulkRevoke = async () => {
    if (confirmMode === 'none') return;
    setIsRevokingBulk(true);
    setLocalNotice(null);
    try {
      if (mode === 'admin' && targetUserId) {
        const res = await api.revokeAllUserSessions(targetUserId);
        emitNotice('success', res.message);
        const includesCurrent = sessions.some((s) => s.is_current);
        if (includesCurrent) {
          onSignedOut?.();
          forceSignedOut('Seluruh sesi akun Anda telah dicabut.');
          return;
        }
      } else {
        const keepCurrent = confirmMode === 'others';
        const res = await api.revokeMyAllSessions(keepCurrent);
        if (res.signedOut) {
          onSignedOut?.();
          forceSignedOut('Anda telah keluar dari seluruh perangkat.');
          return;
        }
        emitNotice('success', res.message);
      }
      setConfirmMode('none');
      await loadSessions();
    } catch (err: unknown) {
      emitNotice('error', getErrorMessage(err, 'Sesi belum bisa dicabut.'));
    } finally {
      setIsRevokingBulk(false);
    }
  };

  const hasOtherSessions = mode === 'self' && sessions.some((s) => !s.is_current);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="font-semibold text-sm text-fg flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-accent-text shrink-0" />
            <span>
              {mode === 'admin' && targetUsername
                ? `Perangkat & Sesi Aktif @${targetUsername}`
                : 'Perangkat & Sesi Aktif Anda'}
            </span>
          </h4>
          <p className="text-xs text-fg-muted mt-0.5">
            {policy
              ? `Otomatis keluar setelah ${formatIdleLabel(policy.idleTimeoutMinutes)} tidak aktif, maksimal ${policy.absoluteTimeoutHours} jam sejak login, dan maks ${policy.maxSessionsPerAccount} perangkat bersamaan.`
              : 'Pantau dan cabut perangkat yang sedang masuk ke akun ini.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={() => void loadSessions()}
            disabled={isLoading || isRevokingBulk}
          >
            Muat Ulang
          </Button>

          {hasOtherSessions && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmMode('others')}
              disabled={isLoading || isRevokingBulk}
            >
              Cabut Perangkat Lain
            </Button>
          )}

          {sessions.length > 0 && (
            <Button
              variant="danger-soft"
              size="sm"
              leftIcon={<LogOut className="w-3.5 h-3.5" />}
              onClick={() => setConfirmMode('all')}
              disabled={isLoading || isRevokingBulk}
            >
              {mode === 'admin' ? 'Cabut Semua Sesi' : 'Keluar Semua Perangkat'}
            </Button>
          )}
        </div>
      </div>

      {confirmMode !== 'none' && (
        <div className="p-3.5 rounded-[var(--radius-inner)] bg-warning-soft border border-warning-line text-xs space-y-2.5">
          <p className="font-semibold text-warning">
            {confirmMode === 'others'
              ? 'Cabut seluruh sesi di perangkat lain dan tetap masuk di perangkat ini?'
              : mode === 'admin'
              ? `Cabut paksa seluruh sesi aktif milik "@${targetUsername || 'pengguna ini'}"?`
              : 'Keluar dari seluruh perangkat termasuk perangkat ini? Anda perlu login ulang.'}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="danger"
              size="sm"
              loading={isRevokingBulk}
              onClick={() => void handleConfirmBulkRevoke()}
            >
              {confirmMode === 'others' ? 'Ya, Cabut Perangkat Lain' : 'Ya, Cabut Semua'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={isRevokingBulk}
              onClick={() => setConfirmMode('none')}
            >
              Batal
            </Button>
          </div>
        </div>
      )}

      {localNotice && (
        <AlertBanner variant={localNotice.type === 'error' ? 'danger' : 'success'}>
          {localNotice.text}
        </AlertBanner>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3" role="status" aria-live="polite">
          <span className="sr-only">Memuat daftar sesi aktif...</span>
          {[0, 1].map((idx) => (
            <div key={idx} className="ui-inset p-4 space-y-2.5">
              <Skeleton className="h-4 w-44 !rounded-full" />
              <Skeleton className="h-3 w-32 !rounded-full" />
              <Skeleton className="h-3 w-52 !rounded-full" />
            </div>
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <EmptyState
          size="sm"
          className="ui-inset"
          title="Tidak ada sesi aktif"
          description={
            mode === 'admin'
              ? 'Akun ini sedang tidak masuk di perangkat mana pun.'
              : 'Tidak ada perangkat lain yang terdaftar aktif saat ini.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sessions.map((session) => {
            const device = parseUserAgentLabel(session.user_agent);
            const DeviceIcon = device.isMobile ? Smartphone : Laptop;
            const isBusy = busySessionId === session.id;

            return (
              <div
                key={session.id}
                className={`ui-inset p-4 flex flex-col justify-between gap-3 border transition-colors ${
                  session.is_current ? 'border-accent/40' : 'border-line-subtle'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                        session.is_current
                          ? 'bg-accent-soft border-accent/30 text-accent-text'
                          : 'bg-card border-line text-fg-muted'
                      }`}
                    >
                      <DeviceIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-xs text-fg truncate">
                          {device.label}
                        </span>
                        {session.is_current && (
                          <StatusPill tone="accent" size="xs" bordered>
                            Perangkat ini
                          </StatusPill>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-fg-muted font-mono mt-0.5">
                        <Globe className="w-3 h-3 shrink-0" />
                        <span className="truncate">{session.ip || '-'}</span>
                      </div>
                    </div>
                  </div>

                  <Button
                    variant={session.is_current ? 'secondary' : 'danger-soft'}
                    size="xs"
                    loading={isBusy}
                    disabled={isRevokingBulk}
                    leftIcon={<Trash2 className="w-3 h-3" />}
                    onClick={() => void handleRevokeSingle(session)}
                    className="shrink-0 min-h-[36px] sm:min-h-0"
                  >
                    {session.is_current ? 'Keluar' : 'Cabut'}
                  </Button>
                </div>

                <div className="space-y-1 pt-2 border-t border-line-subtle text-xs text-fg-sub">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-fg-muted">Waktu login</span>
                    <span className="font-mono text-right">{formatWibDateTime(session.dibuat_pada, false)} WIB</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-fg-muted">Aktivitas terakhir</span>
                    <span className="font-mono text-right">{formatWibDateTime(session.aktivitas_terakhir, false)} WIB</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-fg-muted flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Batas berakhir
                    </span>
                    <span className="font-mono text-fg text-right">
                      {formatRemainingTime(session.kedaluwarsa_mutlak)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
