import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test, vi } from 'vitest';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock as ClockMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { ScriptedMock as SupervisorMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { EvalsService } from '../../tests/services/evals.service';
import { GroundService } from '../../tests/services/ground.service';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from '../../browser/repositories/relay.repository';
import { DriveService } from '../../browser/services/drive.service';
import { ToolsService as BrowserToolsService } from '../../browser/services/tools.service';
import { IgnoreRepository } from '../../chats/repositories/ignore.repository';
import { LinksRepository } from '../../chats/repositories/links.repository';
import { TranscriptsRepository } from '../../chats/repositories/transcripts.repository';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { AidesService } from '../../chats/services/aides.service';
import { BenchService } from '../../chats/services/bench.service';
import { BriefService } from '../../chats/services/brief.service';
import { MemberService } from '../../chats/services/member.service';
import { ContinueService } from '../../chats/services/continue.service';
import { CreateService } from '../../chats/services/create.service';
import { DelegateService } from '../../chats/services/delegate.service';
import { DispatchService } from '../../chats/services/dispatch.service';
import { HandoffService } from '../../chats/services/handoff.service';
import { LineupService } from '../../chats/services/lineup.service';
import { PicturesService } from '../../chats/services/pictures.service';
import { ReachService } from '../../chats/services/reach.service';
import { ReadService } from '../../chats/services/read.service';
import { DossierService } from '../../chats/services/dossier.service';
import { RecordService } from '../../chats/services/record.service';
import { RecruitService } from '../../chats/services/recruit.service';
import { ResolveService } from '../../chats/services/resolve.service';
import { RetargetService } from '../../chats/services/retarget.service';
import { RoundsService } from '../../chats/services/rounds.service';
import { SeatService } from '../../chats/services/seat.service';
import { SendService } from '../../chats/services/send.service';
import { ConverseService } from '../../chats/services/converse.service';
import { SubagentsService } from '../../chats/services/subagents.service';
import { TaskService } from '../../chats/services/task.service';
import { ToolsService } from '../../chats/services/tools.service';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { McpsRepository } from '../../connections/repositories/mcps.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { RuntimeService } from '../../connections/services/runtime.service';
import { AccountsRepository as GithubAccountsRepository } from '../../code-host/repositories/accounts.repository';
import { PullToolsService as GithubToolsService } from '../../chats/services/pull-tools.service';
import { RunsRepository as MetricsRepository } from '../../metrics/repositories/runs.repository';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { BranchesService } from '../../projects/services/branches.service';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import { AssignService } from '../../sandboxes/services/assign.service';
import { CheckoutService } from '../../sandboxes/services/checkout.service';
import { ChooseService } from '../../sandboxes/services/choose.service';
import { CopyService } from '../../sandboxes/services/copy.service';
import { CreateService as SandboxCreateService } from '../../sandboxes/services/create.service';
import { GuardService } from '../../sandboxes/services/guard.service';
import { IsolateService } from '../../sandboxes/services/isolate.service';
import { LaunchService as SandboxLaunchService } from '../../sandboxes/services/launch.service';
import { LeaseService } from '../../sandboxes/services/lease.service';
import { LookService } from '../../sandboxes/services/look.service';
import { OwnService } from '../../sandboxes/services/own.service';
import { PlanService } from '../../sandboxes/services/plan.service';
import { PrepareService } from '../../sandboxes/services/prepare.service';
import { RegisterService } from '../../sandboxes/services/register.service';
import { RenameService } from '../../chats/services/rename.service';
import { GlanceService } from '../../sandboxes/services/glance.service';
import { HealthService } from '../../sandboxes/services/health.service';
import { RiseService } from '../../sandboxes/services/rise.service';
import { RunService } from '../../sandboxes/services/run.service';
import { SelectService } from '../../sandboxes/services/select.service';
import { StageService } from '../../sandboxes/services/stage.service';
import { StartService as SandboxStartService } from '../../sandboxes/services/start.service';
import { StopService as SandboxStopService } from '../../sandboxes/services/stop.service';
import { SwitchService } from '../../sandboxes/services/switch.service';
import { ToolsService as SandboxToolsService } from '../../sandboxes/services/tools.service';
import { ViewService as SandboxViewService } from '../../sandboxes/services/view.service';
import { WorkplaceService } from '../../sandboxes/services/workplace.service';
import { QueueRepository } from '../../tests/repositories/queue.repository';
import { BatteryService } from '../../tests/services/battery.service';
import { CancelService } from '../../tests/services/cancel.service';
import { CheckService } from '../../tests/services/check.service';
import { EnqueueService } from '../../tests/services/enqueue.service';
import { ExecuteService } from '../../tests/services/execute.service';
import { FinishService } from '../../tests/services/finish.service';
import { FollowService } from '../../tests/services/follow.service';
import { LineageService } from '../../tests/services/lineage.service';
import { ListService as TestsListService } from '../../tests/services/list.service';
import { LocateService } from '../../tests/services/locate.service';
import { PrimeService } from '../../tests/services/prime.service';
import { ProvisionService } from '../../tests/services/provision.service';
import { PumpService } from '../../tests/services/pump.service';
import { RequestService } from '../../tests/services/request.service';
import { SlotService } from '../../tests/services/slot.service';
import { SuiteService } from '../../tests/services/suite.service';
import { TestToolsService } from '../../tests/services/test-tools.service';
import { WaitService } from '../../tests/services/wait.service';
import { StateRepository } from '../repositories/state.repository';
import { CallService } from './call.service';
import { LeadService } from '../../chats/services/lead.service';
import { OfferService } from '../../chats/services/offer.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { FixedMock as FixedDeadlines } from '../../../shared/providers/deadlines/mocks/fixed.mock';
import type { Limits } from '../../../shared/providers/deadlines/deadlines.provider';
import type { Ask, ChatEvent } from '../../../../shared/schemas/chat.schema';
import { RecallService } from '../../tests/services/recall.service';
import { RememberService } from '../../tests/services/remember.service';
import { OccupyService } from '../../chats/services/occupy.service';
import { DeadlineService } from '../../chats/services/deadline.service';
import { AskService } from '../../chats/services/ask.service';
import { BeginService } from '../../metrics/services/begin.service';
import { StartService } from '../../metrics/services/start.service';
import { IterateService } from '../../metrics/services/iterate.service';
import { IteratingService } from '../../metrics/services/iterating.service';
import { AttributeService } from '../../metrics/services/attribute.service';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import { StopService as ChatStopService } from '../../chats/services/stop.service';
import { FollowService as ChatFollowService } from '../../chats/services/follow.service';
import { TurnService } from '../../chats/services/turn.service';
import { StepService } from '../../tests/services/step.service';
import { AdmitService } from '../../tests/services/admit.service';
import { GatherService } from '../../sandboxes/services/gather.service';

/** O começo, a iteração e o vínculo das execuções das métricas, sobre o mesmo registro e relógio. */
function tracking(runs: MetricsRepository, clock: ClockProvider) {
  const begin = new BeginService(runs);
  return {
    start: new StartService(begin, runs, clock),
    iterate: new IterateService(begin, runs, clock),
    iterating: new IteratingService(runs),
    attribute: new AttributeService(runs),
  };
}

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-call-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NOW = '2026-12-01T09:00:30.000Z';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

/** O agente `vega` do projeto, do Claude Code. */
const VEGA = { slug: 'vega', name: 'Vega', description: '', runtime: CLAUDE, systemPrompt: '' };

/** A conta do Claude Code dos chats. */
const CASA: Connection = {
  id: 'claude-casa',
  provider: 'claude-code',
  label: 'Casa',
  auth: 'subscription',
};

/** O chat da execução, o primeiro que a montagem cria. */
const CHAT = '2026-12-01-t1';

/** O pedido de permissão que o turno faz. */
const CLEAN: Ask = { kind: 'permission', tool: 'Bash', input: 'rm -rf build', reason: 'Limpar' };

/** A execução do gatilho `revisao` que abriu o chat. */
const RUN = { scheduled: NOW, at: NOW, late: false, manual: true, chat: CHAT };

/** As pastas da montagem: a de configuração (os chats, os agentes) e a privada (contas e vínculos). */
interface Place {
  readonly config: string;
  readonly secret: string;
}

/** As cópias e os sandboxes de lugar nenhum: nenhum chat daqui trabalha num sandbox registrado. */
function nowhere(): { readonly records: RecordsRepository; readonly runs: RunsRepository } {
  return {
    records: new RecordsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes'))),
    runs: new RunsRepository(),
  };
}

/** As ferramentas de sandbox, sem nenhum sandbox registrado. */
function sandboxTools(): SandboxToolsService {
  const disk = new FsAdapter('/');
  const { records, runs } = nowhere();
  const view = new SandboxViewService(runs);
  const compose = new YamlAdapter();
  const ports = new TableMock();
  const docker = new RecordedDocker();
  const plans = new PlanService(new RecipesRepository(disk), disk, compose);
  const lease = new LeaseService(records, ports, docker, new MemoryLog());
  const prepare = new PrepareService(records, plans, lease, runs);
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const run = new RunService(runs, new SupervisorMock(), ports);
  const launch = new SandboxLaunchService(records, runs, stage, run);
  const clock = new FixedMock();
  const register = new RegisterService(
    records,
    new GitMock([]),
    new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes')),
    clock,
  );
  const start = new SandboxStartService(prepare, launch, view, new MemoryLog());
  const look = new LookService(records, runs, view, plans);
  const stop = new SandboxStopService(records, runs, view, docker);
  const choose = new ChooseService(register, new SelectService(records, plans));
  const change = new SwitchService(choose, look, stop, clock);
  const health = new HealthService(records, plans, ports, runs);
  const create = new SandboxCreateService(register, new GatherService(start, view), view);
  const rise = new RiseService(create, look, health, clock);
  return new SandboxToolsService(new GlanceService(look, health), change, rise, stop);
}

/** As ferramentas de GitHub, do navegador, dos sandboxes e de leitura, sem nada conectado. */
function bench(): BenchService {
  const chats = new TranscriptsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-chats')));
  const relay = new RelayRepository(new TransportMock());
  return new BenchService(
    new GithubToolsService(
      new GithubAccountsRepository(
        new FsAdapter(join(tmpdir(), 'verbo-sem-github')),
        new GithubMock(),
      ),
      new GithubMock(),
      new RenameService(nowhere().records, new GitMock([]), chats),
    ),
    new BrowserToolsService(relay, new DriveService(relay, new FixedMock())),
    sandboxTools(),
    new DossierService(new ReadService(chats)),
  );
}

/** A fila de testes de um git que não conhece repositório nenhum: todo pedido de bateria falha. */
function queueing(copies: string) {
  const git = new GitMock([]);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(copies));
  const recipes = new RecipesRepository(disk);
  const compose = new YamlAdapter();
  const docker = new RecordedDocker();
  const ports = new TableMock();
  const supervisor = new SupervisorMock();
  const clock = new FixedMock();
  const runs = new RunsRepository();
  const queue = new QueueRepository(new FsAdapter(copies));
  const plan = new PlanService(recipes, disk, compose);
  const prepare = new PrepareService(
    records,
    plan,
    new LeaseService(records, ports, docker, new MemoryLog()),
    runs,
  );
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const prime = new PrimeService(git, records, new RunService(runs, supervisor, ports));
  const provision = new ProvisionService(prepare, stage, prime, recipes);
  const slot = new SlotService(git, new FsAdapter(copies), records, clock);
  const battery = new BatteryService(
    new StepService(
      new SuiteService(runs, supervisor, clock),
      queue,
      new RecallService(queue),
      new RememberService(queue),
    ),
    queue,
    docker,
  );
  const finish = new FinishService(queue, git, clock, runs);
  const execute = new ExecuteService(slot, provision, battery, finish);
  const enqueue = new EnqueueService(
    git,
    recipes,
    new AdmitService(git, queue, new RecallService(queue)),
    clock,
  );
  const pump = new PumpService(queue, recipes, execute, clock);
  const lineage = new LineageService(records, new ManifestsRepository(disk), git);
  const request = new RequestService(enqueue, pump, queue, lineage);
  return { git, records, recipes, runs, queue, request, finish };
}

