import type { ReactElement, ReactNode } from 'react';

export interface SidebarProps {
  readonly children: ReactNode;
  /** O nome da navegação, para quem não a vê. */
  readonly label: string;
  /** Um título discreto no topo, com uma ação ao lado (criar um agente). */
  readonly title?: string;
  readonly action?: ReactNode;
}

/** A navegação de uma seção (as páginas das configurações), à esquerda do conteúdo, separada por um fio discreto. */
export function Sidebar({ children, label, title, action }: SidebarProps): ReactElement {
  return (
    <nav
      aria-label={label}
      className="flex w-52 shrink-0 flex-col gap-0.5 border-r border-line p-3"
    >
      {title && (
        <div className="mb-1 flex h-8 items-center justify-between pl-2">
          <span className="text-xs font-medium text-muted">{title}</span>
          {action}
        </div>
      )}
      {children}
    </nav>
  );
}
