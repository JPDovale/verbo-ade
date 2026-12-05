import { SaveHandler } from '../modules/commands/handlers/save.handler';
import { SettingsHandler } from '../modules/commands/handlers/settings.handler';
import { StateHandler } from '../modules/commands/handlers/state.handler';
import { LanesRepository } from '../modules/commands/repositories/lanes.repository';
import { SettingsRepository } from '../modules/commands/repositories/settings.repository';
import { GateService } from '../modules/commands/services/gate.service';
import { SaveService } from '../modules/commands/services/save.service';
import { SettingsService } from '../modules/commands/services/settings.service';
import { StateService } from '../modules/commands/services/state.service';
import type { Assembled, Base } from './base';

/** O que a fila de comandos expõe: o portão que cada turno de agente recebe. */
export interface Commands {
  readonly gates: GateService;
}

/**
 * A fila de comandos dos agentes, por projeto (outra, separada da dos testes): o portão que cada
 * turno recebe e as rotas da configuração (o `.verbo/commands.yaml` de cada projeto) e do estado
 * dela.
 */
export function commands(base: Base): Assembled<Commands> {
  const lanes = new LanesRepository(base.transport);
  const settings = new SettingsRepository(base.disk);
  return {
    handlers: [
      new SettingsHandler(new SettingsService(settings)),
      new SaveHandler(new SaveService(settings)),
      new StateHandler(new StateService(lanes)),
    ],
    jobs: [],
    exports: { gates: new GateService(settings, lanes, base.clock) },
  };
}
