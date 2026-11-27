import type { ReactElement, ReactNode } from 'react';

/** Itens em grade, tantas colunas quanto a largura deixa (as amostras dos temas). */
export function Grid({ children }: { readonly children: ReactNode }): ReactElement {
  return <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">{children}</div>;
}
