import type { ReactElement, ReactNode } from 'react';

export interface ColumnsProps {
  /** O principal, que fica com a maior parte da largura (o prompt de um agente). */
  readonly main: ReactNode;
  /** A coluna do lado, mais estreita (como o agente roda); sem largura para as duas, vai para baixo. */
  readonly side: ReactNode;
}

/**
 * Duas colunas que rolam juntas, o principal e a do lado; numa janela estreita, a do lado desce para
 * baixo do principal, sem rolagem para os lados.
 */
export function Columns({ main, side }: ColumnsProps): ReactElement {
  return (
    <div className="flex min-w-0 flex-wrap items-start gap-8">
      <div className="flex min-w-0 grow-999 basis-lg flex-col gap-6">{main}</div>
      <div className="flex min-w-0 grow basis-xs flex-col gap-6">{side}</div>
    </div>
  );
}
