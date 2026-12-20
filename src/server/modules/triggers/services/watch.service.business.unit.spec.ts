import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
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
import { ToolsService } from '../../chats/services/tools.service';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { McpsRepository } from '../../connections/repositories/mcps.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { RuntimeService } from '../../connections/services/runtime.service';
import { AccountsRepository as GithubAccountsRepository } from '../../code-host/repositories/accounts.repository';
import { PullToolsService as GithubToolsService } from '../../chats/services/pull-tools.service';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { OpenedRepository } from '../../projects/repositories/opened.repository';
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
import { ScopeService } from '../../tests/services/scope.service';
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
import { FilesRepository } from '../repositories/files.repository';
import { StateRepository } from '../repositories/state.repository';
import { CallService } from './call.service';
import { FireService } from './fire.service';
import { QueueService } from './queue.service';
import { LaunchService } from './launch.service';
import { ListService } from './list.service';
import { RunsService } from './runs.service';
import { ScanService } from './scan.service';
import { WatchService } from './watch.service';
import { LeadService } from '../../chats/services/lead.service';
import { OfferService } from '../../chats/services/offer.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from '../../tests/services/recall.service';
import { RememberService } from '../../tests/services/remember.service';
import { OccupyService } from '../../chats/services/occupy.service';
import { DeadlineService } from '../../chats/services/deadline.service';
import { AskService } from '../../chats/services/ask.service';
import { StopService as ChatStopService } from '../../chats/services/stop.service';
import { FollowService as ChatFollowService } from '../../chats/services/follow.service';
import { TurnService } from '../../chats/services/turn.service';
import { StepService } from '../../tests/services/step.service';
import { AdmitService } from '../../tests/services/admit.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-watch-'));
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

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };

/** O chat da primeira execução. */
const CHAT = '2026-12-01-t1';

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
  const create = new SandboxCreateService(register, start, view);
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
      {
        rename: new RenameService(nowhere().records, new GitMock([]), chats),
        records: nowhere().records,
      },
      { known: { forget: () => null }, clock: new FixedMock(), log: new MemoryLog() },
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
    new ScopeService(recipes),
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
  return new ToolsService(
    delegate,
    { tests: testTools(folder()), background: { execute: () => [] } },
    aides,
    bench(),
  );
}

/** O envio das mensagens como no servidor, com o Claude Code dado e sem segredo nenhum. */
function sending(place: Place, turns: TurnsRepository, claude: HarnessMock): SendService {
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
    { turns, transcripts },
    new OccupyService(turns, new DeadlineService(), new ChatStopService(turns)),
    new TurnService(
      record,
      new ConverseService(new RuntimeService(claude, new HarnessMock({ harness: 'codex' }))),
      turns,
      new AskService(turns, new DeadlineService()),
    ),
  );
}

/** O roteiro do Claude Code: o que o turno emite, como termina e o que ele espera. */
type ClaudeScript = ConstructorParameters<typeof HarnessMock>[0];

/**
 * Um projeto (um repositório na main) com o agente vega e o gatilho `revisao`, as contas dadas, a
 * pasta das cópias, a pasta privada e o Claude Code roteirizado: o disparo como no servidor.
 */
function firing(accounts: readonly Connection[] = [CASA], script: ClaudeScript = {}) {
  const repo = folder();
  const copies = folder();
  const place = { config: folder(), secret: folder() };
  const registry = new RegistryRepository(new FsAdapter(place.secret));
  accounts.forEach((account) => registry.add(account));
  new DefinitionsRepository(new FsAdapter(place.config), new FsAdapter('/')).write(VEGA, repo);
  const files = new FilesRepository(new FsAdapter('/'));
  files.write(repo, 'revisao', DAILY);
  const git = new GitMock([repo]);
  const state = new StateRepository(new FsAdapter(place.secret));
  const turns = new TurnsRepository();
  const claude = new HarnessMock(script);
  const launch = new LaunchService(
    new RunsService(state, turns),
    assigning(git, copies, place),
    creating(place, new FixedMock(NOW)),
    state,
  );
  const call = new CallService(sending(place, turns, claude), state);
  const transcripts = new TranscriptsRepository(new FsAdapter(place.config));
  return { repo, copies, place, files, git, state, turns, claude, transcripts, launch, call };
}

