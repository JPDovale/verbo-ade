import type { ReactElement, ReactNode } from 'react';

export interface SplitProps {
  /** O conteúdo principal, que ocupa o que sobra. */
  readonly children: ReactNode;
  /** A coluna fixa à direita (sem ela, o principal fica com a largura toda). */
  readonly aside?: ReactNode;
}

/**
 * O corpo de uma janela em colunas: o principal e, à direita, as seções que não rolam com ele. Uma
 * seção maximizada se põe por cima de todas.
 */
export function Split({ children, aside }: SplitProps): ReactElement {
  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      {children}
      {aside}
    </div>
  );
}
