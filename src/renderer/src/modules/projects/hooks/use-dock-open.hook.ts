import { useSyncExternalStore } from 'react';

/** Onde fica guardado, neste aparelho, se a seção de um chat está recolhida. */
function keyOf(chat: string): string {
  return `verbo-ade.dock:${chat}`;
}

/** O aviso de que a pessoa recolheu ou abriu a seção de um chat (o id dele vai no evento). */
const CHANGED = 'verbo-ade:dock';

/**
 * Se a seção lateral do chat dado está aberta: cada chat tem a sua (recolher numa janela não mexe nas
 * outras), lembrada quando o app volta.
 */
export function useDockOpen(chat: string): {
  readonly open: boolean;
  readonly toggle: () => void;
} {
  const open = useSyncExternalStore(
    (listen) => {
      const heard = (event: Event): void => {
        if (event instanceof CustomEvent && event.detail === chat) listen();
      };
      window.addEventListener(CHANGED, heard);
      return () => window.removeEventListener(CHANGED, heard);
    },
    () => localStorage.getItem(keyOf(chat)) !== 'closed',
  );
  return {
    open,
    toggle: () => {
      localStorage.setItem(keyOf(chat), open ? 'closed' : 'open');
      window.dispatchEvent(new CustomEvent(CHANGED, { detail: chat }));
    },
  };
}
