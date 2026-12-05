import type { ReactElement, ReactNode } from 'react';
import { Icon } from './icon.primitive';

export interface ProcessLineProps {
  /** O que a linha é e o que pressioná-la faz, para quem não a vê (e na dica ao passar o mouse). */
  readonly label: string;
  /** Abre o processo ao lado; sem ele, a linha só mostra (o processo ainda não começou). */
  readonly onPress?: (() => void) | undefined;
  /** O que a linha mostra: o estado, a marca, o nome e o detalhe, lado a lado. */
  readonly children: ReactNode;
}

/**
 * Um processo que roda à parte (um subagente), numa linha da altura de um comando da conversa: o que
 * ele é e, à direita, o sinal de que pressionar o abre ao lado.
 */
export function ProcessLine({ label, onPress, children }: ProcessLineProps): ReactElement {
  return (
    <button
      aria-label={label}
      className={`flex h-7 min-w-0 items-center gap-2 rounded-md px-1 text-left ${onPress ? 'transition-colors hover:bg-line' : 'cursor-default'}`}
      disabled={onPress === undefined}
      onClick={onPress}
      title={label}
      type="button"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      {onPress && (
        <span className="flex shrink-0 text-faint">
          <Icon name="unfold" size="tiny" />
        </span>
      )}
    </button>
  );
}
