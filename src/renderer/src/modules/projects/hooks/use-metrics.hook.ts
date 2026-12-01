import { useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { MetricsReport } from '../../../../../shared/schemas/metrics.schema';

type State =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly report: MetricsReport }
  | { readonly status: 'failed'; readonly error: AppError };

/** De quanto em quanto tempo o relatório é relido com a janela aberta. */
const POLL_MS = 5000;

/**
 * O relatório versionado de um projeto, relido sozinho a cada `poll` milissegundos enquanto a janela
 * está aberta (uma tarefa que termina entra sem ninguém pedir); o mesmo relatório não redesenha nada.
 */
export function useMetrics(project: string, poll = POLL_MS): State {
  const [loaded, setLoaded] = useState<{ readonly project: string; readonly state: State }>();
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unavailable = { code: 'metrics-unavailable', message: 'Metrics unavailable.' };
    const read = async (): Promise<void> => {
      const result = await window.verbo.metrics.report({ project }).catch(() => null);
      if (stopped) return;
      const state: State = result?.ok
        ? { status: 'ready', report: result.value }
        : { status: 'failed', error: result?.error ?? unavailable };
      setLoaded((current) =>
        current?.project === project && JSON.stringify(current.state) === JSON.stringify(state)
          ? current
          : { project, state },
      );
      timer = setTimeout(() => void read(), poll);
    };
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [project, poll]);
  return loaded?.project === project ? loaded.state : { status: 'loading' };
}
