import type { ReactElement, ReactNode } from 'react';
import { IconButton } from './icon-button.primitive';

export interface AsideProps {
  /** O nome da seção: o título dela aberta, e o nome para quem não a vê. */
  readonly label: string;
  readonly open: boolean;
  readonly onToggle: () => void;
  /** O nome do botão que recolhe ou abre, conforme o estado. */
  readonly toggleLabel: string;
  /** Recolhida, o que continua à vista embaixo do botão (os pontos de estado). */
  readonly marks?: ReactNode;
  /** O que a seção mostra aberta (recolhida, nada disso é montado). */
  readonly children: ReactNode;
}

/**
 * A seção lateral de uma janela, presa à direita e rolando por conta própria, com uma linha entre
 * cada parte dela (o contexto, as worktrees, os sandboxes, os testes). Recolhida, vira uma faixa
 * estreita com o botão de abrir e as marcas de estado.
 */
export function Aside({
  label,
  open,
  onToggle,
  toggleLabel,
  marks,
  children,
}: AsideProps): ReactElement {
  const toggle = (
    <IconButton
      icon={open ? 'fold' : 'unfold'}
      label={toggleLabel}
      onPress={onToggle}
      shape="tiny"
    />
  );
  if (!open)
    return (
      <aside
        aria-label={label}
        className="scrollbar-none flex min-h-0 w-9 shrink-0 flex-col items-center gap-3 overflow-y-auto border-l border-line py-1.5"
      >
        {toggle}
        {marks}
      </aside>
    );
  return (
    <aside
      aria-label={label}
      className="flex w-96 max-w-1/2 shrink-0 flex-col border-l border-line"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 py-1.5 pr-1.5 pl-3">
        <span className="min-w-0 truncate text-xs text-faint">{label}</span>
        {toggle}
      </div>
      <div className="scrollbar-stable flex min-h-0 flex-1 flex-col gap-4 divide-y divide-line overflow-x-hidden overflow-y-auto pr-1 pb-3 pl-3 wrap-anywhere *:not-last:pb-4">
        {children}
      </div>
    </aside>
  );
}
