import type { ReactElement } from 'react';
import { Icon } from './icon.primitive';

export interface OptionProps {
  readonly label: string;
  /** Uma frase discreta embaixo, explicando a opção. */
  readonly description?: string | undefined;
  /** A opção escolhida fica destacada, com o visto. */
  readonly selected: boolean;
  readonly onPress: () => void;
}

/**
 * Uma opção de uma pergunta (as respostas que o assistente oferece): o visto, o nome e, embaixo, a
 * explicação; a escolhida fica destacada.
 */
export function Option({ label, description, selected, onPress }: OptionProps): ReactElement {
  return (
    <button
      aria-pressed={selected}
      className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${selected ? 'bg-line text-text' : 'text-muted hover:bg-line hover:text-text'}`}
      onClick={onPress}
      type="button"
    >
      <span className={`mt-0.5 flex ${selected ? '' : 'invisible'}`}>
        <Icon name="ok" size="tiny" tone="accent" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span>{label}</span>
        {description && <span className="text-xs text-faint">{description}</span>}
      </span>
    </button>
  );
}
