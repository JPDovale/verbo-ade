import type { ReactElement } from 'react';

/** O lugar de um botão de ícone que esta linha não tem, para a coluna não andar entre as linhas. */
export function Slot(): ReactElement {
  return <span aria-hidden className="size-6 shrink-0" />;
}
