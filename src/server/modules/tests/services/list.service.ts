import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Suite, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import type { QueueRepository } from '../repositories/queue.repository';

/** Quantas execuções o quadro traz quando não se diz quantas. */
const LIMIT = 50;

/** Os testes de um projeto: as vagas, as baterias (nenhuma sem `tests`) e as execuções. */
export interface Board {
  readonly parallel: number;
  readonly suites: readonly Suite[];
  /** As mais novas primeiro, até o limite pedido. */
  readonly runs: readonly TestRun[];
  /** Quantas o projeto tem ao todo. */
  readonly total: number;
}

/** O quadro dos testes de um projeto: a receita (vagas e baterias) e a fila com as últimas execuções. */
export class ListService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly recipes: RecipesRepository,
  ) {}

  execute(project: string, limit = LIMIT): Result<Board, AppError> {
    const recipe = this.recipes.read(project);
    const tests = recipe.ok ? recipe.value?.tests : undefined;
    const runs = this.queue.all(project);
    return ok({
      parallel: tests?.parallel ?? 0,
      suites: tests?.suites ?? [],
      runs: runs.slice(0, limit),
      total: runs.length,
    });
  }
}
