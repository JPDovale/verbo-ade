import { connectionsEvents } from '../../../../shared/contracts/connections.contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { RemoveService } from './remove.service';

/**
 * Uma conta que sai desta máquina: removida como `remove` faz, os clientes são avisados
 * (`connections:changed`); uma que falha não avisa ninguém.
 */
export class LeaveService {
  constructor(
    private readonly remove: RemoveService,
    private readonly transport: TransportProvider,
  ) {}

  execute(id: string): Result<string, AppError> {
    const removed = this.remove.execute(id);
    if (removed.ok) this.transport.publish(connectionsEvents.changed, {});
    return removed;
  }
}
