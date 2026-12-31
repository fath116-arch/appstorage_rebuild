/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export type FormControlSize = 'sm' | 'md';
export type TextareaRadius = 'inner' | 'modal' | 'card' | 'inset' | 'sm';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: FormControlSize;
  invalid?: boolean;
  mono?: boolean;
  ref?: React.Ref<HTMLInputElement>;
}

export interface PasswordInputProps extends Omit<InputProps, 'type'> {
  wrapperClassName?: string;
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
  'w-full bg-input text-fg placeholder:text-fg-muted border transition-colors focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed';

const NORMAL_BORDER_FOCUS_CLASSES =
  'border-line focus:border-accent-strong dark:focus:border-accent';

const INVALID_BORDER_FOCUS_CLASSES =
  'border-danger focus:border-rose-700 dark:focus:border-rose-300';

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
export function PasswordInput({
  size = 'md',
  className = '',
  wrapperClassName = '',
  disabled,
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi';
  const iconSizeClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const rightPaddingClass = size === 'sm' ? 'pr-9' : 'pr-11';
  const buttonSizeClass = size === 'sm' ? 'w-7 h-7 right-1.5' : 'w-8 h-8 right-2';

  return (
    <div className={`relative ${wrapperClassName}`.trim()}>
      <Input
        type={visible ? 'text' : 'password'}
        size={size}
        disabled={disabled}
        className={`${rightPaddingClass} ${className}`.trim()}
        {...rest}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setVisible((prev) => !prev)}
        aria-label={toggleLabel}
        aria-pressed={visible}
        title={toggleLabel}
        className={`absolute ${buttonSizeClass} top-1/2 -translate-y-1/2 flex items-center justify-center rounded-full text-fg-muted hover:text-fg hover:bg-control/60 transition duration-150 enabled:active:shadow-soft-pressed cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        {visible ? (
          <EyeOff className={iconSizeClass} aria-hidden="true" />
        ) : (
          <Eye className={iconSizeClass} aria-hidden="true" />
        )}
      </button>
    </div>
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
