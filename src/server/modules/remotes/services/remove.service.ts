import { remotesEvents } from '../../../../shared/contracts/remotes.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { LinkedRepository } from '../repositories/linked.repository';

/**
 * Tira uma máquina remota da lista e avisa os clientes (`remotes:changed`), para o processo principal
 * fechar a conexão. O servidor de lá segue rodando, com tudo o que tem: só esta interface o esquece.
 */
export class RemoveService {
  constructor(
    private readonly linked: LinkedRepository,
    private readonly transport: TransportProvider,
  ) {}

  execute(id: string): Result<string, AppError> {
    const linked = this.linked.all();
    if (!linked.ok) return linked;
    if (!linked.value.some((remote) => remote.id === id))
      return fail({ code: 'not-found', message: `Nenhuma máquina remota com o id ${id}.` });
    const written = this.linked.write(linked.value.filter((remote) => remote.id !== id));
    if (!written.ok) return written;
    this.transport.publish(remotesEvents.changed, {});
    return ok(id);
  }
}
