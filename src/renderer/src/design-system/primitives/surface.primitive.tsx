import type { ReactElement, ReactNode } from 'react';

/** Um painel destacado do fundo pela cor, com o que ele tem empilhado (a escolha do ícone de um agente). */
export function Surface({ children }: { readonly children: ReactNode }): ReactElement {
  return <div className="flex min-w-0 flex-col gap-3 rounded-xl bg-surface p-3.5">{children}</div>;
}
