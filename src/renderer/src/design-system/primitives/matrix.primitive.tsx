import type { CSSProperties, ReactElement, ReactNode } from 'react';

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

/** A largura de cada campo, quando a lista é larga o bastante para ser uma tabela. */
const SIZES = {
  /** Curto: um estado, uma hora. */
  small: '7rem',
  /** Até uma largura (um código), encolhendo com a janela. */
  medium: 'minmax(0,14rem)',
  /** O que sobra (quem). */
  fill: 'minmax(0,1fr)',
} as const;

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

export interface MatrixField {
  /** O nome do campo, no cabeçalho. */
  readonly label: string;
  readonly size: keyof typeof SIZES;
}

export interface MatrixRow {
  readonly id: string;
  /** Um conteúdo por campo, na ordem deles. */
  readonly fields: readonly ReactNode[];
  /** Uma casa por coluna, na ordem delas. */
  readonly cells: readonly MatrixCell[];
  /** A linha inteira dita, para quem não a vê. */
  readonly label: string;
  readonly onPress: () => void;
}

export interface MatrixProps {
  /** Os campos de cada linha, antes das casas (o estado, quem, o quê, quando). */
  readonly fields: readonly MatrixField[];
  readonly columns: readonly MatrixColumn[];
  readonly rows: readonly MatrixRow[];
  /** O que a lista é, para quem não a vê. */
  readonly label: string;
  /** O que cada cor quer dizer, em cima da lista. */
  readonly legend?: readonly MatrixCell[] | undefined;
}

/** As casas de uma linha (e os nomes do cabeçalho): quebram entre si, nunca para os lados. */
const CELLS = 'flex max-w-full flex-wrap gap-2';

/** Larga, cada linha é uma linha de tabela nas colunas do cabeçalho; estreita, os campos quebram. */
const TABLE = '@3xl:grid @3xl:grid-cols-(--matrix-columns)';

/**
 * Uma tabela em que cada linha é pressionável (abre o que ela é): os campos dela (o estado, quem, o
 * quê, quando) e uma casa colorida por coluna (as baterias de uma execução de testes), para ver o
 * estado de tudo de relance. Numa janela estreita, o cabeçalho some e os campos e as casas de cada
 * linha quebram para baixo: nada rola para os lados.
 */
export function Matrix({ fields, columns, rows, label, legend }: MatrixProps): ReactElement {
  const template = [...fields.map((field) => SIZES[field.size]), 'auto'].join(' ');
  return (
    <div
      className="@container flex min-w-0 flex-col gap-3"
      style={{ '--matrix-columns': template } as CSSProperties}
    >
      {legend !== undefined && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {legend.map((item) => (
            <span className="flex items-center gap-1.5" key={item.tone}>
              <span className={`box-border size-3 shrink-0 rounded-sm ${TONES[item.tone]}`} />
              {item.label}
            </span>
          ))}
        </div>
      )}
      <div className="flex min-w-0 flex-col">
        <div
          aria-hidden
          className={`hidden items-end gap-4 border-b border-line px-3 pb-2 text-xs text-muted ${TABLE}`}
        >
          {fields.map((field) => (
            <span className="truncate" key={field.label}>
              {field.label}
            </span>
          ))}
          <span className={CELLS}>
            {columns.map((column) => (
              <span
                className="w-5 truncate text-center font-mono text-micro"
                key={column.name}
                title={column.name}
              >
                {column.short}
              </span>
            ))}
          </span>
        </div>
        <ul aria-label={label} className="flex flex-col">
          {rows.map((row) => (
            <li className="border-b border-line last:border-b-0" key={row.id}>
              <button
                aria-label={row.label}
                className={`flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 text-left transition hover:bg-surface ${TABLE}`}
                onClick={row.onPress}
                type="button"
              >
                {row.fields.map((field, index) => (
                  <span
                    className="flex max-w-full min-w-0 items-center gap-2"
                    // O campo é o do cabeçalho da mesma posição.
                    key={fields[index]?.label ?? String(index)}
                  >
                    {field}
                  </span>
                ))}
                <span className={CELLS}>
                  {row.cells.map((cell, index) => (
                    <span
                      className={`box-border size-5 shrink-0 rounded-md ${TONES[cell.tone]}`}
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
    </div>
  );
}
