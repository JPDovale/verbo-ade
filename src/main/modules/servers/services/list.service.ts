import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { serversContract } from '../../../../shared/contracts/servers.contract';
import type { LinkProvider } from '../../../shared/providers/link/link.provider';
import type { ProfilesRepository } from '../repositories/profiles.repository';

type Listing = OutputOf<typeof serversContract.list>;

/** Os servidores conhecidos, com o estado da conexão no ativo. */
export class ListService {
  constructor(
    private readonly profiles: ProfilesRepository,
    private readonly link: LinkProvider,
  ) {}

  execute(): Result<Listing, AppError> {
    const file = this.profiles.all();
    if (!file.ok) return file;
    const link = this.link.status();
    if (!link.ok) return link;
    return ok({
      active: file.value.active,
      servers: file.value.servers.map((server) =>
        server.id === file.value.active
          ? { ...server, state: link.value.state, info: link.value.server, error: link.value.error }
          : { ...server, state: null, info: null, error: null },
      ),
    });
  }
}
