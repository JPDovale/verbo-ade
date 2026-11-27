import type { serversContract } from '../../../../shared/contracts/servers.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { ProfilesRepository } from '../repositories/profiles.repository';
import type { ConnectService } from './connect.service';
import type { ListService } from './list.service';

/**
 * Esquece um servidor remoto (e o token desta máquina nele). O desta máquina não sai da lista;
 * esquecido o ativo, a interface volta para o desta máquina.
 */
export class RemoveService {
  constructor(
    private readonly profiles: ProfilesRepository,
    private readonly connect: ConnectService,
    private readonly list: ListService,
  ) {}

  async execute(id: string): Promise<Result<OutputOf<typeof serversContract.list>, AppError>> {
    if (id === 'local')
      return fail({ code: 'local-server', message: 'O servidor desta máquina não sai da lista.' });
    const file = this.profiles.all();
    if (!file.ok) return file;
    if (!file.value.servers.some((server) => server.id === id))
      return fail({ code: 'not-found', message: `Nenhum servidor com o id "${id}".` });
    const forgotten = this.profiles.forget(id);
    if (!forgotten.ok) return forgotten;
    const active = file.value.active === id ? 'local' : file.value.active;
    const saved = this.profiles.save({
      ...file.value,
      active,
      servers: file.value.servers.filter((server) => server.id !== id),
    });
    if (!saved.ok) return saved;
    if (active !== file.value.active) await this.connect.execute();
    return this.list.execute();
  }
}
