import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { AdmitService } from './admit.service';
import type { ScopeService } from './scope.service';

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
  /**
   * Os caminhos (arquivos, pastas ou globs, relativos à raiz da pasta) sobre os quais as baterias
   * rodam; sem nenhum, o repositório inteiro.
   */
  readonly paths?: readonly string[] | undefined;
}

/** O agente que pediu, na execução (nada quando não é o chat de um). */
function askedBy(agent: string | undefined): Partial<Pick<TestRun, 'agent'>> {
  return agent === undefined ? {} : { agent };
}

/** Sem o cache, só quando pedido. */
function freshOf(fresh: boolean | undefined): Partial<Pick<TestRun, 'fresh'>> {
  return fresh === true ? { fresh } : {};
}

/** Os caminhos e as baterias que ficaram de fora, na execução, só quando há. */
function scopeOf(
  paths: string[],
  pathless: string[],
): Partial<Pick<TestRun, 'paths' | 'pathless'>> {
  return {
    ...(paths.length === 0 ? {} : { paths }),
    ...(pathless.length === 0 ? {} : { pathless }),
  };
}

/**
 * Põe um pedido de testes na fila do projeto da pasta: tira a foto do código dela como está agora
 * (o que quem pede ainda não commitou também vai), para o que ela mudar depois não entrar nessa
 * execução. Antes da foto, o escopo do pedido (`ScopeService`): o projeto precisa ter `tests` na
 * receita, as baterias pedidas, existir nela, e os caminhos, ser válidos; com eles, só rodam as
 * baterias que os aceitam, e a execução os leva. A execução leva a base do código que o pedido diz e
 * a árvore da foto (a chave do cache das baterias); se todas as baterias pedidas já passaram com
 * essa chave, ela já entra terminada.
 */
export class EnqueueService {
  constructor(
    private readonly git: GitProvider,
    private readonly scope: ScopeService,
    private readonly admit: AdmitService,
    private readonly clock: ClockProvider,
  ) {}

  /** Põe o pedido na fila, com a branch base do código (sem o `origin/`; `null` sem uma). */
  async execute(
    request: Request & { readonly base: string | null },
  ): Promise<Result<TestRun, AppError>> {
    const project = await this.git.main(request.source);
    if (!project.ok) return project;
    const scope = this.scope.execute(project.value, request.suites, request.paths ?? []);
    if (!scope.ok) return scope;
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
      suites: scope.value.suites,
      ...scopeOf(scope.value.paths, scope.value.pathless),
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
    return await this.admit.execute(run, scope.value.recipe);
  }
}
