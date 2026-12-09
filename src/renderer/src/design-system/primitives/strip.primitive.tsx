import type { ReactElement, ReactNode } from 'react';

const VARIANTS = {
  /** As abas: uma fila que rola de lado quando não cabe. */
  tabs: 'gap-1 overflow-x-auto px-2 pt-1.5',
  /** Os controles: os botões e o campo, com o fio embaixo, antes do conteúdo. */
  tools: 'gap-1 border-b border-line px-2 py-1.5',
  /** Os controles de uma tela, dentro do quadro: sem fio, alinhados ao conteúdo embaixo. */
  frame: 'gap-2 px-6 pt-5',
} as const;

export interface StripProps {
  readonly children: ReactNode;
  readonly variant: keyof typeof VARIANTS;
}

/** Uma faixa de uma janela, entre o cabeçalho e o conteúdo: as abas ou os controles, numa linha. */
export function Strip({ children, variant }: StripProps): ReactElement {
  return <div className={`flex shrink-0 items-center ${VARIANTS[variant]}`}>{children}</div>;
}
