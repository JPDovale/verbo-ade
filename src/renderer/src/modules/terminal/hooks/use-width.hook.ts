import { useSyncExternalStore } from 'react';

/** Onde a largura da seção do terminal fica guardada neste aparelho. */
const KEY = 'verbo-ade.terminal-width';
const CHANGED = 'verbo-ade:terminal-width';

/** A largura em 48 avos da janela: a de partida, a menor e a maior. */
const START = 20;
const SMALLEST = 10;
const LARGEST = 36;

function subscribe(listen: () => void): () => void {
  window.addEventListener(CHANGED, listen);
  return () => window.removeEventListener(CHANGED, listen);
}

function stored(): number {
  const width = Number(localStorage.getItem(KEY));
  return width >= SMALLEST && width <= LARGEST ? width : START;
}

export interface Width {
  /** Em 48 avos da janela. */
  readonly width: number;
  /** A divisa andou essa fração da janela (para a direita, positiva: o terminal encolhe). */
  readonly drag: (fraction: number) => void;
}

/** A largura da seção do terminal: arrastada, vale para todas as janelas e é lembrada. */
export function useWidth(): Width {
  const width = useSyncExternalStore(subscribe, stored);
  return {
    width,
    drag: (fraction) => {
      // Lido na hora: vários avisos chegam antes de a tela redesenhar.
      const next = Math.min(LARGEST, Math.max(SMALLEST, stored() - fraction * 48));
      localStorage.setItem(KEY, String(next));
      window.dispatchEvent(new Event(CHANGED));
    },
  };
}
