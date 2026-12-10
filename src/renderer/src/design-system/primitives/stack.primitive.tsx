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
/**
 * Com a linha entre os filhos (empilhados), embaixo de cada um menos o último: antes dela, o mesmo
 * espaço que há depois, para ela ficar no meio.
 */
const DIVIDED = {
  none: 'divide-y divide-line',
  hair: 'divide-y divide-line *:not-last:pb-0.5',
  tiny: 'divide-y divide-line *:not-last:pb-1',
  small: 'divide-y divide-line *:not-last:pb-2',
  medium: 'divide-y divide-line *:not-last:pb-4',
  large: 'divide-y divide-line *:not-last:pb-8',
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
  /**
   * Encolhe quando não cabe, sem crescer além do que tem (a marca e a faixa de contextos na barra de
   * título, que deixam o resto para quem empurra os controles).
   */
  readonly shrink?: boolean;
  /** Quebra os filhos em mais linhas quando não cabem (as escolhas de formato e de cor). */
  readonly wrap?: boolean;
  /** Uma linha entre os filhos empilhados (em coluna), no meio do espaço (as janelas de vários agentes). */
  readonly divided?: boolean;
}

/** Como a pilha ocupa a largura: a que sobra, só encolhendo, ou a dos filhos. */
const WIDTHS = { fill: ' min-w-0 flex-1', shrink: ' min-w-0', natural: '' } as const;

/** A largura pelas props: `fill` vale sobre `shrink`. */
function widthOf(fill: boolean, shrink: boolean): keyof typeof WIDTHS {
  if (fill) return 'fill';
  return shrink ? 'shrink' : 'natural';
}

/** Filhos empilhados, com o espaço entre eles vindo da escala do tema. */
export function Stack({
  children,
  direction = 'column',
  gap = 'medium',
  align = 'center',
  fill = false,
  shrink = false,
  wrap = false,
  divided,
}: StackProps): ReactElement {
  const width = widthOf(fill, shrink);
  return (
    <div
      className={`flex ${DIRECTIONS[direction]} ${GAPS[gap]} ${ALIGNMENTS[align]}${WIDTHS[width]}${wrap ? ' flex-wrap' : ''}${divided === true ? ` ${DIVIDED[gap]}` : ''}`}
    >
      {children}
    </div>
  );
}
