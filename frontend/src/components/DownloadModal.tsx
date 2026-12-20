/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useInventory } from '../context/InventoryContext';
import { downloadProjectZip, downloadJsonBackup } from '../utils/projectDownloader';
import { 
  Download, 
  FileCode, 
  Database, 
  CheckCircle2, 
  Terminal, 
  ExternalLink,
  Layers,
  ArrowRight
} from 'lucide-react';

interface DownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

import { useAuth } from '../context/AuthContext';
import { Button } from './common/Button';
import { StatusPill } from './common/CardKit';
import { Modal, ModalBody, ModalFooter, ModalHeader } from './common/Modal';

export const DownloadModal: React.FC<DownloadModalProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const { 
    products, 
    jenisList, 
    transactions, 
    showToast,
  } = useInventory();
  const [isZipping, setIsZipping] = useState(false);

  if (!isOpen) return null;

  const handleDownloadZip = async () => {
    try {
      setIsZipping(true);
      showToast('Menyiapkan file ZIP aplikasi...', 'info');
      await downloadProjectZip({
        products,
        jenisList,
        transactions,
        currentUser: user
      });
      showToast('File ZIP aplikasi berhasil diunduh.', 'success');
    } catch (err) {
      console.error(err);
      showToast('File ZIP belum berhasil dibuat. Coba lagi.', 'error');
    } finally {
      setIsZipping(false);
    }
  };

  const handleDownloadBackup = () => {
    downloadJsonBackup({
      products,
      jenisList,
      transactions,
      currentUser: user
    });
    showToast('Cadangan database (JSON) berhasil diunduh.', 'success');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md" labelledBy="download-modal-title">
      <ModalHeader onClose={onClose}>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-[0.75rem] bg-slate-900 dark:bg-[var(--color-surface-modal-elevated)] text-white flex items-center justify-center shrink-0">
            <Download className="w-4 h-4" />
          </div>
          <div>
            <h2 id="download-modal-title" className="text-base font-semibold text-fg">
              Unduh Kode Sumber &amp; Cadangan Data
            </h2>
            <p className="text-xs text-fg-muted">
              Unduh paket lengkap proyek untuk dijalankan di laptop atau server lokal Anda
            </p>
          </div>
        </div>
      </ModalHeader>

      <ModalBody className="space-y-4 text-xs">
        {/* Option 1: Full Source Code ZIP */}
        <div className="p-3.5 rounded-[var(--radius-inner)] border border-line bg-card dark:bg-elevated hover:border-line-strong transition-all ui-shadow-1 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[0.25rem] bg-inset border border-line text-fg-muted flex items-center justify-center shrink-0">
                  <FileCode className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-fg">
                    Paket Lengkap Source Code (.ZIP)
                  </h3>
                  <p className="text-fg-muted mt-0.5 text-xs leading-relaxed">
                    Berisi semua komponen React 19, TypeScript, Tailwind CSS, konfigurasi Vite, dokumentasi API, dan script siap jalan.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-line/70 flex items-center justify-between">
              <span className="text-xs font-mono text-fg-muted">
                fieldops-it-inventory.zip
              </span>
              <Button
                variant="primary"
                size="md"
                loading={isZipping}
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={handleDownloadZip}
              >
                {isZipping ? 'Membundel...' : 'Unduh Kode Sumber (.ZIP)'}
              </Button>
            </div>
          </div>

          {/* Option 2: Database Backup JSON */}
          <div className="p-3.5 rounded-[var(--radius-inner)] border border-line bg-card dark:bg-elevated hover:border-line-strong transition-all ui-shadow-1 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[0.25rem] bg-inset border border-line text-fg-muted flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-fg">
                    Cadangan Data Barang &amp; Mutasi (.JSON)
                  </h3>
                  <p className="text-fg-muted mt-0.5 text-xs leading-relaxed">
                    Data terkini: {products.length} produk katalog, {transactions.length} riwayat mutasi masuk/keluar, dan catatan integrasi tiket saat ini.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-line/70 flex items-center justify-between">
              <span className="text-xs font-mono text-fg-muted">
                data-cadangan.json
              </span>
              <Button
                variant="outline"
                size="md"
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={handleDownloadBackup}
              >
                Unduh Cadangan Data (.JSON)
              </Button>
            </div>
          </div>

          {/* Option 3: Automated Server Backend Daily Backup (Express 5) */}
          <div className="p-3.5 rounded-[var(--radius-inner)] border border-[var(--color-info-border)] bg-info-soft hover:border-info transition-all ui-shadow-1 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[0.25rem] bg-card dark:bg-elevated border border-[var(--color-info-border)] text-info flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-fg flex items-center gap-2">
                    <span>Cadangan Harian Otomatis Server</span>
                    <StatusPill tone="info" size="xs" mono className="!font-normal">Otomatis 24 Jam</StatusPill>
                  </h3>
                  <p className="text-fg-sub mt-0.5 text-xs leading-relaxed">
                    Salinan cadangan harian terjadwal di server. Mengunduh data lengkap database MariaDB langsung dari server.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--color-info-border)]/70 flex items-center justify-between">
              <span className="text-xs font-mono text-info">
                /api/backup/download
              </span>
              <Button
                variant="secondary"
                size="md"
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={async () => {
                  try {
                    showToast('Mengunduh cadangan dari server...', 'info');
                    window.open('/api/backup/download', '_blank');
                    showToast('Cadangan dari server berhasil diunduh.', 'success');
                  } catch (err) {
                    showToast('Cadangan dari server belum terunduh. Coba lagi.', 'error');
                  }
                }}
              >
                Unduh Cadangan Server (.JSON)
              </Button>
            </div>
          </div>

        {/* How to run locally instructions */}
        <div className="ui-surface-modal-sub p-3.5 rounded-[var(--radius-inner)] border border-line space-y-2.5">
          <h4 className="font-semibold text-fg flex items-center gap-1.5">
            <Terminal className="w-4 h-4 text-fg-muted" />
            <span>Panduan Menjalankan di Komputer / Server Lokal:</span>
          </h4>
          <ol className="list-decimal list-inside space-y-1 text-xs text-fg-sub leading-relaxed">
            <li>Ekstrak file <code className="bg-card dark:bg-elevated px-1 py-0.5 rounded-[0.25rem] border border-line font-mono">.zip</code> ke folder di komputer Anda.</li>
            <li>Buka terminal di folder tersebut lalu install dependensi:
              <pre className="mt-1 p-2 bg-slate-900 dark:bg-[var(--color-surface-code)] text-emerald-400 rounded-[0.25rem] font-mono text-xs">npm install</pre>
            </li>
            <li>Jalankan server aplikasi:
              <pre className="mt-1 p-2 bg-slate-900 dark:bg-[var(--color-surface-code)] text-emerald-400 rounded-[0.25rem] font-mono text-xs">npm run dev</pre>
            </li>
            <li>Buka browser di alamat: <code className="font-mono text-fg font-semibold">http://localhost:3000</code>.</li>
          </ol>
        </div>
      </ModalBody>

      <ModalFooter>
        <Button variant="secondary" size="sm" onClick={onClose}>
          Tutup
        </Button>
      </ModalFooter>
    </Modal>
  );
};
