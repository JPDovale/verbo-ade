import { AidesService } from './aides.service';
import { ok } from '../../../../shared/kernel/result';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { FollowService } from '../../tests/services/follow.service';
import { CancelService } from '../../tests/services/cancel.service';
import { LocateService } from '../../tests/services/locate.service';
import { GuardService } from '../../sandboxes/services/guard.service';
import { DispatchService } from './dispatch.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { CheckService } from '../../tests/services/check.service';
import { RoundsService } from './rounds.service';
import { EvalsService } from '../../tests/services/evals.service';
import { GroundService } from '../../tests/services/ground.service';
import { PullToolsService as GithubToolsService, type CopiesPort } from './pull-tools.service';
import { ToolsService as BrowserToolsService } from '../../browser/services/tools.service';
import { DriveService } from '../../browser/services/drive.service';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from '../../browser/repositories/relay.repository';
import { BenchService } from './bench.service';
import { AccountsRepository as GithubAccountsRepository } from '../../code-host/repositories/accounts.repository';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { ReachService } from './reach.service';
import { ContinueService } from './continue.service';
import { HandoffService } from './handoff.service';
import { BranchesService } from '../../projects/services/branches.service';
import { AssignService } from '../../sandboxes/services/assign.service';
import { OwnService } from '../../sandboxes/services/own.service';
import { WorkplaceService } from '../../sandboxes/services/workplace.service';
import { CheckoutService } from '../../sandboxes/services/checkout.service';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import type { AppError } from '../../../../shared/kernel/error';
import type { Chat, ChatEvent } from '../../../../shared/schemas/chat.schema';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { McpsRepository } from '../../connections/repositories/mcps.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { RuntimeService } from '../../connections/services/runtime.service';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { BriefService } from './brief.service';
import { MemberService } from './member.service';
import { DelegateService } from './delegate.service';
import { CreateService } from './create.service';
import { LineupService } from './lineup.service';
import { SeatService } from './seat.service';
import { PicturesService } from './pictures.service';
import { RecordService } from './record.service';
import { RecoverService } from './recover.service';
import { ArchiveService } from './archive.service';
import { ResolveService } from './resolve.service';
import { RetargetService } from './retarget.service';
import { SendService } from './send.service';
import { ConverseService } from './converse.service';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock as SupervisorMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import { CopyService } from '../../sandboxes/services/copy.service';
import { IsolateService } from '../../sandboxes/services/isolate.service';
import { LeaseService } from '../../sandboxes/services/lease.service';
import { PlanService } from '../../sandboxes/services/plan.service';
import { PrepareService } from '../../sandboxes/services/prepare.service';
import { RunService } from '../../sandboxes/services/run.service';
import { StageService } from '../../sandboxes/services/stage.service';
import { QueueRepository } from '../../tests/repositories/queue.repository';
import { BatteryService } from '../../tests/services/battery.service';
import { EnqueueService } from '../../tests/services/enqueue.service';
import { ScopeService } from '../../tests/services/scope.service';
import { ExecuteService } from '../../tests/services/execute.service';
import { FinishService } from '../../tests/services/finish.service';
import { ListService } from '../../tests/services/list.service';
import { PrimeService } from '../../tests/services/prime.service';
import { ProvisionService } from '../../tests/services/provision.service';
import { PumpService } from '../../tests/services/pump.service';
import { RequestService } from '../../tests/services/request.service';
import { SlotService } from '../../tests/services/slot.service';
import { SuiteService } from '../../tests/services/suite.service';
import { TestToolsService } from '../../tests/services/test-tools.service';
import { WaitService } from '../../tests/services/wait.service';
import { ToolsService } from './tools.service';

import { LaunchService } from '../../sandboxes/services/launch.service';
import { StartService as SandboxStartService } from '../../sandboxes/services/start.service';
import { StopService as SandboxStopService } from '../../sandboxes/services/stop.service';
import { ViewService as SandboxViewService } from '../../sandboxes/services/view.service';
import { ToolsService as SandboxToolsService } from '../../sandboxes/services/tools.service';

