import type { serversContract } from '../../../../shared/contracts/servers.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { ProfilesRepository } from '../repositories/profiles.repository';
import type { ConnectService } from './connect.service';
import type { ListService } from './list.service';

/**
 * Troca o servidor ativo e conecta a ele: a interface passa a mostrar (e rodar) tudo de lá. Não
 * conectar não desfaz a troca: a lista mostra o estado, e a conexão segue tentando.
 */
export class SelectService {
  constructor(
    private readonly profiles: ProfilesRepository,
    private readonly connect: ConnectService,
    private readonly list: ListService,
  ) {}

  async execute(id: string): Promise<Result<OutputOf<typeof serversContract.list>, AppError>> {
    const file = this.profiles.all();
    if (!file.ok) return file;
    if (!file.value.servers.some((server) => server.id === id))
      return fail({ code: 'not-found', message: `Nenhum servidor com o id "${id}".` });
    const saved = this.profiles.save({ ...file.value, active: id });
    if (!saved.ok) return saved;
    await this.connect.execute();
    return this.list.execute();
  }
}
