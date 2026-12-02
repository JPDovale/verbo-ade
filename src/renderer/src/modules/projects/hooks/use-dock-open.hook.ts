import { useSyncExternalStore } from 'react';

/** Onde fica guardado, neste aparelho, se a seção está recolhida. */
const KEY = 'verbo-ade.dock';

/** O aviso de que a pessoa recolheu ou abriu a seção: as outras janelas acompanham. */
const CHANGED = 'verbo-ade:dock';

function subscribe(listen: () => void): () => void {
  window.addEventListener(CHANGED, listen);
  return () => window.removeEventListener(CHANGED, listen);
}

function isOpen(): boolean {
  return localStorage.getItem(KEY) !== 'closed';
}

/** Se a seção está aberta: igual em todas as janelas, e lembrado quando o app volta. */
export function useDockOpen(): { readonly open: boolean; readonly toggle: () => void } {
  const open = useSyncExternalStore(subscribe, isOpen);
  return {
    open,
    toggle: () => {
      localStorage.setItem(KEY, open ? 'closed' : 'open');
      window.dispatchEvent(new Event(CHANGED));
    },
  };
}
