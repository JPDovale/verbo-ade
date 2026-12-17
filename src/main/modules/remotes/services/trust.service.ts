import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { RemoteAddress } from '../../../../shared/schemas/remote.schema';
import type { Trust, TunnelProvider } from '../../../shared/providers/tunnel/tunnel.provider';

/**
 * Passa a confiar nas chaves de uma máquina que a pessoa conferiu, pelas impressões digitais: o
 * túnel lê as chaves de novo e guarda só as que batem.
 */
export class TrustService {
  constructor(private readonly tunnel: TunnelProvider) {}

  execute(
    address: RemoteAddress,
    fingerprints: readonly string[],
  ): Promise<Result<Trust, AppError>> {
    return this.tunnel.trust(address, fingerprints);
  }
}
