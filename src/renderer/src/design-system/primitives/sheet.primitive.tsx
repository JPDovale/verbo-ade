import type { ReactElement, ReactNode } from 'react';

/**
 * O conteúdo de uma janela que ocupa a altura toda (a de uma execução, com a saída embaixo): em
 * coluna, com o respiro da janela, na largura toda; o que crescer (uma tela) vai até o fim, e o que
 * não couber rola na vertical, nunca para os lados.
 */
export function Sheet({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-6">
      {children}
    </div>
  );
}
