import { RestartHandler } from '../modules/host/handlers/restart.handler';
import { StatusHandler } from '../modules/host/handlers/status.handler';
import { UpgradeHandler } from '../modules/host/handlers/upgrade.handler';
import { IdentityRepository } from '../modules/host/repositories/identity.repository';
import { UpgradeRepository } from '../modules/host/repositories/upgrade.repository';
import { IdentityService } from '../modules/host/services/identity.service';
import { RestartService } from '../modules/host/services/restart.service';
import { RunService } from '../modules/host/services/run.service';
import { ServeService } from '../modules/host/services/serve.service';
import { StageService } from '../modules/host/services/stage.service';
import { StatusService } from '../modules/host/services/status.service';
import { UpgradeService } from '../modules/host/services/upgrade.service';
import { FetchAdapter } from '../shared/providers/download/adapters/fetch.adapter';
import { ChildProcessAdapter } from '../shared/providers/processes/adapters/child-process.adapter';
import type { Assembled, Base } from './base';
import type { Chats } from './chats';

/** O que o host expõe ao index.ts: quem o servidor é e o atendimento dos clientes no socket. */
export interface Host {
  readonly info: IdentityService;
  readonly serve: ServeService;
}

/**
 * A sincronização do servidor sem interface com a versão da interface: a de agora fica na memória
 * (uma só, nascida aqui), o pacote vem da rede e o `tar` e o `install.sh` dele rodam como programas.
 */
function upgrade(base: Base): UpgradeService {
  const upgrades = new UpgradeRepository(base.transport, base.clock);
  const run = new RunService(new ChildProcessAdapter(), base.clock);
  const stage = new StageService(upgrades, new FetchAdapter(), run, base.disk);
  return new UpgradeService(upgrades, stage, base.lifecycle, base.documents);
}

/**
 * O próprio servidor: quem ele é (a identidade e a impressão do código), como está, reiniciar e,
 * sem interface, ficar na versão da interface que pede.
 */
export function host(base: Base, { turns }: Pick<Chats, 'turns'>): Assembled<Host> {
  const identity = new IdentityRepository(base.documents, base.clock, base.lifecycle);
  const info = new IdentityService(identity, base.lifecycle);
  return {
    handlers: [
      new StatusHandler(new StatusService(info, turns)),
      new RestartHandler(new RestartService(turns, base.lifecycle)),
      new UpgradeHandler(upgrade(base)),
    ],
    jobs: [],
    exports: { info, serve: new ServeService(base.transport, identity) },
  };
}
