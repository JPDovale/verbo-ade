import type { ReactElement, ReactNode } from 'react';

export interface NavSectionProps {
  readonly title: string;
  /** Uma ação ao lado do título (criar um agente, uma sala). */
  readonly action?: ReactNode;
  /** Os itens da seção (NavItem). */
  readonly children: ReactNode;
}

/** Uma seção da barra lateral (Agentes, Salas): o título com a ação e os itens; entre seções, um fio. */
export function NavSection({ title, action, children }: NavSectionProps): ReactElement {
  return (
    <section className="flex flex-col gap-1 border-b border-line p-2 last:border-b-0">
      <div className="flex h-9 items-center justify-between pr-1 pl-2.5">
        <span className="text-xs font-semibold text-muted">{title}</span>
        {action}
      </div>
      {children}
    </section>
  );
}
