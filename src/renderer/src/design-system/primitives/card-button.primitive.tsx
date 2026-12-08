import type { ReactElement, ReactNode } from 'react';

export interface CardButtonProps {
  /** O que pressionar abre, para quem não vê o conteúdo. */
  readonly label: string;
  readonly onPress: () => void;
  readonly children: ReactNode;
}

/**
 * Um cartão inteiro que se abre ao ser pressionado (um agente da galeria): o mesmo fundo do Card,
 * com o conteúdo empilhado e o fundo que acende ao passar o mouse.
 */
export function CardButton({ label, onPress, children }: CardButtonProps): ReactElement {
  return (
    <button
      aria-label={label}
      className="flex w-full flex-col items-stretch gap-3 rounded-xl bg-surface p-3 text-left transition-colors hover:bg-line"
      onClick={onPress}
      type="button"
    >
      {children}
    </button>
  );
}
