/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useId } from 'react';

export interface FormFieldControlProps {
  id: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

export interface FormFieldProps {
  label?: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  rightLabelSlot?: React.ReactNode;
  pillLabel?: boolean;
  className?: string;
  labelClassName?: string;
  children:
    | React.ReactNode
    | ((controlProps: FormFieldControlProps) => React.ReactNode);
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  rightLabelSlot,
  pillLabel = true,
  className = '',
  labelClassName = '',
  children,
}) => {
  const generatedId = useId();
  const fieldId = htmlFor || `field-${generatedId}`;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [errorId, !error ? hintId : undefined]
    .filter(Boolean)
    .join(' ') || undefined;

  const hasError = Boolean(error);

  const renderedChildren =
    typeof children === 'function'
      ? children({
          id: fieldId,
          'aria-invalid': hasError ? true : undefined,
          'aria-describedby': describedBy,
        })
      : React.isValidElement<Record<string, unknown>>(children) &&
          typeof children.type !== 'string'
        ? React.cloneElement(children, {
            id: (children.props.id as string | undefined) ?? fieldId,
            'aria-invalid': hasError
              ? true
              : (children.props['aria-invalid'] as boolean | undefined),
            'aria-describedby':
              [children.props['aria-describedby'] as string | undefined, describedBy]
                .filter(Boolean)
                .join(' ') || undefined,
          })
        : children;

  return (
    <div className={`space-y-1.5 ${className}`.trim()}>
      {(label || rightLabelSlot) && (
        <div className="flex items-center justify-between gap-2">
          {label ? (
            <label
              htmlFor={fieldId}
              className={`block text-xs font-medium text-slate-700 dark:text-slate-300 ${
                pillLabel ? 'pl-4' : ''
              } ${labelClassName}`.trim()}
            >
              {label}
              {required && (
                <span className="text-rose-600 dark:text-[var(--color-danger-fg)] ml-0.5" aria-hidden="true">
                  *
                </span>
              )}
            </label>
          ) : (
            <span />
          )}
          {rightLabelSlot}
        </div>
      )}

      <div>{renderedChildren}</div>

      {hasError ? (
        <p
          id={errorId}
          role="alert"
          className={`text-xs font-medium text-rose-700 dark:text-[var(--color-danger-fg)] leading-snug ${
            pillLabel ? 'pl-4' : ''
          }`}
        >
          {error}
        </p>
      ) : hint ? (
        <p
          id={hintId}
          className={`text-xs text-slate-500 dark:text-slate-400 leading-snug ${
            pillLabel ? 'pl-4' : ''
          }`}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
};
