import { AddHandler } from '../modules/remotes/handlers/add.handler';
import { ListHandler } from '../modules/remotes/handlers/list.handler';
import { RemoveHandler } from '../modules/remotes/handlers/remove.handler';
import { LinkedRepository } from '../modules/remotes/repositories/linked.repository';
import { AddService } from '../modules/remotes/services/add.service';
import { ListService } from '../modules/remotes/services/list.service';
import { RemoveService } from '../modules/remotes/services/remove.service';
import type { Assembled, Base } from './base';

/**
 * As máquinas remotas ligadas à interface desta máquina: só a lista (o `remotes.yaml` da pasta
 * privada). A conexão com cada uma (o `ssh`, as chaves de host, a máquina em foco) é do processo
 * principal, que relê a lista a cada `remotes:changed`. Não expõe nada.
 */
export function remotes(base: Base): Assembled<null> {
  const linked = new LinkedRepository(base.documents);
  return {
    handlers: [
      new ListHandler(new ListService(linked)),
      new AddHandler(new AddService(linked, base.transport)),
      new RemoveHandler(new RemoveService(linked, base.transport)),
    ],
    jobs: [],
    exports: null,
  };
}
