import { cycle } from '../../shared/kernel/background';
import type { Job } from '../../shared/kernel/job';
import type { Agents } from './agents';
import type { Assembled, Base } from './base';
import type { Chats } from './chats';
import type { CodeHost } from './code-host';
import type { Projects } from './projects';
import type { Sandboxes } from './sandboxes';
import type { LogProvider } from '../shared/providers/log/log.provider';
import { ok } from '../../shared/kernel/result';
import { ArmHandler } from '../modules/triggers/handlers/arm.handler';
import { FireHandler } from '../modules/triggers/handlers/fire.handler';
import { ForgetHandler } from '../modules/triggers/handlers/forget.handler';
import { ListHandler } from '../modules/triggers/handlers/list.handler';
import { PreviewHandler } from '../modules/triggers/handlers/preview.handler';
import { RemoveHandler } from '../modules/triggers/handlers/remove.handler';
import { SaveHandler } from '../modules/triggers/handlers/save.handler';
import { FilesRepository } from '../modules/triggers/repositories/files.repository';
import { StateRepository } from '../modules/triggers/repositories/state.repository';
import { ArmService } from '../modules/triggers/services/arm.service';
import { CallService } from '../modules/triggers/services/call.service';
import { FireService } from '../modules/triggers/services/fire.service';
import { ForgetService } from '../modules/triggers/services/forget.service';
import { LaunchService } from '../modules/triggers/services/launch.service';
import { ListService } from '../modules/triggers/services/list.service';
import { ManualService } from '../modules/triggers/services/manual.service';
import { PreviewService } from '../modules/triggers/services/preview.service';
import { QueueService } from '../modules/triggers/services/queue.service';
import { RemoveService } from '../modules/triggers/services/remove.service';
import { RunsService } from '../modules/triggers/services/runs.service';
import { SaveService } from '../modules/triggers/services/save.service';
import { ScanService } from '../modules/triggers/services/scan.service';
import { TickService } from '../modules/triggers/services/tick.service';
import { ToggleService } from '../modules/triggers/services/toggle.service';
import { WatchService } from '../modules/triggers/services/watch.service';
import { WriteService } from '../modules/triggers/services/write.service';
import type { ClockProvider } from '../shared/providers/clock/clock.provider';

/** Quanto o agendador espera, no máximo, entre duas conferências (e, no mínimo, depois de uma). */
const LONGEST_WAIT = 60_000;
const SHORTEST_WAIT = 1_000;
/** Uma folga depois do horário, para o relógio já estar nele quando a conferência acordar. */
const MARGIN = 500;
/** De quanto em quanto tempo a fila dos pull requests é olhada (cada olhada lê a hospedagem). */
const PULLS_EVERY = 5 * 60_000;

/** Os módulos de que os gatilhos dependem, pelo que cada um expõe. */
export interface TriggersNeeds {
  readonly agents: Agents;
  readonly projects: Projects;
  readonly sandboxes: Pick<Sandboxes, 'assign'>;
  readonly chats: Chats;
  readonly codeHost: CodeHost;
}

/**
 * Os gatilhos: as operações do contrato e o agendador, que sobe com o servidor (no boot, sem
 * interface), dispara na hora os horários que passaram com a máquina desligada e depois acorda a
 * cada horário (ou a cada minuto, o que vier antes) para conferir de novo os arquivos dos projetos;
 * e a olhada na fila dos pull requests, a cada cinco minutos, que chama o agente para o da vez. O
 * estado deles nesta máquina fica na pasta privada. Não expõe nada.
 */
