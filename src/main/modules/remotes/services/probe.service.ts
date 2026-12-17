import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { RemoteAddress, RemoteProbe } from '../../../../shared/schemas/remote.schema';
import type { TunnelProvider } from '../../../shared/providers/tunnel/tunnel.provider';

/** Testa um endereço pelo túnel, sem guardar nada: o servidor de lá respondeu, ou o que falta. */
export class ProbeService {
  constructor(private readonly tunnel: TunnelProvider) {}

  execute(address: RemoteAddress): Promise<Result<RemoteProbe, AppError>> {
    return this.tunnel.probe(address);
  }
}
