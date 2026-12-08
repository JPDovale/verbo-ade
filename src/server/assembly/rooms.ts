import { ListHandler } from '../modules/rooms/handlers/list.handler';
import { RemoveHandler } from '../modules/rooms/handlers/remove.handler';
import { SaveHandler } from '../modules/rooms/handlers/save.handler';
import { PlansRepository } from '../modules/rooms/repositories/plans.repository';
import { ListService } from '../modules/rooms/services/list.service';
import { RemoveService } from '../modules/rooms/services/remove.service';
import { SaveService } from '../modules/rooms/services/save.service';
import type { Agents } from './agents';
import type { Assembled, Base } from './base';

/** O que as salas expõem: as plantas (quem chama quem). */
export interface Rooms {
  readonly plans: PlansRepository;
}

/** As salas: as plantas na pasta de configuração e nos projetos. */
export function rooms(base: Base, { definitions }: Agents): Assembled<Rooms> {
  const plans = new PlansRepository(base.configFiles, base.disk, base.home);
  return {
    handlers: [
      new ListHandler(new ListService(plans)),
      new SaveHandler(new SaveService(plans, definitions)),
      new RemoveHandler(new RemoveService(plans)),
    ],
    jobs: [],
    exports: { plans },
  };
}
