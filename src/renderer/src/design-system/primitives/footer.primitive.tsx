import type { ReactElement, ReactNode } from 'react';

/**
 * O rodapé de uma janela (a caixa de mensagem): preso no fundo da área que rola, sem divisa, na
 * mesma coluna do conteúdo, com o véu do vidro por trás: o que rola passa por baixo desfocado (com
 * o vidro desligado, some atrás da cor da janela).
 */
export function Footer({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <footer className="sticky bottom-0 mt-auto flex flex-col gap-2 glass-veil pt-1 pb-4">
      {children}
    </footer>
  );
}
