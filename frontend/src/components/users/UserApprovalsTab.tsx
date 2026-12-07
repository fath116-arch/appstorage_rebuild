/**
 * User Approvals Tab
 * Displays accounts waiting for approval (status === 'PENDING_APPROVAL')
 * and lets Admin/Developer approve or reject them.
 */

import React from 'react';
import { CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { UserProfile } from '../../services/api';
import { getRoleDisplayLabel, normalizeRole } from '../../utils/permissions';
import { formatWibDateTime } from '../../utils/timezone';
import { Button } from '../common/Button';

interface UserApprovalsTabProps {
  pendingUsers: UserProfile[];
  isDeveloper: boolean;
  onRefresh: () => void;
  onApprove: (userId: string, username: string) => void;
  onReject: (userId: string, username: string) => void;
}

export const UserApprovalsTab: React.FC<UserApprovalsTabProps> = ({
  pendingUsers,
  isDeveloper,
  onRefresh,
  onApprove,
  onReject
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h4 className="font-bold text-sm text-slate-900 dark:text-white">
            Antrean Persetujuan Akun Baru
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isDeveloper
              ? 'Setujui atau tolak permintaan akun yang masih berstatus menunggu persetujuan.'
              : 'Admin dapat menyetujui atau menolak akun Admin dan Teknisi yang menunggu persetujuan.'}
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
          onClick={onRefresh}
        >
          <span>Segarkan</span>
        </Button>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-700/60 border border-slate-200 dark:border-slate-700 rounded-[0.75rem] overflow-hidden bg-white dark:bg-[var(--color-surface-inset)]">
        {pendingUsers.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2">
            <Clock className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Tidak ada akun yang menunggu persetujuan
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Semua permintaan pendaftaran akun telah diproses. Gunakan tab Create User bila Anda ingin membuat akun baru secara langsung.
            </p>
          </div>
        ) : (
          pendingUsers.map((u) => {
            const normRole = normalizeRole(u.role);
            const canManageTarget = isDeveloper || normRole !== 'developer';

            return (
              <div
                key={u.id}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-slate-900 dark:text-white font-semibold">
                      {u.name}
                    </strong>
                    <span className="font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded-full text-[11px]">
                      @{u.username}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                      {getRoleDisplayLabel(u.role)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                    <span>{u.email}</span>
                    <span>&bull;</span>
                    <span>{u.department || '-'}</span>
                    {u.created_at && (
                      <>
                        <span>&bull;</span>
                        <span className="font-mono">{formatWibDateTime(u.created_at)}</span>
                      </>
                    )}
                  </div>
                </div>

                {canManageTarget ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="emerald"
                      size="xs"
                      leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                      onClick={() => onApprove(u.id, u.username)}
                      className="px-3 py-1.5"
                    >
                      <span>Setujui</span>
                    </Button>
                    <Button
                      variant="danger-soft"
                      size="xs"
                      leftIcon={<XCircle className="w-3.5 h-3.5" />}
                      onClick={() => onReject(u.id, u.username)}
                      className="px-3 py-1.5"
                    >
                      <span>Tolak</span>
                    </Button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 italic shrink-0">
                    Memerlukan persetujuan Developer
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
