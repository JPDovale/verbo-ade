import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ServerInfo } from '../../../../shared/schemas/wire.schema';
import type { LifecycleProvider } from '../../../shared/providers/lifecycle/lifecycle.provider';
import type { IdentityRepository } from '../repositories/identity.repository';

/** Quem é o servidor: o id e o nome do `server.json`, a versão do app e a impressão do código. */
export class IdentityService {
  constructor(
    private readonly identity: IdentityRepository,
    private readonly lifecycle: LifecycleProvider,
  ) {}

  execute(): Result<ServerInfo, AppError> {
    const file = this.identity.current();
    if (!file.ok) return file;
    const running = this.lifecycle.identity();
    if (!running.ok) return running;
    return ok({
      id: file.value.id,
      name: file.value.name,
      version: running.value.version,
      build: running.value.build,
    });
  }
}
