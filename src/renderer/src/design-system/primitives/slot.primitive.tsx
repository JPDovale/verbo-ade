import type { ReactElement } from 'react';

const SIZES = { button: 'size-6', box: 'size-3.5' } as const;

/**
 * O lugar de um controle que esta linha não tem, para a coluna não andar entre as linhas: o de um
 * botão de ícone (o padrão) ou o de uma caixa de seleção.
 */
export function Slot({ of = 'button' }: { readonly of?: keyof typeof SIZES }): ReactElement {
  return <span aria-hidden className={`${SIZES[of]} shrink-0`} />;
}
