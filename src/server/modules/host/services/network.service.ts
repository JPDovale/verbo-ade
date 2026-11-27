import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { HostStatus, Network } from '../../../../shared/schemas/host.schema';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { IdentityRepository } from '../repositories/identity.repository';
import type { StatusService } from './status.service';

/**
 * Liga, muda ou desliga o acesso pela rede: grava no `server.json` e já aplica (sem reiniciar o
 * servidor). Se o endereço não abre, o anterior volta a valer, no arquivo e no transporte.
 */
export class NetworkService {
  constructor(
    private readonly identity: IdentityRepository,
    private readonly transport: TransportProvider,
    private readonly status: StatusService,
  ) {}

  async execute(network: Network): Promise<Result<HostStatus, AppError>> {
    const previous = this.identity.current();
    if (!previous.ok) return previous;
    const saved = this.identity.network(network);
    if (!saved.ok) return saved;
    const exposed = await this.transport.expose(network, saved.value.tls);
    if (!exposed.ok) {
      this.identity.network(previous.value.network);
      await this.transport.expose(previous.value.network, previous.value.tls);
      return exposed;
    }
    return this.status.execute();
  }
}
