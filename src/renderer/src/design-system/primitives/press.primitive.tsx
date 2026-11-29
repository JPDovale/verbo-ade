import type { ReactElement, ReactNode } from 'react';

export interface PressProps {
  /** O que pressionar faz, para quem não vê o conteúdo (e na dica ao passar o mouse). */
  readonly label: string;
  readonly onPress: () => void;
  readonly children: ReactNode;
}

/** Algo que se abre ao ser pressionado (uma imagem de um chat), do tamanho do que mostra. */
export function Press({ label, onPress, children }: PressProps): ReactElement {
  return (
    <button
      aria-label={label}
      className="flex w-fit max-w-full cursor-zoom-in items-start rounded-lg transition hover:brightness-110"
      onClick={onPress}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}