import { LineageService } from '../../tests/services/lineage.service';
import { LookService } from '../../sandboxes/services/look.service';
import { RenameService } from './rename.service';
import { ReadService } from './read.service';
import { DossierService } from './dossier.service';

import { CreateService as SandboxCreateService } from '../../sandboxes/services/create.service';
import { ChooseService } from '../../sandboxes/services/choose.service';
import { SelectService } from '../../sandboxes/services/select.service';
import { RegisterService } from '../../sandboxes/services/register.service';
import { GlanceService } from '../../sandboxes/services/glance.service';
import { HealthService } from '../../sandboxes/services/health.service';
import { RiseService } from '../../sandboxes/services/rise.service';
import { SwitchService } from '../../sandboxes/services/switch.service';
import { LeadService } from './lead.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from '../../tests/services/recall.service';
import { RememberService } from '../../tests/services/remember.service';
import { OccupyService } from './occupy.service';
import { DeadlineService } from './deadline.service';
import { AskService } from './ask.service';
import { StopService as ChatStopService } from './stop.service';
import { TurnService } from './turn.service';
import { StepService } from '../../tests/services/step.service';
import { AdmitService } from '../../tests/services/admit.service';

/** As cópias (o rename e os registros), sem nenhuma cópia nem chat registrado. */
function renames(): CopiesPort {
  const records = new RecordsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes')));
  const chats = new TranscriptsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-chats')));
  return { rename: new RenameService(records, new GitMock([]), chats), records };
}

