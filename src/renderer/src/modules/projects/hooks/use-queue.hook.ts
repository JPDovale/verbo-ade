import { useEffect, useState } from 'react';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';

/** De quanto em quanto tempo a fila é relida (as execuções andam sozinhas). */
const POLL_MS = 1500;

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

/**
 * A fila de testes de um projeto (a raiz dele), relida a cada `poll` milissegundos: só o que ainda
 * anda. `undefined` enquanto não veio (ou quando não deu para ler).
 */
export function useQueue(project: string, poll = POLL_MS): Queue | undefined {
  const [queue, setQueue] = useState<Queue | undefined>();
  useEffect(() => {
    // Uma resposta que chega depois de trocar de projeto (ou de sair) não vale mais.
    let current = true;
    const read = (): void =>
      void window.verbo.tests.list({ project, live: true, limit: ALL }).then((listed) => {
        if (!current) return;
        const next = listed.ok ? queueOf(listed.value.runs) : undefined;
        setQueue((shown) => (JSON.stringify(shown) === JSON.stringify(next) ? shown : next));
      });
    read();
    const timer = setInterval(read, poll);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [project, poll]);
  return queue;
}
