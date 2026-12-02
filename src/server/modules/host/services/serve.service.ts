import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type {
  Gate,
  TransportProvider,
} from '../../../shared/providers/transport/transport.provider';
import type { IdentityRepository } from '../repositories/identity.repository';

/**
 * Põe o servidor para atender os handlers no socket local; devolve onde. O `server.json` é lido
 * antes, para ele nascer (com o id e o nome) já na subida.
 */
export class ServeService {
  constructor(
    private readonly transport: TransportProvider,
    private readonly identity: IdentityRepository,
  ) {}

  execute(
    handlers: readonly Handler[],
    gate: Gate,
    local: string,
  ): Promise<Result<string, AppError>> {
    const file = this.identity.current();
    if (!file.ok) return Promise.resolve(file);
    return this.transport.listen(handlers, gate, local);
  }
}
