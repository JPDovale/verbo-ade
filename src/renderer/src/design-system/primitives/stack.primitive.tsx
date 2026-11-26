import type { ReactElement, ReactNode } from 'react';

const DIRECTIONS = { column: 'flex-col', row: 'flex-row' } as const;
const GAPS = { none: 'gap-0', small: 'gap-2', medium: 'gap-4', large: 'gap-8' } as const;
const ALIGNMENTS = { start: 'items-start', center: 'items-center', end: 'items-end' } as const;

export interface StackProps {
  readonly children: ReactNode;
  readonly direction?: keyof typeof DIRECTIONS;
  readonly gap?: keyof typeof GAPS;
  readonly align?: keyof typeof ALIGNMENTS;
}

/** Filhos empilhados, com o espaço entre eles vindo da escala do tema. */
export function Stack({
  children,
  direction = 'column',
  gap = 'medium',
  align = 'center',
}: StackProps): ReactElement {
  return (
    <div className={`flex ${DIRECTIONS[direction]} ${GAPS[gap]} ${ALIGNMENTS[align]}`}>
      {children}
    </div>
  );
}
