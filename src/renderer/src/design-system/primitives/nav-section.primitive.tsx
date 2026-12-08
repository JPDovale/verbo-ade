import type { ReactElement, ReactNode } from 'react';

const LEVELS = {
  /** Uma seção solta na barra: entre seções, um fio. */
  section: {
    box: 'flex flex-col gap-1 border-b border-line p-2 last:border-b-0',
    head: 'flex h-9 items-center justify-between pr-1 pl-2.5',
  },
  /** Um bloco solto, sem fio (as ações do topo da barra). */
  block: {
    box: 'flex shrink-0 flex-col gap-0.5 p-2',
    head: 'flex h-9 items-center justify-between pr-1 pl-2.5',
  },
  /** Dentro de um grupo (as conversas que esperam a pessoa): sem fio; um respiro antes da seguinte. */
  nested: {
    box: 'flex flex-col gap-1 not-first:pt-3',
    head: 'flex h-8 items-center justify-between pr-1 pl-2.5',
  },
} as const;

export interface NavSectionProps {
  /** Sem título, só os itens. */
  readonly title?: string | undefined;
  /** Uma ação ao lado do título. */
  readonly action?: ReactNode;
  readonly level?: keyof typeof LEVELS;
  /** Os itens da seção. */
  readonly children: ReactNode;
}

/** Um conjunto de itens da barra lateral, com ou sem título (e a ação ao lado dele). */
export function NavSection({
  title,
  action,
  level = 'section',
  children,
}: NavSectionProps): ReactElement {
  const styles = LEVELS[level];
  return (
    <section className={styles.box}>
      {title !== undefined && (
        <div className={styles.head}>
          <span className="text-xs font-medium text-muted">{title}</span>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
