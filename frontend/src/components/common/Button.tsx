/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Spinner, type SpinnerSize } from './Spinner';

export type ButtonVariant =
  | 'primary'
  | 'accent'
  | 'accent-soft'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'link'
  | 'danger'
  | 'danger-soft'
  | 'warning'
  | 'warning-soft'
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
  | 'accent-soft'
  | 'warning-soft'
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
  'inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap shrink-0 transition duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page disabled:opacity-50 disabled:cursor-not-allowed';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-cta text-on-cta ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-cta-hover enabled:active:shadow-press-solid',
  accent:
    'bg-accent-solid text-on-solid ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-accent-solid-hover enabled:active:shadow-press-solid',
  'accent-soft':
    'bg-success-soft text-success border border-success-line [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-success-hover enabled:active:shadow-soft-pressed',
  secondary:
    'bg-btn-secondary-bg text-btn-secondary-fg [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-btn-secondary-hover enabled:active:shadow-soft-pressed',
  outline:
    'bg-btn-outline-bg text-fg border border-line [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-btn-outline-hover enabled:active:shadow-soft-pressed',
  ghost:
    'bg-transparent text-fg-sub [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-btn-ghost-hover [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:text-fg enabled:active:shadow-soft-pressed',
  link:
    'bg-transparent text-accent-text [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:underline',
  danger:
    'bg-danger-solid text-on-solid ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-danger-solid-hover enabled:active:shadow-press-solid',
  'danger-soft':
    'bg-danger-soft text-danger border border-danger-line [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-danger-hover enabled:active:shadow-soft-pressed',
  warning:
    'bg-warning-solid text-on-solid ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-warning-solid-hover enabled:active:shadow-press-solid',
  'warning-soft':
    'bg-warning-soft text-warning border border-warning-line [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-warning-hover enabled:active:shadow-soft-pressed',
  info:
    'bg-info-solid text-on-solid ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-info-solid-hover enabled:active:shadow-press-solid',
  'info-soft':
    'bg-info-soft text-info border border-info-line [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-info-hover enabled:active:shadow-soft-pressed',
  contrast:
    'bg-inverse text-on-inverse ui-shadow-1 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:opacity-90 enabled:active:shadow-press-solid',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs gap-1 min-h-[44px] sm:min-h-[28px]',
  sm: 'px-3.5 py-1.5 text-xs gap-1.5 min-h-[44px] sm:min-h-[32px]',
  md: 'px-4 py-2 text-xs gap-1.5 min-h-[44px] sm:min-h-[36px]',
  lg: 'px-5 py-3 text-sm gap-2 min-h-[44px]',
};

const LINK_SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'px-2 py-1 sm:px-1.5 sm:py-0.5 text-xs gap-1 min-h-[44px] sm:min-h-0',
  sm: 'px-2 py-1 text-xs gap-1 min-h-[44px] sm:min-h-0',
  md: 'px-2.5 py-1 text-xs gap-1.5 min-h-[44px] sm:min-h-0',
  lg: 'px-3 py-1.5 text-sm gap-2 min-h-[44px] sm:min-h-0',
};

const ICON_SIZE_CLASSES: Record<IconButtonSize, string> = {
  xs: 'p-1 min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px]',
  sm: 'p-1.5 min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px]',
  md: 'p-2 min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px]',
};

const SPINNER_SIZES: Record<ButtonSize, SpinnerSize> = {
  xs: 'xs',
  sm: 'sm',
  md: 'sm',
  lg: 'md',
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
          <Spinner size={SPINNER_SIZES[size]} label="" />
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
          <Spinner size="md" label="" />
        ) : (
          children
        )}
      </button>
    );
  }
);

IconButton.displayName = 'IconButton';
