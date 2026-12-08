import type { ReactElement, ReactNode } from 'react';

/**
 * Dois blocos lado a lado, da mesma largura (o texto do prompt e a prévia formatada); sem largura
 * para os dois, um embaixo do outro.
 */
export function Pair({ children }: { readonly children: ReactNode }): ReactElement {
  return <div className="grid grid-cols-pair items-start gap-3">{children}</div>;
}