/** As ferramentas de testes, sobre a fila de lugar nenhum. */
function testTools(copies: string): TestToolsService {
  const { git, records, recipes, runs, queue, request, finish } = queueing(copies);
  const cancel = new CancelService(queue, runs, new LocateService(records), finish);
  const follow = new FollowService(new WaitService(queue), cancel, queue);
  return new TestToolsService(request, follow, new TestsListService(queue, recipes), git);
}

/** As rodadas dos evals de quem não os tem. */
function idleRounds(place: Place): RoundsService {
  const definitions = new DefinitionsRepository(new FsAdapter(place.config), new FsAdapter('/'));
  const { request, queue } = queueing(folder());
  const checks = new CheckService(request, new WaitService(queue));
  const guard = new GuardService(new GitMock([]));
  const evals = new EvalsService(
    definitions,
    new SupervisorMock(),
    checks,
    new GroundService(guard),
  );
  const transcripts = new TranscriptsRepository(new FsAdapter(place.config));
  return new RoundsService(definitions, evals, transcripts, new FixedMock());
}

/** A criação dos chats como no servidor: os agentes da pasta de configuração e dos projetos. */
function creating(place: Place, clock: FixedMock): CreateService {
  const disk = new FsAdapter('/');
  const registry = new RegistryRepository(new FsAdapter(place.secret));
  const definitions = new DefinitionsRepository(new FsAdapter(place.config), disk);
  const mine = new MineService(new PersonService(new GitMock([])), new PeopleRepository(disk));
  const lineup = new LineupService(
    new PlansRepository(new FsAdapter(place.config), disk),
    registry,
    new CastService(definitions, mine),
    new SeatService(new BindingsRepository(new FsAdapter(place.secret)), registry, mine),
  );
  return new CreateService(
    new TranscriptsRepository(new FsAdapter(place.config)),
    new LinksRepository(new FsAdapter(place.secret)),
    clock,
    lineup,
  );
}

