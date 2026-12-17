import { codeHostEvents } from '../../../../shared/contracts/code-host.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { AccountsRepository } from '../repositories/accounts.repository';
import type { FlowsRepository } from '../repositories/flows.repository';

/**
 * Desiste do login de uma conta da hospedagem: a ferramenta dela é encerrada e, se a conta era nova, a pasta dela
 * some, e os clientes são avisados (`code-host:changed`). Sem login em andamento, nada muda.
 */
export class CancelService {
  constructor(
    private readonly flows: FlowsRepository,
    private readonly accounts: AccountsRepository,
    private readonly transport: TransportProvider,
  ) {}

  execute(id: string): Result<{ id: string }, AppError> {
    const flow = this.flows.find(id);
    if (flow === undefined) return ok({ id });
    flow.cancel();
    this.flows.forget(id, flow);
    const known = this.accounts.find(id);
    if (!known.ok) return known;
    const discarded = known.value === null ? this.accounts.discard(id) : ok(id);
    if (!discarded.ok) return discarded;
    this.transport.publish(codeHostEvents.changed, {});
    return ok({ id });
  }
}
