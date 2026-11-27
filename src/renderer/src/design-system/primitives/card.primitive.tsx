import type { ReactElement, ReactNode } from 'react';

/** Um bloco destacado do fundo pela cor, sem borda (um harness, um agente): as linhas dele separadas por um fio. */
export function Card({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <section className="flex w-full flex-col divide-y divide-line rounded-xl bg-surface">
      {children}
    </section>
  );
}
