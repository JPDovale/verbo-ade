import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { DockerProvider, type Route, type Spent } from '../docker.provider';

/**
 * Um docker de mentira: anota os `docker` gravados e as pastas paradas e derrubadas; as portas
 * publicadas por pasta são as dadas (sem elas, nenhuma), e o gasto dos containers por pasta, o que
 * a spec puser em `spent` (sem nada, zero).
 */
export class RecordedMock extends DockerProvider {
  readonly shims: { folder: string; sandbox: string; routes: readonly Route[] }[] = [];
  readonly stopped: string[] = [];
  readonly downed: string[] = [];
  readonly spent: Record<string, Spent> = {};

  constructor(private readonly ports: Readonly<Record<string, readonly number[]>> = {}) {
    super();
  }

  override shim(
    folder: string,
    sandbox: string,
    routes: readonly Route[],
  ): Result<string, AppError> {
    this.shims.push({ folder, sandbox, routes });
    return ok(folder);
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
}
