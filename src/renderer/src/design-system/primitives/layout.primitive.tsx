import type { ReactElement, ReactNode } from 'react';

const VARIANTS = {
  /** A janela inteira: a barra de título em cima e o resto embaixo. */
  window: 'h-screen flex-col',
  /** Abaixo da barra de título: a barra de atividades e a seção ativa. */
  workspace: 'min-h-0 flex-1 flex-row',
  /** Ao lado da barra de atividades: os quadros flutuantes da seção ativa, lado a lado. */
  stage: 'mr-2 mb-2 min-w-0 flex-1 flex-row',
  /** Janelas lado a lado, sem divisa para redimensionar (as das configurações). */
  tiles: 'min-w-0 flex-1 flex-row gap-2',
  /**
   * Uma janela a mais ao lado das do palco, de largura própria (o seletor de pastas de uma máquina
   * remota): não disputa o espaço pelo peso das vizinhas, que encolhem para ela caber; numa janela
   * estreita, fica com até dois quintos.
   */
  beside: 'ml-2 w-104 max-w-2/5 shrink-0 flex-row',
} as const;

export interface LayoutProps {
  readonly children: ReactNode;
  readonly variant: keyof typeof VARIANTS;
}

/** A divisão da janela do app. */
export function Layout({ children, variant }: LayoutProps): ReactElement {
  return <div className={`flex ${VARIANTS[variant]}`}>{children}</div>;
}
