import { BindHandler } from '../modules/agents/handlers/bind.handler';
import { GetHandler } from '../modules/agents/handlers/get.handler';
import { ListHandler } from '../modules/agents/handlers/list.handler';
import { RemoveHandler } from '../modules/agents/handlers/remove.handler';
import { SaveHandler } from '../modules/agents/handlers/save.handler';
import { ScriptsHandler } from '../modules/agents/handlers/scripts.handler';
import { DefinitionsRepository } from '../modules/agents/repositories/definitions.repository';
import { BindService } from '../modules/agents/services/bind.service';
import { GetService } from '../modules/agents/services/get.service';
import { ListService } from '../modules/agents/services/list.service';
import { RemoveService } from '../modules/agents/services/remove.service';
import { SaveService } from '../modules/agents/services/save.service';
import { ScriptsService } from '../modules/agents/services/scripts.service';
import type { Assembled, Base } from './base';
import type { Connections } from './connections';

/** O que os agentes expõem: as definições (as da máquina e as das `.verbo` dos projetos). */
export interface Agents {
  readonly definitions: DefinitionsRepository;
}

/** Os agentes: as definições na pasta de configuração e nos projetos, e a conta de cada um. */
export function agents(
  base: Base,
  { registry, bindings, runtimes }: Connections,
): Assembled<Agents> {
  const definitions = new DefinitionsRepository(base.configFiles, base.disk, base.home);
  return {
    handlers: [
      new ListHandler(new ListService(definitions)),
      new GetHandler(new GetService(definitions)),
      new ScriptsHandler(new ScriptsService(definitions)),
      new SaveHandler(new SaveService(definitions, runtimes)),
      new RemoveHandler(new RemoveService(definitions, bindings)),
      new BindHandler(new BindService(definitions, registry, bindings)),
    ],
    jobs: [],
    exports: { definitions },
  };
}
