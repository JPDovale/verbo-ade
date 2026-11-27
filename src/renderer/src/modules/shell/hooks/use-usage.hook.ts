import { useCallback, useEffect, useState } from 'react';
import type { AccountUsage } from '../../../../../shared/schemas/connection.schema';

/** De quanto em quanto tempo o uso é perguntado de novo, em milissegundos. */
const EVERY = 5 * 60 * 1000;

export interface Usage {
  /** O uso de cada conta (nenhuma enquanto a primeira leitura não chega, ou se ela falhou). */
  readonly accounts: readonly AccountUsage[];
  /** Pergunta de novo, agora. */
  readonly refresh: () => void;
}

/**
 * O uso do plano de cada conta desta máquina: lido ao abrir o app, de novo a cada cinco minutos e
 * quando a janela volta ao foco (o uso muda enquanto a pessoa trabalha em outro lugar).
 */
export function useUsage(every = EVERY): Usage {
  const [accounts, setAccounts] = useState<readonly AccountUsage[]>([]);
  const refresh = useCallback(() => {
    void window.imago.connections.usage({}).then((result) => {
      if (result.ok) setAccounts(result.value.accounts);
    });
  }, []);
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, every);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh, every]);
  return { accounts, refresh };
}
