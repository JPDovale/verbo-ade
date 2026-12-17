import { hostEvents } from '../../../../shared/contracts/host.contract';
import { remotesEvents } from '../../../../shared/contracts/remotes.contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { FleetChange } from '../../../shared/providers/fleet/fleet.provider';
import type { IpcProvider } from '../../../shared/providers/ipc/ipc.provider';

/**
 * Avisa as janelas do que mudou na frota. Trocado o foco, tudo o que elas mostram é de outra
 * máquina: recebem `host:restored`, como na volta de uma conexão, e releem. Em toda mudança (o foco,
 * a conexão ou o nome de alguma máquina), `remotes:changed`: quem mostra as máquinas relê.
 */
export class AnnounceService {
  constructor(private readonly ipc: IpcProvider) {}

  execute(change: FleetChange): Result<number, AppError> {
    if (change === 'focus') {
      const restored = this.ipc.publish(hostEvents.restored, {});
      if (!restored.ok) return restored;
    }
    return this.ipc.publish(remotesEvents.changed, {});
  }
}
