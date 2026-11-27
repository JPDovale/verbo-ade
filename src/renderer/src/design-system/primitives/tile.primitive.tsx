import type { DragEvent, ReactElement, ReactNode } from 'react';

/** Os lados de uma janela onde outra pode ser solta. */
export type Edge = 'left' | 'right' | 'top' | 'bottom';

const ZONES = {
  left: 'inset-y-0 left-0 w-1/2',
  right: 'inset-y-0 right-0 w-1/2',
  top: 'inset-x-0 top-0 h-1/2',
  bottom: 'inset-x-0 bottom-0 h-1/2',
} as const;

/** O lado mais perto do ponteiro, pela posição dele dentro da janela. */
function edgeOf(event: DragEvent<HTMLElement>): Edge {
  const box = event.currentTarget.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return 'right';
  const x = (event.clientX - box.left) / box.width;
  const y = (event.clientY - box.top) / box.height;
  const sides: readonly (readonly [Edge, number])[] = [
    ['left', x],
    ['right', 1 - x],
    ['top', y],
    ['bottom', 1 - y],
  ];
  return sides.reduce((near, side) => (side[1] < near[1] ? side : near))[0];
}

export interface TileProps {
  readonly children: ReactNode;
  /** O lado marcado, enquanto outra janela é arrastada por cima. */
  readonly drop?: Edge | undefined;
  /** Outra janela passa por cima: o lado mais perto. */
  readonly onDragOver?: ((edge: Edge) => void) | undefined;
  /** A janela arrastada saiu de cima. */
  readonly onDragLeave?: (() => void) | undefined;
  /** Outra janela foi solta num lado. */
  readonly onDrop?: ((edge: Edge) => void) | undefined;
}

/**
 * Uma janela flutuante: arredondada, com um fio em volta, e entra com a transição do app. Quando outra
 * é arrastada por cima, a metade do lado mais perto acende, mostrando onde ela vai parar.
 */
export function Tile({ children, drop, onDragOver, onDragLeave, onDrop }: TileProps): ReactElement {
  return (
    <div
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-canvas motion-safe:animate-enter"
      onDragLeave={(event) => {
        if (
          !event.currentTarget.contains(
            event.relatedTarget instanceof Node ? event.relatedTarget : null,
          )
        )
          onDragLeave?.();
      }}
      onDragOver={(event) => {
        if (!onDragOver) return;
        event.preventDefault();
        onDragOver(edgeOf(event));
      }}
      onDrop={(event) => {
        if (!onDrop) return;
        event.preventDefault();
        onDrop(edgeOf(event));
      }}
    >
      {children}
      {drop && (
        <div
          aria-hidden
          className={`pointer-events-none absolute z-10 rounded-xl bg-accent opacity-20 transition-all ${ZONES[drop]}`}
        />
      )}
    </div>
  );
}
