import type { ReactElement, ReactNode } from 'react';

/** As larguras possíveis, em 48 avos de quem contém a seção. */
const WIDTHS: Readonly<Record<number, string>> = {
  10: 'w-10/48',
  11: 'w-11/48',
  12: 'w-12/48',
  13: 'w-13/48',
  14: 'w-14/48',
  15: 'w-15/48',
  16: 'w-16/48',
  17: 'w-17/48',
  18: 'w-18/48',
  19: 'w-19/48',
  20: 'w-20/48',
  21: 'w-21/48',
  22: 'w-22/48',
  23: 'w-23/48',
  24: 'w-24/48',
  25: 'w-25/48',
  26: 'w-26/48',
  27: 'w-27/48',
  28: 'w-28/48',
  29: 'w-29/48',
  30: 'w-30/48',
  31: 'w-31/48',
  32: 'w-32/48',
  33: 'w-33/48',
  34: 'w-34/48',
  35: 'w-35/48',
  36: 'w-36/48',
};

export interface DrawerProps {
  /** O nome da seção, no topo e para quem não a vê. */
  readonly label: string;
  /** Os botões do topo (dividir, fechar). */
  readonly actions: ReactNode;
  /** As abas, embaixo do topo. */
  readonly tabs: ReactNode;
  /** As telas, uma embaixo da outra, dividindo a altura. */
  readonly children: ReactNode;
  /** A largura, em 48 avos de quem a contém (de 10 a 36). */
  readonly width: number;
  /** Por cima de tudo o que divide o espaço com ela. */
  readonly maximized?: boolean;
}

/**
 * Uma seção larga ao lado do conteúdo de uma janela (o terminal): o topo com os botões, as abas e as
 * telas. Divide a largura com o conteúdo, que encolhe; maximizada, cobre o conteúdo e o que mais
 * houver ao lado, sem desmontá-los.
 */
export function Drawer({
  label,
  actions,
  tabs,
  children,
  width,
  maximized = false,
}: DrawerProps): ReactElement {
  const place = maximized
    ? 'absolute inset-0 z-20 bg-canvas'
    : `min-w-0 border-l border-line ${WIDTHS[Math.round(width)] ?? 'w-1/2'}`;
  return (
    <section aria-label={label} className={`flex flex-col ${place}`}>
      <div className="flex shrink-0 items-center justify-between gap-2 py-1.5 pr-1.5 pl-3">
        <span className="min-w-0 truncate text-xs text-faint">{label}</span>
        <span className="flex shrink-0 items-center gap-0.5">{actions}</span>
      </div>
      {tabs}
      <div className="flex min-h-0 flex-1 flex-col gap-px border-t border-line bg-line">
        {children}
      </div>
    </section>
  );
}
