/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export type CardVariant = 'default' | 'inset' | 'flat';
export type CardPadding = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface CardOwnProps<T extends React.ElementType = 'div'> {
  as?: T;
  variant?: CardVariant;
  padding?: CardPadding;
  interactive?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export type CardProps<T extends React.ElementType = 'div'> = CardOwnProps<T> &
  Omit<React.ComponentPropsWithoutRef<T>, keyof CardOwnProps<T>>;

export type CardInsetProps<T extends React.ElementType = 'div'> = Omit<CardProps<T>, 'variant'>;

const CARD_VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'glass',
  inset: 'ui-inset',
  flat: 'ui-concentric bg-[var(--color-surface-card)] border border-[var(--color-border-subtle)] rounded-[var(--radius-card)]',
};

const CARD_PADDING_CLASSES: Record<CardPadding, string> = {
  none: '',
  xs: 'p-3',
  sm: 'p-3.5',
  md: 'p-4',
  lg: 'p-5',
  xl: 'p-5 sm:p-6',
};

const INTERACTIVE_CLASSES =
  'ui-card-interactive [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5';

function CardInner<T extends React.ElementType = 'div'>(
  {
    as,
    variant = 'default',
    padding,
    interactive = false,
    className = '',
    children,
    ...rest
  }: CardProps<T>,
  ref: React.ForwardedRef<unknown>
) {
  const Component = (as || 'div') as React.ElementType;
  const resolvedPadding: CardPadding = padding ?? (variant === 'inset' ? 'md' : 'lg');

  const classes = [
    CARD_VARIANT_CLASSES[variant],
    CARD_PADDING_CLASSES[resolvedPadding],
    interactive ? INTERACTIVE_CLASSES : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  return (
    <Component ref={ref} className={classes} {...rest}>
      {children}
    </Component>
  );
}

export const Card = React.forwardRef(CardInner) as <T extends React.ElementType = 'div'>(
  props: CardProps<T> & { ref?: React.ComponentPropsWithRef<T>['ref'] }
) => React.ReactElement | null;

function CardInsetInner<T extends React.ElementType = 'div'>(
  props: CardInsetProps<T>,
  ref: React.ForwardedRef<unknown>
) {
  const { padding = 'md', ...rest } = props as Omit<CardOwnProps<T>, 'variant'> & Record<string, unknown>;
  return React.createElement(Card as React.ElementType, {
    ref,
    variant: 'inset',
    padding,
    ...rest,
  });
}

export const CardInset = React.forwardRef(CardInsetInner) as <T extends React.ElementType = 'div'>(
  props: CardInsetProps<T> & { ref?: React.ComponentPropsWithRef<T>['ref'] }
) => React.ReactElement | null;
