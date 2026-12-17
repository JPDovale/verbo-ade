import { useCallback, useRef, useState } from 'react';

/** Um pedido de pasta em aberto: para que ela é, e como responder a quem pediu. */
interface Request {
  readonly title: string;
  readonly settle: (path: string | null) => void;
}

export interface Picking {
  /** O pedido em aberto (o seletor fica à mostra enquanto houver um). */
  readonly request: { readonly title: string } | undefined;
  /** Pede uma pasta: resolve com o caminho escolhido, ou `null` quando a pessoa desiste. */
  readonly ask: (title: string) => Promise<string | null>;
  readonly choose: (path: string) => void;
  readonly cancel: () => void;
}

/**
 * Os pedidos de pasta ao seletor do app (o da máquina remota em foco), um por vez: quem pede espera a
 * resposta, e quem desenha o seletor a dá. Um pedido novo desiste do anterior. Vive com a árvore da
 * máquina: trocar de máquina leva embora o pedido aberto junto com quem o esperava.
 */
export function usePicking(): Picking {
  const [request, setRequest] = useState<Request | undefined>();
  const pending = useRef<Request | undefined>(undefined);
  const settle = useCallback((path: string | null) => {
    pending.current?.settle(path);
    pending.current = undefined;
    setRequest(undefined);
  }, []);
  const ask = useCallback(
    (title: string) =>
      new Promise<string | null>((resolve) => {
        pending.current?.settle(null);
        const next = { title, settle: resolve };
        pending.current = next;
        setRequest(next);
      }),
    [],
  );
  return {
    request: request && { title: request.title },
    ask,
    choose: settle,
    cancel: () => settle(null),
  };
}
