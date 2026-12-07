/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { 
  Download, 
  Smartphone, 
  WifiOff, 
  X, 
  Share
} from 'lucide-react';
import { Button, IconButton } from './common/Button';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isOnline, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  return (
    <>
      <div className="flex items-center gap-2">
        {/* Offline Cache Ready Badge */}
        {!isOnline && (
          <span 
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
            title="Aplikasi berjalan offline dengan cache lokal Service Worker"
          >
            <WifiOff className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Offline Mode</span>
          </span>
        )}

        {/* PWA Install Button */}
        {isInstallable && (
          <Button
            variant="primary"
            size="sm"
            onClick={install}
            leftIcon={<Download className="w-3.5 h-3.5" />}
            className="font-bold animate-pulse"
            title="Pasang FieldOps IT di HP / PC sebagai Aplikasi PWA Native"
          >
            Install App
          </Button>
        )}

        {/* iOS PWA Guide Trigger */}
        {isIOS && !isInstalled && (
          <Button
            variant="outline"
            size="xs"
            onClick={() => setShowIOSGuide(true)}
            leftIcon={<Smartphone className="w-3.5 h-3.5 text-blue-500" />}
            className="text-xs ui-shadow-1"
          >
            <span className="hidden sm:inline">Install iOS</span>
          </Button>
        )}
      </div>

      {/* iOS Modal Guide */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
          <div className="ui-surface-modal rounded-3xl p-5 max-w-sm w-full border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-500" />
                <span>Pasang di iPhone / iPad</span>
              </h3>
              <IconButton
                size="xs"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </IconButton>
            </div>

            <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2.5 list-decimal list-inside">
              <li>Buka website ini menggunakan browser <strong>Safari</strong>.</li>
              <li>Ketuk tombol <Share className="w-3.5 h-3.5 inline text-blue-500 mx-1" /> <strong>Bagikan (Share)</strong> di bagian bawah Safari.</li>
              <li>Pilih menu <strong>"Tambah ke Layar Utama"</strong> (Add to Home Screen).</li>
              <li>Ketuk <strong>Tambah</strong> di sudut kanan atas.</li>
            </ol>

            <Button
              variant="secondary"
              fullWidth
              onClick={() => setShowIOSGuide(false)}
              className="font-bold"
            >
              Mengerti
            </Button>
          </div>
        </div>
      )}
    </>
  );
};
