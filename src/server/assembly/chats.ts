import type { Job } from '../../shared/kernel/job';
import { ok } from '../../shared/kernel/result';
import { AbandonHandler } from '../modules/chats/handlers/abandon.handler';
import { ActivityHandler } from '../modules/chats/handlers/activity.handler';
import { AnswerHandler } from '../modules/chats/handlers/answer.handler';
import { ArchiveHandler } from '../modules/chats/handlers/archive.handler';
import { CallHandler } from '../modules/chats/handlers/call.handler';
import { ConcludeHandler } from '../modules/chats/handlers/conclude.handler';
import { CreateHandler } from '../modules/chats/handlers/create.handler';
import { FileHandler } from '../modules/chats/handlers/file.handler';
import { HistoryHandler } from '../modules/chats/handlers/history.handler';
import { ListHandler } from '../modules/chats/handlers/list.handler';
import { RemoveHandler } from '../modules/chats/handlers/remove.handler';
import { SeenHandler } from '../modules/chats/handlers/seen.handler';
import { StatusesHandler } from '../modules/chats/handlers/statuses.handler';
import { SendHandler } from '../modules/chats/handlers/send.handler';
import { SpecHandler } from '../modules/chats/handlers/spec.handler';
import { SteerHandler } from '../modules/chats/handlers/steer.handler';
import { StopHandler } from '../modules/chats/handlers/stop.handler';
import { IgnoreRepository } from '../modules/chats/repositories/ignore.repository';
import { LinksRepository } from '../modules/chats/repositories/links.repository';
import { SpecsRepository } from '../modules/chats/repositories/specs.repository';
import { TranscriptsRepository } from '../modules/chats/repositories/transcripts.repository';
import { TurnsRepository } from '../modules/chats/repositories/turns.repository';
import { AbandonService } from '../modules/chats/services/abandon.service';
import { ActivityService } from '../modules/chats/services/activity.service';
import { AidesService } from '../modules/chats/services/aides.service';
import { AnswerService } from '../modules/chats/services/answer.service';
import { ApprovalToolsService } from '../modules/chats/services/approval-tools.service';
import { ArchiveService } from '../modules/chats/services/archive.service';
import { AskService } from '../modules/chats/services/ask.service';
import { BenchService } from '../modules/chats/services/bench.service';
import { BriefService } from '../modules/chats/services/brief.service';
import { ConcludeService } from '../modules/chats/services/conclude.service';
import { ContinueService } from '../modules/chats/services/continue.service';
import { ConverseService } from '../modules/chats/services/converse.service';
import { CreateService } from '../modules/chats/services/create.service';
import { DeadlineService } from '../modules/chats/services/deadline.service';
import { DelegateService } from '../modules/chats/services/delegate.service';
import { DispatchService } from '../modules/chats/services/dispatch.service';
import { DossierService } from '../modules/chats/services/dossier.service';
import { FileService } from '../modules/chats/services/file.service';
import { FollowService } from '../modules/chats/services/follow.service';
import { HandoffService } from '../modules/chats/services/handoff.service';
import { HistoryService } from '../modules/chats/services/history.service';
import { LeadService } from '../modules/chats/services/lead.service';
import { LineupService } from '../modules/chats/services/lineup.service';
import { ListService } from '../modules/chats/services/list.service';
import { MemberService } from '../modules/chats/services/member.service';
import { OccupyService } from '../modules/chats/services/occupy.service';
import { OfferService } from '../modules/chats/services/offer.service';
import { OpenService } from '../modules/chats/services/open.service';
import { PicturesService } from '../modules/chats/services/pictures.service';
import { PullToolsService } from '../modules/chats/services/pull-tools.service';
import { ReviewToolsService } from '../modules/chats/services/review-tools.service';
import { AdvanceService } from '../modules/chats/services/advance.service';
import { ReachService } from '../modules/chats/services/reach.service';
import { ReadService } from '../modules/chats/services/read.service';
import { RecordService } from '../modules/chats/services/record.service';
import { RecoverService } from '../modules/chats/services/recover.service';
import { RecruitService } from '../modules/chats/services/recruit.service';
import { RemoveService } from '../modules/chats/services/remove.service';
import { RenameService } from '../modules/chats/services/rename.service';
import { ResolveService } from '../modules/chats/services/resolve.service';
import { RetargetService } from '../modules/chats/services/retarget.service';
import { RoundsService } from '../modules/chats/services/rounds.service';
import { SeatService } from '../modules/chats/services/seat.service';
import { SeenService } from '../modules/chats/services/seen.service';
import { StatusesService } from '../modules/chats/services/statuses.service';
import { SendService } from '../modules/chats/services/send.service';
import { SpecService } from '../modules/chats/services/spec.service';
import { SpecifyService } from '../modules/chats/services/specify.service';
import { SpotService } from '../modules/chats/services/spot.service';
import { SteerService } from '../modules/chats/services/steer.service';
import { StopService } from '../modules/chats/services/stop.service';
import { SubagentsService } from '../modules/chats/services/subagents.service';
import { SweepService } from '../modules/chats/services/sweep.service';
import { TaskService } from '../modules/chats/services/task.service';
import { ToolsService } from '../modules/chats/services/tools.service';
import { TurnService } from '../modules/chats/services/turn.service';
import type { Agents } from './agents';
import type { Approvals } from './approvals';
import type { Assembled, Base } from './base';
import type { Browser } from './browser';
import type { CodeHost } from './code-host';
import type { Commands } from './commands';
import type { Connections } from './connections';
import type { Metrics } from './metrics';
import type { Projects } from './projects';
import type { Rooms } from './rooms';
import type { Sandboxes } from './sandboxes';
import type { Tests } from './tests';