/** A cópia de trabalho das tarefas no git dado, com as cópias na pasta dada. */
function assigning(git: GitMock, copies: string, place: Place): AssignService {
  const disk = new FsAdapter('/');
  return new AssignService(
    git,
    new BranchesService(git, new ManifestsRepository(disk)),
    new CheckoutService(git, new FsAdapter(copies), new FixedMock(NOW)),
    new RecordsRepository(new FsAdapter(place.secret)),
  );
}

/** As ferramentas que os turnos ganham, como no servidor, sem nada além dos agentes. */
function toolbox(place: Place, turns: TurnsRepository): ToolsService {
  const disk = new FsAdapter('/');
  const transcripts = new TranscriptsRepository(new FsAdapter(place.config));
  const definitions = new DefinitionsRepository(new FsAdapter(place.config), disk);
  const plans = new PlansRepository(new FsAdapter(place.config), disk);
  const reach = new ReachService(definitions, plans, transcripts);
  const create = creating(place, new FixedMock());
  const records = new RecordsRepository(new FsAdapter(place.secret));
  const guard = new GuardService(new GitMock([]));
  const own = new OwnService(records);
  const workplace = new WorkplaceService(assigning(new GitMock([]), folder(), place), own);
  const rounds = idleRounds(place);
  const delegate = new DelegateService(
    reach,
    new HandoffService(create, workplace, guard, transcripts),
    rounds,
  );
  const resume = new ContinueService(
    reach,
    transcripts,
    new TurnsRepository(),
    new DispatchService(guard, rounds),
  );
  const subagents = new SubagentsService(
    new OfferService(
      new RegistryRepository(new FsAdapter(place.secret)),
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    ),
    new RecruitService(
      new LinksRepository(new FsAdapter(place.secret)),
      create,
      own,
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    ),
    transcripts,
    new ChatFollowService(turns, new ChatStopService(turns)),
  );
  const aides = new AidesService(resume, subagents);
  return new ToolsService(delegate, testTools(folder()), aides, bench());
}