/** O gatilho da fila dos pull requests, com o agente vega. */
const PULLS = {
  name: 'Revisão de PRs',
  agent: 'vega',
  on: 'pull-requests' as const,
  reviewers: ['ana'],
};

/** O pull request mais antigo aberto em ana/loja (o da vez) e um mais novo. */
const OLDEST = {
  number: 12,
  title: 'Busca por placa',
  url: 'https://github.com/ana/loja/pull/12',
  draft: false,
  created: '2026-11-28T10:00:00Z',
  branch: 'ana/busca',
  base: 'main',
  commit: 'abc123',
  ref: 'refs/pull/12/head',
  fork: false,
};
const NEWER = {
  ...OLDEST,
  number: 13,
  title: 'Filtro',
  commit: 'def456',
  ref: 'refs/pull/13/head',
};

/** A execução que revisou o commit dado do pull request da vez. */
function reviewOf(commit: string, chat: string) {
  const pull = { number: 12, title: 'Busca por placa', url: OLDEST.url, commit };
  return { scheduled: NOW, late: false, manual: false, at: NOW, pull, chat };
}

type Pulls = readonly (typeof OLDEST)[];

/**
 * Um projeto aberto com o gatilho de horário `revisao` e o da fila `prs`, nenhum ligado, a conta
 * `ana` do GitHub, os pull requests abertos de cada olhada (em ana/loja) e o disparo de verdade.
 */
/** A cota da conta no limite do app: a hospedagem recusa a olhada e diz quando volta. */
const QUOTA = {
  code: 'quota-low',
  message: 'A cota de REST do GitHub desta conta está no limite do app: volta às 13:00 UTC.',
};

/** O mundo da fila, com as olhadas dos pull requests na ordem (antes delas, as que falham). */
function world(
  looks: readonly Pulls[],
  script: ClaudeScript = {},
  login = 'ana',
  failing: readonly (typeof QUOTA)[] = [],
) {
  const w = firing([CASA], script);
  w.files.write(w.repo, 'prs', PULLS);
  const opened = new OpenedRepository(new FsAdapter(w.place.secret));
  opened.add(w.repo);
  const people = new PeopleRepository(new FsAdapter('/'));
  const clock = new FixedMock(NOW);
  const runs = new RunsService(w.state, w.turns);
  const scan = new ScanService(w.files, new PersonService(w.git), people, runs);
  const list = new ListService(opened, scan, clock);
  const github = new GithubMock({
    pulls: [...failing.map((error) => fail(error)), ...looks.map((pulls) => ok(pulls))],
  });
  const accounts = new GithubAccountsRepository(new FsAdapter(w.place.secret), github);
  accounts.put({ id: 'conta', login });
  const queue = new QueueService(accounts, github, runs, w.transcripts);
  const fire = new FireService(w.files, clock, w.launch, w.call);
  // `arm` liga as duas portas (a da pessoa e a desta máquina); `person` e `machine`, uma só.
  const onFor = (slug: string) => people.arm(w.repo, 'ana-souza', slug, true);
  const onHere = (slug: string) => w.state.arm(w.repo, slug, true, NOW);
  const arm = (slug: string) => [onFor(slug), onHere(slug)];
  return {
    ...w,
    arm,
    person: onFor,
    machine: onHere,
    github,
    watch: new WatchService(list, queue, fire, clock),
  };
}

