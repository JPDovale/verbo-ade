import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { HostStatus } from '../../../../shared/schemas/host.schema';
import { PROTOCOL } from '../../../../shared/schemas/wire.schema';
import type { IdentityService } from './identity.service';
import type { TurnsPort } from '../../chats/public.port';

/** Como está o servidor: quem é, o protocolo e se há turno rodando ou esperando. */
export class StatusService {
  constructor(
    private readonly info: IdentityService,
    private readonly turns: TurnsPort,
  ) {}

  execute(): Result<HostStatus, AppError> {
    const server = this.info.execute();
    if (!server.ok) return server;
    const activity = this.turns.activity();
    return ok({
      server: server.value,
      protocol: PROTOCOL.max,
      busy: activity.working.length > 0 || activity.asking.length > 0,
    });
  }
}
