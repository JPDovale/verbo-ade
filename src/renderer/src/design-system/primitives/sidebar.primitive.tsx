import type { ReactElement, ReactNode } from 'react';

export interface SidebarProps {
  /** As seções da barra (NavSection), uma embaixo da outra. */
  readonly children: ReactNode;
  /** O nome da navegação, para quem não a vê. */
  readonly label: string;
}

/** A barra lateral de uma seção do app: um quadro flutuante à esquerda das janelas, que rola sozinho. */
export function Sidebar({ children, label }: SidebarProps): ReactElement {
  return (
    <nav
      aria-label={label}
      className="flex w-64 shrink-0 flex-col overflow-y-auto rounded-xl border border-line bg-canvas"
    >
      {children}
    </nav>
  );
}