/**
 * O que os chats expõem: criar e mandar mensagens, as tarefas, os turnos e a leitura dos chats (aos
 * gatilhos e ao host).
 */
export interface Chats {
  readonly create: CreateService;
  readonly send: SendService;
  readonly tasks: TaskService;
  readonly turns: TurnsRepository;
  readonly transcripts: TranscriptsRepository;
}

/** Os módulos de que os chats dependem, pelo que cada um expõe. */
export interface ChatsNeeds {
  readonly connections: Connections;
  readonly agents: Agents;
  readonly rooms: Rooms;
  readonly projects: Projects;
  readonly approvals: Approvals;
  readonly commands: Commands;
  readonly metrics: Metrics;
  readonly sandboxes: Sandboxes;
  readonly tests: Tests;
  readonly browser: Browser;
  readonly codeHost: CodeHost;
}

/** O que os chats guardam: os históricos, as specs, os vínculos com as contas e os turnos. */
interface Stores {
  readonly transcripts: TranscriptsRepository;
  readonly specs: SpecsRepository;
  readonly links: LinksRepository;
  readonly turns: TurnsRepository;
}

/** Os turnos: o prazo, a parada, o acompanhamento dos subagentes, a vaga e os pedidos à pessoa. */
function turning(base: Base, { turns }: Stores) {
  const deadline = new DeadlineService(base.clock, base.limits.deadlines);
  const stop = new StopService(turns);
  return {
    stop,
    follow: new FollowService(turns, stop),
    occupy: new OccupyService(turns, deadline, stop),
    asks: new AskService(turns, deadline),
  };
}

/** A conversa e quem está nela: a conta de cada chat, o elenco, a criação e as rodadas dos evals. */
function cast(base: Base, stores: Stores, needs: ChatsNeeds) {
  const { transcripts, links } = stores;
  const { registry, bindings, accounts, runtimes } = needs.connections;
  const { plans } = needs.rooms;
  const { definitions } = needs.agents;
  const { clock } = base;
  const retarget = new RetargetService(transcripts, links, registry, clock);
  const seats = new SeatService(bindings, registry, needs.projects.mine);
  const lineup = new LineupService(plans, registry, needs.projects.cast, seats);
  const rounds = new RoundsService(definitions, needs.tests.evals, transcripts, clock);
  return {
    resolve: new ResolveService(transcripts, links, accounts, retarget),
    lineup,
    create: new CreateService(transcripts, links, clock, lineup),
    reach: new ReachService(definitions, plans, transcripts),
    rounds,
    tasks: new TaskService(needs.metrics.executions, rounds, runtimes),
    member: new MemberService(needs.projects.cast, needs.approvals.authority),
  };
}

type Cast = ReturnType<typeof cast>;

/**
 * A bancada: o GitHub (com o nome da branch e a ligação dos PRs às tarefas), o navegador embutido, os
 * sandboxes e o dossiê da execução (a leitura das outras conversas e a spec da tarefa).
 */
function benchOf(base: Base, stores: Stores, spec: SpecService, needs: ChatsNeeds): BenchService {
  const { transcripts, specs } = stores;
  const { codeHost, sandboxes } = needs;
  const rename = new RenameService(sandboxes.records, base.git, transcripts);
  const dossier = new DossierService(
    new ReadService(transcripts),
    new SpecifyService(transcripts, specs, spec, base.clock),
    spec,
  );
  return new BenchService(
    new ReviewToolsService(
      new PullToolsService(
        codeHost.accounts,
        codeHost.host,
        { rename, records: sandboxes.records },
        needs.metrics.link,
      ),
      codeHost.accounts,
      codeHost.host,
      new AdvanceService(base.git, transcripts),
    ),
    needs.browser.tools,
    sandboxes.toolbox,
    dossier,
  );
}

/** As ferramentas dos agentes nos chats: delegar, os testes, os ajudantes e a bancada. */
function toolsOf(
  base: Base,
  { stores, turn, chat }: { stores: Stores; turn: ReturnType<typeof turning>; chat: Cast },
  bench: BenchService,
  needs: ChatsNeeds,
): ToolsService {
  const { transcripts, links, turns } = stores;
  const { registry, runtimes } = needs.connections;
  const { guard, workplace, own } = needs.sandboxes;
  const { create, reach, rounds, tasks } = chat;
  const { scope, grants } = needs.approvals;
  return new ToolsService(
    new DelegateService(
      reach,
      new HandoffService(create, workplace, guard, transcripts),
      rounds,
      tasks,
    ),
    needs.tests.tools,
    new AidesService(
      new ContinueService(reach, transcripts, turns, new DispatchService(guard, rounds, tasks)),
      new SubagentsService(
        new OfferService(registry, runtimes),
        new RecruitService(links, create, own, runtimes),
        transcripts,
        turn.follow,
      ),
      new ApprovalToolsService(turn.asks, scope, base.clock, grants),
      needs.metrics.runs,
    ),
    bench,
  );
}

