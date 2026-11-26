import type { ReactElement, ReactNode } from 'react';

/** Um bloco destacado do fundo: um agente, uma conta. */
export function Card({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      {children}
    </section>
  );
}
