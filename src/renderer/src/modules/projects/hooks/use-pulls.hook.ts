import { useMemo } from 'react';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { metricsEvents } from '../../../../../shared/contracts/metrics.contract';
import type { PullView } from '../../../../../shared/schemas/metrics.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

const EMPTY: readonly PullView[] = [];

/** A chave do recurso no store. */
const KEY = 'metrics/pulls';

/** Os PRs das tarefas (uma leitura que falha deixa os de antes), relidos quando as métricas ou um chat mudam. */
const RESOURCE: Resource<readonly PullView[]> = {
  load: async (current) => {
    const result = await window.verbo.metrics.pulls({}).catch(() => null);
    return result?.ok ? result.value.pulls : (current ?? EMPTY);
  },
  watch: [{ channel: metricsEvents.changed.channel }, { channel: chatsEvents.changed.channel }],
};

/** Uma única consulta local abastece tanto a barra quanto as janelas abertas. */
export function usePulls(enabled: boolean): ReadonlyMap<string, readonly PullView[]> {
  const rows = useResources(enabled ? [KEY] : [], () => RESOURCE).values.get(KEY) ?? EMPTY;

  return useMemo(() => {
    const indexed = new Map<string, PullView[]>();
    for (const pull of rows) {
      const found = indexed.get(pull.chat);
      if (found) found.push(pull);
      else indexed.set(pull.chat, [pull]);
    }
    return indexed;
  }, [rows]);
}
