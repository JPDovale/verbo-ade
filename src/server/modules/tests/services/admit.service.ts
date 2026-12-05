import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Recipe, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { QueueRepository } from '../repositories/queue.repository';
import type { RecallService } from './recall.service';

/**
 * Põe a execução na fila. A execução cujas baterias todas já passaram neste código (a mesma foto,
 * base e receita) entra terminada, sem esperar a vez nem ocupar uma vaga: os resultados vêm do cache
 * e a foto se solta.
 */
export class AdmitService {
  constructor(
    private readonly git: GitProvider,
    private readonly queue: QueueRepository,
    private readonly recall: RecallService,
  ) {}

  async execute(run: TestRun, recipe: Recipe | null): Promise<Result<TestRun, AppError>> {
    return this.queue.add(await this.settled(run, recipe));
  }

  private async settled(run: TestRun, recipe: Recipe | null): Promise<TestRun> {
    if (recipe === null) return run;
    const found = run.suites.map((suite) => this.recall.execute(run, recipe, suite));
    const reused = found.filter((result) => result !== undefined);
    if (reused.length < run.suites.length) return run;
    await this.git.release(run.project, `tests/${run.id}`);
    return { ...run, status: 'passed', results: reused, finished: run.created };
  }
}
