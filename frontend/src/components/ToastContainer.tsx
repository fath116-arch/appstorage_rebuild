/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useToast } from '../context/ToastContext';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { IconButton } from './common/Button';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto p-3.5 rounded-2xl ui-shadow-4 border flex items-start gap-2.5 text-xs animate-in slide-in-from-bottom-5 duration-200 ${
              isSuccess
                ? 'bg-slate-900 dark:bg-[var(--color-surface-toast)] text-white dark:text-slate-100 border-slate-700/70 dark:border-[var(--color-border-default)]'
                : isError
                ? 'bg-rose-900 dark:bg-rose-950 text-white dark:text-rose-100 border-rose-800 dark:border-[var(--color-danger-border)]'
                : 'bg-white dark:bg-[var(--color-surface-toast)] text-slate-900 dark:text-slate-100 border-slate-200 dark:border-[var(--color-border-default)]'
            }`}
          >
            {isSuccess ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : isError ? (
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-blue-500 dark:text-blue-400 shrink-0 mt-0.5" />
            )}

            <div className="flex-1 font-medium leading-relaxed">
              {toast.message}
            </div>

            <IconButton
              size="xs"
              onClick={() => removeToast(toast.id)}
              aria-label="Tutup notifikasi"
              className={`-mr-1 ${
                isSuccess || isError
                  ? '!text-white/75 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-white [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-white/10'
                  : ''
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </IconButton>
          </div>
        );
      })}
    </div>
  );
};
