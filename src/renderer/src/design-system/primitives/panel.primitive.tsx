import type { ReactElement, ReactNode } from 'react';

/** A área da seção ativa: rola sozinha, com o conteúdo numa coluna de leitura. */
export function Panel({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <main className="min-w-0 flex-1 overflow-y-auto px-10 py-8">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">{children}</div>
    </main>
  );
}
