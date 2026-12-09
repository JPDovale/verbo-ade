import type { ReactElement, ReactNode } from 'react';

const ORIENTATIONS = {
  /** A barra de título: arrasta a janela (os botões dentro dela não). */
  horizontal: 'drag-region h-9 flex-row px-3',
  /** A barra de atividades: as seções do app, de cima para baixo, direto no fundo. */
  vertical: 'w-12 flex-col gap-1 pb-3',
  /** A barra de status: fina, no pé da janela, o que anda à esquerda e o uso à direita. */
  status: 'h-7 flex-row gap-1 px-2',
} as const;

export interface BarProps {
  readonly children: ReactNode;
  readonly orientation: keyof typeof ORIENTATIONS;
}

/**
 * Uma barra da moldura do app: sem borda nem cor própria, direto no fundo do app (e no que ele
 * desenha por trás, o pulsar ou a imagem).
 */
export function Bar({ children, orientation }: BarProps): ReactElement {
  return (
    <div className={`flex shrink-0 items-center ${ORIENTATIONS[orientation]}`}>{children}</div>
  );
}