export function triggers(base: Base, needs: TriggersNeeds): Assembled<null> {
  const { clock, transport } = base;
  const { people, person, opened } = needs.projects;
  const { create, send, tasks, turns, transcripts } = needs.chats;
  const files = new FilesRepository(base.disk, transport, base.home);
  const state = new StateRepository(base.documents, transport);
  const runs = new RunsService(state, turns);
  const scan = new ScanService(files, person, people, runs);
  const list = new ListService(opened, scan, clock);
  const toggle = new ToggleService(person, people, state, clock);
  const write = new WriteService(files, needs.agents.definitions, state, clock);
  const launch = new LaunchService(runs, needs.sandboxes.assign, create, state);
  const queue = new QueueService(needs.codeHost.accounts, needs.codeHost.host, runs, transcripts);
  const call = new CallService(send, state, tasks);
  const fire = new FireService(files, clock, launch, call);
  return {
    handlers: [
      new ListHandler(list),
      new SaveHandler(new SaveService(write, toggle, list)),
      new RemoveHandler(new RemoveService(files, person, people, state)),
      new ArmHandler(new ArmService(files, toggle, list)),
      new ForgetHandler(new ForgetService(state)),
      new FireHandler(new ManualService(files, queue, fire, clock)),
      new PreviewHandler(new PreviewService(clock)),
    ],
    jobs: [
      scheduler(new TickService(list, state, fire, clock), clock, base.log),
      watcher(new WatchService(list, queue, fire, clock), clock, base.log),
    ],
    exports: null,
  };
}

/** A olhada na fila dos pull requests, a cada `PULLS_EVERY`. */
function watcher(watch: WatchService, clock: ClockProvider, log: LogProvider): Job {
  const stop = new AbortController();
  const say = (message: string, level: 'info' | 'warn' = 'info'): void => {
    log.write({ level, scope: 'triggers', message });
  };
  async function look(): Promise<void> {
    const watched = await watch.execute();
    if (!watched.ok) say(watched.error.message, 'warn');
    const { fired = [], problems = [] } = watched.ok ? watched.value : {};
    if (fired.length > 0) say(`pull request da vez chamado em ${fired.join(', ')}`);
    problems.forEach((problem) => say(problem, 'warn'));
    await clock.sleep(PULLS_EVERY);
  }
  return {
    name: 'pull-requests',
    start: () => {
      cycle({
        step: look,
        rest: () => clock.sleep(PULLS_EVERY),
        stop: stop.signal,
        failed: (error) => {
          log.write({
            level: 'error',
            scope: 'triggers',
            message: 'A olhada nos pull requests lançou uma exceção.',
            error,
          });
        },
      });
      return Promise.resolve(ok('olhando a fila dos pull requests dos projetos abertos'));
    },
    stop: () => {
      stop.abort();
      return Promise.resolve(ok(''));
    },
  };
}

function scheduler(tick: TickService, clock: ClockProvider, log: LogProvider): Job {
  const stop = new AbortController();
  const say = (message: string, level: 'info' | 'warn' = 'info'): void => {
    log.write({ level, scope: 'triggers', message });
  };
  async function watch(): Promise<void> {
    const ticked = await tick.execute();
    if (!ticked.ok) say(ticked.error.message, 'warn');
    const { fired = [], problems = [], next = null } = ticked.ok ? ticked.value : {};
    if (fired.length > 0) say(`disparado(s) ${fired.join(', ')}`);
    problems.forEach((problem) => say(problem, 'warn'));
    const now = clock.now();
    const until =
      next === null || !now.ok ? LONGEST_WAIT : Date.parse(next) - Date.parse(now.value);
    await clock.sleep(Math.min(LONGEST_WAIT, Math.max(SHORTEST_WAIT, until + MARGIN)));
  }
  return {
    name: 'triggers',
    start: () => {
      cycle({
        step: watch,
        rest: () => clock.sleep(LONGEST_WAIT),
        stop: stop.signal,
        failed: (error) => {
          log.write({
            level: 'error',
            scope: 'triggers',
            message: 'O agendador lançou uma exceção.',
            error,
          });
        },
      });
      return Promise.resolve(ok('conferindo os gatilhos dos projetos abertos'));
    },
    stop: () => {
      stop.abort();
      return Promise.resolve(ok(''));
    },
  };
}
