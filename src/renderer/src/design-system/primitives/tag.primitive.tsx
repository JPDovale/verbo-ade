import type { ReactElement } from 'react';
import { Icon } from './icon.primitive';

/** Uma etiqueta em letra de código (um padrão da fila), com o x que a tira. */
export function Tag({
  value,
  removeLabel,
  onRemove,
}: {
  readonly value: string;
  /** O que o x faz, para quem não vê. */
  readonly removeLabel: string;
  readonly onRemove: () => void;
}): ReactElement {
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-1 rounded-md bg-line pr-0.5 pl-2 font-mono text-xs text-text">
      <span className="truncate">{value}</span>
      <button
        aria-label={removeLabel}
        className="flex size-6 shrink-0 items-center justify-center rounded text-faint transition-colors hover:text-text"
        onClick={onRemove}
        title={removeLabel}
        type="button"
      >
        <Icon name="close" size="tiny" />
      </button>
    </span>
  );
}
