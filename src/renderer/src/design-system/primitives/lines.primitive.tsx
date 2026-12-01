import type { ReactElement, ReactNode } from 'react';
import { HoverCard } from './hover-card.primitive';

/** As cores das séries (as mesmas da legenda, no Dot). */
const STROKES = {
  info: 'stroke-syntax-property',
  amber: 'stroke-syntax-number',
  violet: 'stroke-syntax-keyword',
  positive: 'stroke-positive',
  accent: 'stroke-accent',
  danger: 'stroke-danger',
} as const;

type LineTone = keyof typeof STROKES;

/** A altura do desenho, com uma folga em cima e embaixo para os pontos não serem cortados. */
const HEIGHT = 100;
const PAD = 6;

interface LineSeries {
  readonly key: string;
  readonly tone: LineTone;
  /** Um valor por ponto do eixo, na ordem dele. */
  readonly values: readonly number[];
}

interface LinePoint {
  readonly key: string;
  /** O que o ponto mostra, com os números, para quem não o vê. */
  readonly label: string;
  /** O que aparece ao passar o mouse (ou com o foco). */
  readonly tip: ReactNode;
}

export interface LinesProps {
  /** Os pontos do eixo, da esquerda para a direita (cada série tem um valor em cada um). */
  readonly points: readonly LinePoint[];
  readonly series: readonly LineSeries[];
  /** O nome do gráfico, para quem não o vê. */
  readonly label: string;
  /** O valor do topo, escrito no canto (o maior de todos). */
  readonly top?: string | undefined;
}

/** Onde cada valor fica no desenho: no centro da faixa do ponto, na mesma escala para todas as séries. */
function placed(values: readonly number[], count: number, peak: number) {
  return values.map((value, index) => ({
    x: ((index + 0.5) / count) * 100,
    y: PAD + (HEIGHT - 2 * PAD) * (1 - Math.max(0, value) / peak),
  }));
}

/**
 * Um gráfico de linhas: cada série é uma linha com um ponto em cada valor, todas na mesma escala (o
 * maior encosta no topo). Cada ponto do eixo é uma faixa que, com o mouse ou o foco, acende e mostra
 * o detalhe dele.
 */
export function Lines({ points, series, label, top }: LinesProps): ReactElement {
  const peak = Math.max(1, ...series.flatMap((one) => one.values));
  return (
    <figure aria-label={label} className="flex flex-col gap-1">
      {top && <figcaption className="text-tiny text-faint">{top}</figcaption>}
      <span className="relative flex h-24 items-stretch border-b border-line">
        {points.map((point) => (
          <HoverCard content={point.tip} key={point.key} layout="column">
            <button
              aria-label={point.label}
              className="h-full w-full rounded-sm outline-none hover:bg-line focus-visible:bg-line"
              type="button"
            />
          </HoverCard>
        ))}
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
          preserveAspectRatio="none"
          viewBox={`0 0 100 ${String(HEIGHT)}`}
        >
          {series.map(({ key, tone, values }) => {
            const spots = placed(values, points.length, peak);
            return (
              <g className={`fill-none ${STROKES[tone]}`} key={key} strokeLinecap="round">
                <polyline
                  points={spots.map(({ x, y }) => `${String(x)},${String(y)}`).join(' ')}
                  strokeLinejoin="round"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
                {spots.map(({ x, y }, index) => (
                  <path
                    d={`M${String(x)} ${String(y)}h0`}
                    key={points[index]?.key ?? index}
                    strokeWidth="8"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            );
          })}
        </svg>
      </span>
    </figure>
  );
}
