import { useCallback, useState } from 'react';
import type { AccountUsage } from '../../../../../shared/schemas/connection.schema';
import { useSample } from '../../../shared/hooks/use-sample.hook';

/** De quanto em quanto tempo o uso é perguntado de novo, em milissegundos. */
const EVERY = 5 * 60 * 1000;

export interface Usage {
  /** O uso de cada conta (nenhuma enquanto a primeira leitura não chega, ou se ela falhou). */
  readonly accounts: readonly AccountUsage[];
  /** Pergunta de novo, agora. */
  readonly refresh: () => void;
}

/**
 * O uso do plano de cada conta desta máquina, uma medida de fora do app (sem evento): amostrado ao
 * abrir o app, de novo a cada cinco minutos e quando a janela volta ao foco (o uso muda enquanto a
 * pessoa trabalha em outro lugar).
 */
export function useUsage(every = EVERY): Usage {
  const [accounts, setAccounts] = useState<readonly AccountUsage[]>([]);
  const refresh = useCallback(() => {
    void window.verbo.connections.usage({}).then((result) => {
      if (result.ok) setAccounts(result.value.accounts);
    });
  }, []);
  useSample(refresh, every);
  return { accounts, refresh };
}
