import type { ReactElement, ReactNode } from 'react';

const ORIENTATIONS = {
  /** A barra de título: arrasta a janela (os botões dentro dela não). */
  horizontal: 'drag-region h-9 flex-row border-b pl-3',
  /** A barra de atividades: as seções do app, de cima para baixo. */
  vertical: 'w-14 flex-col border-r py-2',
} as const;

export interface BarProps {
  readonly children: ReactNode;
  readonly orientation: keyof typeof ORIENTATIONS;
}

/** Uma barra da moldura do app. */
export function Bar({ children, orientation }: BarProps): ReactElement {
  return (
    <div
      className={`flex shrink-0 items-center gap-1 border-border bg-surface ${ORIENTATIONS[orientation]}`}
    >
      {children}
    </div>
  );
}
