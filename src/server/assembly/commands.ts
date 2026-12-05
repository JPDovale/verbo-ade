import type { Handler } from '../../shared/kernel/handler';
import { SaveHandler } from '../modules/commands/handlers/save.handler';
import { SettingsHandler } from '../modules/commands/handlers/settings.handler';
import { StateHandler } from '../modules/commands/handlers/state.handler';
import { LanesRepository } from '../modules/commands/repositories/lanes.repository';
import { SettingsRepository } from '../modules/commands/repositories/settings.repository';
import { GateService } from '../modules/commands/services/gate.service';
import { SaveService } from '../modules/commands/services/save.service';
import { SettingsService } from '../modules/commands/services/settings.service';
import { StateService } from '../modules/commands/services/state.service';
import type { ClockProvider } from '../shared/providers/clock/clock.provider';
import type { DocumentsProvider } from '../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../shared/providers/transport/transport.provider';

/**
 * A fila de comandos dos agentes, por projeto (outra, separada da dos testes): o portão que cada
 * turno recebe e as rotas da configuração e do estado dela. `disk` é o disco a partir da raiz (o
 * `.verbo/commands.yaml` de cada projeto).
 */
export function commandQueue(
  disk: DocumentsProvider,
  clock: ClockProvider,
  transport: TransportProvider,
): { gates: GateService; handlers: Handler[] } {
  const lanes = new LanesRepository(transport);
  const settings = new SettingsRepository(disk);
  return {
    gates: new GateService(settings, lanes, clock),
    handlers: [
      new SettingsHandler(new SettingsService(settings)),
      new SaveHandler(new SaveService(settings)),
      new StateHandler(new StateService(lanes)),
    ],
  };
}
