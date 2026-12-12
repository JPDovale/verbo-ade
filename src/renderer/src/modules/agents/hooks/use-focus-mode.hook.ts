import { useSyncExternalStore } from 'react';

/** Onde o modo foco fica guardado neste aparelho (`'on'`, ligado; outro valor ou nada, desligado). */
const KEY = 'verbo-ade.focus-mode';
const CHANGED = 'verbo-ade:focus-mode';

function subscribe(listen: () => void): () => void {
  window.addEventListener(CHANGED, listen);
  return () => window.removeEventListener(CHANGED, listen);
}

function stored(): boolean {
  return localStorage.getItem(KEY) === 'on';
}

export interface FocusMode {
  /** Ligado: uma janela só ocupa a área inteira, e nada divide a tela. */
  readonly on: boolean;
  readonly choose: (on: boolean) => void;
}

/**
 * O modo foco da seção Agentes: um chat por vez, sem dividir a tela. É deste aparelho (fica fora da
 * mesa salva e das configurações) e vale para todos os contextos; quem o lê (as Configurações e a
 * mesa) fica em sincronia a cada troca.
 */
export function useFocusMode(): FocusMode {
  const on = useSyncExternalStore(subscribe, stored);
  return {
    on,
    choose: (next) => {
      localStorage.setItem(KEY, next ? 'on' : 'off');
      window.dispatchEvent(new Event(CHANGED));
    },
  };
}
