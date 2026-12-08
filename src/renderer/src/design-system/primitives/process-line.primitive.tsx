import type { ReactElement, ReactNode } from 'react';
import { Icon } from './icon.primitive';

/** A linha inteira: pressionável (acende) ou só para ver, da altura das outras faixas da conversa. */
const LINE = 'flex w-full min-w-0 items-center gap-2 rounded-lg px-1 py-1.5 text-left';
const PRESSABLE = `${LINE} transition-colors hover:bg-line`;
const STILL = `${LINE} cursor-default`;

export interface ProcessLineProps {
  /** O que a linha é e o que pressioná-la faz, para quem não a vê (e na dica ao passar o mouse). */
  readonly label: string;
  /** Abre o processo ao lado; sem ele, a linha só mostra (o processo ainda não começou). */
  readonly onPress?: (() => void) | undefined;
  /** O que pressionar faz, escrito no fim da linha (abrir); só aparece quando ela abre. */
  readonly hint?: string | undefined;
  /** O que a linha mostra no começo: o ícone, o nome, a marca. */
  readonly children: ReactNode;
  /** Ao lado, discreto, ocupando o que sobra (o modelo e o esforço). */
  readonly detail?: string | undefined;
  /** Como o processo está, logo antes do que pressionar faz. */
  readonly state?: ReactNode;
}

/**
 * Um processo que roda à parte (um subagente), numa faixa da conversa como as das ferramentas do
 * app: o que ele é e, à direita, o que pressionar faz (abri-lo ao lado).
 */
export function ProcessLine({
  label,
  onPress,
  hint,
  children,
  detail,
  state,
}: ProcessLineProps): ReactElement {
  return (
    <button
      aria-label={label}
      className={onPress ? PRESSABLE : STILL}
      disabled={onPress === undefined}
      onClick={onPress}
      title={label}
      type="button"
    >
      <span className="flex min-w-0 shrink items-center gap-2">{children}</span>
      <span className="min-w-0 flex-1 truncate text-xs text-faint">{detail}</span>
      {state}
      {onPress && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
          {hint}
          <Icon name="more" size="tiny" />
        </span>
      )}
    </button>
  );
}
