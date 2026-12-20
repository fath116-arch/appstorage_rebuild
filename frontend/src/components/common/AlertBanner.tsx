/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { IconButton } from './Button';

export type AlertBannerVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertBannerProps {
  variant?: AlertBannerVariant;
  title?: React.ReactNode;
  children: React.ReactNode;
  icon?: React.ReactNode | false;
  action?: React.ReactNode;
  onDismiss?: () => void;
  dismissAriaLabel?: string;
  role?: 'alert' | 'status' | 'none';
  ariaLive?: 'polite' | 'assertive' | 'off';
  className?: string;
}

const VARIANT_CLASSES: Record<AlertBannerVariant, string> = {
  info: 'bg-info-soft border-info-line text-info',
  success: 'bg-success-soft border-success-line text-success',
  warning: 'bg-warning-soft border-warning-line text-warning',
  danger: 'bg-danger-soft border-danger-line text-danger',
};

const DEFAULT_ICONS: Record<AlertBannerVariant, React.ReactNode> = {
  info: <Info className="w-4 h-4 shrink-0" />,
  success: <CheckCircle2 className="w-4 h-4 shrink-0" />,
  warning: <AlertTriangle className="w-4 h-4 shrink-0" />,
  danger: <AlertCircle className="w-4 h-4 shrink-0" />,
};

export const AlertBanner: React.FC<AlertBannerProps> = ({
  variant = 'info',
  title,
  children,
  icon,
  action,
  onDismiss,
  dismissAriaLabel = 'Tutup pesan',
  role,
  ariaLive,
  className = '',
}) => {
  const resolvedRole =
    role === 'none'
      ? undefined
      : role ?? (variant === 'danger' || variant === 'warning' ? 'alert' : 'status');

  const resolvedAriaLive =
    ariaLive !== undefined
      ? ariaLive
      : resolvedRole === 'status'
      ? 'polite'
      : undefined;

  const renderedIcon =
    icon === false ? null : icon !== undefined ? icon : DEFAULT_ICONS[variant];

  return (
    <div
      role={resolvedRole}
      aria-live={resolvedAriaLive}
      className={`rounded-[var(--radius-inner)] border p-3 text-xs flex items-start justify-between gap-2.5 ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        {renderedIcon && (
          <div className="shrink-0 mt-0.5" aria-hidden="true">
            {renderedIcon}
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          {title && <div className="font-semibold leading-snug">{title}</div>}
          <div className="leading-relaxed">{children}</div>
        </div>
      </div>

      {(action || onDismiss) && (
        <div className="flex items-center gap-2 shrink-0">
          {action}
          {onDismiss && (
            <IconButton
              variant="ghost"
              size="xs"
              onClick={onDismiss}
              aria-label={dismissAriaLabel}
              className="!text-current opacity-80 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-black/5 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-white/10 -my-1 -mr-1"
            >
              <X className="w-3.5 h-3.5" />
            </IconButton>
          )}
        </div>
      )}
    </div>
  );
};
