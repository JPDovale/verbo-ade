import type { ReactElement, ReactNode } from 'react';

const ORIENTATIONS = {
  /** A barra de título: arrasta a janela (os botões dentro dela não). */
  horizontal: 'drag-region h-8 flex-row border-b px-2.5',
  /** A barra de atividades: as seções do app, de cima para baixo. */
  vertical: 'w-12 flex-col gap-1 border-r py-2',
} as const;

export interface BarProps {
  readonly children: ReactNode;
  readonly orientation: keyof typeof ORIENTATIONS;
}

/** Uma barra da moldura do app. */
export function Bar({ children, orientation }: BarProps): ReactElement {
  return (
    <div
      className={`flex shrink-0 items-center border-line bg-chrome ${ORIENTATIONS[orientation]}`}
    >
      {children}
    </div>
  );
}
