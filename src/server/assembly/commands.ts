import { OccupancyHandler } from '../modules/commands/handlers/occupancy.handler';
import { SaveHandler } from '../modules/commands/handlers/save.handler';
import { SettingsHandler } from '../modules/commands/handlers/settings.handler';
import { StateHandler } from '../modules/commands/handlers/state.handler';
import { LanesRepository } from '../modules/commands/repositories/lanes.repository';
import { SettingsRepository } from '../modules/commands/repositories/settings.repository';
import { GateService } from '../modules/commands/services/gate.service';
import { OccupancyService } from '../modules/commands/services/occupancy.service';
import { SaveService } from '../modules/commands/services/save.service';
import { SettingsService } from '../modules/commands/services/settings.service';
import { StateService } from '../modules/commands/services/state.service';
import type { Assembled, Base } from './base';
import type { Machine } from './machine';

/** O que a fila de comandos expõe: o portão que cada turno de agente recebe. */
export interface Commands {
  readonly gates: GateService;
}

/**
 * A fila de comandos dos agentes, por projeto (outra, separada da dos testes): o portão que cada
 * turno recebe e as rotas da configuração (o `.verbo/commands.yaml` de cada projeto) e do estado
 * dela. Quando o limite de comandos da máquina muda, as filas andam.
 */
export function commands(base: Base, { limits }: Machine): Assembled<Commands> {
  const lanes = new LanesRepository(base.transport);
  const settings = new SettingsRepository(base.disk);
  limits.watch(() => lanes.wake(limits.limit('commands')));
  return {
    handlers: [
      new SettingsHandler(new SettingsService(settings)),
      new SaveHandler(new SaveService(settings)),
      new StateHandler(new StateService(lanes)),
      new OccupancyHandler(new OccupancyService(lanes)),
    ],
    jobs: [],
    exports: { gates: new GateService(settings, lanes, base.clock, limits) },
  };
}
