import type { ReactElement } from 'react';

/** Ocupa o espaço que sobra numa barra ou pilha (empurra o resto para a outra ponta). */
export function Spacer(): ReactElement {
  return <div aria-hidden className="flex-1" />;
}