describe('WatchService', () => {
  test('[TGWTCH-BUS-U01] an armed pull request trigger reviews the oldest open one, and only it', async () => {
    const w = world([[OLDEST, NEWER]]);
    w.arm('prs');
    expect(await w.watch.execute()).toStrictEqual({
      ok: true,
      value: { fired: ['prs'], problems: [] },
    });
    expect(w.git.fetches).toStrictEqual([{ folder: w.repo, ref: 'refs/pull/12/head' }]);
    expect(w.state.read(w.repo, 'prs')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [reviewOf('abc123', CHAT)] },
    });
    await vi.waitFor(() => expect(w.turns.isRunning(CHAT)).toBe(false));
  });

  test('[TGWTCH-BUS-U02] a trigger that is not armed, or a schedule one, does not look at the pull requests', async () => {
    const w = world([[OLDEST]]);
    w.arm('revisao');
    expect(await w.watch.execute()).toStrictEqual({ ok: true, value: { fired: [], problems: [] } });
    expect(w.github.calls).toStrictEqual([]);
  });

  test('[TGWTCH-BUS-U03] while the review runs, the next look does not call the agent again', async () => {
    const hold = Promise.withResolvers<void>();
    const w = world([[OLDEST, NEWER]], { hold: hold.promise });
    w.arm('prs');
    await w.watch.execute();
    expect(await w.watch.execute()).toStrictEqual({ ok: true, value: { fired: [], problems: [] } });
    expect(w.git.fetches.length).toBe(1);
    hold.resolve();
    await vi.waitFor(() => expect(w.turns.isRunning(CHAT)).toBe(false));
  });

  test('[TGWTCH-BUS-U04] the same commit is not reviewed twice: the one waiting for a person does not hold the next', async () => {
    const w = world([[OLDEST, NEWER]]);
    w.arm('prs');
    await w.watch.execute();
    await vi.waitFor(() => expect(w.turns.isRunning(CHAT)).toBe(false));
    expect(await w.watch.execute()).toStrictEqual({
      ok: true,
      value: { fired: ['prs'], problems: [] },
    });
    expect(w.git.fetches).toStrictEqual([
      { folder: w.repo, ref: 'refs/pull/12/head' },
      { folder: w.repo, ref: 'refs/pull/13/head' },
    ]);
    await vi.waitFor(() => expect(w.turns.isRunning('2026-12-01-t2')).toBe(false));
    expect(await w.watch.execute()).toStrictEqual({ ok: true, value: { fired: [], problems: [] } });
  });

  test('[TGWTCH-BUS-U05] a new commit on the oldest calls the review again', async () => {
    const w = world([
      [OLDEST, NEWER],
      [{ ...OLDEST, commit: 'abc999' }, NEWER],
    ]);
    w.arm('prs');
    await w.watch.execute();
    await vi.waitFor(() => expect(w.turns.isRunning(CHAT)).toBe(false));
    expect(await w.watch.execute()).toStrictEqual({
      ok: true,
      value: { fired: ['prs'], problems: [] },
    });
    const state = w.state.read(w.repo, 'prs');
    expect(state.ok && state.value?.runs[0]).toStrictEqual(reviewOf('abc999', '2026-12-01-t2'));
    await vi.waitFor(() => expect(w.turns.isRunning('2026-12-01-t2')).toBe(false));
  });

  test('[TGWTCH-BUS-U06] once the oldest leaves (merged or closed), the next one gets its turn', async () => {
    const w = world([[OLDEST, NEWER], [NEWER]]);
    w.arm('prs');
    await w.watch.execute();
    await vi.waitFor(() => expect(w.turns.isRunning(CHAT)).toBe(false));
    await w.watch.execute();
    expect(w.git.fetches).toStrictEqual([
      { folder: w.repo, ref: 'refs/pull/12/head' },
      { folder: w.repo, ref: 'refs/pull/13/head' },
    ]);
    await vi.waitFor(() => expect(w.turns.isRunning('2026-12-01-t2')).toBe(false));
  });

  test('[TGWTCH-BUS-U07] a draft is reviewed like the others: the oldest one is the turn', async () => {
    const w = world([[{ ...OLDEST, draft: true }, NEWER]]);
    w.arm('prs');
    expect(await w.watch.execute()).toStrictEqual({
      ok: true,
      value: { fired: ['prs'], problems: [] },
    });
    expect(w.git.fetches).toStrictEqual([{ folder: w.repo, ref: 'refs/pull/12/head' }]);
    await vi.waitFor(() => expect(w.turns.isRunning(CHAT)).toBe(false));
  });

  test('[TGWTCH-BUS-U08] a queue that cannot be read is a problem of the trigger, and nothing fires', async () => {
    const w = world([]);
    w.arm('prs');
    expect(await w.watch.execute()).toStrictEqual({
      ok: true,
      value: { fired: [], problems: ['Revisão de PRs: Fora do roteiro.'] },
    });
    expect(w.state.read(w.repo, 'prs')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
  });

  test('[TGWTCH-BUS-U09] on a machine with no account among the reviewers, the queue does not move', async () => {
    const w = world([[OLDEST]], {}, 'maria');
    w.arm('prs');
    expect(await w.watch.execute()).toStrictEqual({
      ok: true,
      value: {
        fired: [],
        problems: [
          'Revisão de PRs: Nenhuma conta do GitHub desta máquina revisa este projeto: conecte uma de ana.',
        ],
      },
    });
    expect(w.github.calls).toStrictEqual([]);
  });

  test('[TGWTCH-BUS-U10] while the person talks to an older review, the queue waits for it', async () => {
    const w = world([[OLDEST, NEWER]]);
    w.arm('prs');
    await w.watch.execute();
    await vi.waitFor(() => expect(w.turns.isRunning(CHAT)).toBe(false));
    w.turns.start(CHAT);
    expect(await w.watch.execute()).toStrictEqual({ ok: true, value: { fired: [], problems: [] } });
    w.turns.finish(CHAT);
    expect(await w.watch.execute()).toStrictEqual({
      ok: true,
      value: { fired: ['prs'], problems: [] },
    });
    await vi.waitFor(() => expect(w.turns.isRunning('2026-12-01-t2')).toBe(false));
  });

  test('[TGWTCH-BUS-U11] a commit the agent pushed in the conversation does not call a new review', async () => {
    const w = world([[OLDEST], [{ ...OLDEST, commit: 'fff999' }]]);
    w.arm('prs');
    await w.watch.execute();
    await vi.waitFor(() => expect(w.turns.isRunning(CHAT)).toBe(false));
    w.transcripts.patch(CHAT, (chat) => ({
      ...chat,
      review: { repository: 'ana/loja', number: 12, commit: 'fff999', login: 'ana' },
    }));
    expect(await w.watch.execute()).toStrictEqual({ ok: true, value: { fired: [], problems: [] } });
    expect(w.git.fetches).toStrictEqual([{ folder: w.repo, ref: 'refs/pull/12/head' }]);
  });
  test('[TGWTCH-BUS-U12] with no pull request trigger armed, an hour of looks (every 5 minutes) makes no call', async () => {
    const w = world([[OLDEST]]);
    const looks = await Array.from({ length: 12 }, () => 0).reduce<Promise<unknown[]>>(
      async (before) => [...(await before), await w.watch.execute()],
      Promise.resolve([]),
    );
    expect(looks.length).toBe(12);
    expect(w.github.calls).toStrictEqual([]);
  });

  test('[TGWTCH-BUS-U14] a pull request trigger on for the person but not on this machine does not look at the queue', async () => {
    const w = world([[OLDEST]]);
    w.person('prs');
    expect(await w.watch.execute()).toStrictEqual({ ok: true, value: { fired: [], problems: [] } });
    expect(w.github.calls).toStrictEqual([]);
  });

  test('[TGWTCH-BUS-U15] a pull request trigger on for this machine but not in the file of the person does not look at the queue', async () => {
    const w = world([[OLDEST]]);
    w.machine('prs');
    expect(await w.watch.execute()).toStrictEqual({ ok: true, value: { fired: [], problems: [] } });
    expect(w.github.calls).toStrictEqual([]);
  });

  test('[TGWTCH-BUS-U13] with the quota low the look is skipped with the hour it comes back, nothing fires, and after the reset the queue moves', async () => {
    const w = world([[OLDEST]], {}, 'ana', [QUOTA]);
    w.arm('prs');
    expect(await w.watch.execute()).toStrictEqual({
      ok: true,
      value: { fired: [], problems: [`Revisão de PRs: ${QUOTA.message}`] },
    });
    expect(await w.watch.execute()).toStrictEqual({
      ok: true,
      value: { fired: ['prs'], problems: [] },
    });
    await vi.waitFor(() => expect(w.turns.isRunning(CHAT)).toBe(false));
  });
});
