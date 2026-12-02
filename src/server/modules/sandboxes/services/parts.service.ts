import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxApp, SandboxContainer } from '../../../../shared/schemas/sandbox.schema';
import type { AppsService } from './apps.service';
import type { ContainersService } from './containers.service';

/**
 * O que sobe num sandbox, para escolher: os serviços dos composes (marcados ou não, e os no ar
 * agora) e as portas com comando próprio (marcadas ou não).
 */
export class PartsService {
  constructor(
    private readonly containers: ContainersService,
    private readonly apps: AppsService,
  ) {}

  async execute(
    id: string,
  ): Promise<
    Result<{ readonly containers: SandboxContainer[]; readonly apps: SandboxApp[] }, AppError>
  > {
    const containers = await this.containers.execute(id);
    if (!containers.ok) return containers;
    const apps = this.apps.execute(id);
    return apps.ok ? ok({ containers: containers.value, apps: apps.value }) : apps;
  }
}
