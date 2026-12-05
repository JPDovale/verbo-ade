import { RestartHandler } from '../modules/host/handlers/restart.handler';
import { StatusHandler } from '../modules/host/handlers/status.handler';
import { IdentityRepository } from '../modules/host/repositories/identity.repository';
import { IdentityService } from '../modules/host/services/identity.service';
import { RestartService } from '../modules/host/services/restart.service';
import { ServeService } from '../modules/host/services/serve.service';
import { StatusService } from '../modules/host/services/status.service';
import type { Assembled, Base } from './base';
import type { Chats } from './chats';

/** O que o host expõe ao index.ts: quem o servidor é e o atendimento dos clientes no socket. */
export interface Host {
  readonly info: IdentityService;
  readonly serve: ServeService;
}

/** O próprio servidor: quem ele é (a identidade e a impressão do código), como está e reiniciar. */
export function host(base: Base, { turns }: Pick<Chats, 'turns'>): Assembled<Host> {
  const identity = new IdentityRepository(base.documents, base.clock, base.lifecycle);
  const info = new IdentityService(identity, base.lifecycle);
  return {
    handlers: [
      new StatusHandler(new StatusService(info, turns)),
      new RestartHandler(new RestartService(turns, base.lifecycle)),
    ],
    jobs: [],
    exports: { info, serve: new ServeService(base.transport, identity) },
  };
}