/** A leitura das conversas, sem nenhuma conversa gravada. */
function readings(): DossierService {
  return new DossierService(
    new ReadService(new TranscriptsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-chats')))),
  );
}

/** As ferramentas de sandbox, sem nenhum sandbox registrado: nenhum chat daqui trabalha numa cópia. */
function sandboxTools(): SandboxToolsService {
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes')));
  const runs = new RunsRepository();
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
  const launch = new LaunchService(records, runs, stage, run);
  const look = new LookService(records, runs, view, plans);
  const stop = new SandboxStopService(records, runs, view, docker);
  const register = new RegisterService(
    records,
    new GitMock([]),
    new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes')),
    new FixedMock(),
  );
  const start = new SandboxStartService(prepare, launch, view, new MemoryLog());
  const clock = new FixedMock();
  const change = new SwitchService(
    new ChooseService(register, new SelectService(records, plans)),
    look,
    stop,
    clock,
  );
  const health = new HealthService(records, plans, ports, runs);
  const create = new SandboxCreateService(register, start, view);
  const rise = new RiseService(create, look, health, clock);
  return new SandboxToolsService(new GlanceService(look, health), change, rise, stop);
}

/** O revezamento do navegador sem interface nenhuma: os chats não ganham as ferramentas dele. */
const browserRelay = new RelayRepository(new TransportMock());

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const AT = '2026-11-26T12:00:00.000Z';

/** O que o provedor recebe ao retomar um turno interrompido na mesma sessão. */
const CONTINUE =
  'Your previous turn was interrupted because the Verbo server stopped (for example, the machine ' +
  'restarted). Continue the task from where you stopped. Check the current state first and do not ' +
  'redo work that is already done.';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-recover-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

type CodexScript = ConstructorParameters<typeof HarnessMock>[0];

/** Um chat no histórico: o `chat.md`, a conta dele nesta máquina e os eventos que já tem. */
interface Seed {
  readonly chat: Chat;
  readonly link: string | null;
  readonly events: readonly ChatEvent[];
}

/** Um chat do Codex ligado à conta `codex-trabalho` (ou com o que mudar). */
function seed(id: string, events: readonly ChatEvent[], change: Partial<Seed> = {}): Seed {
  return {
    chat: { id, title: 'Liste', runtime: CODEX, createdAt: AT },
    link: 'codex-trabalho',
    events,
    ...change,
  };
}

/** O servidor subindo com os chats dados, a conta `codex-trabalho` e o Codex roteirizado. */
function world(
  seeds: readonly Seed[],
  script: CodexScript = {},
  failures: Readonly<Record<string, AppError>> = {},
  reader?: Pick<TranscriptsRepository, 'read'>,
) {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  const links = new LinksRepository(new FsAdapter(secret));
  seeds.forEach(({ chat, link, events }) => {
    transcripts.save(chat);
    links.link(chat.id, link);
    events.forEach((event) => transcripts.append(chat.id, event));
  });
  const codex = new HarnessMock({ harness: 'codex', ...script });
  const turns = new TurnsRepository();
  const accounts = new AccountService(
    registry,
    new MemoryMock({ 'codex-trabalho': 'sk-1' }),
    new FsAdapter(secret),
    new McpsRepository(new MemoryMock({})),
  );
  const documents = new FaultyMock(new FsAdapter(config), failures);
  const record = new RecordService(
    new TranscriptsRepository(documents),
    new IgnoreRepository(documents),
    new FixedMock(AT),
    new PicturesService(new TranscriptsRepository(documents), documents, new FixedMock(AT)),
  );
  const send = new SendService(
    new BriefService(
      new ResolveService(
        transcripts,
        links,
        accounts,
        new RetargetService(transcripts, links, registry, new FixedMock(AT)),
      ),
      new LeadService(
        new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
        new MemberService(
          new CastService(
            new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
            new MineService(
              new PersonService(new GitMock([])),
              new PeopleRepository(new FsAdapter('/')),
            ),
          ),
        ),
        new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
      ),
      new ToolsService(
        new DelegateService(
          new ReachService(
            new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
            new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
            transcripts,
          ),
          new HandoffService(
            new CreateService(
              transcripts,
              links,
              new FixedMock(),
              new LineupService(
                new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
                registry,
                new CastService(
                  new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
                  new MineService(
                    new PersonService(new GitMock([])),
                    new PeopleRepository(new FsAdapter('/')),
                  ),
                ),
                new SeatService(
                  new BindingsRepository(new FsAdapter(secret)),
                  registry,
                  new MineService(
                    new PersonService(new GitMock([])),
                    new PeopleRepository(new FsAdapter('/')),
                  ),
                ),
              ),
            ),
            assigner(),
            new GuardService(new GitMock([])),
            transcripts,
          ),
          new RoundsService(
            new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
            new EvalsService(
              new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
              new SupervisorMock(),
              checks(new GitMock([]), root()),
              new GroundService(new GuardService(new GitMock([]))),
            ),
            transcripts,
            new FixedMock(),
          ),
        ),
        { tests: testTools(new GitMock([]), secret), background: { execute: () => [] } },
        new AidesService(
          new ContinueService(
            new ReachService(
              new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
              new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
              transcripts,
            ),
            transcripts,
            new TurnsRepository(),
            new DispatchService(
              new GuardService(new GitMock([])),
              new RoundsService(
                new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
                new EvalsService(
                  new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
                  new SupervisorMock(),
                  checks(new GitMock([]), root()),
                  new GroundService(new GuardService(new GitMock([]))),
                ),
                transcripts,
                new FixedMock(),
              ),
            ),
          ),
          { execute: () => ok(null) },
        ),
        new BenchService(
          new GithubToolsService(
            new GithubAccountsRepository(
              new FsAdapter(join(tmpdir(), 'verbo-sem-github')),
              new GithubMock(),
            ),
            new GithubMock(),
            renames(),
            { known: { forget: () => null }, clock: new FixedMock(), log: new MemoryLog() },
          ),
          new BrowserToolsService(browserRelay, new DriveService(browserRelay, new FixedMock())),
          sandboxTools(),
          readings(),
        ),
      ),
      new MemberService(
        new CastService(
          new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
          new MineService(
            new PersonService(new GitMock([])),
            new PeopleRepository(new FsAdapter('/')),
          ),
        ),
      ),
    ),
    { turns, transcripts: reader ?? transcripts },
    new OccupyService(turns, new DeadlineService(), new ChatStopService(turns)),
    new TurnService(
      record,
      new ConverseService(new RuntimeService(new HarnessMock(), codex)),
      turns,
      new AskService(turns, new DeadlineService()),
    ),
  );
  const recover = new RecoverService(transcripts, turns, record, send);
  return { config, codex, turns, transcripts, recover };
}

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

/** O histórico de um chat, linha a linha. */
function lines(config: string, id: string): unknown[] {
  return readFileSync(join(config, `chats/${id}/messages.jsonl`), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

const ASKED = { type: 'user' as const, at: AT, text: 'Liste', images: [] };
const HALF = { type: 'text' as const, at: AT, text: 'Olhando…' };

/** O chat `c1` como fica arquivado: quem o lê depois da lista do boot o vê assim. */
const ARCHIVED = { read: () => ok({ ...seed('c1', []).chat, archivedAt: AT }) };

/**
 * As ferramentas de testes montadas como no servidor (`testing`): o git dado diz os projetos, e as
 * cópias das vagas ficam na pasta dada.
 */
/** A cópia de trabalho das tarefas, fora de qualquer projeto (nenhuma pasta é um repositório). */
function assigner(): WorkplaceService {
  const git = new GitMock([]);
  const nowhere = new FsAdapter('/');
  const records = new RecordsRepository(nowhere);
  const branches = new BranchesService(git, new ManifestsRepository(nowhere));
  const checkout = new CheckoutService(git, nowhere, new FixedMock());
  const assign = new AssignService(git, branches, checkout, records);
  return new WorkplaceService(assign, new OwnService(records));
}

function testTools(git: GitMock, copies: string): TestToolsService {
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(copies));
  const recipes = new RecipesRepository(disk);
  const compose = new YamlAdapter();
  const docker = new RecordedDocker();
  const ports = new TableMock();
  const supervisor = new SupervisorMock();
  const clock = new FixedMock();
  const runs = new RunsRepository();
  const queue = new QueueRepository(new FsAdapter(root()));
  const prepare = new PrepareService(
    records,
    new PlanService(recipes, disk, compose),
    new LeaseService(records, ports, new RecordedDocker(), new MemoryLog()),
    runs,
  );
  const provision = new ProvisionService(
    prepare,
    new StageService(new CopyService(disk, runs), new IsolateService(disk, compose, docker)),
    new PrimeService(git, records, new RunService(runs, supervisor, ports)),
    recipes,
  );
  const execute = new ExecuteService(
    new SlotService(git, new FsAdapter(copies), records, clock),
    provision,
    new BatteryService(
      new StepService(
        new SuiteService(runs, supervisor, clock),
        queue,
        new RecallService(queue),
        new RememberService(queue),
      ),
      queue,
      docker,
    ),
    new FinishService(queue, git, clock, runs),
  );
  const request = new RequestService(
    new EnqueueService(
      git,
      new ScopeService(recipes),
      new AdmitService(git, queue, new RecallService(queue)),
      clock,
    ),
    new PumpService(queue, recipes, execute, clock),
    queue,
    new LineageService(records, new ManifestsRepository(new FsAdapter('/')), git),
  );
  return new TestToolsService(
    request,
    new FollowService(
      new WaitService(queue),
      new CancelService(
        queue,
        runs,
        new LocateService(records),
        new FinishService(queue, git, clock, runs),
      ),
      queue,
    ),
    new ListService(queue, recipes),
    git,
  );
}

/** A fila de testes de um projeto que não existe: os evals que pedem baterias recebem o erro dela. */
function checks(git: GitMock, copies: string): CheckService {
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(copies));
  const recipes = new RecipesRepository(disk);
  const compose = new YamlAdapter();
  const docker = new RecordedDocker();
  const ports = new TableMock();
  const supervisor = new SupervisorMock();
  const clock = new FixedMock();
  const runs = new RunsRepository();
  const queue = new QueueRepository(new FsAdapter(root()));
  const prepare = new PrepareService(
    records,
    new PlanService(recipes, disk, compose),
    new LeaseService(records, ports, new RecordedDocker(), new MemoryLog()),
    runs,
  );
  const provision = new ProvisionService(
    prepare,
    new StageService(new CopyService(disk, runs), new IsolateService(disk, compose, docker)),
    new PrimeService(git, records, new RunService(runs, supervisor, ports)),
    recipes,
  );
  const execute = new ExecuteService(
    new SlotService(git, new FsAdapter(copies), records, clock),
    provision,
    new BatteryService(
      new StepService(
        new SuiteService(runs, supervisor, clock),
        queue,
        new RecallService(queue),
        new RememberService(queue),
      ),
      queue,
      docker,
    ),
    new FinishService(queue, git, clock, runs),
  );
  const request = new RequestService(
    new EnqueueService(
      git,
      new ScopeService(recipes),
      new AdmitService(git, queue, new RecallService(queue)),
      clock,
    ),
    new PumpService(queue, recipes, execute, clock),
    queue,
    new LineageService(records, new ManifestsRepository(new FsAdapter('/')), git),
  );
  return new CheckService(request, new WaitService(queue));
}

describe('RecoverService', () => {
  test('[RECOVE-BUS-U01] an interrupted turn with a session is resumed, asking the provider to continue', async () => {
    const { config, codex, turns, recover } = world(
      [
        seed('c1', [ASKED, HALF], {
          chat: { id: 'c1', title: 'Liste', runtime: CODEX, createdAt: AT, session: 'th-0' },
        }),
      ],
      {
        events: [{ type: 'text', text: 'Pronto.' }],
        outcome: { ok: true, value: { session: 'th-0', ok: true } },
      },
    );
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    expect(turns.isRunning('c1')).toBe(true);
    await vi.waitFor(() => expect(turns.isRunning('c1')).toBe(false));
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'text', at: AT, text: 'Olhando…' },
      { type: 'resume', at: AT },
      { type: 'text', at: AT, text: 'Pronto.' },
      { type: 'end', at: AT, ok: true },
    ]);
    expect(codex.calls.map((call) => [call.turn?.prompt, call.turn?.session])).toStrictEqual([
      [CONTINUE, 'th-0'],
    ]);
  });

  test('[RECOVE-BUS-U02] an interrupted turn without a session sends the original text again', async () => {
    const { config, codex, turns, transcripts, recover } = world([seed('c1', [ASKED])], {
      outcome: { ok: true, value: { session: 'th-5', ok: true } },
    });
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await vi.waitFor(() => expect(turns.isRunning('c1')).toBe(false));
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: true },
    ]);
    expect(codex.calls.map((call) => [call.turn?.prompt, call.turn?.session])).toStrictEqual([
      ['Liste', undefined],
    ]);
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: {
        id: 'c1',
        title: 'Liste',
        runtime: CODEX,
        createdAt: AT,
        session: 'th-5',
        lastAt: AT,
      },
    });
  });

  test('[RECOVE-BUS-U03] a finished turn and a chat with no messages are left alone', () => {
    const { config, codex, turns, recover } = world([
      seed('c1', [ASKED, { type: 'end', at: AT, ok: true }]),
      seed('c2', []),
    ]);
    expect(recover.execute()).toStrictEqual({ ok: true, value: { resumed: [], abandoned: [] } });
    expect(turns.isRunning('c1')).toBe(false);
    expect(turns.isRunning('c2')).toBe(false);
    expect(codex.calls).toStrictEqual([]);
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'end', at: AT, ok: true },
    ]);
  });

  test('[RECOVE-BUS-U04] a chat whose turn is running is skipped', () => {
    const { config, codex, turns, recover } = world([seed('c1', [ASKED])]);
    expect(turns.start('c1')).toBe('turn-1');
    expect(recover.execute()).toStrictEqual({ ok: true, value: { resumed: [], abandoned: [] } });
    expect(codex.calls).toStrictEqual([]);
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
    ]);
  });

  test('[RECOVE-BUS-U05] a turn already resumed 3 times is closed with an error and an unsuccessful end', () => {
    const resume = { type: 'resume' as const, at: AT };
    const { config, codex, turns, recover } = world([
      seed('c1', [ASKED, resume, HALF, resume, resume]),
    ]);
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: [], abandoned: ['c1'] },
    });
    expect(turns.isRunning('c1')).toBe(false);
    expect(codex.calls).toStrictEqual([]);
    expect(lines(config, 'c1').slice(5)).toStrictEqual([
      {
        type: 'error',
        at: AT,
        message:
          'O turno foi interrompido e retomado 3 vezes: ele foi encerrado. Mande uma mensagem para continuar.',
      },
      { type: 'end', at: AT, ok: false },
    ]);
  });

  test('[RECOVE-BUS-U06] a turn resumed twice is resumed once more, and the older resumes before the user message do not count', async () => {
    const resume = { type: 'resume' as const, at: AT };
    const ended = { type: 'end' as const, at: AT, ok: true };
    const { config, turns, recover } = world([
      seed('c1', [ASKED, resume, resume, resume, ended, ASKED, resume, resume]),
    ]);
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await vi.waitFor(() => expect(turns.isRunning('c1')).toBe(false));
    expect(lines(config, 'c1').slice(8)).toStrictEqual([
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: true },
    ]);
  });

  test('[RECOVE-BUS-U07] a resume that cannot even start closes the turn with the reason, so it is not retried', async () => {
    const { config, codex, recover } = world([seed('c1', [ASKED], { link: null })]);
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await vi.waitFor(() =>
      expect(lines(config, 'c1')).toStrictEqual([
        { type: 'user', at: AT, text: 'Liste', images: [] },
        {
          type: 'error',
          at: AT,
          message:
            'Não deu para retomar o turno: O chat c1 não tem conta nesta máquina: escolha uma conta do codex.',
        },
        { type: 'end', at: AT, ok: false },
      ]),
    );
    expect(codex.calls).toStrictEqual([]);
    expect(recover.execute()).toStrictEqual({ ok: true, value: { resumed: [], abandoned: [] } });
  });

  test('[RECOVE-BUS-U08] a resumed turn that fails after it started is not closed again', async () => {
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { config, turns, recover } = world(
      [seed('c1', [ASKED])],
      { events: [{ type: 'result', call: 'c', ok: true, summary: '', output: 'muito' }] },
      { 'chats/c1/outputs/t1-c.log': broken },
    );
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await vi.waitFor(() => expect(turns.isRunning('c1')).toBe(false));
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: false },
    ]);
  });

  test('[RECOVE-BUS-U09] an archived chat with an interrupted turn is skipped, and only the other one is resumed', async () => {
    const { config, codex, turns, recover } = world([
      seed('c1', [ASKED], { chat: { ...seed('c1', []).chat, archivedAt: AT } }),
      seed('c2', [ASKED]),
    ]);
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c2'], abandoned: [] },
    });
    expect(turns.isRunning('c1')).toBe(false);
    await vi.waitFor(() => expect(turns.isRunning('c2')).toBe(false));
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
    ]);
    expect(lines(config, 'c2')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: true },
    ]);
    expect(codex.calls.map((call) => call.turn?.prompt)).toStrictEqual(['Liste']);
  });

  test('[RECOVE-BUS-U10] an archived chat resumed 3 times is not closed', () => {
    const resume = { type: 'resume' as const, at: AT };
    const { config, recover } = world([
      seed('c1', [ASKED, resume, resume, resume], {
        chat: { ...seed('c1', []).chat, archivedAt: AT },
      }),
    ]);
    expect(recover.execute()).toStrictEqual({ ok: true, value: { resumed: [], abandoned: [] } });
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'resume', at: AT },
      { type: 'resume', at: AT },
      { type: 'resume', at: AT },
    ]);
  });

  test('[RECOVE-BUS-U11] a chat archived before its resume starts keeps the turn open', async () => {
    const { config, codex, turns, recover } = world([seed('c1', [ASKED])], {}, {}, ARCHIVED);
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await settle();
    expect(turns.isRunning('c1')).toBe(false);
    expect(codex.calls).toStrictEqual([]);
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
    ]);
  });

  test('[RECOVE-BUS-U12] once unarchived, the interrupted turn is resumed on the next boot', async () => {
    const { config, turns, transcripts, recover } = world([
      seed('c1', [ASKED], { chat: { ...seed('c1', []).chat, archivedAt: AT } }),
    ]);
    expect(recover.execute()).toStrictEqual({ ok: true, value: { resumed: [], abandoned: [] } });
    expect(
      new ArchiveService(transcripts, turns, new FixedMock(AT), {
        execute: () => Promise.resolve(0),
      }).execute('c1', false),
    ).toStrictEqual({ ok: true, value: { id: 'c1', archived: false } });
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await vi.waitFor(() => expect(turns.isRunning('c1')).toBe(false));
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: true },
    ]);
  });
});
