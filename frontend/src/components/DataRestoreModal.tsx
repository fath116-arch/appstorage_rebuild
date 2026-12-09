/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import { isAdminOrDev, isFeatureEnabled } from '../utils/permissions';
import { 
  RotateCcw, 
  ShieldAlert, 
  Download,
  Server
} from 'lucide-react';

import { getAuthHeaders } from '../services/httpClient';
import { AlertBanner } from './common/AlertBanner';
import { Button } from './common/Button';
import { Modal, ModalBody, ModalFooter, ModalHeader } from './common/Modal';

interface DataRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  embedded?: boolean;
}

export const DataRestoreModal: React.FC<DataRestoreModalProps> = ({ isOpen, onClose, embedded = false }) => {
  const { showToast } = useInventory();
  const { user } = useAuth();

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const downloadUrl = '/api/backup/inventory/download';

  const isAuthorized = isFeatureEnabled(user, 'setup_database') || isAdminOrDev(user?.role) || Boolean(user?.is_master_admin);

  if (!embedded && !isOpen) return null;

  const handleDownloadBackup = async () => {
    try {
      setIsLoading(true);
      const res = await fetch(downloadUrl, {
        credentials: 'include',
        headers: getAuthHeaders()
      });
      if (!res.ok) {
        throw new Error('File cadangan inventaris belum bisa diunduh. Coba lagi.');
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      link.download = match ? match[1] : `backup_inventory_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      showToast('File cadangan inventaris (.json) berhasil diunduh.', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'File cadangan belum terunduh. Coba lagi.';
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const headerTitleContent = (
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-[var(--radius-inner)] bg-slate-900 dark:bg-emerald-600 text-white flex items-center justify-center font-bold text-sm ui-shadow-1 shrink-0">
        <RotateCcw className="w-5 h-5" />
      </div>
      <div>
        <div className="flex items-center gap-2">
          <h2 id="data-restore-modal-title" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white font-display">
            Cadangan Data &amp; Pemulihan Server
          </h2>
          <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 rounded-full">
            MariaDB 11.x
          </span>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Pengelolaan cadangan data barang, mutasi stok, dan kategori terisolasi tanpa akun pengguna.
        </p>
      </div>
    </div>
  );

  const bodySections = (
    <>
      {!isAuthorized ? (
        <AlertBanner
          variant="warning"
          icon={<ShieldAlert className="w-5 h-5" />}
          title={<span className="text-sm sm:text-base">Hak Akses Terbatas</span>}
          className="p-5"
        >
          Operasi pencadangan dan pemulihan data hanya dapat diakses oleh peran <strong>Developer</strong> atau <strong>Admin</strong> yang berwenang.
        </AlertBanner>
      ) : (
        <>
          {/* Option 1: Download Server Backup */}
          <div className="p-3.5 rounded-[var(--radius-inner)] border ui-surface-modal-sub space-y-3 ui-shadow-1">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[0.25rem] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">Unduh Cadangan Inventaris (JSON)</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mengekspor data barang master, kategori, dan transaksi aktif secara terisolasi tanpa data sensitif akun.
                </p>
              </div>
            </div>

            <Button
              variant="emerald"
              fullWidth
              loading={isLoading}
              onClick={handleDownloadBackup}
              leftIcon={<Download className="w-4 h-4" />}
              className="py-2.5"
            >
              {isLoading ? 'Menyiapkan File...' : 'Unduh File Cadangan Terkini'}
            </Button>
          </div>

          {/* Option 2: Isolated Data Notice */}
          <AlertBanner
            variant="info"
            role="none"
            icon={<Server className="w-4 h-4" />}
            title={<>Aturan Pemulihan Server &amp; Hashing PBKDF2</>}
            className="p-3.5"
          >
            File cadangan ini sesuai dengan prinsip invarian sistem: data inventaris (barang, transaksi, kategori) dan akun pengguna disimpan dalam 2 file yang sepenuhnya terpisah.
          </AlertBanner>
        </>
      )}
    </>
  );

  if (embedded) {
    return (
      <div className="glass w-full flex flex-col rounded-3xl overflow-hidden text-slate-800 dark:text-slate-200">
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-inset)]">
          {headerTitleContent}
        </div>
        <div className="p-5 space-y-5">
          {bodySections}
        </div>
      </div>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      className="!max-w-2xl"
      closeOnBackdrop={false}
      closeOnEsc={false}
      labelledBy="data-restore-modal-title"
    >
      <ModalHeader onClose={onClose}>
        {headerTitleContent}
      </ModalHeader>

      <ModalBody className="space-y-5">
        {bodySections}
      </ModalBody>

      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          Tutup
        </Button>
      </ModalFooter>
    </Modal>
  );
};
