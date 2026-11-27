import type { ReactElement } from 'react';

export interface SwatchProps {
  /** O id do tema: a amostra se pinta com as cores dele (`data-theme`). */
  readonly theme: string;
  readonly name: string;
  readonly selected: boolean;
  readonly onPress: () => void;
}

/** A amostra de um tema: uma janelinha nas cores dele e o nome; a escolhida fica marcada. */
export function Swatch({ theme, name, selected, onPress }: SwatchProps): ReactElement {
  return (
    <button
      aria-pressed={selected}
      className={`flex flex-col gap-1.5 rounded-lg border p-1.5 text-left transition-colors ${selected ? 'border-accent' : 'border-line hover:border-line-strong'}`}
      onClick={onPress}
      type="button"
    >
      <span
        className="flex h-14 w-full overflow-hidden rounded-md border border-line bg-canvas"
        data-theme={theme}
      >
        <span className="w-3 shrink-0 bg-chrome" />
        <span className="flex flex-1 flex-col gap-1 p-2">
          <span className="h-1.5 w-3/4 rounded-full bg-text" />
          <span className="h-1.5 w-1/2 rounded-full bg-muted" />
          <span className="mt-auto flex gap-1">
            <span className="size-2 rounded-full bg-accent" />
            <span className="size-2 rounded-full bg-positive" />
            <span className="size-2 rounded-full bg-danger" />
          </span>
        </span>
      </span>
      <span className="truncate px-0.5 text-xs text-muted">{name}</span>
    </button>
  );
}
