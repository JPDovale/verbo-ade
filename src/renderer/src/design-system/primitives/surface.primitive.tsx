import type { ReactElement, ReactNode } from 'react';

/** Um bloco de leitura, destacado do fundo pela cor e com respiro (o prompt formatado de um agente). */
export function Surface({ children }: { readonly children: ReactNode }): ReactElement {
  return <div className="flex min-w-0 flex-col rounded-xl bg-surface px-5 py-4">{children}</div>;
}
