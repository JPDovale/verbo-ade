import { useEffect, useMemo, useState } from 'react';
import type { PullView } from '../../../../../shared/schemas/metrics.schema';

const POLL_MS = 2500;
const EMPTY: PullView[] = [];

/** Uma única consulta local abastece tanto a barra quanto as janelas abertas. */
export function usePulls(enabled: boolean): ReadonlyMap<string, readonly PullView[]> {
  const [rows, setRows] = useState(EMPTY);
  useEffect(() => {
    if (!enabled || !window.verbo.metrics) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async (): Promise<void> => {
      const result = await window.verbo.metrics.pulls({}).catch(() => null);
      if (stopped) return;
      if (result?.ok) {
        const { pulls } = result.value;
        setRows((current) => (JSON.stringify(current) === JSON.stringify(pulls) ? current : pulls));
      }
      timer = setTimeout(() => void read(), POLL_MS);
    };
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [enabled]);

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
