import type { serversContract } from '../../../../shared/contracts/servers.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { LinkProvider } from '../../../shared/providers/link/link.provider';
import type { ProfilesRepository } from '../repositories/profiles.repository';
import type { ListService } from './list.service';

/** Um servidor remoto a parear: o nome que a pessoa dá, o endereço e o código que ele mostrou. */
export interface Pairing {
  readonly name: string;
  readonly address: string;
  readonly code: string;
}

/**
 * Pareia esta máquina com um servidor remoto (uma VM, outra máquina da rede privada): o código vira
 * um token desta máquina, guardado no chaveiro, e o servidor entra na lista (pelo id dele: parear de
 * novo o mesmo servidor só troca o token). O ativo continua o mesmo.
 */
export class AddService {
  constructor(
    private readonly profiles: ProfilesRepository,
    private readonly link: LinkProvider,
    private readonly list: ListService,
  ) {}

  async execute(
    pairing: Pairing,
  ): Promise<Result<OutputOf<typeof serversContract.list>, AppError>> {
    const address = pairing.address.replace(/\/$/, '');
    const file = this.profiles.all();
    if (!file.ok) return file;
    const paired = await this.link.pair(address, pairing.code);
    if (!paired.ok) return paired;
    const id = paired.value.server.id;
    if (id === 'local')
      return fail({ code: 'invalid-server', message: 'Esse servidor não pode ser pareado.' });
    const kept = this.profiles.keep(id, paired.value.token);
    if (!kept.ok) return kept;
    const others = file.value.servers.filter((server) => server.id !== id);
    const saved = this.profiles.save({
      ...file.value,
      servers: [...others, { id, name: pairing.name, address }],
    });
    if (!saved.ok) return saved;
    return this.list.execute();
  }
}
