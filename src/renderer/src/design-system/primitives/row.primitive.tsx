import type { ReactElement, ReactNode } from 'react';

/** Uma linha de um Card: os itens lado a lado, centralizados na altura. */
export function Row({ children }: { readonly children: ReactNode }): ReactElement {
  return <div className="flex min-h-11 items-center gap-2.5 px-3 py-1.5">{children}</div>;
}
