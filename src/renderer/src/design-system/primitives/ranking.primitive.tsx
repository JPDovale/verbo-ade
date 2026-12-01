import type { ReactElement, ReactNode } from 'react';
import { HoverCard } from './hover-card.primitive';
import { Proportion, type ProportionPart } from './proportion.primitive';

interface RankingRow {
  readonly key: string;
  /** O nome, na coluna da esquerda. */
  readonly name: string;
  /** O valor já escrito, na coluna da direita. */
  readonly value: string;
  /** As partes da barra, da esquerda para a direita. */
  readonly parts: readonly ProportionPart[];
  /** O que a linha mostra, com os números, para quem não a vê. */
  readonly label: string;
  /** O que aparece ao passar o mouse (ou com o foco). */
  readonly tip: ReactNode;
}

export interface RankingProps {
  readonly rows: readonly RankingRow[];
  /** O nome do gráfico, para quem não o vê. */
  readonly label: string;
}

/**
 * Barras horizontais na mesma escala, uma por linha, em três colunas que se alinham entre as linhas:
 * o nome, a barra e o valor encostado à direita (com algarismos da mesma largura). Passar o mouse ou
 * focar uma linha mostra o detalhe dela.
 */
export function Ranking({ rows, label }: RankingProps): ReactElement {
  const most = Math.max(
    1,
    ...rows.map(({ parts }) => parts.reduce((total, part) => total + Math.max(0, part.value), 0)),
  );
  return (
    <figure aria-label={label} className="flex flex-col">
      {rows.map((row) => (
        <HoverCard content={row.tip} key={row.key} layout="row">
          <button
            aria-label={row.label}
            className="flex h-7 w-full min-w-0 items-center gap-3 rounded-md px-1.5 text-left outline-none transition-colors hover:bg-line focus-visible:bg-line"
            type="button"
          >
            <span className="w-20 shrink-0 truncate text-sm text-text">{row.name}</span>
            <span className="flex min-w-0 flex-1">
              <Proportion label={row.label} max={most} parts={row.parts} size="bar" />
            </span>
            <span className="w-16 shrink-0 text-right text-xs text-muted tabular-nums">
              {row.value}
            </span>
          </button>
        </HoverCard>
      ))}
    </figure>
  );
}
