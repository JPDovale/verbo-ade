import type { ReactElement, ReactNode } from 'react';

/** A tela inteira: o conteúdo centrado, em coluna. */
export function Screen({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center pb-20">{children}</main>
  );
}
