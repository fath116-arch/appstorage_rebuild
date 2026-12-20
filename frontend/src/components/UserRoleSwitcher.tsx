/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Tabs, TabOption } from './common/Tabs';
import { useAuth } from '../context/AuthContext';
import { api, UserProfile } from '../services/api';
import { getRoleDisplayLabel, isDeveloperRole, isFeatureEnabled, normalizeRole } from '../utils/permissions';
import { getErrorMessage } from '../utils/errorUtils';
import { RoleMatrixTab } from './users/RoleMatrixTab';
import { UserApprovalsTab } from './users/UserApprovalsTab';
import { UserManagementTab } from './users/UserManagementTab';
import { CreateUserTab } from './users/CreateUserTab';
import { UserActivityLogsTab } from './users/UserActivityLogsTab';
import { ActiveSessionsPanel } from './users/ActiveSessionsPanel';
import {
  ShieldCheck,
  LogOut,
  UserPlus,
  Users,
  Code2,
  Clock,
  Activity,
  Laptop
} from 'lucide-react';
import { AlertBanner } from './common/AlertBanner';
import { Button } from './common/Button';
import { Card } from './common/Card';
import { StatusPill } from './common/CardKit';
import { Input } from './common/FormControls';
import { Modal, ModalBody, ModalFooter, ModalHeader } from './common/Modal';

type UserRoleTabId = 'matrix' | 'sessions' | 'approvals' | 'users' | 'add' | 'logs';

interface UserRoleSwitcherProps {
  isOpen: boolean;
  onClose: () => void;
  embedded?: boolean;
  initialTab?: UserRoleTabId;
}

