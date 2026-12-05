import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { metricsEvents } from '../../../../../shared/contracts/metrics.contract';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { MetricsReport } from '../../../../../shared/schemas/metrics.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

type State =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly report: MetricsReport }
  | { readonly status: 'failed'; readonly error: AppError };

const UNAVAILABLE = { code: 'metrics-unavailable', message: 'Metrics unavailable.' };

function resourceOf(project: string): Resource<State> {
  return {
    load: async () => {
      const result = await window.verbo.metrics.report({ project }).catch(() => null);
      return result?.ok
        ? { status: 'ready', report: result.value }
        : { status: 'failed', error: result?.error ?? UNAVAILABLE };
    },
    watch: [
      { channel: metricsEvents.changed.channel },
      { channel: chatsEvents.changed.channel },
      { channel: testsEvents.changed.channel, when: (data) => data.project === project },
    ],
  };
}

/**
 * O relatório versionado de um projeto, relido quando o servidor avisa que as métricas, um chat ou
 * uma execução de testes do projeto mudaram (uma tarefa que termina entra sem ninguém pedir); o mesmo
 * relatório não redesenha nada.
 */
export function useMetrics(project: string): State {
  const key = `metrics/report/${project}`;
  return useResources([key], () => resourceOf(project)).values.get(key) ?? { status: 'loading' };
}
