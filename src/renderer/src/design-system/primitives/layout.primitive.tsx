import type { ReactElement, ReactNode } from 'react';

const VARIANTS = {
  /** A janela inteira: a barra de título em cima e o resto embaixo. */
  window: 'h-screen flex-col',
  /** Abaixo da barra de título: a barra de atividades e a seção ativa. */
  workspace: 'min-h-0 flex-1 flex-row',
} as const;

export interface LayoutProps {
  readonly children: ReactNode;
  readonly variant: keyof typeof VARIANTS;
}

/** A divisão da janela do app. */
export function Layout({ children, variant }: LayoutProps): ReactElement {
  return <div className={`flex ${VARIANTS[variant]}`}>{children}</div>;
}
