import { connectionsEvents } from '../../../../shared/contracts/connections.contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { AddService, NewConnection } from './add.service';

/**
 * Uma conta que entra nesta máquina: registrada como `add` faz, os clientes são avisados
 * (`connections:changed`); uma recusada não avisa ninguém.
 */
export class JoinService {
  constructor(
    private readonly add: AddService,
    private readonly transport: TransportProvider,
  ) {}

  execute(input: NewConnection): Result<Connection, AppError> {
    const added = this.add.execute(input);
    if (added.ok) this.transport.publish(connectionsEvents.changed, {});
    return added;
  }
}
