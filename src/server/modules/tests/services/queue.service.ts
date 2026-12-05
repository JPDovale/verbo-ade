import type { testsContract } from '../../../../shared/contracts/tests.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { QueueRepository } from '../repositories/queue.repository';

/** A fila de um projeto como a janela a mostra. */
export type Queue = OutputOf<typeof testsContract.queue>;

/** As baterias da execução que falharam ou estouraram o prazo. */
function failedOf(run: TestRun): number {
  return run.results.filter(({ status }) => status === 'failed' || status === 'timeout').length;
}

/** A execução com as baterias que falharam contadas. */
function countedOf(run: TestRun): Queue['running'][number] {
  return { ...run, failed: failedOf(run) };
}

/** As baterias das execuções: as que passaram, as que falharam (ou estouraram) e as sem resultado. */
function suitesOf(runs: readonly TestRun[]): Queue['suites'] {
  const counts = { passed: 0, failed: 0, pending: 0 };
  for (const run of runs) {
    counts.pending += Math.max(0, run.suites.length - run.results.length);
    for (const { status } of run.results) {
      if (status === 'passed') counts.passed += 1;
      if (status === 'failed' || status === 'timeout') counts.failed += 1;
    }
  }
  return counts;
}

/**
 * O que falta testar num projeto, já em ordem: as que rodam pela vaga, as que esperam na ordem da
 * fila, e as baterias delas contadas. O cliente só mostra.
 */
export class QueueService {
  constructor(private readonly queue: QueueRepository) {}

  execute(project: string): Result<Queue, AppError> {
    const runs = this.queue.all(project);
    const running = runs
      .filter((run) => run.status === 'running')
      .toSorted((one, other) => (one.slot ?? 0) - (other.slot ?? 0));
    const queued = runs
      .filter((run) => run.status === 'queued')
      .toSorted((one, other) => one.ahead - other.ahead);
    return ok({
      running: running.map(countedOf),
      queued: queued.map(countedOf),
      suites: suitesOf([...running, ...queued]),
    });
  }
}
