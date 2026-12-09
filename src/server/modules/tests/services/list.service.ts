import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Suite, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { QueueRepository } from '../repositories/queue.repository';
import type { RecipesPort } from '../../sandboxes/public.port';

/** Quantas execuções o quadro traz quando não se diz quantas. */
const LIMIT = 50;

/** De quem se quer as execuções: as destes chats, destas pastas ou destas branches. */
export interface Asked {
  readonly chats?: readonly string[] | undefined;
  readonly sources?: readonly string[] | undefined;
  readonly branches?: readonly string[] | undefined;
  /** Desde quando: pastas e branches só casam com execuções pedidas a partir daí. */
  readonly since?: string | undefined;
  /** Só as que ainda andam: rodando ou esperando na fila. */
  readonly live?: boolean | undefined;
}

/** Os estados de quem ainda anda. */
const LIVE: readonly TestRun['status'][] = ['queued', 'running'];

/** Se o valor (quando há) está entre os pedidos. */
function among(asked: readonly string[] | undefined, value: string | null): boolean {
  return value !== null && asked !== undefined && asked.includes(value);
}

/**
 * Com `live`, só as que ainda andam. Sem dizer de quem, todas servem. O chat que pediu é único; a pasta e a branch, não (uma branch
 * apagada ou renomeada devolve o nome a outra tarefa): elas só casam com execuções a partir de `since`.
 */
function wanted(run: TestRun, { since, live, ...asked }: Asked): boolean {
  if (live === true && !LIVE.includes(run.status)) return false;
  if (Object.values(asked).every((one) => one === undefined)) return true;
  if (among(asked.chats, run.requester)) return true;
  const recent = since === undefined || Date.parse(run.created) >= Date.parse(since);
  return recent && (among(asked.sources, run.source) || among(asked.branches, run.branch));
}

/** Os testes de um projeto: as vagas, as baterias (nenhuma sem `tests`) e as execuções. */
export interface Board {
  readonly parallel: number;
  readonly suites: readonly Suite[];
  /** As mais novas primeiro, até o limite pedido. */
  readonly runs: readonly TestRun[];
  /** Quantas o projeto tem ao todo. */
  readonly total: number;
  /** Quantas de cada filtro do quadro, entre todas. */
  readonly counts: Counts;
}

/** As contagens dos filtros do quadro: andando, falharam, da pessoa e de agentes. */
interface Counts {
  readonly live: number;
  readonly failed: number;
  readonly mine: number;
  readonly agents: number;
}

/** Os estados de quem falhou. */
const FAILED: readonly TestRun['status'][] = ['failed', 'error'];

/** Conta, entre as execuções, as de cada filtro do quadro. */
function countsOf(runs: readonly TestRun[]): Counts {
  const live = runs.reduce((sum, run) => sum + Number(LIVE.includes(run.status)), 0);
  const failed = runs.reduce((sum, run) => sum + Number(FAILED.includes(run.status)), 0);
  const mine = runs.reduce((sum, run) => sum + Number(run.requester === null), 0);
  return { live, failed, mine, agents: runs.length - mine };
}

/** O quadro dos testes de um projeto: a receita (vagas e baterias) e a fila com as últimas execuções. */
export class ListService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly recipes: RecipesPort,
  ) {}

  execute(project: string, limit = LIMIT, asked: Asked = {}): Result<Board, AppError> {
    const recipe = this.recipes.read(project);
    const tests = recipe.ok ? recipe.value?.tests : undefined;
    const runs = this.queue.all(project).filter((run) => wanted(run, asked));
    return ok({
      parallel: tests?.parallel ?? 0,
      suites: tests?.suites ?? [],
      runs: runs.slice(0, limit),
      total: runs.length,
      counts: countsOf(runs),
    });
  }
}
