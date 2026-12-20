/**
 * Registered Users Management Tab
 * - Developer-only per-account "Atur Fitur" modal using pure ON/OFF sliders
 * - Admin can manage only Admin & Technician accounts
 */

import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  KeyRound,
  Trash2,
  Sliders,
  RotateCcw,
  CheckCircle2,
  Laptop
} from 'lucide-react';
import { ActiveSessionsPanel } from './ActiveSessionsPanel';
import { api, UserProfile } from '../../services/api';
import {
  FEATURE_CATALOG,
  FeatureKey,
  getEffectiveFeaturePermissions,
  getRoleDisplayLabel,
  normalizeRole,
  parseFeaturePermissions
} from '../../utils/permissions';
import { getErrorMessage } from '../../utils/errorUtils';
import { Button, IconButton } from '../common/Button';
import { AlertBanner } from '../common/AlertBanner';
import { StatusPill } from '../common/CardKit';
import { EmptyState } from '../common/EmptyState';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../common/Modal';
import { Switch } from '../common/Switch';

interface UserManagementTabProps {
  currentUserId?: string;
  isDeveloper: boolean;
  usersList: UserProfile[];
  isLoadingUsers: boolean;
  onAddUserClick: () => void;
  onApprove: (userId: string, username: string) => void;
  onToggleStatus: (userId: string, currentStatus: string, username: string) => void;
  onResetPassword: (userId: string, username: string) => void;
  onDeleteUser: (userId: string, username: string) => void;
  onRefreshUsers: () => void;
  onFeatureNotice?: (type: 'error' | 'success', text: string) => void;
}

const FEATURE_CATEGORIES: Array<'Operasional & Katalog' | 'Permohonan & Laporan' | 'Pengaturan & Sistem'> = [
  'Operasional & Katalog',
  'Permohonan & Laporan',
  'Pengaturan & Sistem'
];

