import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { ContainersProvider, type Relayed, type Route, type Spent } from '../containers.provider';

/**
 * Containers de mentira: anota as pastas isoladas (o ambiente que devolve põe `/verbo/bin` à frente
 * no PATH e diz a pasta), os comandos repassados (que rodam como vieram) e as pastas paradas e derrubadas; as portas
 * publicadas por pasta são as dadas (sem elas, nenhuma), o gasto dos containers por pasta, o que
 * a spec puser em `spent` (sem nada, zero), os serviços no ar, os de `up` (parar anota e os tira), e
 * a raiz dos dados, a dada (sem ela, sem contêineres).
 */
export class RecordedMock extends ContainersProvider {
  readonly isolated: {
    folder: string;
    sandbox: string;
    routes: readonly Route[];
    off: readonly string[];
  }[] = [];
  readonly relayed: { folder: string; args: readonly string[]; cwd: string }[] = [];
  readonly stopped: string[] = [];
  readonly downed: string[] = [];
  readonly spent: Record<string, Spent> = {};
  /** Os serviços no ar por pasta (o que a spec puser): parar um o tira daqui. */
  readonly up: Record<string, string[]> = {};
  readonly halted: { folder: string; services: readonly string[] }[] = [];

  constructor(
    private readonly ports: Readonly<Record<string, readonly number[]>> = {},
    private readonly data: Result<string | null, AppError> = ok(null),
  ) {
    super();
  }

  override root(): Promise<Result<string | null, AppError>> {
    return Promise.resolve(this.data);
  }

  override isolate(
    folder: string,
    sandbox: string,
    routes: readonly Route[],
    off: readonly string[] = [],
  ): Result<Record<string, string>, AppError> {
    this.isolated.push({ folder, sandbox, routes, off });
    return ok({ PATH: `/verbo/bin:\${PATH}`, VERBO_CONTAINERS: folder });
  }

  override relay(
    folder: string,
    args: readonly string[],
    cwd: string,
    env: Readonly<Record<string, string>>,
  ): Result<Relayed, AppError> {
    this.relayed.push({ folder, args, cwd });
    return ok({ run: { command: 'containers', args }, env, notice: null });
  }

  override stop(folder: string): Promise<Result<readonly string[], AppError>> {
    this.stopped.push(folder);
    return Promise.resolve(ok([]));
  }

  override down(folder: string, _worktree: string): Promise<Result<readonly string[], AppError>> {
    this.downed.push(folder);
    return Promise.resolve(ok([]));
  }

  override published(folder: string): Promise<Result<readonly number[], AppError>> {
    return Promise.resolve(ok(this.ports[folder] ?? []));
  }

  override usage(
    folders: readonly string[],
  ): Promise<Result<Readonly<Record<string, Spent>>, AppError>> {
    const zero: Spent = { cpu: 0, memory: 0 };
    return Promise.resolve(
      ok(Object.fromEntries(folders.map((folder) => [folder, this.spent[folder] ?? zero]))),
    );
  }

  override running(folder: string): Promise<Result<readonly string[], AppError>> {
    return Promise.resolve(ok([...(this.up[folder] ?? [])].toSorted()));
  }

  override halt(
    folder: string,
    services: readonly string[],
  ): Promise<Result<readonly string[], AppError>> {
    this.halted.push({ folder, services });
    const up = this.up[folder] ?? [];
    this.up[folder] = up.filter((service) => !services.includes(service));
    return Promise.resolve(ok(up.filter((service) => services.includes(service)).toSorted()));
  }
}
