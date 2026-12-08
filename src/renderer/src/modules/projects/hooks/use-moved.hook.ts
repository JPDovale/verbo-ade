import { useEffect } from 'react';

/** O aviso de que o projeto de um contexto agora é outro repositório (o principal trocou). */
const MOVED = 'verbo-ade:context-moved';

/** De que projeto para qual o contexto foi. */
export interface Moved {
  readonly from: string;
  readonly to: string;
}

/** Avisa que o contexto do projeto agora é o do outro repositório. */
function announce(from: string, to: string): void {
  window.dispatchEvent(new CustomEvent<Moved>(MOVED, { detail: { from, to } }));
}

/**
 * Quando o contexto de um projeto vai para outro repositório (o principal trocou, ou a pessoa abriu o
 * principal de um repositório que é pasta dele): ouve, com o ouvinte dado, e devolve como avisar.
 */
export function useMoved(listener?: (moved: Moved) => void): (from: string, to: string) => void {
  useEffect(() => {
    if (listener === undefined) return;
    const listen = (event: Event): void => listener((event as CustomEvent<Moved>).detail);
    window.addEventListener(MOVED, listen);
    return () => window.removeEventListener(MOVED, listen);
  }, [listener]);
  return announce;
}
