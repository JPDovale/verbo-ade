import type { ReactElement, ReactNode } from 'react';

export interface SidebarProps {
  /** As seções da barra (NavSection), uma embaixo da outra. */
  readonly children: ReactNode;
  /** O nome da navegação, para quem não a vê. */
  readonly label: string;
  /** Recolhida: a barra encolhe até sumir (e sai do caminho de quem navega pelo teclado). */
  readonly collapsed?: boolean;
}

/**
 * A barra lateral de uma seção do app: à esquerda das janelas, sem quadro nem cor própria, direto no
 * fundo do app (como a barra de atividades: o pulsar ou a imagem passam por trás), e rola sozinha.
 * Recolher e mostrar desliza a largura, com a transição do app.
 */
export function Sidebar({ children, label, collapsed = false }: SidebarProps): ReactElement {
  return (
    <nav
      aria-hidden={collapsed || undefined}
      aria-label={label}
      className={`flex shrink-0 overflow-hidden transition-all duration-200 ease-out ${collapsed ? 'w-0 opacity-0' : 'mr-2 w-80 opacity-100'}`}
      inert={collapsed}
    >
      <div className="flex w-80 shrink-0 flex-col overflow-y-auto">{children}</div>
    </nav>
  );
}
