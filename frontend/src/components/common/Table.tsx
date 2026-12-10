/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext } from 'react';

export type TableSize = 'sm' | 'md';
export type TableAlign = 'left' | 'center' | 'right';

const TableSizeContext = createContext<TableSize>('md');

const CELL_PADDING_CLASSES: Record<TableSize, string> = {
  sm: 'py-2 px-3',
  md: 'py-2.5 px-3.5',
};

const ALIGN_CLASSES: Record<TableAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

export interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  size?: TableSize;
  framed?: boolean;
  scrollClassName?: string;
}

export const Table = React.forwardRef<HTMLTableElement, TableProps>(
  (
    {
      size = 'md',
      framed = false,
      scrollClassName = '',
      className = '',
      children,
      ...rest
    },
    ref
  ) => {
    const tableElement = (
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabel data, gunakan tombol panah untuk menggulir ke samping"
        className={`overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/60 dark:focus-visible:ring-emerald-400/60 rounded-[inherit] ${scrollClassName}`.trim()}
      >
        <table
          ref={ref}
          className={`w-full text-left border-collapse text-xs ${className}`.trim()}
          {...rest}
        >
          {children}
        </table>
      </div>
    );

    return (
      <TableSizeContext.Provider value={size}>
        {framed ? (
          <div className="border border-[var(--color-border-default)] rounded-[var(--radius-inner)] overflow-hidden">
            {tableElement}
          </div>
        ) : (
          tableElement
        )}
      </TableSizeContext.Provider>
    );
  }
);

Table.displayName = 'Table';

export interface THeadProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  sticky?: boolean;
}

export const THead = React.forwardRef<HTMLTableSectionElement, THeadProps>(
  ({ sticky = false, className = '', children, ...rest }, ref) => (
    <thead
      ref={ref}
      className={`bg-[var(--color-surface-inset)] border-b border-[var(--color-border-subtle)] text-[var(--color-text-sub)] font-semibold ${
        sticky ? 'sticky top-0 z-10' : ''
      } ${className}`.trim()}
      {...rest}
    >
      {children}
    </thead>
  )
);

THead.displayName = 'THead';

export interface TBodyProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  divided?: boolean;
}

export const TBody = React.forwardRef<HTMLTableSectionElement, TBodyProps>(
  ({ divided = true, className = '', children, ...rest }, ref) => (
    <tbody
      ref={ref}
      className={`${divided ? 'divide-y divide-[var(--color-border-subtle)]' : ''} ${className}`.trim()}
      {...rest}
    >
      {children}
    </tbody>
  )
);

TBody.displayName = 'TBody';

export interface TrProps extends React.HTMLAttributes<HTMLTableRowElement> {
  interactive?: boolean;
  hoverable?: boolean;
  selected?: boolean;
}

export const Tr = React.forwardRef<HTMLTableRowElement, TrProps>(
  (
    {
      interactive = false,
      hoverable = true,
      selected = false,
      className = '',
      children,
      ...rest
    },
    ref
  ) => {
    const stateClasses = selected
      ? 'bg-emerald-500/10 dark:bg-emerald-400/12'
      : hoverable || interactive
      ? '[@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)]'
      : '';

    return (
      <tr
        ref={ref}
        className={`transition-colors ${stateClasses} ${
          interactive ? 'cursor-pointer' : ''
        } ${className}`.trim()}
        {...rest}
      >
        {children}
      </tr>
    );
  }
);

Tr.displayName = 'Tr';

export interface ThProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  align?: TableAlign;
  nowrap?: boolean;
}

export const Th = React.forwardRef<HTMLTableCellElement, ThProps>(
  ({ align = 'left', nowrap = false, className = '', children, ...rest }, ref) => {
    const size = useContext(TableSizeContext);
    return (
      <th
        ref={ref}
        className={`${CELL_PADDING_CLASSES[size]} ${ALIGN_CLASSES[align]} ${
          nowrap ? 'whitespace-nowrap' : ''
        } ${className}`.trim()}
        {...rest}
      >
        {children}
      </th>
    );
  }
);

Th.displayName = 'Th';

export interface TdProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  align?: TableAlign;
  mono?: boolean;
  nowrap?: boolean;
}

export const Td = React.forwardRef<HTMLTableCellElement, TdProps>(
  ({ align = 'left', mono = false, nowrap = false, className = '', children, ...rest }, ref) => {
    const size = useContext(TableSizeContext);
    return (
      <td
        ref={ref}
        className={`${CELL_PADDING_CLASSES[size]} ${ALIGN_CLASSES[align]} ${
          mono ? 'font-mono tabular-nums' : ''
        } ${nowrap ? 'whitespace-nowrap' : ''} ${className}`.trim()}
        {...rest}
      >
        {children}
      </td>
    );
  }
);

Td.displayName = 'Td';
