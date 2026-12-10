/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export type SwitchSize = 'sm' | 'md';

export interface SwitchProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  statusText?: React.ReactNode;
  statusTextClassName?: string;
  size?: SwitchSize;
  wrapperClassName?: string;
}

const TRACK_SIZE_CLASS: Record<SwitchSize, string> = {
  sm: 'w-9 h-5',
  md: 'w-11 h-6',
};

const THUMB_SIZE_CLASS: Record<SwitchSize, string> = {
  sm: 'h-4 w-4 top-[1px] left-[1px]',
  md: 'h-5 w-5 top-[1px] left-[1px]',
};

const THUMB_TRANSLATE_CLASS: Record<SwitchSize, string> = {
  sm: 'translate-x-4',
  md: 'translate-x-5',
};

export const Switch = React.forwardRef<HTMLInputElement, SwitchProps>(
  (
    {
      label,
      description,
      statusText,
      statusTextClassName = '',
      size = 'md',
      checked,
      disabled,
      className = '',
      wrapperClassName = '',
      ...rest
    },
    ref
  ) => {
    const isChecked = Boolean(checked);

    return (
      <label
        className={`group relative inline-flex items-center gap-2.5 min-h-[44px] sm:min-h-0 ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        } select-none ${wrapperClassName}`}
      >
        {(label || description) && (
          <span className="min-w-0 flex-1">
            {label && (
              <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                {label}
              </span>
            )}
            {description && (
              <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {description}
              </span>
            )}
          </span>
        )}

        <span className="relative inline-flex items-center shrink-0">
          <input
            ref={ref}
            type="checkbox"
            role="switch"
            aria-checked={isChecked}
            checked={checked}
            disabled={disabled}
            className={`peer sr-only ${className}`}
            {...rest}
          />

          <span
            aria-hidden="true"
            className={`relative inline-block rounded-full border transition-colors ${
              TRACK_SIZE_CLASS[size]
            } ${
              isChecked
                ? 'bg-emerald-600 border-emerald-600 dark:bg-emerald-600 dark:border-emerald-500'
                : 'bg-slate-200 dark:bg-[var(--color-surface-elevated)] border-[var(--color-border-default)] dark:border-[var(--color-border-subtle)]'
            } peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500/45`}
          >
            <span
              className={`absolute rounded-full bg-white ui-shadow-1 transition-transform ${
                THUMB_SIZE_CLASS[size]
              } ${isChecked ? THUMB_TRANSLATE_CLASS[size] : 'translate-x-0'}`}
            />
          </span>
        </span>

        {statusText !== undefined && (
          <span
            className={`font-mono text-xs font-semibold ${
              statusTextClassName || 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {statusText}
          </span>
        )}
      </label>
    );
  }
);

Switch.displayName = 'Switch';
