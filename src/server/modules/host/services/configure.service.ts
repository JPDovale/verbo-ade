import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { HostFile, Network, Tls } from '../../../../shared/schemas/host.schema';
import type { IdentityRepository } from '../repositories/identity.repository';

/**
 * Grava o acesso pela rede (e o TLS, quando dado: `null` tira) sem aplicar: é o que a linha de
 * comando usa numa máquina sem interface, antes de reiniciar o serviço.
 */
export class ConfigureService {
  constructor(private readonly identity: IdentityRepository) {}

  execute(network: Network, tls?: Tls | null): Result<HostFile, AppError> {
    const saved = this.identity.network(network);
    if (!saved.ok || tls === undefined) return saved;
    return this.identity.tls(tls);
  }
}
