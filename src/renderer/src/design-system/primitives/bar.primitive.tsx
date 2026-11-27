import type { ReactElement, ReactNode } from 'react';

const ORIENTATIONS = {
  /** A barra de título: arrasta a janela (os botões dentro dela não). */
  horizontal: 'drag-region h-9 flex-row px-3',
  /** A barra de atividades: as seções do app, de cima para baixo, direto no fundo. */
  vertical: 'w-16 flex-col gap-2 pb-3',
} as const;

export interface BarProps {
  readonly children: ReactNode;
  readonly orientation: keyof typeof ORIENTATIONS;
}

/** Uma barra da moldura do app: sem borda, no mesmo fundo da janela. */
export function Bar({ children, orientation }: BarProps): ReactElement {
  return (
    <div className={`flex shrink-0 items-center bg-chrome ${ORIENTATIONS[orientation]}`}>
      {children}
    </div>
  );
}
