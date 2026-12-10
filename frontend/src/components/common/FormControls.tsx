/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export type FormControlSize = 'sm' | 'md';
export type TextareaRadius = 'inner' | 'modal' | 'card' | 'inset' | 'sm';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: FormControlSize;
  invalid?: boolean;
  mono?: boolean;
  ref?: React.Ref<HTMLInputElement>;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  size?: FormControlSize;
  invalid?: boolean;
  mono?: boolean;
  ref?: React.Ref<HTMLSelectElement>;
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  size?: FormControlSize;
  invalid?: boolean;
  mono?: boolean;
  radius?: TextareaRadius;
  ref?: React.Ref<HTMLTextAreaElement>;
}

const BASE_CONTROL_CLASSES =
  'w-full bg-[var(--color-surface-input)] text-[var(--color-text-main)] placeholder:text-[var(--color-text-muted)] border transition-colors focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed';

const NORMAL_BORDER_FOCUS_CLASSES =
  'border-[var(--color-border-default)] focus:border-emerald-600 dark:focus:border-emerald-400';

const INVALID_BORDER_FOCUS_CLASSES =
  'border-rose-600 dark:border-[var(--color-danger-fg)] focus:border-rose-700 dark:focus:border-rose-300';

const PILL_SIZE_CLASSES: Record<FormControlSize, string> = {
  sm: 'px-4 py-2 sm:py-1.5 text-base sm:text-xs min-h-[44px] sm:min-h-[32px]',
  md: 'px-4 py-2 text-base sm:text-xs min-h-[44px] sm:min-h-[36px]',
};

const TEXTAREA_SIZE_CLASSES: Record<FormControlSize, string> = {
  sm: 'px-3 py-2 sm:py-1.5 text-base sm:text-xs',
  md: 'px-3 py-2 text-base sm:text-xs',
};

const TEXTAREA_RADIUS_CLASSES: Record<TextareaRadius, string> = {
  inner: 'rounded-[max(0px,calc(var(--r-outer,2rem)-var(--r-pad,1.25rem)))]',
  modal: 'rounded-[1rem]',
  card: 'rounded-[0.75rem]',
  inset: 'rounded-[0.5rem]',
  sm: 'rounded-[0.25rem]',
};

export function Input({
  size = 'md',
  invalid,
  mono = false,
  className = '',
  ref,
  'aria-invalid': ariaInvalid,
  ...rest
}: InputProps) {
  const isInvalid = Boolean(invalid || ariaInvalid === true || ariaInvalid === 'true');
  const resolvedAriaInvalid = invalid ? true : ariaInvalid;

  return (
    <input
      ref={ref}
      aria-invalid={resolvedAriaInvalid}
      className={`${BASE_CONTROL_CLASSES} ${
        isInvalid ? INVALID_BORDER_FOCUS_CLASSES : NORMAL_BORDER_FOCUS_CLASSES
      } ${PILL_SIZE_CLASSES[size]} rounded-full ${mono ? 'font-mono' : ''} ${className}`.trim()}
      {...rest}
    />
  );
}

export function Select({
  size = 'md',
  invalid,
  mono = false,
  className = '',
  children,
  ref,
  'aria-invalid': ariaInvalid,
  ...rest
}: SelectProps) {
  const isInvalid = Boolean(invalid || ariaInvalid === true || ariaInvalid === 'true');
  const resolvedAriaInvalid = invalid ? true : ariaInvalid;

  return (
    <select
      ref={ref}
      aria-invalid={resolvedAriaInvalid}
      className={`${BASE_CONTROL_CLASSES} ${
        isInvalid ? INVALID_BORDER_FOCUS_CLASSES : NORMAL_BORDER_FOCUS_CLASSES
      } ${PILL_SIZE_CLASSES[size]} rounded-full ${mono ? 'font-mono' : ''} ${className}`.trim()}
      {...rest}
    >
      {children}
    </select>
  );
}

export function Textarea({
  size = 'md',
  invalid,
  mono = false,
  radius = 'inner',
  className = '',
  ref,
  'aria-invalid': ariaInvalid,
  ...rest
}: TextareaProps) {
  const isInvalid = Boolean(invalid || ariaInvalid === true || ariaInvalid === 'true');
  const resolvedAriaInvalid = invalid ? true : ariaInvalid;

  return (
    <textarea
      ref={ref}
      aria-invalid={resolvedAriaInvalid}
      className={`${BASE_CONTROL_CLASSES} ${
        isInvalid ? INVALID_BORDER_FOCUS_CLASSES : NORMAL_BORDER_FOCUS_CLASSES
      } ${TEXTAREA_SIZE_CLASSES[size]} ${TEXTAREA_RADIUS_CLASSES[radius]} ${
        mono ? 'font-mono' : ''
      } ${className}`.trim()}
      {...rest}
    />
  );
}
