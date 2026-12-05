import { useMemo } from 'react';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** O máximo que o contrato aceita: o que anda vem todo. */
const ALL = 10_000;

/** O que falta testar num projeto: o que roda, o que espera e como vão as baterias disso. */
export interface Queue {
  /** As que rodam agora, pela vaga. */
  readonly running: readonly TestRun[];
  /** As que esperam, na ordem da fila. */
  readonly queued: readonly TestRun[];
  /** As baterias das que andam: as que passaram, as que falharam e as que ainda vão rodar. */
  readonly suites: { readonly passed: number; readonly failed: number; readonly pending: number };
}

/** As baterias das execuções: as que passaram, as que falharam (ou estouraram) e as sem resultado. */
function suitesOf(runs: readonly TestRun[]): Queue['suites'] {
  const results = runs.flatMap((run) => run.results);
  return {
    passed: results.filter((result) => result.status === 'passed').length,
    failed: results.filter((result) => result.status === 'failed' || result.status === 'timeout')
      .length,
    pending: runs.reduce((sum, run) => sum + run.suites.length - run.results.length, 0),
  };
}

function queueOf(runs: readonly TestRun[]): Queue {
  return {
    running: runs
      .filter((run) => run.status === 'running')
      .toSorted((one, other) => (one.slot ?? 0) - (other.slot ?? 0)),
    queued: runs
      .filter((run) => run.status === 'queued')
      .toSorted((one, other) => one.ahead - other.ahead),
    suites: suitesOf(runs),
  };
}

/** O que ainda anda no projeto (`null`: não deu para ler), relido a cada `tests:changed` dele. */
function resourceOf(project: string): Resource<readonly TestRun[] | null> {
  return {
    load: () =>
      window.verbo.tests
        .list({ project, live: true, limit: ALL })
        .then((listed) => (listed.ok ? listed.value.runs : null)),
    watch: [{ channel: testsEvents.changed.channel, when: (data) => data.project === project }],
  };
}

/**
 * A fila de testes de um projeto (a raiz dele), relida quando o servidor avisa que uma execução dele
 * mudou: só o que ainda anda. `undefined` enquanto não veio (ou quando não deu para ler).
 */
export function useQueue(project: string): Queue | undefined {
  const key = `tests/queue/${project}`;
  const runs = useResources([key], () => resourceOf(project)).values.get(key);
  return useMemo(() => (runs ? queueOf(runs) : undefined), [runs]);
}
