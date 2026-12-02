import { useEffect, useState } from 'react';

/** De quanto em quanto tempo a barra pergunta se há uma versão pronta, em milissegundos. */
const EVERY = 60 * 1000;

export interface Update {
  /** A versão nova já baixada, pronta para instalar; `null` sem nenhuma. */
  readonly ready: string | null;
  /** Reinicia o app para instalar a versão pronta. */
  readonly install: () => void;
}

/**
 * A atualização do app vista da barra de título: o processo principal procura e baixa as versões
 * novas sozinho, e aqui só se pergunta se há uma pronta (ao abrir, a cada minuto e quando a janela
 * volta ao foco).
 */
export function useUpdate(every = EVERY): Update {
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    const read = (): void => {
      void window.verbo.updates.state({}).then((result) => {
        if (result.ok) setReady(result.value.status === 'ready' ? result.value.version : null);
      });
    };
    read();
    const timer = setInterval(read, every);
    window.addEventListener('focus', read);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', read);
    };
  }, [every]);
  return { ready, install: () => void window.verbo.updates.install({}) };
}
