import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { HostStatus } from '../../../../shared/schemas/host.schema';
import { PROTOCOL } from '../../../../shared/schemas/wire.schema';
import type { TurnsRepository } from '../../chats/repositories/turns.repository';
import type { IdentityRepository } from '../repositories/identity.repository';
import type { IdentityService } from './identity.service';

/** Como está o servidor: quem é, o protocolo, se há turno rodando ou esperando, e a rede. */
export class StatusService {
  constructor(
    private readonly identity: IdentityRepository,
    private readonly info: IdentityService,
    private readonly turns: TurnsRepository,
  ) {}

  execute(): Result<HostStatus, AppError> {
    const file = this.identity.current();
    if (!file.ok) return file;
    const server = this.info.execute();
    if (!server.ok) return server;
    const activity = this.turns.activity();
    return ok({
      server: server.value,
      protocol: PROTOCOL,
      busy: activity.working.length > 0 || activity.asking.length > 0,
      network: { ...file.value.network, tls: file.value.tls !== null },
    });
  }
}
