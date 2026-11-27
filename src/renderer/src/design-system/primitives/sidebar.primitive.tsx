import type { ReactElement, ReactNode } from 'react';

export interface SidebarProps {
  readonly children: ReactNode;
  /** O nome da navegação, para quem não a vê. */
  readonly label: string;
}

/** A navegação de uma seção (as páginas das configurações), à esquerda do conteúdo. */
export function Sidebar({ children, label }: SidebarProps): ReactElement {
  return (
    <nav
      aria-label={label}
      className="flex w-52 shrink-0 flex-col gap-0.5 border-r border-line bg-chrome p-2"
    >
      {children}
    </nav>
  );
}
