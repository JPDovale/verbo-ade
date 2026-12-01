import { useState, type ReactNode } from 'react';
import type { Drop } from './use-tiles.hook';

/** O que está sendo arrastado: uma janela inteira (pelo cabeçalho) ou uma aba dela. */
export interface Dragged {
  readonly kind: 'window' | 'tab';
  readonly id: string;
}

/** Como uma janela se move: a alça do cabeçalho, o lado que acende, e soltar. */
export interface Moves {
  readonly onDragStart: () => void;
  readonly onDragEnd: () => void;
  readonly drop: Drop | undefined;
  readonly onDragOver: (edge: Drop) => void;
  readonly onDragLeave: () => void;
  readonly onDrop: (edge: Drop) => void;
  /** A faixa das abas da janela (com uma aba só, nenhuma). */
  readonly tabs?: ReactNode;
  /** A pessoa tocou na janela. */
  readonly onFocus?: (() => void) | undefined;
}

/** O arrastar das janelas e das abas: o de cada janela e o de cada aba. */
export interface Dragging {
  readonly window: (id: string) => Moves;
  readonly tab: (id: string) => {
    readonly onDragStart: () => void;
    readonly onDragEnd: () => void;
  };
}

/**
 * O arrastar das janelas e das abas: o que está sendo arrastado, sobre qual janela e onde. Soltar
 * chama `drop` com o que foi arrastado, a janela de baixo e o lado (ou o centro); só acende onde
 * `accepts` diz que soltar muda algo.
 */
export function useMoves(
  drop: (source: Dragged, target: string, edge: Drop) => void,
  accepts: (source: Dragged, target: string, edge: Drop) => boolean = (source, target) =>
    source.kind === 'tab' || source.id !== target,
): Dragging {
  const [dragging, setDragging] = useState<Dragged>();
  const [over, setOver] = useState<{ readonly id: string; readonly edge: Drop }>();
  const end = (): void => {
    setDragging(undefined);
    setOver(undefined);
  };
  return {
    window: (id) => ({
      onDragStart: () => setDragging({ kind: 'window', id }),
      onDragEnd: end,
      drop: over?.id === id ? over.edge : undefined,
      onDragOver: (edge) =>
        setOver(dragging && accepts(dragging, id, edge) ? { id, edge } : undefined),
      onDragLeave: () => setOver((current) => (current?.id === id ? undefined : current)),
      onDrop: (edge) => {
        if (dragging && accepts(dragging, id, edge)) drop(dragging, id, edge);
        end();
      },
    }),
    tab: (id) => ({ onDragStart: () => setDragging({ kind: 'tab', id }), onDragEnd: end }),
  };
}
