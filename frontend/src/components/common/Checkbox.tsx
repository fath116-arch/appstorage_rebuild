/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { Check, Minus } from 'lucide-react';

export type CheckboxSize = 'sm' | 'md';
export type CheckboxTone = 'emerald' | 'blue';

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  indeterminate?: boolean;
  size?: CheckboxSize;
  tone?: CheckboxTone;
  wrapperClassName?: string;
  labelClassName?: string;
  controlClassName?: string;
}

const BOX_SIZE_CLASS: Record<CheckboxSize, string> = {
  sm: 'h-3.5 w-3.5 rounded-[0.25rem]',
  md: 'h-4 w-4 rounded-[0.3125rem]',
};

const ICON_SIZE_CLASS: Record<CheckboxSize, string> = {
  sm: 'w-2.5 h-2.5 stroke-[3]',
  md: 'w-3 h-3 stroke-[3]',
};

const CHECKED_TONE_CLASS: Record<CheckboxTone, string> = {
  emerald:
    'peer-checked:bg-emerald-600 peer-checked:border-emerald-600 dark:peer-checked:bg-emerald-600 dark:peer-checked:border-emerald-500 peer-focus-visible:ring-emerald-500/40',
  blue:
    'peer-checked:bg-blue-600 peer-checked:border-blue-600 dark:peer-checked:bg-blue-500 dark:peer-checked:border-blue-400 peer-focus-visible:ring-blue-500/40',
};

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      label,
      description,
      indeterminate = false,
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
    forwardedRef
  ) => {
    const innerRef = useRef<HTMLInputElement>(null);
    useImperativeHandle(forwardedRef, () => innerRef.current as HTMLInputElement);

    useEffect(() => {
      if (innerRef.current) {
        innerRef.current.indeterminate = Boolean(indeterminate);
      }
    }, [indeterminate]);

    const hasText = Boolean(label || description);
    const isMarked = Boolean(checked || indeterminate);

    const activeClasses = isMarked
      ? tone === 'blue'
        ? 'bg-blue-600 border-blue-600 text-white dark:bg-blue-500 dark:border-blue-400'
        : 'bg-emerald-600 border-emerald-600 text-white dark:bg-emerald-600 dark:border-emerald-500'
      : 'bg-[var(--color-surface-input)] border-[var(--color-border-strong)] dark:border-[var(--color-border-default)] text-transparent [@media(hover:hover)_and_(pointer:fine)]:group-hover:border-emerald-500/70';

    return (
      <label
        className={`group relative inline-flex ${
          description ? 'items-start' : 'items-center'
        } ${hasText ? 'gap-2 min-h-[44px] sm:min-h-0' : 'justify-center'} ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        } select-none ${wrapperClassName}`}
      >
        {/* Perluas area sentuh ke minimal ~44px di mobile tanpa mengubah tinggi baris tabel padat */}
        {!hasText && (
          <span
            aria-hidden="true"
            className="absolute -inset-3.5 sm:inset-0"
          />
        )}

        <input
          ref={innerRef}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          className={`peer sr-only ${className}`}
          {...rest}
        />

        <span
          aria-hidden="true"
          className={`relative shrink-0 inline-flex items-center justify-center border transition-colors ${
            BOX_SIZE_CLASS[size]
          } ${description ? 'mt-0.5' : ''} ${activeClasses} ${
            CHECKED_TONE_CLASS[tone]
          } peer-focus-visible:outline-none peer-focus-visible:ring-2 ${
            disabled ? '' : ''
          } ${controlClassName}`}
        >
          {indeterminate ? (
            <Minus className={ICON_SIZE_CLASS[size]} />
          ) : (
            <Check className={ICON_SIZE_CLASS[size]} />
          )}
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

Checkbox.displayName = 'Checkbox';
