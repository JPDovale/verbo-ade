import { useState } from 'react';

/**
 * O aviso de que um arquivo mudou (um agente gravado, uma sala apagada, uma conta escolhida): quem
 * lê com a mesma revisão relê. A barra lateral e cada janela leem por conta própria, e é por ela que
 * ficam iguais.
 */
export interface Revision {
  /** Quantas mudanças já houve. */
  readonly count: number;
  readonly changed: () => void;
}

export function useRevision(): Revision {
  const [count, setCount] = useState(0);
  return { count, changed: () => setCount((current) => current + 1) };
}
