import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type {
  Gate,
  TransportProvider,
} from '../../../shared/providers/transport/transport.provider';
import type { IdentityRepository } from '../repositories/identity.repository';

/** Onde o servidor ficou atendendo: o socket local e a rede (ou `off`). */
export interface Serving {
  readonly local: string;
  readonly network: string;
}

/**
 * Põe o servidor para atender: os handlers no socket local e, se o `server.json` liga, na rede. Na
 * rede, quem chega precisa de um token de máquina pareada (ou de um código para parear).
 */
export class ServeService {
  constructor(
    private readonly transport: TransportProvider,
    private readonly identity: IdentityRepository,
  ) {}

  async execute(
    handlers: readonly Handler[],
    gate: Gate,
    local: string,
  ): Promise<Result<Serving, AppError>> {
    const file = this.identity.current();
    if (!file.ok) return file;
    const listening = await this.transport.listen(handlers, gate, local);
    if (!listening.ok) return listening;
    const exposed = await this.transport.expose(file.value.network, file.value.tls);
    if (!exposed.ok) return exposed;
    return ok({ local: listening.value, network: exposed.value });
  }
}
