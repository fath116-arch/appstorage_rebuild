/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export type EmptyStateSize = 'sm' | 'md' | 'lg';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  size?: EmptyStateSize;
  className?: string;
}

const SIZE_CLASSES: Record<EmptyStateSize, { container: string; title: string; desc: string; iconWrap: string }> = {
  sm: {
    container: 'py-4 px-3 gap-1.5',
    title: 'text-xs font-semibold text-slate-700 dark:text-slate-200',
    desc: 'text-[11px] text-slate-500 dark:text-slate-400',
    iconWrap: 'text-slate-500 dark:text-slate-400 mb-0.5',
  },
  md: {
    container: 'py-8 px-4 gap-2',
    title: 'text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200',
    desc: 'text-xs text-slate-500 dark:text-slate-400',
    iconWrap: 'text-slate-500 dark:text-slate-400 mb-1',
  },
  lg: {
    container: 'py-12 px-6 gap-2.5',
    title: 'text-sm font-bold text-slate-800 dark:text-slate-200',
    desc: 'text-xs text-slate-500 dark:text-slate-400',
    iconWrap: 'text-slate-500 dark:text-slate-400 mb-1',
  },
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  size = 'md',
  className = '',
}) => {
  const styles = SIZE_CLASSES[size];

  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${styles.container} ${className}`.trim()}
    >
      {icon && (
        <div className={`flex items-center justify-center shrink-0 ${styles.iconWrap}`} aria-hidden="true">
          {icon}
        </div>
      )}
      {title && <div className={styles.title}>{title}</div>}
      {description && <div className={`${styles.desc} max-w-md leading-relaxed`}>{description}</div>}
      {action && <div className="mt-1.5 flex items-center justify-center gap-2">{action}</div>}
    </div>
  );
};