/** O envio das mensagens como no servidor, com o Claude Code dado e sem segredo nenhum. */
function sending(
  place: Place,
  turns: TurnsRepository,
  claude: HarnessMock,
  deadline = new DeadlineService(),
): SendService {
  const disk = new FsAdapter('/');
  const registry = new RegistryRepository(new FsAdapter(place.secret));
  const transcripts = new TranscriptsRepository(new FsAdapter(place.config));
  const links = new LinksRepository(new FsAdapter(place.secret));
  const definitions = new DefinitionsRepository(new FsAdapter(place.config), disk);
  const mine = new MineService(new PersonService(new GitMock([])), new PeopleRepository(disk));
  const accounts = new AccountService(
    registry,
    new MemoryMock({}),
    new FsAdapter(place.secret),
    new McpsRepository(new MemoryMock({})),
  );
  const retarget = new RetargetService(transcripts, links, registry, new FixedMock(NOW));
  const brief = new BriefService(
    new ResolveService(transcripts, links, accounts, retarget),
    new LeadService(
      new PlansRepository(new FsAdapter(place.config), disk),
      new MemberService(new CastService(definitions, mine)),
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    ),
    toolbox(place, turns),
    new MemberService(new CastService(definitions, mine)),
  );
  const documents = new FsAdapter(place.config);
  const record = new RecordService(
    transcripts,
    new IgnoreRepository(documents),
    new FixedMock(NOW),
    new PicturesService(transcripts, documents, new FixedMock(NOW)),
  );
  return new SendService(
    brief,
    turns,
    new OccupyService(turns, deadline, new ChatStopService(turns)),
    new TurnService(
      record,
      new ConverseService(new RuntimeService(claude, new HarnessMock({ harness: 'codex' }))),
      turns,
      new AskService(turns, deadline),
    ),
  );
}

