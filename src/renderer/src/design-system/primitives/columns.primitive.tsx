import type { ReactElement, ReactNode } from 'react';
import { HoverCard } from './hover-card.primitive';
import type { ChartTone, ProportionPart } from './proportion.primitive';

const TONES: Readonly<Record<ChartTone, string>> = {
  positive: 'fill-positive',
  danger: 'fill-danger',
  accent: 'fill-accent',
  info: 'fill-syntax-property',
  violet: 'fill-syntax-keyword',
  amber: 'fill-syntax-number',
  idle: 'fill-faint',
  track: 'fill-line-strong',
  none: 'fill-none',
};

/** A altura do desenho de cada coluna: os valores se medem nela, e o respiro entre partes também. */
const HEIGHT = 100;
const GAP = 2.5;

export interface Column {
  readonly key: string;
  /** As partes, de baixo para cima. */
  readonly parts: readonly ProportionPart[];
  /** O que a coluna mostra, com os números, para quem não a vê. */
  readonly label: string;
  /** O que aparece ao passar o mouse (ou com o foco). */
  readonly tip: ReactNode;
}

/** As partes de uma coluna já medidas: de baixo para cima, com o respiro entre elas. */
function stacked(parts: readonly ProportionPart[], scale: number) {
  const heights = parts.map((part) => Math.max(0, part.value) * scale);
  return parts.flatMap((part, index) => {
    const height = heights[index] ?? 0;
    if (height === 0) return [];
    const below = heights.slice(0, index).reduce((total, one) => total + one, 0);
    const gap = below === 0 ? 0 : GAP;
    return [
      {
        key: index,
        tone: part.tone,
        y: HEIGHT - below - height,
        height: Math.max(0.5, height - gap),
      },
    ];
  });
}

export interface ColumnsProps {
  readonly columns: readonly Column[];
  /** O nome do gráfico, para quem não o vê. */
  readonly label: string;
  /** O que fica embaixo, nas pontas do eixo (a primeira e a última data). */
  readonly start?: string | undefined;
  readonly end?: string | undefined;
  /** O valor do topo, escrito no canto (a coluna mais alta). */
  readonly top?: string | undefined;
}

/**
 * Um gráfico de colunas, cada uma dividida em partes empilhadas de baixo para cima, todas na mesma
 * escala (a mais alta encosta no topo). Passar o mouse ou focar uma coluna mostra o detalhe dela.
 */
export function Columns({ columns, label, start, end, top }: ColumnsProps): ReactElement {
  const sums = columns.map(({ parts }) =>
    parts.reduce((total, part) => total + Math.max(0, part.value), 0),
  );
  const peak = Math.max(1, ...sums);
  const scale = HEIGHT / peak;
  return (
    <figure aria-label={label} className="flex flex-col gap-1">
      {top && <figcaption className="text-tiny text-faint">{top}</figcaption>}
      <span className="flex h-24 items-stretch gap-0.5 border-b border-line">
        {columns.map((column) => (
          <HoverCard content={column.tip} key={column.key} layout="column">
            <button
              aria-label={column.label}
              className="flex h-full w-full justify-center rounded-sm outline-none hover:bg-line focus-visible:bg-line"
              type="button"
            >
              <svg
                aria-hidden
                className="h-full w-full max-w-6"
                preserveAspectRatio="none"
                viewBox={`0 0 10 ${String(HEIGHT)}`}
              >
                {stacked(column.parts, scale).map(({ key, tone, y, height }) => (
                  <rect className={TONES[tone]} height={height} key={key} width="10" y={y} />
                ))}
              </svg>
            </button>
          </HoverCard>
        ))}
      </span>
      {(start ?? end) && (
        <span className="flex justify-between gap-2 text-tiny text-faint">
          <span>{start}</span>
          <span>{end}</span>
        </span>
      )}
    </figure>
  );
}
