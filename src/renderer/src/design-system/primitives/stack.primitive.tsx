import type { ReactElement, ReactNode } from 'react';

const DIRECTIONS = { column: 'flex-col', row: 'flex-row' } as const;
const GAPS = {
  none: 'gap-0',
  hair: 'gap-0.5',
  tiny: 'gap-1',
  small: 'gap-2',
  medium: 'gap-4',
  large: 'gap-8',
} as const;
const ALIGNMENTS = {
  start: 'items-start',
  center: 'items-center',
  end: 'items-end',
  stretch: 'items-stretch',
} as const;

export interface StackProps {
  readonly children: ReactNode;
  readonly direction?: keyof typeof DIRECTIONS;
  readonly gap?: keyof typeof GAPS;
  readonly align?: keyof typeof ALIGNMENTS;
  /** Ocupa a largura que sobra na linha (um campo ao lado de um desenho). */
  readonly fill?: boolean;
  /** Quebra os filhos em mais linhas quando não cabem (as escolhas de formato e de cor). */
  readonly wrap?: boolean;
}

/** Filhos empilhados, com o espaço entre eles vindo da escala do tema. */
export function Stack({
  children,
  direction = 'column',
  gap = 'medium',
  align = 'center',
  fill = false,
  wrap = false,
}: StackProps): ReactElement {
  return (
    <div
      className={`flex ${DIRECTIONS[direction]} ${GAPS[gap]} ${ALIGNMENTS[align]}${fill ? ' min-w-0 flex-1' : ''}${wrap ? ' flex-wrap' : ''}`}
    >
      {children}
    </div>
  );
}
