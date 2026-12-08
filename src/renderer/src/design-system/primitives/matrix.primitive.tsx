import type { ReactElement, ReactNode } from 'react';

/** Como cada casa está: cheia na cor do estado, só o contorno (veio de antes) ou tracejada (a esperar). */
const TONES = {
  positive: 'bg-positive',
  /** Valeu sem rodar de novo (o resultado veio de antes): só o contorno. */
  reused: 'border-2 border-positive',
  danger: 'bg-danger',
  /** Andando agora: na cor de destaque, pulsando. */
  active: 'bg-accent motion-safe:animate-pulse',
  /** Ainda vai: o contorno tracejado, vazio. */
  pending: 'border border-dashed border-faint',
  /** Não vai acontecer (pulada, cancelada). */
  idle: 'bg-line-strong',
} as const;

export type MatrixTone = keyof typeof TONES;

export interface MatrixCell {
  readonly tone: MatrixTone;
  /** O que a casa diz, para quem não vê a cor (e na dica). */
  readonly label: string;
}

export interface MatrixColumn {
  /** O nome curto, em cima da coluna (até duas letras). */
  readonly short: string;
  /** O nome inteiro, na dica. */
  readonly name: string;
}

export interface MatrixRow {
  readonly id: string;
  /** O começo da linha: o estado, quem e o quê. */
  readonly lead: ReactNode;
  /** Uma casa por coluna, na ordem delas. */
  readonly cells: readonly MatrixCell[];
  /** A linha inteira dita, para quem não a vê. */
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
}

export interface MatrixProps {
  /** O que vai em cima do começo das linhas. */
  readonly heading: ReactNode;
  readonly columns: readonly MatrixColumn[];
  readonly rows: readonly MatrixRow[];
  /** O que a lista é, para quem não a vê. */
  readonly label: string;
  /** O que cada cor quer dizer, em cima da lista. */
  readonly legend?: readonly MatrixCell[] | undefined;
}

/** O começo de uma linha (e do cabeçalho): cresce, encolhe até um mínimo e, sem lugar, as casas descem. */
const LEAD = 'flex min-w-0 flex-[1_1_14rem] items-center gap-2';

/** As casas de uma linha (e os nomes do cabeçalho): quebram entre si, nunca para os lados. */
const CELLS = 'flex max-w-full flex-wrap gap-1.5';

/**
 * Uma lista em que cada linha é pressionável e tem uma casa colorida por coluna (as execuções de
 * testes e as baterias delas): o estado de tudo de relance, linha a linha. Quando a largura não dá, as
 * casas descem para baixo do começo da linha, e o cabeçalho desce junto: nada rola para os lados.
 */
export function Matrix({ heading, columns, rows, label, legend }: MatrixProps): ReactElement {
  return (
    <div className="flex min-w-0 flex-col">
      {legend !== undefined && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 px-3 pb-2 text-xs text-muted">
          {legend.map((item) => (
            <span className="flex items-center gap-1.5" key={item.tone}>
              <span className={`box-border size-2.5 shrink-0 rounded-sm ${TONES[item.tone]}`} />
              {item.label}
            </span>
          ))}
        </div>
      )}
      <div
        aria-hidden
        className="flex flex-wrap items-end gap-x-4 gap-y-1 border-b border-line px-3 pb-2 text-xs text-muted"
      >
        <div className={LEAD}>{heading}</div>
        <div className={CELLS}>
          {columns.map((column) => (
            <span
              className="w-4 truncate text-center font-mono text-micro"
              key={column.name}
              title={column.name}
            >
              {column.short}
            </span>
          ))}
        </div>
      </div>
      <ul aria-label={label} className="flex flex-col">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              aria-label={row.label}
              aria-pressed={row.selected}
              className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-md px-3 py-2.5 text-left transition hover:bg-surface aria-pressed:bg-surface"
              onClick={row.onPress}
              type="button"
            >
              <span className={LEAD}>{row.lead}</span>
              <span className={CELLS}>
                {row.cells.map((cell, index) => (
                  <span
                    className={`box-border size-4 shrink-0 rounded ${TONES[cell.tone]}`}
                    // A casa é da coluna da mesma posição.
                    key={columns[index]?.name ?? String(index)}
                    title={cell.label}
                  />
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
