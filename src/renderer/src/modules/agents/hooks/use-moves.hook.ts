import { useState } from 'react';

/** Os lados de uma janela onde outra pode ser solta. */
type Edge = 'left' | 'right' | 'top' | 'bottom';

/** Como uma janela se move: a alça do cabeçalho, o lado que acende, e soltar. */
export interface Moves {
  readonly onDragStart: () => void;
  readonly onDragEnd: () => void;
  readonly drop: Edge | undefined;
  readonly onDragOver: (edge: Edge) => void;
  readonly onDragLeave: () => void;
  readonly onDrop: (edge: Edge) => void;
}

/**
 * O arrastar das janelas: qual está sendo arrastada, sobre qual e de que lado. Soltar chama `move`
 * com a janela, a de baixo e o lado; arrastar sobre ela mesma não acende nada.
 */
export function useMoves(
  move: (id: string, target: string, edge: Edge) => void,
): (id: string) => Moves {
  const [dragging, setDragging] = useState<string>();
  const [drop, setDrop] = useState<{ readonly id: string; readonly edge: Edge }>();
  const end = (): void => {
    setDragging(undefined);
    setDrop(undefined);
  };
  return (id) => ({
    onDragStart: () => setDragging(id),
    onDragEnd: end,
    drop: drop?.id === id ? drop.edge : undefined,
    onDragOver: (edge) => setDrop(dragging && dragging !== id ? { id, edge } : undefined),
    onDragLeave: () => setDrop((current) => (current?.id === id ? undefined : current)),
    onDrop: (edge) => {
      if (dragging && dragging !== id) move(dragging, id, edge);
      end();
    },
  });
}