export const UserRoleSwitcher: React.FC<UserRoleSwitcherProps> = ({
  isOpen,
  onClose,
  embedded = false,
  initialTab
}) => {
  const { user, logout } = useAuth();
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [activeTab, setActiveTab] = useState<UserRoleTabId>(initialTab || 'matrix');
  const [logsRefreshCounter, setLogsRefreshCounter] = useState(0);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    type: 'reject' | 'delete' | 'reset-password';
    userId: string;
    username: string;
  } | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  const isDeveloper = isDeveloperRole(user?.role);
  const hasAdminAccess = isFeatureEnabled(user, 'users_manage');

  const showNotice = useCallback((type: 'error' | 'success', text: string) => {
    setActionNotice({ type, text });
    setTimeout(() => setActionNotice(null), 4000);
  }, []);

  const loadUsers = useCallback(() => {
    if (!hasAdminAccess) return;
    setIsLoadingUsers(true);
    api.getUsers()
      .then(res => setUsersList(res))
      .catch(() => {})
      .finally(() => setIsLoadingUsers(false));
    setLogsRefreshCounter((c) => c + 1);
  }, [hasAdminAccess]);

  useEffect(() => {
    if ((embedded || isOpen) && initialTab) {
      setActiveTab(initialTab);
    }
  }, [embedded, isOpen, initialTab]);

  useEffect(() => {
    if ((embedded || isOpen) && hasAdminAccess) {
      loadUsers();
    }
  }, [embedded, isOpen, hasAdminAccess, loadUsers]);

  if (!embedded && !isOpen) return null;

  const pendingUsers = usersList.filter(u => u.status === 'PENDING_APPROVAL');

  const handleApprove = async (userId: string, username: string) => {
    try {
      const res = await api.approveUser(userId);
      if (res.success) {
        showNotice('success', `Akun "${username}" telah disetujui dan kini AKTIF.`);
        loadUsers();
      } else {
        showNotice('error', res.message || 'Akun belum bisa disetujui. Coba lagi.');
      }
    } catch (err: unknown) {
      showNotice('error', getErrorMessage(err, 'Akun belum bisa disetujui. Coba lagi.'));
    }
  };

  const handleReject = async (userId: string, username: string) => {
    setPendingAction({ type: 'reject', userId, username });
  };

  const handleToggleStatus = async (userId: string, currentStatus: string, username: string) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      const res = await api.updateUserStatus(userId, nextStatus);
      if (res.success) {
        showNotice('success', `Status akun "${username}" berhasil diubah menjadi ${nextStatus}.`);
        loadUsers();
      } else {
        showNotice('error', res.message || 'Status akun belum bisa diubah. Coba lagi.');
      }
    } catch (err: unknown) {
      showNotice('error', getErrorMessage(err, 'Status belum bisa diubah. Coba lagi.'));
    }
  };

  const handleDeleteUser = async (userId: string, username: string) => {
    setPendingAction({ type: 'delete', userId, username });
  };

  const handleAdminResetPassword = async (userId: string, username: string) => {
    setResetPasswordValue('');
    setPendingAction({ type: 'reset-password', userId, username });
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingAction) return;
    const { type, userId, username } = pendingAction;
    try {
      if (type === 'reject') {
        const res = await api.rejectUser(userId);
        if (res.success) {
          showNotice('success', `Pendaftaran akun "${username}" telah DITOLAK.`);
          loadUsers();
        } else {
          showNotice('error', res.message || 'Akun belum bisa ditolak. Coba lagi.');
        }
      } else if (type === 'delete') {
        const res = await api.deleteUser(userId);
        if (res.success) {
          showNotice('success', `Akun "${username}" berhasil dihapus secara permanen.`);
          loadUsers();
        } else {
          showNotice('error', res.message || 'Akun belum bisa dihapus. Coba lagi.');
        }
      } else if (type === 'reset-password') {
        if (!resetPasswordValue.trim()) {
          showNotice('error', 'Kata sandi baru tidak boleh kosong.');
          return;
        }
        const res = await api.adminResetPassword(userId, resetPasswordValue.trim());
        if (res.success) {
          showNotice('success', `Kata sandi akun "@${username}" berhasil direset.`);
        } else {
          showNotice('error', res.message || 'Gagal mereset kata sandi.');
        }
      }
    } catch (err: unknown) {
      showNotice('error', getErrorMessage(err, 'Aksi akun belum bisa diproses. Coba lagi.'));
    } finally {
      setPendingAction(null);
      setResetPasswordValue('');
    }
  };

  const tabsBody = (
    <>
      {activeTab === 'matrix' && (
        <RoleMatrixTab currentUserRole={user?.role} />
      )}

      {activeTab === 'sessions' && (
        <ActiveSessionsPanel
          mode="self"
          onNotice={showNotice}
          onSignedOut={() => {
            if (!embedded) onClose();
          }}
        />
      )}

      {activeTab === 'approvals' && (
        <UserApprovalsTab
          pendingUsers={pendingUsers}
          isDeveloper={isDeveloper}
          onRefresh={loadUsers}
          onApprove={handleApprove}
          onReject={handleReject}
        />
      )}

      {activeTab === 'users' && (
        <UserManagementTab
          currentUserId={user?.id}
          isDeveloper={isDeveloper}
          usersList={usersList}
          isLoadingUsers={isLoadingUsers}
          onAddUserClick={() => setActiveTab('add')}
          onApprove={handleApprove}
          onToggleStatus={handleToggleStatus}
          onResetPassword={handleAdminResetPassword}
          onDeleteUser={handleDeleteUser}
          onRefreshUsers={loadUsers}
          onFeatureNotice={showNotice}
        />
      )}

      {activeTab === 'add' && (
        <CreateUserTab
          isDeveloper={isDeveloper}
          onUserCreated={() => {
            loadUsers();
            setTimeout(() => setActiveTab('users'), 1000);
          }}
        />
      )}

      {activeTab === 'logs' && hasAdminAccess && (
        <UserActivityLogsTab refreshTrigger={logsRefreshCounter} />
      )}
    </>
  );

  const innerContent = (
    <>
      {/* Header */}
      <ModalHeader onClose={!embedded ? onClose : undefined} className="!px-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[0.75rem] border ui-logo-tile flex items-center justify-center p-1 ui-shadow-1 overflow-hidden shrink-0">
            <img src="/logo-128.webp" alt="FieldOps IT Logo" className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 id="user-role-modal-title" className="font-semibold text-fg text-base font-display">
                Manajemen Akun, Peran &amp; Persetujuan
              </h3>
              <StatusPill tone="info" mono bordered>
                Server RBAC
              </StatusPill>
            </div>
            <p className="text-xs text-fg-muted">
              {isDeveloper
                ? 'Kelola semua akun, persetujuan, dan aktif/nonaktifkan fitur per akun.'
                : 'Pembuatan dan persetujuan akun Admin & Teknisi dikelola di sini.'}
            </p>
          </div>
        </div>
      </ModalHeader>

      {/* Inline Confirmation / Reset Password Banner */}
      {pendingAction && (
        <div className="mx-5 mt-4 p-3.5 rounded-[var(--radius-inner)] bg-warning-soft border border-warning-line text-xs space-y-2 shrink-0">
          <div className="font-semibold text-warning">
            {pendingAction.type === 'reject' && `Konfirmasi tolak pendaftaran akun "@${pendingAction.username}"?`}
            {pendingAction.type === 'delete' && `Konfirmasi hapus permanen akun "@${pendingAction.username}"? Tindakan ini tidak dapat dibatalkan.`}
            {pendingAction.type === 'reset-password' && `Masukkan kata sandi baru untuk akun "@${pendingAction.username}":`}
          </div>
          {pendingAction.type === 'reset-password' && (
            <Input
              size="sm"
              type="password"
              value={resetPasswordValue}
              onChange={(e) => setResetPasswordValue(e.target.value)}
              placeholder="Kata sandi baru..."
              className="max-w-sm !border-warning-line"
            />
          )}
          <div className="flex items-center gap-2">
            <Button
              variant={pendingAction.type === 'delete' ? 'danger' : 'primary'}
              size="sm"
              onClick={handleConfirmPendingAction}
            >
              Konfirmasi
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => { setPendingAction(null); setResetPasswordValue(''); }}
            >
              Batal
            </Button>
          </div>
        </div>
      )}

      {/* Action Notice */}
      {actionNotice && (
        <AlertBanner
          variant={actionNotice.type === 'error' ? 'danger' : 'success'}
          className="mx-5 mt-4 shrink-0"
        >
          {actionNotice.text}
        </AlertBanner>
      )}

        {/* Current Active Session Info */}
        {user && (
          <div className="p-4 bg-inset border-b border-line-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3.5">
              <div className={`w-10 h-10 rounded-[0.75rem] flex items-center justify-center font-semibold text-sm shrink-0 ui-shadow-1 ${
                normalizeRole(user.role) === 'developer'
                  ? 'bg-info-soft text-info'
                  : normalizeRole(user.role) === 'admin'
                  ? 'bg-accent-soft text-accent-text'
                  : 'bg-inset text-fg-muted border border-line'
              }`}>
                {normalizeRole(user.role) === 'developer' ? <Code2 className="w-5 h-5" /> : user.name.charAt(0)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-fg text-sm">{user.name}</span>
                  <StatusPill tone="slate" size="md" mono bordered className="!font-semibold bg-card dark:bg-elevated">
                    @{user.username}
                  </StatusPill>
                  <StatusPill
                    tone={
                      normalizeRole(user.role) === 'developer'
                        ? 'info'
                        : normalizeRole(user.role) === 'admin'
                        ? 'accent'
                        : 'neutral'
                    }
                    bordered
                  >
                    {getRoleDisplayLabel(user.role)}
                  </StatusPill>
                </div>
                <div className="text-xs text-fg-sub mt-0.5 flex items-center gap-3">
                  <span>Divisi: <strong>{user.department}</strong></span>
                  <span>Status: <strong className="text-accent-text font-semibold">{user.status}</strong></span>
                </div>
              </div>
            </div>

            <Button
              variant="danger-soft"
              size="sm"
              onClick={() => {
                onClose();
                logout();
              }}
              leftIcon={<LogOut className="w-3.5 h-3.5" />}
            >
              Logout
            </Button>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="px-6 pt-3 border-b border-line-subtle bg-inset shrink-0">
          <Tabs<UserRoleTabId>
            tone="emerald"
            size="sm"
            ariaLabel="User management tabs"
            value={activeTab}
            onChange={setActiveTab}
            highlightClassName="bg-accent"
            className="!gap-2"
            itemClassName="!pb-2.5 !pt-0 !px-0"
            items={[
              {
                value: 'matrix',
                label: 'Role Matrix',
                icon: <ShieldCheck className="w-4 h-4" />,
              },
              {
                value: 'sessions',
                label: 'Active Sessions',
                icon: <Laptop className="w-4 h-4" />,
              },
              ...(hasAdminAccess
                ? ([
                    {
                      value: 'approvals',
                      label: 'Approvals',
                      icon: <Clock className="w-4 h-4 text-warning" />,
                      badge:
                        pendingUsers.length > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-full text-xs font-semibold bg-warning-solid text-on-solid animate-pulse">
                            {pendingUsers.length}
                          </span>
                        ) : undefined,
                    },
                    {
                      value: 'users',
                      label: `Users (${usersList.length})`,
                      icon: <Users className="w-4 h-4" />,
                    },
                    {
                      value: 'add',
                      label: 'Create User',
                      icon: <UserPlus className="w-4 h-4" />,
                    },
                    {
                      value: 'logs',
                      label: 'User Logs',
                      icon: <Activity className="w-4 h-4" />,
                    },
                  ] satisfies TabOption<UserRoleTabId>[])
                : []),
            ]}
          />
        </div>

        {/* Content Body */}
        {embedded ? (
          <div className="p-5 space-y-6">{tabsBody}</div>
        ) : (
          <ModalBody className="space-y-6">{tabsBody}</ModalBody>
        )}

        {!embedded && (
          <ModalFooter className="!px-6 text-xs text-fg-muted">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Tutup
            </Button>
          </ModalFooter>
        )}
    </>
  );

  if (embedded) {
    return (
      <Card padding="none" className="w-full overflow-hidden flex flex-col">
        {innerContent}
      </Card>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      closeOnBackdrop={false}
      closeOnEsc={false}
      labelledBy="user-role-modal-title"
    >
      {innerContent}
    </Modal>
  );
};
