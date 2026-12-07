/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'emerald'
  | 'emerald-soft'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'link'
  | 'danger'
  | 'danger-soft'
  | 'amber'
  | 'amber-soft'
  | 'warning'
  | 'info'
  | 'info-soft'
  | 'contrast';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export type IconButtonVariant =
  | 'ghost'
  | 'secondary'
  | 'outline'
  | 'danger'
  | 'danger-soft'
  | 'emerald-soft'
  | 'amber-soft'
  | 'info-soft';

export type IconButtonSize = 'xs' | 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  loading?: boolean;
  'aria-label': string;
}

const BASE_BUTTON_CLASSES =
  'inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:opacity-50 disabled:cursor-not-allowed';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-slate-900 dark:bg-emerald-600 text-white ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-slate-800 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-emerald-500',
  emerald:
    'bg-emerald-600 text-white ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-emerald-500',
  'emerald-soft':
    'bg-[var(--color-success-bg)] text-[var(--color-success-fg)] border border-[var(--color-success-border)] [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-[var(--color-success-hover)]',
  secondary:
    'bg-[var(--color-btn-secondary-bg)] text-[var(--color-btn-secondary-fg)] [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-[var(--color-btn-secondary-hover)]',
  outline:
    'bg-[var(--color-btn-outline-bg)] text-[var(--color-text-main)] border border-[var(--color-border-default)] [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-[var(--color-btn-outline-hover)]',
  ghost:
    'bg-transparent text-[var(--color-text-sub)] [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-[var(--color-btn-ghost-hover)] [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:text-[var(--color-text-main)]',
  link:
    'bg-transparent text-emerald-600 dark:text-emerald-400 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:underline',
  danger:
    'bg-rose-600 text-white ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-rose-500',
  'danger-soft':
    'bg-[var(--color-danger-bg)] text-[var(--color-danger-fg)] border border-[var(--color-danger-border)] [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-[var(--color-danger-hover)]',
  amber:
    'bg-amber-600 text-white ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-amber-500',
  'amber-soft':
    'bg-[var(--color-warning-bg)] text-[var(--color-warning-fg)] border border-[var(--color-warning-border)] [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-[var(--color-warning-hover)]',
  warning:
    'bg-amber-600 text-white ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-amber-500',
  info:
    'bg-cyan-600 text-white ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-cyan-500',
  'info-soft':
    'bg-[var(--color-info-bg)] text-[var(--color-info-fg)] border border-[var(--color-info-border)] [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-[var(--color-info-hover)]',
  contrast:
    'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:opacity-90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'px-2.5 py-1 text-[11px] gap-1',
  sm: 'px-3.5 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-xs gap-1.5',
  lg: 'px-5 py-3 text-sm gap-2',
};

const LINK_SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'px-1.5 py-0.5 text-[11px] gap-1',
  sm: 'px-2 py-1 text-xs gap-1',
  md: 'px-2.5 py-1 text-xs gap-1.5',
  lg: 'px-3 py-1.5 text-sm gap-2',
};

const ICON_SIZE_CLASSES: Record<IconButtonSize, string> = {
  xs: 'p-1',
  sm: 'p-1.5',
  md: 'p-2',
};

const SPINNER_SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-3.5 h-3.5',
  lg: 'w-4 h-4',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled = false,
      type = 'button',
      className = '',
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = disabled || loading;
    const sizeCls = variant === 'link' ? LINK_SIZE_CLASSES[size] : SIZE_CLASSES[size];

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`${BASE_BUTTON_CLASSES} ${VARIANT_CLASSES[variant]} ${sizeCls} ${
          fullWidth ? 'w-full' : ''
        } ${className}`.trim()}
        {...rest}
      >
        {loading ? (
          <Loader2
            className={`${SPINNER_SIZE_CLASSES[size]} animate-spin shrink-0`}
            aria-hidden="true"
          />
        ) : (
          leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
        )}
        {children}
        {!loading && rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      variant = 'ghost',
      size = 'sm',
      loading = false,
      disabled = false,
      type = 'button',
      className = '',
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`${BASE_BUTTON_CLASSES} ${VARIANT_CLASSES[variant]} ${ICON_SIZE_CLASSES[size]} ${className}`.trim()}
        {...rest}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          children
        )}
      </button>
    );
  }
);

IconButton.displayName = 'IconButton';
