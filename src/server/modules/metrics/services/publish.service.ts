import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { BranchesPort } from '../../projects/public.port';

/** Onde as métricas ficam no repositório do projeto (relativo à raiz dele). */
const METRICS = '.verbo/metrics';
const MESSAGE = 'chore(metrics): atualiza as métricas coletadas';
/** Quanto se espera antes de publicar: as gravações que vêm juntas (uma observação inteira) viram um commit só. */
const GATHER_MS = 2_000;

/** O que a publicação fez: o commit das métricas (`null` sem mudança) e se a base foi ao origin. */
export interface Published {
  readonly commit: string | null;
  /** A base do projeto, enquanto a raiz está em outra branch (as métricas esperam por ela). */
  readonly waiting: string | null;
  readonly synced: boolean;
}

/** A branch que recebe as métricas e se a raiz do projeto está nela. */
interface Target {
  readonly base: string;
  readonly onBase: boolean;
}

/**
 * Leva as métricas gravadas no projeto para o Git dele: o que mudou em `.verbo/metrics` vira um
 * commit na branch base (sem base escolhida, na branch em que a raiz está), só com elas, e a base vai
 * para o origin (um projeto só local fica no commit). Com a raiz em outra branch, as métricas esperam
 * ela voltar à base: um commit na base por fora deixaria a raiz sem conseguir voltar para ela. Um
 * envio que falhou fica devido e é tentado de novo na próxima publicação.
 */
export class PublishService {
  /** Os projetos com commit das métricas que ainda não foi ao origin. */
  private readonly owed = new Set<string>();
  /** A publicação já pedida de cada projeto, esperando as gravações que vêm junto. */
  private readonly gathering = new Map<string, Promise<Result<Published, AppError>>>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly git: GitProvider,
    private readonly branches: BranchesPort,
    private readonly clock: ClockProvider,
  ) {}

  /**
   * Publica as métricas do projeto depois de um instante: os pedidos que chegam nele saem numa
   * publicação só, e uma publicação roda por vez (a de um projeto não cruza com a de outro).
   */
  execute(project: string): Promise<Result<Published, AppError>> {
    const asked = this.gathering.get(project);
    if (asked !== undefined) return asked;
    const next = this.clock.sleep(GATHER_MS).then(() => {
      this.gathering.delete(project);
      return this.inTurn(project);
    });
    this.gathering.set(project, next);
    return next;
  }

  private inTurn(project: string): Promise<Result<Published, AppError>> {
    const run = this.queue.then(() => this.publish(project));
    this.queue = run.catch(() => false);
    return run;
  }

  private async publish(project: string): Promise<Result<Published, AppError>> {
    const target = await this.target(project);
    if (!target.ok || target.value === null)
      return target.ok ? ok({ commit: null, waiting: null, synced: false }) : target;
    const { base, onBase } = target.value;
    const committed = onBase ? await this.git.commit(project, [METRICS], MESSAGE) : ok(null);
    if (!committed.ok) return committed;
    if (committed.value !== null) this.owed.add(project);
    const synced = await this.send(project, base);
    if (!synced.ok) return synced;
    return ok({ commit: committed.value, waiting: onBase ? null : base, synced: synced.value });
  }

  /** A base do projeto (a do `verbo.yaml`, senão a branch da raiz); `null` sem nenhuma. */
  private async target(project: string): Promise<Result<Target | null, AppError>> {
    const known = await this.branches.execute(project);
    if (!known.ok) return known;
    const { base, current } = known.value;
    const branch = (base ?? current)?.replace(/^origin\//, '');
    return ok(branch === undefined ? null : { base: branch, onBase: current === branch });
  }

  /** Leva ao origin a base com o commit devido (se há um): se ela foi. */
  private async send(project: string, base: string): Promise<Result<boolean, AppError>> {
    if (!this.owed.has(project)) return ok(false);
    const synced = await this.git.syncBase(project, base);
    if (!synced.ok) return synced;
    this.owed.delete(project);
    return ok(synced.value !== null);
  }
}
