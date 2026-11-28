import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { DockerProvider, type Route } from '../docker.provider';

/**
 * Um docker de mentira: anota os `docker` gravados e as pastas paradas e derrubadas; as portas
 * publicadas por pasta são as dadas (sem elas, nenhuma).
 */
export class RecordedMock extends DockerProvider {
  readonly shims: { folder: string; sandbox: string; routes: readonly Route[] }[] = [];
  readonly stopped: string[] = [];
  readonly downed: string[] = [];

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
}
