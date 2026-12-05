import {
  testCacheKey,
  type Recipe,
  type SuiteResult,
  type TestRun,
} from '../../../../shared/schemas/sandbox.schema';
import type { QueueRepository } from '../repositories/queue.repository';

/**
 * O resultado de uma bateria que já passou com a mesma chave (a mesma foto, a mesma base e a mesma
 * definição na receita), marcado com a execução de onde veio. Uma execução `fresh` não reaproveita.
 */
export class RecallService {
  constructor(private readonly queue: QueueRepository) {}

  execute(run: Omit<TestRun, 'ahead'>, recipe: Recipe, suite: string): SuiteResult | undefined {
    const key = run.fresh === true ? undefined : testCacheKey(run, recipe, suite);
    const found = key === undefined ? undefined : this.queue.cache().find((one) => one.key === key);
    if (found === undefined) return undefined;
    const { code, seconds, tail } = found;
    return { suite, status: 'passed', code, seconds, tail, reused: found.run };
  }
}
