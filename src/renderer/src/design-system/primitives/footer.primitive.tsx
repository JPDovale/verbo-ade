import type { ReactElement, ReactNode } from 'react';

/**
 * O rodapé de uma janela (a caixa de mensagem): embaixo da área que rola, fora dela, sem divisa nem
 * cor própria. Nada passa por baixo dele: atrás fica só a própria janela.
 */
export function Footer({ children }: { readonly children: ReactNode }): ReactElement {
  return <footer className="flex flex-col gap-2 pt-1 pb-4">{children}</footer>;
}
