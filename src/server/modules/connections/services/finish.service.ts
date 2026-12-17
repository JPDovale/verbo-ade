import { connectionsEvents } from '../../../../shared/contracts/connections.contract';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { SignInStatus } from '../../../../shared/schemas/connection.schema';
import type { LoginsRepository } from '../repositories/logins.repository';
import type { StatusService } from './status.service';

/**
 * Espera o login da conta terminar e devolve como ela ficou; os clientes são avisados
 * (`connections:changed`) quando o status dela foi lido.
 */
export class FinishService {
  constructor(
    private readonly logins: LoginsRepository,
    private readonly status: StatusService,
    private readonly transport: TransportProvider,
  ) {}

  async execute(id: string): Promise<Result<SignInStatus & { id: string }, AppError>> {
    const flow = this.logins.find(id);
    if (!flow) return fail({ code: 'no-login', message: 'Nenhum login em andamento nesta conta.' });
    const done = await flow.done;
    this.logins.forget(id, flow);
    if (!done.ok) return done;
    const status = await this.status.execute(id);
    if (status.ok) this.transport.publish(connectionsEvents.changed, {});
    return status;
  }
}