/** O roteiro do Claude Code: o que o turno emite e como termina. */
type ClaudeScript = ConstructorParameters<typeof HarnessMock>[0];

/**
 * Um projeto com o agente vega, a conta do Claude Code, o chat do vega aberto para a execução
 * `revisao` e o Claude Code roteirizado; `call` manda sem métricas, `flow` conta a tarefa.
 */
async function world(script: ClaudeScript = {}, limits?: Limits) {
  const repo = folder();
  const place = { config: folder(), secret: folder() };
  new RegistryRepository(new FsAdapter(place.secret)).add(CASA);
  new DefinitionsRepository(new FsAdapter(place.config), new FsAdapter('/')).write(VEGA, repo);
  await creating(place, new FixedMock(NOW)).execute({
    subject: { kind: 'agent', slug: 'vega' },
    project: repo,
  });
  const state = new StateRepository(new FsAdapter(place.secret));
  state.record(repo, 'revisao', RUN);
  // O relógio dos prazos: as esperas só acabam quando a spec manda.
  const deadlines = new FixedMock(NOW);
  const turns = new TurnsRepository();
  const claude = new HarnessMock(script);
  const send = sending(
    place,
    turns,
    claude,
    new DeadlineService(deadlines, new FixedDeadlines(limits)),
  );
  const runsClock = new ClockMock(NOW, ['a'.repeat(32)]);
  const metrics = new MetricsRepository(new FsAdapter(place.secret), new FsAdapter('/'), runsClock);
  const track = tracking(metrics, runsClock);
  const tasks = new TaskService(
    { runs: metrics, start: track.start, iterate: track.iterate, iterating: track.iterating },
    idleRounds(place),
    new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
  );
  return {
    repo,
    place,
    deadlines,
    state,
    turns,
    claude,
    metrics,
    call: new CallService(send, state),
    flow: new CallService(send, state, tasks),
  };
}

