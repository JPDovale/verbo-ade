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
 * A seção lateral de uma janela, presa à direita: uma faixa estreita com o botão de abrir e as marcas
 * de estado. Aberta, ela flutua sobre o conteúdo, num quadro da altura do que mostra (até a da
 * janela, e aí rola por conta própria), com uma
 * linha entre cada parte (o contexto, as worktrees, os sandboxes, os testes), em vez de espremer a
 * conversa.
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
  return (
    <aside
      aria-label={label}
      className="relative flex min-h-0 w-9 shrink-0 flex-col border-l border-line"
    >
      <div className="scrollbar-none flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto py-1.5">
        {!open && toggle}
        {marks}
      </div>
      {open && (
        <div className="pointer-events-none absolute inset-y-1.5 right-1.5 z-20 flex w-96 flex-col">
          <div className="pointer-events-auto relative flex max-h-full min-h-0 flex-col rounded-xl border border-line glass">
            <div className="flex shrink-0 items-center justify-between gap-2 py-1.5 pr-1.5 pl-3">
              <span className="min-w-0 truncate text-xs text-faint">{label}</span>
              {toggle}
            </div>
            <div className="scrollbar-stable flex min-h-0 flex-1 flex-col gap-4 divide-y divide-line overflow-x-hidden overflow-y-auto pr-1 pb-3 pl-3 wrap-anywhere *:not-last:pb-4">
              {children}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
