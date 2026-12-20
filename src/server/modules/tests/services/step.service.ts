import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Suite, SuiteResult, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { QueueRepository } from '../repositories/queue.repository';
import type { Ready } from './provision.service';
import type { RecallService } from './recall.service';
import type { RememberService } from './remember.service';
import type { SuiteService } from './suite.service';

/**
 * Uma bateria da execução, na vaga pronta: pulada (a execução foi cancelada, ou ela saiu da receita,
 * ou, numa execução com caminhos, não os aceita mais),
 * do cache (já passou com a mesma chave) ou rodada. O resultado vai para a execução assim que sai e,
 * quando diz algo do código (a execução não foi cancelada), para o cache.
 */
export class StepService {
  constructor(
    private readonly suite: SuiteService,
    private readonly queue: QueueRepository,
    private readonly recall: RecallService,
    private readonly remember: RememberService,
  ) {}

  /**
   * Síncrono quando a bateria não roda (pulada, do cache): ela entra na hora, sem esperar. A que roda
   * volta como a própria promessa da bateria, com o resultado já anotado quando quem espera acorda.
   */
  execute(
    run: TestRun,
    ready: Ready,
    id: string,
    env: Readonly<Record<string, string>>,
  ): Result<SuiteResult, AppError> | Promise<Result<SuiteResult, AppError>> {
    const next = this.next(run, ready, id);
    if ('status' in next) return this.keep(run, ready, ok(next));
    const running = this.suite.execute(ready.slot, next, env, run.id);
    void running.then(
      (result) => this.keep(run, ready, result),
      // A falha da bateria chega a quem esperou por ela (a promessa devolvida); aqui, nada a guardar.
      () => null,
    );
    return running;
  }

  /** O resultado vai à execução e, quando diz algo do código, ao cache. */
  private keep(
    run: TestRun,
    ready: Ready,
    result: Result<SuiteResult, AppError>,
  ): Result<SuiteResult, AppError> {
    if (!result.ok) return result;
    // Uma bateria parada por um cancelamento não diz nada sobre o código: não mexe no cache.
    if (!this.queue.cancelled(run.id)) this.remember.execute(run, ready.recipe, result.value);
    this.queue.record(run.id, result.value);
    return result;
  }

  /**
   * O resultado sem rodar a bateria (pulada, ou do cache), ou a bateria a rodar: numa execução com
   * caminhos, com o comando `paths` dela (sem ele na receita, pulada).
   */
  private next(run: TestRun, ready: Ready, id: string): SuiteResult | Suite {
    const suite = ready.suites.find((item) => item.id === id);
    const command = run.paths === undefined ? suite?.run : suite?.paths;
    if (this.queue.cancelled(run.id) || suite === undefined || command === undefined)
      return { suite: id, status: 'skipped', code: null, seconds: 0, tail: '' };
    return this.recall.execute(run, ready.recipe, id) ?? { ...suite, run: command };
  }
}
