import type { ReactElement, ReactNode } from 'react';

/** O rodapé de uma janela: preso embaixo, fora do que rola, na mesma coluna de leitura do conteúdo. */
export function Footer({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <footer className="shrink-0 border-t border-line px-8 py-3">
      <div className="mx-auto flex max-w-2xl flex-col gap-2">{children}</div>
    </footer>
  );
}
