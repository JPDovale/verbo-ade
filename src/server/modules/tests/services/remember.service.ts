import {
  testCacheKey,
  type Recipe,
  type SuiteResult,
  type TestRun,
} from '../../../../shared/schemas/sandbox.schema';
import type { QueueRepository } from '../repositories/queue.repository';

/** Quantas baterias o cache guarda: passou disso, as mais antigas saem. */
const CACHED = 500;

/** O tanto do fim da saída guardado por bateria no cache (de uma que passou, pouco importa). */
const CACHED_TAIL = 1000;

/**
 * Guarda o resultado de uma bateria que rodou: a que passou entra no cache (no fim; as mais antigas
 * saem), a que falhou ou passou do limite sai dele (o passe com a mesma chave não é de confiança). A
 * pulada e a reaproveitada não entram de novo.
 */
export class RememberService {
  constructor(private readonly queue: QueueRepository) {}

  execute(run: Omit<TestRun, 'ahead'>, recipe: Recipe, result: SuiteResult): void {
    if (result.reused !== undefined || result.status === 'skipped') return;
    const key = testCacheKey(run, recipe, result.suite);
    if (key === undefined) return;
    const cache = this.queue.cache();
    const kept = cache.filter((entry) => entry.key !== key);
    const passed = result.status === 'passed';
    if (!passed && kept.length === cache.length) return;
    const { suite, code, seconds } = result;
    const tail = result.tail.length > CACHED_TAIL ? result.tail.slice(-CACHED_TAIL) : result.tail;
    const added = { key, run: run.id, suite, code, seconds, tail };
    this.queue.store(passed ? [...kept, added].slice(-CACHED) : kept);
  }
}
