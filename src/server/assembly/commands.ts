import type { Job } from '../../shared/kernel/job';
import { ok } from '../../shared/kernel/result';
import { BackgroundHandler } from '../modules/commands/handlers/background.handler';
import { HaltHandler } from '../modules/commands/handlers/halt.handler';
import { OccupancyHandler } from '../modules/commands/handlers/occupancy.handler';
import { SaveHandler } from '../modules/commands/handlers/save.handler';
import { SettingsHandler } from '../modules/commands/handlers/settings.handler';
import { StateHandler } from '../modules/commands/handlers/state.handler';
import { BackgroundRepository } from '../modules/commands/repositories/background.repository';
import { LanesRepository } from '../modules/commands/repositories/lanes.repository';
import { SettingsRepository } from '../modules/commands/repositories/settings.repository';
import { BackgroundService } from '../modules/commands/services/background.service';
import {
  BackgroundToolsService,
  type HarnessesPort,
} from '../modules/commands/services/background-tools.service';
import { CloseService } from '../modules/commands/services/close.service';
import { GateService } from '../modules/commands/services/gate.service';
import { HaltService } from '../modules/commands/services/halt.service';
import { OccupancyService } from '../modules/commands/services/occupancy.service';
import { OutputService } from '../modules/commands/services/output.service';
import { SaveService } from '../modules/commands/services/save.service';
import { SettingsService } from '../modules/commands/services/settings.service';
import { StartService } from '../modules/commands/services/start.service';
import { StateService } from '../modules/commands/services/state.service';
import type { SupervisorProvider } from '../shared/providers/supervisor/supervisor.provider';
import type { Assembled, Base } from './base';
import type { Machine } from './machine';

/**
 * O que os comandos expõem: o portão da fila que cada turno recebe, as ferramentas de comandos em
 * background de cada chat e o encerramento dos comandos dos chats que saem.
 */
export interface Commands {
  readonly gates: GateService;
  readonly background: BackgroundToolsService;
  readonly close: CloseService;
}

/**
 * O que os comandos em background usam de fora: o supervisor dos processos (o mesmo dos sandboxes,
 * com o livro dos grupos abertos) e os harnesses registrados (quem roda shell sem perguntar).
 */
export interface CommandsNeeds {
  readonly supervisor: SupervisorProvider;
  readonly harnesses: HarnessesPort;
}

/** Ao sair, o servidor para todos os comandos em background (o grupo inteiro de cada um). */
function backgroundJob(close: CloseService): Job {
  return {
    name: 'background',
    start: () => Promise.resolve(ok('nenhum comando em background ainda')),
    stop: async () => {
      const stopped = await close.execute();
      return ok(`${String(stopped)} comando(s) em background parado(s)`);
    },
  };
}

/**
 * Os comandos em background dos agentes: o registro na memória desta vida do servidor (nasce aqui,
 * uma vez), as ferramentas de cada chat, a lista e o parar da pessoa, e o trabalho que os para todos
 * quando o servidor sai.
 */
function background(base: Base, { limits }: Machine, needs: CommandsNeeds) {
  const registry = new BackgroundRepository(base.transport);
  const start = new StartService(registry, needs.supervisor, base.git, {
    limits,
    clock: base.clock,
  });
  const halt = new HaltService(registry, base.clock);
  const listing = new BackgroundService(registry);
  const close = new CloseService(registry);
  const readers = { output: new OutputService(registry), listing };
  return {
    handlers: [new BackgroundHandler(listing), new HaltHandler(halt)],
    tools: new BackgroundToolsService(start, halt, readers, needs.harnesses),
    close,
    job: backgroundJob(close),
  };
}

/**
 * A fila de comandos dos agentes, por projeto (outra, separada da dos testes): o portão que cada
 * turno recebe e as rotas da configuração (o `.verbo/commands.yaml` de cada projeto) e do estado
 * dela. Quando o limite de comandos da máquina muda, as filas andam. E os comandos em background,
 * fora da fila, com o limite próprio da máquina.
 */
export function commands(base: Base, machine: Machine, needs: CommandsNeeds): Assembled<Commands> {
  const { limits } = machine;
  const lanes = new LanesRepository(base.transport);
  const settings = new SettingsRepository(base.disk);
  limits.watch(() => lanes.wake(limits.limit('commands')));
  const kept = background(base, machine, needs);
  return {
    handlers: [
      new SettingsHandler(new SettingsService(settings)),
      new SaveHandler(new SaveService(settings)),
      new StateHandler(new StateService(lanes)),
      new OccupancyHandler(new OccupancyService(lanes)),
      ...kept.handlers,
    ],
    jobs: [kept.job],
    exports: {
      gates: new GateService(settings, lanes, base.clock, limits),
      background: kept.tools,
      close: kept.close,
    },
  };
}
