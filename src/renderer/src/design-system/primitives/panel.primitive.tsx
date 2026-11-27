import type { ReactElement, ReactNode } from 'react';

const LAYOUTS = {
  /** Uma coluna de leitura, do topo para baixo. */
  column: 'min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5',
  /** No centro da janela, nos dois eixos (as boas-vindas). */
  centered:
    'flex min-w-0 flex-1 items-center justify-center overflow-x-hidden overflow-y-auto px-6 py-5',
} as const;

export interface PanelProps {
  readonly children: ReactNode;
  readonly layout?: keyof typeof LAYOUTS;
}

/** O conteúdo de uma janela: rola sozinho, numa coluna de leitura, e entra com a transição do app. */
export function Panel({ children, layout = 'column' }: PanelProps): ReactElement {
  return (
    <main className={LAYOUTS[layout]}>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 motion-safe:animate-enter">
        {children}
      </div>
    </main>
  );
}
