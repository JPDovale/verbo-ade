import type { ReactElement, ReactNode } from 'react';

/**
 * O conteúdo de uma janela que ocupa a altura toda (a de uma execução, com a saída embaixo): em
 * coluna, com o respiro da janela, na largura toda; o que crescer (uma tela) vai até o fim, e o que
 * não couber rola na vertical, nunca para os lados, com o lugar da barra reservado (nada pula quando
 * ela aparece). Estreita, numa coluna no meio, da largura de um formulário (as configurações).
 */
export function Sheet({
  children,
  narrow = false,
}: {
  readonly children: ReactNode;
  readonly narrow?: boolean;
}): ReactElement {
  return (
    <div className="scrollbar-stable flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto p-6">
      <div
        className={`flex min-h-0 w-full flex-1 flex-col ${narrow ? 'mx-auto max-w-3xl gap-8' : 'gap-5'}`}
      >
        {children}
      </div>
    </div>
  );
}
