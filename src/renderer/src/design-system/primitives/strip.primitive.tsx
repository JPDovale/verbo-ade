import type { ReactElement, ReactNode } from 'react';

const VARIANTS = {
  /** As abas: uma fila que rola de lado quando não cabe. */
  tabs: 'shrink-0 gap-1 overflow-x-auto px-2 pt-1.5',
  /** Os controles: os botões e o campo, com o fio embaixo, antes do conteúdo. */
  tools: 'shrink-0 gap-1 border-b border-line px-2 py-1.5',
  /** Os controles de uma tela, dentro do quadro: sem fio, alinhados ao conteúdo embaixo. */
  frame: 'shrink-0 gap-2 px-6 pt-5',
  /**
   * As abas na barra de título: uma fila que rola de lado, fora da área que arrasta a janela (senão o
   * clique numa aba arrastaria a janela).
   */
  title: 'no-drag scrollbar-none min-w-0 gap-1 overflow-x-auto',
  /**
   * O que anda, à esquerda da barra de status: encolhe para o resto da barra ficar inteiro e, se nem
   * os itens sem os nomes cabem, corta pelo fim (rola de lado, sem a barra de rolagem).
   */
  status: 'scrollbar-none min-w-0 gap-1 overflow-x-auto',
} as const;

export interface StripProps {
  readonly children: ReactNode;
  readonly variant: keyof typeof VARIANTS;
  /** O nome da faixa, para quem não a vê (a de contextos, na barra de título). */
  readonly label?: string | undefined;
}

/**
 * Uma faixa de uma janela, entre o cabeçalho e o conteúdo (as abas ou os controles, numa linha), ou
 * a das abas de contexto na barra de título.
 */
export function Strip({ children, variant, label }: StripProps): ReactElement {
  return (
    <div
      aria-label={label}
      className={`flex items-center ${VARIANTS[variant]}`}
      role={label === undefined ? undefined : 'group'}
    >
      {children}
    </div>
  );
}
