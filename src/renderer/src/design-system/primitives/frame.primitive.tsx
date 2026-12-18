import type { ReactElement, ReactNode } from 'react';

const LAYOUTS = {
  /** Na barra de status: numa linha, da altura de um botão dela (com a borda: o botão cabe dentro). */
  bar: 'flex h-7 shrink-0 items-center rounded-lg border',
  /** Num painel (os detalhes de uma máquina no popover das outras): o que tem, empilhado. */
  panel: 'flex flex-col gap-3 rounded-lg border p-2',
} as const;

const TONES = {
  /** Uma entre as outras. */
  plain: 'border-line',
  /** A em destaque (a máquina em foco), com o fundo do item ativo do app. */
  focused: 'border-line-strong bg-line',
} as const;

export interface FrameProps {
  readonly children: ReactNode;
  readonly layout?: keyof typeof LAYOUTS;
  /** Em destaque (a máquina em foco). */
  readonly focused?: boolean;
}

/** O quadro de uma máquina: a borda que junta o que é dela (o nome, os medidores, os limites, as contas). */
export function Frame({ children, layout = 'bar', focused = false }: FrameProps): ReactElement {
  return (
    <div className={`${LAYOUTS[layout]} ${TONES[focused ? 'focused' : 'plain']}`}>{children}</div>
  );
}
