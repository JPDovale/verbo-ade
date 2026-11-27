import type { ReactElement } from 'react';

export interface SwatchProps {
  /** O id do tema: a janelinha se pinta com as cores dele (`data-theme`); o nome fica nas do app. */
  readonly theme: string;
  readonly name: string;
}

/** A amostra de um tema: uma janelinha nas cores dele (o fundo, a barra, o texto, os destaques) ao lado do nome. */
export function Swatch({ theme, name }: SwatchProps): ReactElement {
  return (
    <span className="flex min-w-0 flex-1 flex-row items-center gap-2.5">
      <span
        className="flex h-6 w-9 shrink-0 overflow-hidden rounded bg-chrome p-0.5"
        data-theme={theme}
      >
        <span className="w-1.5 shrink-0" />
        <span className="flex flex-1 flex-col gap-0.5 rounded-sm bg-canvas p-1">
          <span className="h-0.5 w-3/4 rounded-full bg-text" />
          <span className="h-0.5 w-1/2 rounded-full bg-muted" />
          <span className="mt-auto flex gap-0.5">
            <span className="size-1 rounded-full bg-accent" />
            <span className="size-1 rounded-full bg-positive" />
            <span className="size-1 rounded-full bg-danger" />
          </span>
        </span>
      </span>
      <span className="truncate text-sm text-text">{name}</span>
    </span>
  );
}
