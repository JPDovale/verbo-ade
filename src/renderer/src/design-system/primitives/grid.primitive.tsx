import type { ReactElement, ReactNode } from 'react';

/** Uma grade de duas colunas, cada item num cartão do mesmo tamanho (o catálogo de MCPs). */
export function Grid({ children }: { readonly children: ReactNode }): ReactElement {
  return <div className="grid grid-cols-2 items-stretch gap-2">{children}</div>;
}
