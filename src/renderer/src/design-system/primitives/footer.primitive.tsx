import type { ReactElement, ReactNode } from 'react';

/**
 * O rodapé de uma janela (a caixa de mensagem): preso no fundo da área que rola, sem divisa, na
 * mesma coluna do conteúdo, com o fundo da janela por trás para o que rola passar por baixo.
 */
export function Footer({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <footer className="sticky bottom-0 mt-auto flex flex-col gap-2 bg-canvas pt-1 pb-4">
      {children}
    </footer>
  );
}
