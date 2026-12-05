import { testsEvents, type testsContract } from '../../../../../shared/contracts/tests.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/**
 * O que falta testar num projeto, como o servidor entrega: as que rodam (pela vaga), as que esperam
 * (na ordem da fila), cada uma com as baterias que falharam contadas, e como vão as baterias delas.
 */
export type Queue = OutputOf<typeof testsContract.queue>;

/** A fila do projeto (`undefined`: não deu para ler), relida a cada `tests:changed` dele. */
function resourceOf(project: string): Resource<Queue | undefined> {
  return {
    load: () =>
      window.verbo.tests
        .queue({ project })
        .then((answer) => (answer.ok ? answer.value : undefined)),
    watch: [{ channel: testsEvents.changed.channel, when: (data) => data.project === project }],
  };
}

/**
 * A fila de testes de um projeto (a raiz dele), relida quando o servidor avisa que uma execução dele
 * mudou: só o que ainda anda. `undefined` enquanto não veio (ou quando não deu para ler).
 */
export function useQueue(project: string): Queue | undefined {
  const key = `tests/queue/${project}`;
  return useResources([key], () => resourceOf(project)).values.get(key);
}
