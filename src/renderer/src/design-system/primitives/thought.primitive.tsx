import type { ReactElement } from 'react';
import { Icon } from './icon.primitive';

/** O ícone do cabeçalho: parado, ou pulsando enquanto o raciocínio chega. */
const MARKS = {
  still: 'flex shrink-0 text-faint',
  live: 'flex shrink-0 animate-pulse text-accent',
} as const;

/** A seta do fim do cabeçalho: para o lado, ou para baixo com o raciocínio aberto. */
const ARROWS = {
  closed: 'flex shrink-0 text-faint transition-transform',
  open: 'flex shrink-0 rotate-90 text-faint transition-transform',
} as const;

export interface ThoughtProps {
  /** O nome do quadro (pensamento; pensando, enquanto chega). */
  readonly label: string;
  /** O raciocínio, com as quebras de linha como vieram. */
  readonly text: string;
  readonly open: boolean;
  readonly onToggle: () => void;
  /** O raciocínio ainda está chegando. */
  readonly live?: boolean;
}

/**
 * O raciocínio do modelo num quadro discreto que se abre: fechado, uma linha com o ícone, o nome e o
 * começo do que ele pensou; aberto, o texto inteiro embaixo, em letra menor.
 */
export function Thought({ label, text, open, onToggle, live = false }: ThoughtProps): ReactElement {
  const preview = text.trim().split('\n', 1)[0] ?? '';
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface">
      <button
        aria-expanded={open}
        className="flex h-8 w-full min-w-0 items-center gap-2 px-2.5 text-left transition-colors hover:bg-line"
        onClick={onToggle}
        type="button"
      >
        <span className={MARKS[live ? 'live' : 'still']}>
          <Icon name="thought" size="small" />
        </span>
        <span className="shrink-0 text-xs font-medium text-muted">{label}</span>
        {!open && <span className="min-w-0 flex-1 truncate text-xs text-faint">{preview}</span>}
        {open && <span className="flex-1" />}
        <span className={ARROWS[open ? 'open' : 'closed']}>
          <Icon name="more" size="tiny" />
        </span>
      </button>
      {open && (
        <div className="border-t border-line px-3 py-2 text-xs leading-relaxed break-words whitespace-pre-wrap text-muted select-text">
          {text}
        </div>
      )}
    </div>
  );
}
