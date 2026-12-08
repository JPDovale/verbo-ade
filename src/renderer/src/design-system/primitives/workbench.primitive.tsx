import type { ReactElement, ReactNode } from 'react';

export interface WorkbenchProps {
  /** O que se edita, ocupando o que sobra da largura (e o que sobra da altura, para o maior campo). */
  readonly main: ReactNode;
  /** As escolhas ao lado, numa coluna larga, cada parte com o seu título. */
  readonly side: ReactNode;
  /** O nome da coluna do lado, para quem não a vê. */
  readonly sideLabel: string;
}

/**
 * O corpo de uma janela de edição: o principal à esquerda e, à direita, uma coluna larga com uma
 * linha entre as duas, cada uma rolando sozinha, com o lugar da barra reservado (nada pula quando
 * ela aparece). Numa janela estreita (a tela dividida), a coluna
 * desce para baixo do principal e as duas rolam juntas.
 */
export function Workbench({ main, side, sideLabel }: WorkbenchProps): ReactElement {
  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="scrollbar-stable flex min-h-0 flex-1 flex-col overflow-y-auto @5xl:flex-row @5xl:overflow-hidden">
        <div className="flex shrink-0 flex-col gap-6 px-7 pt-6 pb-6 @5xl:scrollbar-stable @5xl:min-w-0 @5xl:flex-1 @5xl:overflow-y-auto">
          {main}
        </div>
        <aside
          aria-label={sideLabel}
          className="flex shrink-0 flex-col gap-6 border-t border-line p-5 @5xl:scrollbar-stable @5xl:w-md @5xl:overflow-y-auto @5xl:border-t-0 @5xl:border-l @6xl:w-lg"
        >
          {side}
        </aside>
      </div>
    </div>
  );
}
