import type { ReactElement, ReactNode } from 'react';

export interface GridProps {
  readonly children: ReactNode;
  /**
   * Quantas colunas couberem na largura, cada uma com pelo menos 16rem (a galeria: maximizada, mais
   * colunas; numa janela estreita, uma). Sem ela, sempre duas.
   */
  readonly fluid?: boolean;
}

/** Uma grade de cartões do mesmo tamanho: duas colunas (o catálogo de MCPs) ou as que couberem. */
export function Grid({ children, fluid = false }: GridProps): ReactElement {
  const columns = fluid ? 'grid-cols-cards' : 'grid-cols-2';
  return <div className={`grid ${columns} items-stretch gap-2`}>{children}</div>;
}
