import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';

/**
 * Tenta de novo, agora, a conexão com uma máquina remota: é como ela sai de uma falha que não se
 * resolve sozinha, depois de a pessoa resolver o que faltava.
 */
export class ReconnectService {
  constructor(private readonly fleet: FleetProvider) {}

  execute(machine: string): Result<{ machine: string }, AppError> {
    const asked = this.fleet.reconnect(machine);
    return asked.ok ? ok({ machine: asked.value }) : asked;
  }
}
