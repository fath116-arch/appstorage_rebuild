/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useInventory } from '../context/InventoryContext';
import { downloadProjectZip, downloadJsonBackup } from '../utils/projectDownloader';
import { 
  X, 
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
import { Button, IconButton } from './common/Button';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
      <div className="ui-surface-modal rounded-3xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-600/50 flex items-center justify-between bg-slate-50 dark:bg-[#2c3648]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[0.75rem] bg-slate-900 dark:bg-[#3a465c] text-white flex items-center justify-center">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Unduh Kode Sumber &amp; Cadangan Data
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Unduh paket lengkap proyek untuk dijalankan di laptop atau server lokal Anda
              </p>
            </div>
          </div>
          <IconButton aria-label="Tutup" variant="ghost" size="sm" onClick={onClose}>
            <X className="w-5 h-5" />
          </IconButton>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          {/* Option 1: Full Source Code ZIP */}
          <div className="p-3.5 rounded-[0.75rem] border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] hover:border-slate-300 dark:hover:border-slate-500 transition-all ui-shadow-1 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[0.25rem] bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <FileCode className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Paket Lengkap Source Code (.ZIP)
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-[11px] leading-relaxed">
                    Berisi semua komponen React 19, TypeScript, Tailwind CSS, konfigurasi Vite, dokumentasi API, dan script siap jalan.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-600/40 flex items-center justify-between">
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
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
          <div className="p-3.5 rounded-[0.75rem] border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] hover:border-slate-300 dark:hover:border-slate-500 transition-all ui-shadow-1 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[0.25rem] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Cadangan Data Barang &amp; Mutasi (.JSON)
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-[11px] leading-relaxed">
                    Data terkini: {products.length} produk katalog, {transactions.length} riwayat mutasi masuk/keluar, dan catatan integrasi tiket saat ini.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-600/40 flex items-center justify-between">
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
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
          <div className="p-3.5 rounded-[0.75rem] border border-blue-200 dark:border-blue-700/50 bg-blue-50/50 dark:bg-blue-950/30 hover:border-blue-300 transition-all ui-shadow-1 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[0.25rem] bg-blue-500/20 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Cadangan Harian Otomatis Server</span>
                    <span className="font-mono text-[10px] bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-0.5 rounded-full">Otomatis 24 Jam</span>
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5 text-[11px] leading-relaxed">
                    Salinan cadangan harian terjadwal di server. Mengunduh data lengkap database MariaDB langsung dari server.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-blue-100 dark:border-blue-800/50 flex items-center justify-between">
              <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400">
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
          <div className="ui-surface-modal-sub p-3.5 rounded-[0.75rem] border border-slate-200 space-y-2.5">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              <span>Panduan Menjalankan di Komputer / Server Lokal:</span>
            </h4>
            <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <li>Ekstrak file <code className="bg-white dark:bg-[#2a3445] px-1 py-0.5 rounded-[0.25rem] border border-slate-200 dark:border-slate-600/60 font-mono">.zip</code> ke folder di komputer Anda.</li>
              <li>Buka terminal di folder tersebut lalu install dependensi:
                <pre className="mt-1 p-2 bg-slate-900 dark:bg-[#1b222c] text-emerald-400 rounded-[0.25rem] font-mono text-[11px]">npm install</pre>
              </li>
              <li>Jalankan server aplikasi:
                <pre className="mt-1 p-2 bg-slate-900 dark:bg-[#1b222c] text-emerald-400 rounded-[0.25rem] font-mono text-[11px]">npm run dev</pre>
              </li>
              <li>Buka browser di alamat: <code className="font-mono text-slate-800 dark:text-slate-200 font-bold">http://localhost:3000</code>.</li>
            </ol>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-600/50 bg-slate-50 dark:bg-[#2c3648] flex items-center justify-end">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
};