export const UserManagementTab: React.FC<UserManagementTabProps> = ({
  currentUserId,
  isDeveloper,
  usersList,
  isLoadingUsers,
  onAddUserClick,
  onApprove,
  onToggleStatus,
  onResetPassword,
  onDeleteUser,
  onRefreshUsers,
  onFeatureNotice
}) => {
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [draftState, setDraftState] = useState<Record<FeatureKey, boolean> | null>(null);
  const [isSavingFeatures, setIsSavingFeatures] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [sessionModalUser, setSessionModalUser] = useState<UserProfile | null>(null);

  const openFeatureModal = (u: UserProfile) => {
    setModalError(null);
    setEditingUser(u);
    setDraftState(getEffectiveFeaturePermissions(u.role, u.feature_permissions));
  };

  const closeFeatureModal = () => {
    setEditingUser(null);
    setDraftState(null);
    setModalError(null);
  };

  const handleToggleFeature = (key: FeatureKey, enabled: boolean) => {
    setDraftState((prev) => (prev ? { ...prev, [key]: enabled } : prev));
  };

  const handleResetToRoleDefaults = async () => {
    if (!editingUser) return;
    setIsSavingFeatures(true);
    setModalError(null);
    try {
      const res = await api.updateUserFeatures(editingUser.id, null);
      if (!res.success) {
        setModalError(res.message || 'Gagal mereset hak akses fitur.');
        return;
      }
      onRefreshUsers();
      onFeatureNotice?.(
        'success',
        `Hak akses fitur "@${editingUser.username}" dikembalikan ke bawaan peran ${getRoleDisplayLabel(editingUser.role)}.`
      );
      closeFeatureModal();
    } catch (err: unknown) {
      setModalError(getErrorMessage(err, 'Gagal menghubungi server.'));
    } finally {
      setIsSavingFeatures(false);
    }
  };

  const handleSaveFeatures = async () => {
    if (!editingUser || !draftState) return;
    setIsSavingFeatures(true);
    setModalError(null);
    try {
      const defaults = getEffectiveFeaturePermissions(editingUser.role, null);
      const hasAnyDiff = FEATURE_CATALOG.some((def) => draftState[def.key] !== defaults[def.key]);
      const payload = hasAnyDiff ? { ...draftState } : null;

      const res = await api.updateUserFeatures(editingUser.id, payload);
      if (!res.success) {
        setModalError(res.message || 'Pengaturan fitur belum bisa disimpan. Coba lagi.');
        return;
      }
      onRefreshUsers();
      onFeatureNotice?.('success', `Pengaturan fitur akun "@${editingUser.username}" berhasil disimpan.`);
      closeFeatureModal();
    } catch (err: unknown) {
      setModalError(getErrorMessage(err, 'Gagal menghubungi server.'));
    } finally {
      setIsSavingFeatures(false);
    }
  };

  const groupedCatalog = useMemo(() => {
    return FEATURE_CATEGORIES.map((category) => ({
      category,
      items: FEATURE_CATALOG.filter((f) => f.category === category)
    }));
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h4 className="font-semibold text-sm text-fg">
            Daftar Seluruh Akun Pengguna Terdaftar
          </h4>
          <p className="text-xs text-fg-muted">
            {isDeveloper
              ? 'Kelola akun pengguna serta aktif/nonaktifkan fitur per akun menggunakan slider ON/OFF.'
              : 'Admin hanya dapat mengelola akun Admin & Teknisi. Akun Developer dilindungi.'}
          </p>
        </div>
        <Button
          variant="emerald"
          size="sm"
          leftIcon={<UserPlus className="w-3.5 h-3.5" />}
          onClick={onAddUserClick}
        >
          <span>+ Tambah Akun</span>
        </Button>
      </div>

      <div className="divide-y divide-line-subtle border border-line rounded-[0.75rem] overflow-hidden">
        {isLoadingUsers ? (
          <div className="p-8 text-center text-xs text-fg-muted">
            Memuat data pengguna...
          </div>
        ) : usersList.length === 0 ? (
          <EmptyState
            size="md"
            description="Belum ada data pengguna."
          />
        ) : (
          usersList.map((u) => {
            const isSelf = currentUserId === u.id;
            const normRole = normalizeRole(u.role);
            const canManageTarget = isDeveloper || normRole !== 'developer';
            const customOverridesCount = Object.keys(parseFeaturePermissions(u.feature_permissions)).length;

            return (
              <div key={u.id} className="p-3.5 bg-card dark:bg-inset flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-fg font-semibold">{u.name}</strong>
                    <StatusPill tone="slate" size="md" mono className="!font-normal">
                      @{u.username}
                    </StatusPill>
                    {isSelf && (
                      <StatusPill tone="slate" size="sm">
                        Anda
                      </StatusPill>
                    )}
                    <StatusPill
                      tone={normRole === 'developer' ? 'info' : normRole === 'admin' ? 'emerald' : 'blue'}
                      bordered={normRole !== 'technician'}
                    >
                      {getRoleDisplayLabel(u.role)}
                    </StatusPill>
                    {normRole !== 'developer' && customOverridesCount > 0 && (
                      <StatusPill tone="slate" size="xs" mono bordered className="!font-semibold">
                        Fitur Kustom
                      </StatusPill>
                    )}
                  </div>
                  <div className="text-xs text-fg-muted mt-0.5 flex items-center gap-2">
                    <span>{u.email}</span>
                    <span>&bull;</span>
                    <span>{u.department}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <StatusPill
                    tone={
                      u.status === 'ACTIVE'
                        ? 'emerald'
                        : u.status === 'PENDING_APPROVAL'
                        ? 'amber'
                        : u.status === 'REJECTED'
                        ? 'rose'
                        : 'slate'
                    }
                    bordered={
                      u.status === 'ACTIVE' ||
                      u.status === 'PENDING_APPROVAL' ||
                      u.status === 'REJECTED'
                    }
                  >
                    {u.status === 'PENDING_APPROVAL' ? 'Menunggu Approval' : u.status}
                  </StatusPill>

                  {/* Developer-only per-account Feature Sliders button for non-developer users */}
                  {isDeveloper && normRole !== 'developer' && (
                    <Button
                      variant="secondary"
                      size="xs"
                      leftIcon={<Sliders className="w-3 h-3" />}
                      onClick={() => openFeatureModal(u)}
                      title="Atur fitur yang dapat diakses akun ini (Developer Only)"
                    >
                      <span>Atur Fitur</span>
                    </Button>
                  )}

                  {canManageTarget && (
                    <>
                      {u.status === 'PENDING_APPROVAL' ? (
                        <Button
                          variant="emerald"
                          size="xs"
                          onClick={() => onApprove(u.id, u.username)}
                        >
                          Setujui
                        </Button>
                      ) : !isSelf && (
                        <Button
                          variant={u.status === 'ACTIVE' ? 'secondary' : 'emerald-soft'}
                          size="xs"
                          onClick={() => onToggleStatus(u.id, u.status, u.username)}
                        >
                          {u.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                        </Button>
                      )}

                      <IconButton
                        variant="secondary"
                        size="xs"
                        onClick={() => setSessionModalUser(u)}
                        title="Lihat & Kelola Sesi Aktif"
                        aria-label={`Kelola sesi aktif ${u.username}`}
                      >
                        <Laptop className="w-3.5 h-3.5" />
                      </IconButton>

                      <IconButton
                        variant="amber-soft"
                        size="xs"
                        onClick={() => onResetPassword(u.id, u.username)}
                        title="Reset Kata Sandi"
                        aria-label="Reset Kata Sandi"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                      </IconButton>

                      {!isSelf && (
                        <IconButton
                          variant="danger-soft"
                          size="xs"
                          onClick={() => onDeleteUser(u.id, u.username)}
                          title="Hapus Akun"
                          aria-label="Hapus Akun"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Developer-only Per-Account Feature Slider Modal */}
      {editingUser && draftState && (
        <Modal
          isOpen
          onClose={closeFeatureModal}
          size="lg"
          layer="nested"
          closeOnBackdrop={false}
          closeOnEsc={false}
          labelledBy="user-features-modal-title"
          className="max-h-[88vh]"
        >
          {/* Modal Header */}
          <ModalHeader onClose={closeFeatureModal} className="!px-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[0.75rem] bg-inset border border-line text-fg-muted flex items-center justify-center shrink-0">
                <Sliders className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 id="user-features-modal-title" className="text-sm font-semibold text-fg">
                  Atur Fitur Akun: {editingUser.name} (@{editingUser.username})
                </h3>
                <p className="text-xs text-fg-muted">
                  Peran Dasar: <strong>{getRoleDisplayLabel(editingUser.role)}</strong> &bull; Gunakan slider ON/OFF untuk mengizinkan atau membatasi fitur secara spesifik.
                </p>
              </div>
            </div>
          </ModalHeader>

          {/* Slider List */}
          <ModalBody className="space-y-5">
            {modalError && (
              <AlertBanner variant="danger">
                {modalError}
              </AlertBanner>
            )}

            {groupedCatalog.map((group) => (
              <div key={group.category} className="space-y-2">
                <div className="text-xs font-semibold text-fg-muted px-1">
                  {group.category}
                </div>
                <div className="divide-y divide-line-subtle border border-line-subtle rounded-[var(--radius-inner)] overflow-hidden ui-surface-modal-sub">
                  {group.items.map((item) => {
                    const isChecked = Boolean(draftState[item.key]);
                    return (
                      <div
                        key={item.key}
                        className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-hover transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-fg">
                            {item.label}
                          </div>
                          <div className="text-xs text-fg-muted mt-0.5">
                            {item.description}
                          </div>
                        </div>

                        <Switch
                          checked={isChecked}
                          onChange={(e) => handleToggleFeature(item.key, e.target.checked)}
                          statusText={isChecked ? 'ON' : 'OFF'}
                          statusTextClassName={`w-8 ${
                            isChecked ? 'text-accent-text' : 'text-fg-muted'
                          }`}
                          wrapperClassName="shrink-0"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </ModalBody>

          {/* Footer */}
          <ModalFooter className="!px-5 !py-3.5 flex-col sm:flex-row sm:items-center justify-between gap-3">
            <Button
              variant="outline"
              size="md"
              onClick={handleResetToRoleDefaults}
              disabled={isSavingFeatures}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              <span>Reset ke Bawaan Peran</span>
            </Button>

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="md"
                onClick={closeFeatureModal}
                disabled={isSavingFeatures}
              >
                Batal
              </Button>
              <Button
                variant="emerald"
                size="md"
                onClick={handleSaveFeatures}
                loading={isSavingFeatures}
                leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              >
                <span>{isSavingFeatures ? 'Menyimpan...' : 'Simpan Pengaturan Fitur'}</span>
              </Button>
            </div>
          </ModalFooter>
        </Modal>
      )}

      {sessionModalUser && (
        <Modal
          isOpen={Boolean(sessionModalUser)}
          onClose={() => setSessionModalUser(null)}
          size="lg"
          labelledBy="admin-user-sessions-title"
        >
          <ModalHeader onClose={() => setSessionModalUser(null)}>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-inset border border-line flex items-center justify-center text-fg-muted shrink-0">
                <Laptop className="w-4 h-4" />
              </div>
              <div>
                <h3 id="admin-user-sessions-title" className="text-sm font-semibold text-fg font-display">
                  Sesi Aktif: {sessionModalUser.name}
                </h3>
                <p className="text-xs text-fg-muted font-mono">
                  @{sessionModalUser.username} &bull; {getRoleDisplayLabel(sessionModalUser.role)}
                </p>
              </div>
            </div>
          </ModalHeader>
          <ModalBody>
            <ActiveSessionsPanel
              mode="admin"
              targetUserId={sessionModalUser.id}
              targetUsername={sessionModalUser.username}
              onNotice={(type, text) => {
                onFeatureNotice?.(type, text);
                onRefreshUsers();
              }}
              onSignedOut={() => setSessionModalUser(null)}
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" size="sm" onClick={() => setSessionModalUser(null)}>
              Tutup
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </div>
  );
};

