import type { ReactElement, ReactNode } from 'react';

export interface ScreenProps {
  /** A barra de cima: do que é a saída e as ações dela (quebram de linha sem lugar). */
  readonly bar: ReactNode;
  /** O que ocupa a tela (uma saída de terminal). */
  readonly children: ReactNode;
  /** Cresce até o fim de quem a contém (numa janela de altura toda), com uma altura mínima. */
  readonly grow?: boolean;
}

/**
 * Uma tela emoldurada dentro do conteúdo (a saída de uma bateria): a barra de cima e, embaixo, o que
 * ela mostra, numa altura fixa (ou crescendo até o fim, com `grow`), que rola por dentro e nunca para
 * os lados da janela.
 */
export function Screen({ bar, children, grow = false }: ScreenProps): ReactElement {
  return (
    <section
      className={`flex min-w-0 flex-col overflow-hidden rounded-lg border border-line ${grow ? 'min-h-72 flex-1' : 'h-80'}`}
    >
      <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-surface px-3 py-1 text-xs text-muted">
        {bar}
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </section>
  );
}
