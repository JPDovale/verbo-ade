import type { ReactElement, ReactNode } from 'react';

/**
 * Os filhos de um item da barra lateral (os subagentes de um chat), embaixo dele, recuados até o
 * centro do desenho do pai e presos a ele por uma linha guia, como numa árvore de arquivos.
 */
export function NavTree({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div className="ml-7 flex min-w-0 flex-col gap-0.5 border-l border-line pl-1.5">{children}</div>
  );
}
