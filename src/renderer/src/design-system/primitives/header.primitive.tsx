import type { ReactElement, ReactNode } from 'react';

/** O cabeçalho do conteúdo de uma seção: o que está aberto, na altura do cabeçalho da barra lateral. */
export function Header({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-6">
      {children}
    </header>
  );
}
