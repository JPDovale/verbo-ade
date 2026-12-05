import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Recipe, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import type { QueueRepository } from '../repositories/queue.repository';

/** Um pedido de testes: a pasta de quem pede, as baterias (sem nenhuma, todas) e quem pede. */
export interface Request {
  readonly source: string;
  readonly suites: readonly string[];
  /** O chat que pediu (`null`: a pessoa, pela interface). */
  readonly requester: string | null;
  /** O agente desse chat (o slug), quando é o chat de um. */
  readonly agent?: string | undefined;
  /** Rodar todas as baterias, mesmo as que já passaram nesta foto (para ver se uma é instável). */
  readonly fresh?: boolean | undefined;
}

/** O agente que pediu, na execução (nada quando não é o chat de um). */
function askedBy(agent: string | undefined): Partial<Pick<TestRun, 'agent'>> {
  return agent === undefined ? {} : { agent };
}

/** Sem o cache, só quando pedido. */
function freshOf(fresh: boolean | undefined): Partial<Pick<TestRun, 'fresh'>> {
  return fresh === true ? { fresh } : {};
}

/**
 * Põe um pedido de testes na fila do projeto da pasta: tira a foto do código dela como está agora
 * (o que quem pede ainda não commitou também vai), para o que ela mudar depois não entrar nessa
 * execução. O projeto precisa ter `tests` na receita, e as baterias pedidas, existir nela. A
 * execução leva a base do código que o pedido diz e a árvore da foto (a chave do cache das baterias);
 * se todas as baterias pedidas já passaram com essa chave, ela já entra terminada.
 */
export class EnqueueService {
  constructor(
    private readonly git: GitProvider,
    private readonly recipes: RecipesRepository,
    private readonly queue: QueueRepository,
    private readonly clock: ClockProvider,
  ) {}

  /** Põe o pedido na fila, com a branch base do código (sem o `origin/`; `null` sem uma). */
  async execute(
    request: Request & { readonly base: string | null },
  ): Promise<Result<TestRun, AppError>> {
    const project = await this.git.main(request.source);
    if (!project.ok) return project;
    const recipe = this.recipes.read(project.value);
    if (!recipe.ok) return recipe;
    const tests = recipe.value?.tests;
    if (tests === undefined)
      return fail({
        code: 'no-tests',
        message:
          'O projeto ainda não diz quais são os testes: escreva `tests` em .verbo/sandbox.yaml.',
      });
    const known = tests.suites.map((suite) => suite.id);
    const unknown = request.suites.filter((suite) => !known.includes(suite));
    if (unknown.length > 0)
      return fail({
        code: 'unknown-suite',
        message: `Baterias que o projeto não tem: ${unknown.join(', ')}. As que tem: ${known.join(', ')}.`,
      });
    const token = this.clock.token();
    if (!token.ok) return token;
    const created = this.clock.now();
    if (!created.ok) return created;
    const id = `t-${token.value.slice(0, 8)}`;
    const snapshot = await this.git.snapshot(request.source, `tests/${id}`);
    if (!snapshot.ok) return snapshot;
    const run: TestRun = {
      id,
      project: project.value,
      source: request.source,
      branch: snapshot.value.branch,
      commit: snapshot.value.commit,
      tree: snapshot.value.tree,
      ...freshOf(request.fresh),
      base: request.base,
      suites: request.suites.length === 0 ? known : [...request.suites],
      requester: request.requester,
      ...askedBy(request.agent),
      status: 'queued',
      slot: null,
      ahead: 0,
      created: created.value,
      started: null,
      finished: null,
      results: [],
      error: null,
    };
    return this.queue.add(await this.settled(run, recipe.value));
  }

  /**
   * A execução cujas baterias todas já passaram neste código (a mesma foto, base e receita) nasce
   * terminada, sem esperar a vez nem ocupar uma vaga: os resultados vêm do cache e a foto se solta.
   */
  private async settled(run: TestRun, recipe: Recipe | null): Promise<TestRun> {
    if (recipe === null) return run;
    const found = run.suites.map((suite) => this.queue.recall(run, recipe, suite));
    const reused = found.filter((result) => result !== undefined);
    if (reused.length < run.suites.length) return run;
    await this.git.release(run.project, `tests/${run.id}`);
    return { ...run, status: 'passed', results: reused, finished: run.created };
  }
}