/**
 * Ao subir (antes de as execuções interrompidas voltarem), a varredura dos históricos atrás dos PRs
 * abertos por um comando do shell que ainda não contam; depois, a retomada dos turnos que o servidor
 * deixou no meio, encerrando as execuções das métricas que não voltam.
 */
function chatsJobs(
  sweep: SweepService,
  recover: RecoverService,
  tasks: TaskService,
  runs: Metrics['runs'],
): Job[] {
  const swept: Job = {
    name: 'pull requests',
    start: () => {
      const found = sweep.execute();
      if (!found.ok) return Promise.resolve(found);
      return Promise.resolve(ok(`${String(found.value)} aberto(s) por comando nos chats`));
    },
    stop: () => Promise.resolve(ok('')),
  };
  const recovery: Job = {
    name: 'recover',
    start: () => {
      const restored = runs.restore();
      const recovered = recover.execute(tasks);
      if (!recovered.ok) return Promise.resolve(recovered);
      const { resumed, abandoned } = recovered.value;
      runs.interruptExcept(resumed);
      if (!restored.ok) return Promise.resolve(restored);
      const said = `${String(resumed.length)} turno(s) retomado(s), ${String(abandoned.length)} encerrado(s)`;
      return Promise.resolve(ok(said));
    },
    stop: () => Promise.resolve(ok('')),
  };
  return [swept, recovery];
}

/**
 * Os chats (livres, com um agente ou com uma sala): o histórico em `~/.verbo-ade/chats` (só a saída
 * dos comandos fica fora do git) e a conta de cada chat na pasta privada. Todo provedor grava pelo
 * mesmo `RecordService`, e os PRs que os agentes abrem por um comando do shell são ligados ao chat e
 * à tarefa dele. Os turnos vivem no servidor: continuam com a interface fechada.
 */
export function chats(base: Base, needs: ChatsNeeds): Assembled<Chats> {
  const { configFiles, transport, clock } = base;
  const stores: Stores = {
    transcripts: new TranscriptsRepository(configFiles, transport),
    specs: new SpecsRepository(configFiles, transport),
    links: new LinksRepository(base.documents),
    turns: new TurnsRepository(transport),
  };
  const { transcripts, links, turns } = stores;
  const { runtimes } = needs.connections;
  const { metrics } = needs;
  const turn = turning(base, stores);
  const chat = cast(base, stores, needs);
  const spec = new SpecService(transcripts, stores.specs);
  const tools = toolsOf(base, { stores, turn, chat }, benchOf(base, stores, spec, needs), needs);
  const lead = new LeadService(needs.rooms.plans, chat.member, runtimes);
  const brief = new BriefService(chat.resolve, lead, tools, chat.member);
  const pictures = new PicturesService(transcripts, base.disk, clock);
  const record = new RecordService(transcripts, new IgnoreRepository(configFiles), clock, pictures);
  const spot = new SpotService(record, transcripts, metrics.link);
  const converse = new ConverseService(runtimes, needs.commands.gates);
  const send = new SendService(
    brief,
    turns,
    turn.occupy,
    new TurnService(spot, converse, turns, turn.asks),
  );
  const recover = new RecoverService(transcripts, turns, record, send);
  const iterations = { runs: metrics.runs, iterating: metrics.executions.iterating };
  return {
    handlers: [
      new ListHandler(new ListService(transcripts, metrics.executions.iterating)),
      new CreateHandler(new OpenService(chat.lineup, needs.sandboxes.pick, chat.create, runtimes)),
      new CallHandler(chat.create),
      new HistoryHandler(new HistoryService(transcripts, links, turns)),
      new SendHandler(send, chat.tasks),
      new SteerHandler(new SteerService(turns, transcripts, spot)),
      new StopHandler(turn.stop),
      new AnswerHandler(new AnswerService(turns, metrics.runs)),
      new ActivityHandler(new ActivityService(turns)),
      new SeenHandler(new SeenService(turns)),
      new StatusesHandler(new StatusesService(transcripts, turns, metrics.linked)),
      new ArchiveHandler(new ArchiveService(transcripts, turns, metrics.linked, clock)),
      new AbandonHandler(new AbandonService(transcripts, turn.stop, clock)),
      new ConcludeHandler(new ConcludeService(transcripts, turns, iterations, clock)),
      new SpecHandler(spec),
      new RemoveHandler(new RemoveService(transcripts, links, turns)),
      new FileHandler(new FileService(transcripts)),
    ],
    jobs: chatsJobs(new SweepService(transcripts, metrics.link), recover, chat.tasks, metrics.runs),
    exports: { create: chat.create, send, tasks: chat.tasks, turns, transcripts },
  };
}
