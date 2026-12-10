/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';
export type ModalLayer = 'base' | 'nested';

export interface ModalProps {
  isOpen?: boolean;
  onClose: () => void;
  size?: ModalSize;
  layer?: ModalLayer;
  closeOnBackdrop?: boolean;
  closeOnEsc?: boolean;
  labelledBy?: string;
  describedBy?: string;
  ariaLabel?: string;
  className?: string;
  children: React.ReactNode;
}

export interface ModalHeaderProps {
  children: React.ReactNode;
  onClose?: () => void;
  closeAriaLabel?: string;
  className?: string;
}

export interface ModalBodyProps {
  children: React.ReactNode;
  className?: string;
}

export interface ModalFooterProps {
  children: React.ReactNode;
  className?: string;
}

const MODAL_SIZE_CLASSES: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

const MODAL_LAYER_CLASSES: Record<ModalLayer, string> = {
  base: 'z-50',
  nested: 'z-[60]',
};

// Lacak tumpukan modal aktif agar tombol Esc hanya menutup modal teratas.
const openModalStack: string[] = [];

export const Modal: React.FC<ModalProps> = ({
  isOpen = true,
  onClose,
  size = 'md',
  layer = 'base',
  closeOnBackdrop = true,
  closeOnEsc = true,
  labelledBy,
  describedBy,
  ariaLabel,
  className = '',
  children,
}) => {
  const modalId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropPointerDownRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const closeOnEscRef = useRef(closeOnEsc);
  closeOnEscRef.current = closeOnEsc;

  useEffect(() => {
    if (!isOpen) return;

    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const hadOpenModal = openModalStack.length > 0;
    const previousBodyOverflow = !hadOpenModal ? document.body.style.overflow : '';
    if (!hadOpenModal) {
      document.body.style.overflow = 'hidden';
    }

    openModalStack.push(modalId);

    const panelEl = panelRef.current;
    if (panelEl) {
      const hasAutoFocus = Boolean(panelEl.querySelector('[autofocus]'));
      const focusAlreadyInside = panelEl.contains(document.activeElement);
      if (!hasAutoFocus && !focusAlreadyInside) {
        panelEl.focus({ preventScroll: true });
      }
    }

    const getFocusable = (): HTMLElement[] => {
      if (!panelEl) return [];
      const selector = [
        'a[href]',
        'button:not([disabled])',
        'input:not([disabled]):not([type="hidden"])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])',
      ].join(',');
      return Array.from(panelEl.querySelectorAll<HTMLElement>(selector)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (openModalStack[openModalStack.length - 1] !== modalId) return;

      if (e.key === 'Escape' && closeOnEscRef.current) {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && panelEl) {
        const focusables = getFocusable();
        if (focusables.length === 0) {
          e.preventDefault();
          panelEl.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || active === panelEl || !panelEl.contains(active)) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (active === last || !panelEl.contains(active)) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);

      const idx = openModalStack.lastIndexOf(modalId);
      if (idx !== -1) {
        openModalStack.splice(idx, 1);
      }

      if (openModalStack.length === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }

      if (previousFocus && previousFocus.isConnected) {
        const activeEl = document.activeElement;
        const shouldRestoreFocus =
          !activeEl ||
          activeEl === document.body ||
          Boolean(panelEl && panelEl.contains(activeEl));

        if (shouldRestoreFocus) {
          previousFocus.focus({ preventScroll: true });
        }
      }
    };
  }, [isOpen, modalId]);

  if (!isOpen) return null;

  const handleBackdropMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    backdropPointerDownRef.current = e.target === e.currentTarget;
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (closeOnBackdrop && backdropPointerDownRef.current && e.target === e.currentTarget) {
      onClose();
    }
    backdropPointerDownRef.current = false;
  };

  return (
    <div
      className={`fixed inset-0 ${MODAL_LAYER_CLASSES[layer]} flex items-center justify-center p-3 sm:p-4 overflow-y-auto ui-modal-backdrop backdrop-blur-xs`}
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-label={!labelledBy ? ariaLabel : undefined}
        tabIndex={-1}
        className={`ui-surface-modal ui-concentric rounded-3xl border border-[var(--color-border-default)] text-[var(--color-text-main)] w-full ${MODAL_SIZE_CLASSES[size]} max-h-[92vh] flex flex-col overflow-hidden my-auto focus:outline-none animate-in fade-in zoom-in-95 duration-200 ${className}`.trim()}
      >
        {children}
      </div>
    </div>
  );
};

export const ModalHeader: React.FC<ModalHeaderProps> = ({
  children,
  onClose,
  closeAriaLabel = 'Tutup',
  className = '',
}) => (
  <div
    className={`px-5 sm:px-6 py-4 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-inset)] flex items-center justify-between gap-3 shrink-0 ${className}`.trim()}
  >
    <div className="min-w-0 flex-1">{children}</div>
    {onClose && (
      <IconButton
        aria-label={closeAriaLabel}
        variant="ghost"
        size="sm"
        onClick={onClose}
        className="shrink-0"
      >
        <X className="w-5 h-5" />
      </IconButton>
    )}
  </div>
);

export const ModalBody: React.FC<ModalBodyProps> = ({ children, className = '' }) => (
  <div className={`ui-concentric flex-1 overflow-y-auto p-5 ${className}`.trim()}>
    {children}
  </div>
);

export const ModalFooter: React.FC<ModalFooterProps> = ({ children, className = '' }) => (
  <div
    className={`px-5 sm:px-6 py-3 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-inset)] flex items-center justify-end gap-2 shrink-0 ${className}`.trim()}
  >
    {children}
  </div>
);
