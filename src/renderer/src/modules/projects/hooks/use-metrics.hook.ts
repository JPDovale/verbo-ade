import { useState } from 'react';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { metricsEvents } from '../../../../../shared/contracts/metrics.contract';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

type State =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly summary: MetricsSummary }
  | { readonly status: 'failed'; readonly error: AppError };

const UNAVAILABLE = { code: 'metrics-unavailable', message: 'Metrics unavailable.' };
const LOADING: State = { status: 'loading' };

/** O fuso desta máquina: o calendário e as semanas das métricas são os dela. */
function zone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function resourceOf(project: string, limit: number): Resource<State> {
  return {
    load: async () => {
      const result = await window.verbo.metrics
        .summary({ project, timeZone: zone(), limit })
        .catch(() => null);
      return result?.ok
        ? { status: 'ready', summary: result.value }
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
 * As métricas de um projeto já apuradas pelo servidor, com `limit` tarefas no histórico, relidas
 * quando ele avisa que as métricas, um chat ou uma execução de testes do projeto mudaram. Enquanto
 * uma página maior do histórico chega, fica a que já se tinha do mesmo projeto.
 */
export function useMetrics(project: string, limit: number): State {
  const key = `metrics/summary/${project}/${String(limit)}`;
  const state = useResources([key], () => resourceOf(project, limit)).values.get(key);
  const [kept, keep] = useState<{ readonly project: string; readonly state: State }>();
  if (state !== undefined && kept?.state !== state) keep({ project, state });
  return state ?? (kept?.project === project ? kept.state : LOADING);
}
