import type { ReactElement, ReactNode } from 'react';

const VARIANTS = {
  /** A janela inteira: a barra de título em cima e o resto embaixo. */
  window: 'h-screen flex-col',
  /** Abaixo da barra de título: a barra de atividades e a seção ativa. */
  workspace: 'min-h-0 flex-1 flex-row',
  /** Ao lado da barra de atividades: os quadros flutuantes da seção ativa, lado a lado. */
  stage: 'mr-2 mb-2 min-w-0 flex-1 flex-row gap-2',
  /** Um quadro flutuante (uma janela da seção): o cabeçalho em cima e o conteúdo embaixo. */
  tile: 'min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-canvas',
} as const;

export interface LayoutProps {
  readonly children: ReactNode;
  readonly variant: keyof typeof VARIANTS;
}

/** A divisão da janela do app. */
export function Layout({ children, variant }: LayoutProps): ReactElement {
  return <div className={`flex ${VARIANTS[variant]}`}>{children}</div>;
}
