/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export type RadioSize = 'sm' | 'md';
export type RadioTone = 'emerald' | 'rose';

export interface RadioProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  size?: RadioSize;
  tone?: RadioTone;
  wrapperClassName?: string;
  labelClassName?: string;
  controlClassName?: string;
}

const CIRCLE_SIZE_CLASS: Record<RadioSize, string> = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
};

const DOT_SIZE_CLASS: Record<RadioSize, string> = {
  sm: 'h-1.5 w-1.5',
  md: 'h-2 w-2',
};

export const Radio = React.forwardRef<HTMLInputElement, RadioProps>(
  (
    {
      label,
      description,
      size = 'md',
      tone = 'emerald',
      checked,
      disabled,
      className = '',
      wrapperClassName = '',
      labelClassName = '',
      controlClassName = '',
      ...rest
    },
    ref
  ) => {
    const hasText = Boolean(label || description);
    const isChecked = Boolean(checked);

    const activeRingClass = isChecked
      ? tone === 'rose'
        ? 'border-rose-600 bg-rose-600 dark:border-rose-400 dark:bg-rose-500'
        : 'border-emerald-600 bg-emerald-600 dark:border-emerald-500 dark:bg-emerald-600'
      : 'border-[var(--color-border-strong)] dark:border-[var(--color-border-default)] bg-[var(--color-surface-input)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:border-emerald-500/70';

    const focusRingClass =
      tone === 'rose'
        ? 'peer-focus-visible:ring-rose-500/40'
        : 'peer-focus-visible:ring-emerald-500/40';

    return (
      <label
        className={`group relative inline-flex ${
          description ? 'items-start' : 'items-center'
        } ${hasText ? 'gap-2 min-h-[44px] sm:min-h-0' : 'justify-center'} ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        } select-none ${wrapperClassName}`}
      >
        {!hasText && (
          <span
            aria-hidden="true"
            className="absolute -inset-3.5 sm:inset-0"
          />
        )}

        <input
          ref={ref}
          type="radio"
          checked={checked}
          disabled={disabled}
          className={`peer sr-only ${className}`}
          {...rest}
        />

        <span
          aria-hidden="true"
          className={`relative shrink-0 inline-flex items-center justify-center rounded-full border transition-colors ${
            CIRCLE_SIZE_CLASS[size]
          } ${description ? 'mt-0.5' : ''} ${activeRingClass} ${focusRingClass} peer-focus-visible:outline-none peer-focus-visible:ring-2 ${controlClassName}`}
        >
          <span
            className={`rounded-full bg-white transition-transform ${
              DOT_SIZE_CLASS[size]
            } ${isChecked ? 'scale-100' : 'scale-0'}`}
          />
        </span>

        {hasText && (
          <span className={`min-w-0 ${labelClassName}`}>
            {label && (
              <span className="block text-[inherit] leading-snug">{label}</span>
            )}
            {description && (
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                {description}
              </span>
            )}
          </span>
        )}
      </label>
    );
  }
);

Radio.displayName = 'Radio';
