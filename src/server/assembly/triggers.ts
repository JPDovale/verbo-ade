import type { Handler } from '../../shared/kernel/handler';
import { cycle } from '../../shared/kernel/background';
import type { Job } from '../../shared/kernel/job';
import type { LogProvider } from '../shared/providers/log/log.provider';
import { ok } from '../../shared/kernel/result';
import type { DefinitionsRepository } from '../modules/agents/repositories/definitions.repository';
import type { TurnsRepository } from '../modules/chats/repositories/turns.repository';
import type { CreateService } from '../modules/chats/services/create.service';
import type { SendService } from '../modules/chats/services/send.service';
import type { TaskService } from '../modules/chats/services/task.service';
import { OpenedRepository } from '../modules/projects/repositories/opened.repository';
import type { PeopleRepository } from '../modules/projects/repositories/people.repository';
import type { PersonService } from '../modules/projects/services/person.service';
import type { AssignService } from '../modules/sandboxes/services/assign.service';
import { ArmHandler } from '../modules/triggers/handlers/arm.handler';
import { FireHandler } from '../modules/triggers/handlers/fire.handler';
import { ListHandler } from '../modules/triggers/handlers/list.handler';
import { PreviewHandler } from '../modules/triggers/handlers/preview.handler';
import { RemoveHandler } from '../modules/triggers/handlers/remove.handler';
import { SaveHandler } from '../modules/triggers/handlers/save.handler';
import { FilesRepository } from '../modules/triggers/repositories/files.repository';
import { StateRepository } from '../modules/triggers/repositories/state.repository';
import { ArmService } from '../modules/triggers/services/arm.service';
import { CallService } from '../modules/triggers/services/call.service';
import { FireService } from '../modules/triggers/services/fire.service';
import { LaunchService } from '../modules/triggers/services/launch.service';
import { ListService } from '../modules/triggers/services/list.service';
import { PreviewService } from '../modules/triggers/services/preview.service';
import { RemoveService } from '../modules/triggers/services/remove.service';
import { RunsService } from '../modules/triggers/services/runs.service';
import { SaveService } from '../modules/triggers/services/save.service';
import { ScanService } from '../modules/triggers/services/scan.service';
import { TickService } from '../modules/triggers/services/tick.service';
import { ToggleService } from '../modules/triggers/services/toggle.service';
import { WriteService } from '../modules/triggers/services/write.service';
import type { ClockProvider } from '../shared/providers/clock/clock.provider';
import type { TransportProvider } from '../shared/providers/transport/transport.provider';
import type { DocumentsProvider } from '../shared/providers/documents/documents.provider';

/** Quanto o agendador espera, no máximo, entre duas conferências (e, no mínimo, depois de uma). */
const LONGEST_WAIT = 60_000;
const SHORTEST_WAIT = 1_000;
/** Uma folga depois do horário, para o relógio já estar nele quando a conferência acordar. */
const MARGIN = 500;

/** O que os gatilhos usam da montagem: as pastas, os projetos e as pessoas, e os chats que disparam. */
export interface Triggering {
  /** O disco a partir da raiz (as `.verbo` dos projetos). */
  readonly disk: DocumentsProvider;
  /** A pasta privada (o estado dos gatilhos nesta máquina). */
  readonly documents: DocumentsProvider;
  readonly definitions: DefinitionsRepository;
  readonly people: PeopleRepository;
  readonly person: PersonService;
  readonly turns: TurnsRepository;
  readonly clock: ClockProvider;
  readonly assign: AssignService;
  readonly create: CreateService;
  readonly send: SendService;
  readonly tasks: TaskService;
  readonly jobs: Job[];
  /** Por onde o que muda nos gatilhos é avisado aos clientes. */
  readonly transport: TransportProvider;
  /** O registro do servidor (os disparos, os problemas e os erros do agendador). */
  readonly log: LogProvider;
}

/**
 * Os gatilhos: as operações do contrato e o agendador, que sobe com o servidor (no boot, sem
 * interface), dispara na hora os horários que passaram com a máquina desligada e depois acorda a
 * cada horário (ou a cada minuto, o que vier antes) para conferir de novo os arquivos dos projetos.
 */
export function triggering(kit: Triggering): Handler[] {
  const { disk, documents, people, person, turns, clock, transport } = kit;
  const files = new FilesRepository(disk, transport);
  const state = new StateRepository(documents, transport);
  const runs = new RunsService(state, turns);
  const scan = new ScanService(files, person, people, runs);
  const list = new ListService(new OpenedRepository(documents), scan, clock);
  const toggle = new ToggleService(person, people, state, clock);
  const arm = new ArmService(files, toggle, list);
  const write = new WriteService(files, kit.definitions, state, clock);
  const launch = new LaunchService(runs, kit.assign, kit.create, state);
  const call = new CallService(kit.send, state, kit.tasks);
  const fire = new FireService(files, clock, launch, call);
  kit.jobs.push(scheduler(new TickService(list, state, fire, clock), clock, kit.log));
  return [
    new ListHandler(list),
    new SaveHandler(new SaveService(write, toggle, list)),
    new RemoveHandler(new RemoveService(files, person, people, state)),
    new ArmHandler(arm),
    new FireHandler(fire),
    new PreviewHandler(new PreviewService(clock)),
  ];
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
