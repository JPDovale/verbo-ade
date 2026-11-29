import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Terminal } from '../../../../../shared/schemas/terminal.schema';

/** O tamanho de partida de um shell: a tela diz o dela assim que aparece. */
const START = { cols: 80, rows: 24 };

export interface Sessions {
  /** As sessões do sandbox (`undefined` enquanto não chegam). */
  readonly list: readonly Terminal[] | undefined;
  readonly failed: string | undefined;
  /** Abre um shell novo: a sessão, se deu. */
  readonly open: () => Promise<Terminal | undefined>;
  readonly close: (id: string) => Promise<void>;
}

/** Os terminais de um sandbox: os que já estão abertos, abrir outro e fechar. */
export function useSessions(sandbox: string): Sessions {
  const [list, setList] = useState<readonly Terminal[]>();
  const [error, setError] = useState<AppError>();
  const reload = useCallback(
    () =>
      window.verbo.terminals.list({ sandbox }).then((listed) => {
        setError(listed.ok ? undefined : listed.error);
        if (listed.ok) setList(listed.value.terminals);
      }),
    [sandbox],
  );
  useEffect(() => void reload(), [reload]);
  return {
    list,
    failed: error?.message,
    open: async () => {
      const opened = await window.verbo.terminals.open({ sandbox, ...START });
      setError(opened.ok ? undefined : opened.error);
      if (!opened.ok) return;
      setList((current) => [...(current ?? []), opened.value]);
      return opened.value;
    },
    close: async (id) => {
      setList((current) => current?.filter((terminal) => terminal.id !== id));
      await window.verbo.terminals.close({ id });
    },
  };
}
