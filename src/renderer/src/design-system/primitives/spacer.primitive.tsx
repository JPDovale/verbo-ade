import type { ReactElement } from 'react';

const VARIANTS = {
  /** Só o espaço que sobra (pode sumir). */
  free: 'flex-1',
  /**
   * O espaço que sobra, sem ficar menor que uma faixa por onde a barra de título ainda arrasta a
   * janela (quando o que vem antes, como as abas de contexto, encolhe para caber).
   */
  grip: 'min-w-16 flex-1',
} as const;

export interface SpacerProps {
  readonly variant?: keyof typeof VARIANTS;
}

/** Ocupa o espaço que sobra numa barra ou pilha (empurra o resto para a outra ponta). */
export function Spacer({ variant = 'free' }: SpacerProps = {}): ReactElement {
  return <div aria-hidden className={VARIANTS[variant]} />;
}