describe('CallService', () => {
  test('[TGCALS-BUS-U01] sends the call to the chat of the run and waits for the turn', async () => {
    const w = await world({ events: [{ type: 'text', text: 'Feito.' }] });
    expect(await w.call.execute(w.repo, 'revisao', CHAT, 'Revise')).toStrictEqual({
      ok: true,
      value: { id: CHAT, ok: true },
    });
    expect(w.claude.calls.map((call) => call.turn?.prompt)).toStrictEqual(['Revise']);
    expect(w.turns.isRunning(CHAT)).toBe(false);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { handled: NOW, runs: [RUN] },
    });
  });

  test('[TGCALS-BUS-U02] a message that fails to start is written on the run of its chat', async () => {
    const w = await world();
    w.turns.start(CHAT);
    const busy = 'Este chat já está respondendo: espere ou interrompa.';
    expect(await w.call.execute(w.repo, 'revisao', CHAT, 'Revise')).toStrictEqual({
      ok: false,
      error: { code: 'busy', message: busy },
    });
    expect(w.claude.calls).toStrictEqual([]);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { handled: NOW, runs: [{ ...RUN, error: busy }] },
    });
  });

  test('[TGCALS-BUS-U03] with the tasks, the turn runs as a flow task of the agent', async () => {
    const hold = Promise.withResolvers<void>();
    const w = await world({ hold: hold.promise });
    const sent = w.flow.execute(w.repo, 'revisao', CHAT, 'Revise');
    await vi.waitFor(() => expect(w.metrics.has(CHAT)).toBe(true));
    expect(w.turns.isRunning(CHAT)).toBe(true);
    hold.resolve();
    expect(await sent).toStrictEqual({ ok: true, value: { id: CHAT, ok: true } });
    expect(w.metrics.has(CHAT)).toBe(false);
  });

  test('[TGCALS-BUS-U04] a request of the turn of a trigger is refused when its deadline passes', async () => {
    const w = await world({ asks: [CLEAN] }, { turn: null, unattendedAsk: 600_000 });
    const sent = w.call.execute(w.repo, 'revisao', CHAT, 'Revise');
    await vi.waitFor(() =>
      expect(w.turns.pending(CHAT)).toStrictEqual({ id: 'ask-1', ask: CLEAN }),
    );
    expect(w.deadlines.sleeps).toStrictEqual([600_000]);
    await w.deadlines.elapse();
    expect(await sent).toStrictEqual({ ok: true, value: { id: CHAT, ok: true } });
    expect(w.claude.answers).toStrictEqual([{ kind: 'permission', decision: 'deny' }]);
  });

  test('[TGCALS-BUS-U05] a turn past its deadline is stopped and the history says why', async () => {
    const hold = Promise.withResolvers<void>();
    const w = await world({ hold: hold.promise }, { turn: 3_600_000, unattendedAsk: null });
    const sent = w.call.execute(w.repo, 'revisao', CHAT, 'Revise');
    await vi.waitFor(() =>
      expect(w.claude.calls.some((call) => call.method === 'converse')).toBe(true),
    );
    await w.deadlines.elapse();
    expect(w.claude.stops).toBe(1);
    hold.resolve();
    expect(await sent).toStrictEqual({ ok: true, value: { id: CHAT, ok: true } });
    expect(errorsOf(w.place)).toStrictEqual([
      'O turno passou do prazo de 60 min e foi interrompido.',
    ]);
  });
});

/** As mensagens de erro gravadas no histórico do chat da execução. */
function errorsOf(place: Place): string[] {
  const transcripts = new TranscriptsRepository(new FsAdapter(place.config));
  const chat = transcripts.read(CHAT);
  assert(chat.ok);
  const events = transcripts.events(chat.value);
  assert(events.ok);
  return events.value
    .filter((event): event is Extract<ChatEvent, { type: 'error' }> => event.type === 'error')
    .map((event) => event.message);
}
