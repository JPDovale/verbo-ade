import type { ReactElement } from 'react';
import { Icon } from './icon.primitive';

/** Uma opção de uma lista (as ferramentas de um servidor): só o fundo acende. */
const PLAIN = {
  on: 'flex w-full items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors bg-line text-text',
  off: 'flex w-full items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors text-muted hover:bg-line hover:text-text',
} as const;

/** Uma resposta a uma pergunta: um cartão com fio, que acende na cor de destaque quando escolhido. */
const CARDS = {
  on: 'flex w-full items-start gap-2.5 rounded-lg border border-accent bg-canvas px-3 py-2 text-left text-sm text-text transition-colors',
  off: 'flex w-full items-start gap-2.5 rounded-lg border border-line px-3 py-2 text-left text-sm text-muted transition-colors hover:border-line-strong hover:text-text',
} as const;

/** A marca de uma resposta: a bolinha (uma só entre todas) ou o quadradinho (várias). */
const MARKS = {
  one: {
    on: 'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-accent',
    off: 'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-line-strong',
  },
  many: {
    on: 'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border border-accent bg-accent text-chrome',
    off: 'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border border-line-strong',
  },
} as const;

export interface OptionProps {
  readonly label: string;
  /** Uma frase discreta embaixo, explicando a opção. */
  readonly description?: string | undefined;
  /** A opção escolhida fica destacada, com o visto. */
  readonly selected: boolean;
  readonly onPress: () => void;
  /**
   * Uma resposta a uma pergunta, num cartão com a marca do lado: `one`, a bolinha de quem escolhe uma
   * só; `many`, o quadradinho de quem escolhe várias. Sem ela, uma linha de uma lista, com o visto.
   */
  readonly choice?: keyof typeof MARKS | undefined;
}

/** A marca do lado do cartão de uma resposta, cheia quando escolhida. */
function Mark({
  choice,
  selected,
}: {
  readonly choice: keyof typeof MARKS;
  readonly selected: boolean;
}): ReactElement {
  return (
    <span className={MARKS[choice][selected ? 'on' : 'off']}>
      {selected && choice === 'one' && <span className="size-2 rounded-full bg-accent" />}
      {selected && choice === 'many' && <Icon name="ok" size="tiny" />}
    </span>
  );
}

/**
 * Uma opção: numa lista, o visto, o nome e a explicação embaixo, a escolhida em destaque; como
 * resposta a uma pergunta (`choice`), um cartão com a bolinha ou o quadradinho do lado.
 */
export function Option({
  label,
  description,
  selected,
  onPress,
  choice,
}: OptionProps): ReactElement {
  const state = selected ? 'on' : 'off';
  return (
    <button
      aria-pressed={selected}
      className={choice === undefined ? PLAIN[state] : CARDS[state]}
      onClick={onPress}
      type="button"
    >
      {choice === undefined ? (
        <span className={`mt-0.5 flex ${selected ? '' : 'invisible'}`}>
          <Icon name="ok" size="tiny" tone="accent" />
        </span>
      ) : (
        <Mark choice={choice} selected={selected} />
      )}
      <span className="flex min-w-0 flex-col">
        <span>{label}</span>
        {description && <span className="text-xs text-faint">{description}</span>}
      </span>
    </button>
  );
}
