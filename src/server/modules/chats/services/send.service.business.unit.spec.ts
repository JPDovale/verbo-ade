import { AidesService } from './aides.service';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { FollowService } from '../../tests/services/follow.service';
import { CancelService } from '../../tests/services/cancel.service';
import { LocateService } from '../../tests/services/locate.service';
import { GuardService } from '../../sandboxes/services/guard.service';
import { DispatchService } from './dispatch.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BriefService } from './brief.service';
import { MemberService } from './member.service';
import { DelegateService } from './delegate.service';
import { CreateService } from './create.service';
import { LineupService } from './lineup.service';
import { SeatService } from './seat.service';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { CheckService } from '../../tests/services/check.service';
import { RoundsService } from './rounds.service';
import { EvalsService } from '../../agents/services/evals.service';
import { GroundService } from '../../agents/services/ground.service';
import { ToolsService as GithubToolsService } from '../../code-host/services/tools.service';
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
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Ask, TurnEvent, TurnOutcome } from '../../../../shared/schemas/chat.schema';
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { RuntimeService } from '../../connections/services/runtime.service';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { PicturesService } from './pictures.service';
import { RecordService } from './record.service';
import { ResolveService } from './resolve.service';
import { RetargetService } from './retarget.service';
import { SendService } from './send.service';
import { ConverseService } from './converse.service';
import { McpsRepository } from '../../connections/repositories/mcps.repository';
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
import { RenameService } from '../../sandboxes/services/rename.service';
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

/** Uma pasta sem conversa nenhuma. */
const NO_CHATS = join(tmpdir(), 'verbo-sem-chats');

/** O rename das cópias, sem nenhuma cópia nem chat registrado. */
function renames(): RenameService {
  return new RenameService(
    new RecordsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes'))),
    new GitMock([]),
    new TranscriptsRepository(new FsAdapter(NO_CHATS)),
  );
}

/** A leitura das conversas, sem nenhuma conversa gravada. */
function readings(): DossierService {
  return new DossierService(new ReadService(new TranscriptsRepository(new FsAdapter(NO_CHATS))));
}

/** As ferramentas de sandbox, sem nenhum sandbox registrado: nenhum chat daqui trabalha numa cópia. */
function sandboxTools(): SandboxToolsService {
  const disk = new FsAdapter('/');
  const sandboxes = new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes'));
  const records = new RecordsRepository(sandboxes);
  const runs = new RunsRepository();
  const view = new SandboxViewService(runs);
  const ports = new TableMock();
  const docker = new RecordedDocker();
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  const lease = new LeaseService(records, ports, docker, new MemoryLog());
  const prepare = new PrepareService(records, plans, lease, runs);
  const isolate = new IsolateService(disk, new YamlAdapter(), docker);
  const stage = new StageService(new CopyService(disk, runs), isolate);
  const run = new RunService(runs, new SupervisorMock(), ports);
  const launch = new LaunchService(records, runs, stage, run);
  const clock = new FixedMock();
  const register = new RegisterService(records, new GitMock([]), sandboxes, clock);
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

/** O revezamento do navegador sem interface nenhuma: os chats não ganham as ferramentas dele. */
const browserRelay = new RelayRepository(new FixedMock(), new TransportMock());

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-send-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-11-26T12:00:00.000Z';
/** O chat `c1` depois de um turno que começou com "Liste". */
const LISTED = { id: 'c1', title: 'Liste', runtime: CODEX, createdAt: AT, lastAt: AT };
const QUIET = { working: [], asking: [], approving: [], unread: [] };

/** O servidor MCP da conta do chat: o turno o recebe. */
const GITHUB: McpServer = {
  name: 'github',
  transport: 'stdio',
  command: 'npx',
  args: ['-y', 'server-github'],
  env: { GITHUB_TOKEN: 'ghp-1' },
};

/** O que o provedor recebe ao retomar um turno interrompido na mesma sessão. */
const CONTINUE =
  'Your previous turn was interrupted because the Verbo server stopped (for example, the machine restarted). Continue the task from where you stopped. Check the current state first and do not redo work that is already done.';

const RUN: Ask = { kind: 'permission', tool: 'Bash', input: 'rm -rf build', reason: 'Limpar' };

interface Script {
  readonly session?: string;
  readonly events?: readonly TurnEvent[];
  readonly outcome?: Result<TurnOutcome, AppError>;
  readonly hold?: Promise<void>;
  readonly asks?: readonly Ask[];
}

/** Um chat do Codex (`c1`) ligado à conta `codex-trabalho`, com o Codex roteirizado. */
/** A hospedagem do código sem conta nenhuma: as ferramentas dela não aparecem. */
const HOST = new GithubMock();

/** O roteiro do Claude Code: as conversas que o turno abre. */
type ClaudeScript = ConstructorParameters<typeof HarnessMock>[0];

function world(
  script: Script = {},
  failures: Readonly<Record<string, AppError>> = {},
  claudeScript: ClaudeScript = {},
) {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save({ id: 'c1', title: '', runtime: CODEX, createdAt: AT });
  const links = new LinksRepository(new FsAdapter(secret));
  links.link('c1', 'codex-trabalho');
  const codex = new HarnessMock({ harness: 'codex', ...script });
  const claude = new HarnessMock(claudeScript);
  const turns = new TurnsRepository();
  const accounts = new AccountService(
    registry,
    new MemoryMock({ 'codex-trabalho': 'sk-1' }),
    new FsAdapter(secret),
    new McpsRepository(new MemoryMock({ 'mcp-codex-trabalho': JSON.stringify([GITHUB]) })),
  );
  const faulty = new FaultyMock(new FsAdapter(config), failures);
  const disk = new FsAdapter('/');
  const definitions = new DefinitionsRepository(new FsAdapter(config), disk);
  const plans = new PlansRepository(new FsAdapter(config), disk);
  const mine = new MineService(new PersonService(new GitMock([])), new PeopleRepository(disk));
  const cast = new CastService(definitions, mine);
  const seats = new SeatService(new BindingsRepository(new FsAdapter(secret)), registry, mine);
  const lineup = new LineupService(plans, registry, cast, seats);
  const retarget = new RetargetService(transcripts, links, registry, new FixedMock(AT));
  const send = new SendService(
    new BriefService(
      new ResolveService(transcripts, links, accounts, retarget),
      new LeadService(plans, new MemberService(cast), new RuntimeService(claude, codex)),
      new ToolsService(
        new DelegateService(
          new ReachService(definitions, plans, transcripts),
          new HandoffService(
            new CreateService(transcripts, links, new FixedMock(), lineup),
            assigner(),
            new GuardService(new GitMock([])),
            transcripts,
          ),
          idleRounds(definitions, transcripts),
        ),
        testTools(new GitMock([]), secret),
        new AidesService(idleResume(definitions, plans, transcripts), { execute: () => ok(null) }),
        new BenchService(
          new GithubToolsService(
            new GithubAccountsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem')), HOST),
            HOST,
            renames(),
          ),
          new BrowserToolsService(browserRelay, new DriveService(browserRelay, new FixedMock())),
          sandboxTools(),
          readings(),
        ),
      ),
      new MemberService(cast),
    ),
    new RecordService(
      new TranscriptsRepository(faulty),
      new IgnoreRepository(faulty),
      new FixedMock(AT),
      new PicturesService(new TranscriptsRepository(faulty), faulty, new FixedMock(AT)),
    ),
    new ConverseService(new RuntimeService(claude, codex)),
    turns,
  );
  return { config, secret, codex, claude, turns, links, transcripts, send };
}

function lines(config: string): unknown[] {
  return readFileSync(join(config, 'chats/c1/messages.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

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
  const plan = new PlanService(recipes, disk, compose);
  const lease = new LeaseService(records, ports, new RecordedDocker(), new MemoryLog());
  const prepare = new PrepareService(records, plan, lease, runs);
  const isolate = new IsolateService(disk, compose, docker);
  const stage = new StageService(new CopyService(disk, runs), isolate);
  const prime = new PrimeService(git, records, new RunService(runs, supervisor, ports));
  const provision = new ProvisionService(prepare, stage, prime, recipes);
  const slot = new SlotService(git, new FsAdapter(copies), records, clock);
  const battery = new BatteryService(new SuiteService(runs, supervisor, clock), queue, docker);
  const finish = new FinishService(queue, git, clock, runs);
  const execute = new ExecuteService(slot, provision, battery, finish);
  const enqueue = new EnqueueService(git, recipes, queue, clock);
  const pump = new PumpService(queue, recipes, execute, clock);
  const lineage = new LineageService(records, new ManifestsRepository(new FsAdapter('/')), git);
  const request = new RequestService(enqueue, pump, queue, lineage);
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

/** As rodadas dos evals de quem não os tem: a fila de testes e o git de lugar nenhum. */
function idleRounds(
  definitions: DefinitionsRepository,
  transcripts: TranscriptsRepository,
): RoundsService {
  const suites = checks(new GitMock([]), root());
  const guard = new GroundService(new GuardService(new GitMock([])));
  const evals = new EvalsService(definitions, new SupervisorMock(), suites, guard);
  return new RoundsService(definitions, evals, transcripts, new FixedMock());
}

/** A `continue_agent` de quem não a usa. */
function idleResume(
  definitions: DefinitionsRepository,
  plans: PlansRepository,
  transcripts: TranscriptsRepository,
): ContinueService {
  const reach = new ReachService(definitions, plans, transcripts);
  const guard = new GuardService(new GitMock([]));
  const dispatch = new DispatchService(guard, idleRounds(definitions, transcripts));
  return new ContinueService(reach, transcripts, new TurnsRepository(), dispatch);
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
  const plan = new PlanService(recipes, disk, compose);
  const lease = new LeaseService(records, ports, new RecordedDocker(), new MemoryLog());
  const prepare = new PrepareService(records, plan, lease, runs);
  const isolate = new IsolateService(disk, compose, docker);
  const stage = new StageService(new CopyService(disk, runs), isolate);
  const prime = new PrimeService(git, records, new RunService(runs, supervisor, ports));
  const provision = new ProvisionService(prepare, stage, prime, recipes);
  const slot = new SlotService(git, new FsAdapter(copies), records, clock);
  const battery = new BatteryService(new SuiteService(runs, supervisor, clock), queue, docker);
  const finish = new FinishService(queue, git, clock, runs);
  const execute = new ExecuteService(slot, provision, battery, finish);
  const enqueue = new EnqueueService(git, recipes, queue, clock);
  const pump = new PumpService(queue, recipes, execute, clock);
  const lineage = new LineageService(records, new ManifestsRepository(new FsAdapter('/')), git);
  const request = new RequestService(enqueue, pump, queue, lineage);
  return new CheckService(request, new WaitService(queue));
}

describe('SendService', () => {
  test('[CHSNDS-BUS-U01] runs the turn on the account of the chat and records every event', async () => {
    const { config, secret, codex, transcripts, send } = world({
      events: [
        { type: 'tool', call: 'c', name: 'command', input: 'ls' },
        { type: 'result', call: 'c', ok: true, summary: 'a.txt', output: 'a.txt\n' },
        { type: 'text', text: 'Um arquivo.' },
      ],
      outcome: ok({ session: 'th-1', ok: true }),
    });
    const image = { name: 'a.png', mediaType: 'image/png' as const, data: 'iVBORw0K' };
    expect(await send.execute({ id: 'c1', text: 'Liste', images: [image] })).toStrictEqual({
      ok: true,
      value: { id: 'c1', ok: true },
    });
    expect(codex.calls).toStrictEqual([
      {
        method: 'converse',
        account: { home: join(secret, 'connections/codex-trabalho/home'), apiKey: 'sk-1' },
        turn: {
          prompt: 'Liste',
          images: [
            {
              path: `${join(config, 'chats/c1/attachments')}/t1.png`,
              mediaType: 'image/png',
              data: 'iVBORw0K',
            },
          ],
          cwd: join(secret, 'connections/codex-trabalho/workspace'),
          runtime: CODEX,
          session: undefined,
          mcp: [GITHUB],
        },
      },
    ]);
    expect(lines(config)).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: ['attachments/t1.png'] },
      { type: 'tool', at: AT, call: 'c', name: 'command', input: 'ls' },
      { type: 'result', at: AT, call: 'c', ok: true, summary: 'a.txt', output: 'outputs/t2-c.log' },
      { type: 'text', at: AT, text: 'Um arquivo.' },
      { type: 'end', at: AT, ok: true },
    ]);
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: { ...LISTED, session: 'th-1' },
    });
  });

  test('[CHSNDS-BUS-U02] a provider that fails is recorded as an error and an unsuccessful end', async () => {
    const { config, send } = world({
      outcome: fail({ code: 'converse-failed', message: 'O Codex parou: sem rede' }),
    });
    expect(await send.execute({ id: 'c1', text: 'oi', images: [] })).toStrictEqual({
      ok: true,
      value: { id: 'c1', ok: false },
    });
    expect(lines(config).slice(1)).toStrictEqual([
      { type: 'error', at: AT, message: 'O Codex parou: sem rede' },
      { type: 'end', at: AT, ok: false },
    ]);
  });

  test('[CHSNDS-BUS-U03] while the turn runs the chat is busy, and stopping reaches the provider', async () => {
    const release = Promise.withResolvers<void>();
    const { codex, turns, send } = world({ hold: release.promise });
    const running = send.execute({ id: 'c1', text: 'oi', images: [] });
    expect(turns.isRunning('c1')).toBe(true);
    expect(await send.execute({ id: 'c1', text: 'de novo', images: [] })).toStrictEqual({
      ok: false,
      error: { code: 'busy', message: 'Este chat já está respondendo: espere ou interrompa.' },
    });
    await vi.waitFor(() => expect(codex.calls.length).toBe(1)); // depois de o brief ler o git
    expect(turns.stop('c1')).toBe(true);
    expect(codex.stops).toBe(1);
    release.resolve();
    expect(await running).toStrictEqual({ ok: true, value: { id: 'c1', ok: true } });
    expect(turns.isRunning('c1')).toBe(false);
  });

  test('[CHSNDS-BUS-U04] an empty message is refused before anything runs', async () => {
    const { codex, send } = world();
    expect(await send.execute({ id: 'c1', text: '  ', images: [] })).toStrictEqual({
      ok: false,
      error: { code: 'empty-message', message: 'Escreva uma mensagem ou anexe uma imagem.' },
    });
    expect(codex.calls).toStrictEqual([]);
  });

  test('[CHSNDS-BUS-U05] a chat that cannot be resolved does not run', async () => {
    const { codex, links, send } = world();
    links.link('c1', null);
    expect(await send.execute({ id: 'c1', text: 'oi', images: [] })).toStrictEqual({
      ok: false,
      error: {
        code: 'unlinked',
        message: 'O chat c1 não tem conta nesta máquina: escolha uma conta do codex.',
      },
    });
    expect(codex.calls).toStrictEqual([]);
  });

  test('[CHSNDS-BUS-U06] a history that cannot be written fails, and the chat is free again', async () => {
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { turns, send } = world({}, { 'chats/c1/messages.jsonl': broken });
    expect(await send.execute({ id: 'c1', text: 'oi', images: [] })).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(turns.isRunning('c1')).toBe(false);
  });

  test('[CHSNDS-BUS-U07] an event that cannot be written fails the turn after it ends', async () => {
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { config, send } = world(
      {
        events: [
          { type: 'result', call: 'c', ok: true, summary: '', output: 'muito' },
          { type: 'text', text: 'fim' },
        ],
      },
      { 'chats/c1/outputs/t1-c.log': broken },
    );
    expect(await send.execute({ id: 'c1', text: 'oi', images: [] })).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(lines(config).slice(1)).toStrictEqual([
      { type: 'text', at: AT, text: 'fim' },
      { type: 'end', at: AT, ok: false },
    ]);
  });

  test('[CHSNDS-BUS-U08] the text arriving is kept only in memory, until its block is recorded; the usage is recorded', async () => {
    const release = Promise.withResolvers<void>();
    const { config, turns, send } = world({
      events: [
        { type: 'partial', kind: 'text', text: 'Um' },
        { type: 'partial', kind: 'text', text: 'Um arq' },
      ],
      hold: release.promise,
    });
    const running = send.execute({ id: 'c1', text: 'Liste', images: [] });
    await vi.waitFor(() => expect(turns.arriving('c1')?.text).toBe('Um arq'));
    release.resolve();
    await running;
    expect(lines(config)).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'end', at: AT, ok: true },
    ]);
    const done = world({
      events: [
        { type: 'partial', kind: 'text', text: 'Pronto' },
        { type: 'text', text: 'Pronto.' },
        { type: 'usage', used: 1200, limit: 200_000 },
      ],
    });
    await done.send.execute({ id: 'c1', text: 'Oi', images: [] });
    expect(lines(done.config)).toStrictEqual([
      { type: 'user', at: AT, text: 'Oi', images: [] },
      { type: 'text', at: AT, text: 'Pronto.' },
      { type: 'usage', at: AT, used: 1200, limit: 200_000 },
      { type: 'end', at: AT, ok: true },
    ]);
  });

  test('[CHSNDS-BUS-U09] with a runtime, the chat runs as asked from this message on', async () => {
    const { codex, send } = world();
    const faster = { ...CODEX, model: 'gpt-6-luna', reasoningEffort: 'low' as const };
    expect(
      await send.execute({
        id: 'c1',
        text: 'oi',
        images: [],
        runtime: faster,
        connection: 'codex-trabalho',
      }),
    ).toStrictEqual({ ok: true, value: { id: 'c1', ok: true } });
    expect(codex.calls.map((call) => call.turn?.runtime)).toStrictEqual([faster]);
  });

  test('[CHSNDS-BUS-U10] a request of the turn waits for the answer, which goes to the provider and to the history', async () => {
    const { config, codex, turns, send } = world({ asks: [RUN] });
    const running = send.execute({ id: 'c1', text: 'Limpe', images: [] });
    await vi.waitFor(() => expect(turns.pending('c1')).toStrictEqual({ id: 'ask-1', ask: RUN }));
    expect(turns.activity()).toStrictEqual({ ...QUIET, asking: ['c1'], approving: ['c1'] });
    expect(turns.answer('c1', 'ask-1', { kind: 'permission', decision: 'always' })).toBe(true);
    expect(await running).toStrictEqual({ ok: true, value: { id: 'c1', ok: true } });
    expect(codex.answers).toStrictEqual([{ kind: 'permission', decision: 'always' }]);
    expect(lines(config).slice(1, 2)).toStrictEqual([
      {
        type: 'ask',
        ask: RUN,
        answer: { kind: 'permission', decision: 'always' },
        at: AT,
      },
    ]);
    expect(turns.activity()).toStrictEqual({ ...QUIET, unread: ['c1'] });
  });

  test('[CHSNDS-BUS-U11] stopping the turn while it asks denies the request', async () => {
    const { config, codex, turns, send } = world({ asks: [RUN] });
    const running = send.execute({ id: 'c1', text: 'Limpe', images: [] });
    await vi.waitFor(() => expect(turns.pending('c1')).toStrictEqual({ id: 'ask-1', ask: RUN }));
    expect(turns.stop('c1')).toBe(true);
    await running;
    expect(codex.answers).toStrictEqual([{ kind: 'permission', decision: 'deny' }]);
    expect(lines(config).slice(1, 2)).toStrictEqual([
      { type: 'ask', ask: RUN, answer: { kind: 'permission', decision: 'deny' }, at: AT },
    ]);
  });

  test('[CHSNDS-BUS-U12] a chat with an agent carries its prompt to the provider, with only the MCPs it was given', async () => {
    const { config, codex, links, transcripts, send } = world();
    new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')).write({
      slug: 'escritor',
      name: 'Escritor',
      description: '',
      runtime: CODEX,
      systemPrompt: 'Escreva.',
    });
    const subject = { kind: 'agent', slug: 'escritor' } as const;
    transcripts.save({ id: 'c2', title: '', runtime: CODEX, createdAt: AT, subject });
    links.link('c2', 'codex-trabalho');
    expect(await send.execute({ id: 'c2', text: 'Um conto', images: [] })).toStrictEqual({
      ok: true,
      value: { id: 'c2', ok: true },
    });
    expect(codex.calls.map((call) => [call.turn?.mcp, call.turn?.instructions])).toStrictEqual([
      [[], 'Escreva.'],
    ]);
  });

  test('[CHSNDS-BUS-U13] a free chat of Claude Code delegates a task to an agent, which runs on its own chat while the turn ends', async () => {
    const claudeRuntime = {
      provider: 'claude-code' as const,
      model: 'claude-opus-5-5',
      effort: 'high' as const,
      permissionMode: 'acceptEdits' as const,
      allowedTools: [],
      disallowedTools: [],
    };
    const opens = [{ agent: 'revisor', task: 'Revise o PR' }];
    const { config, claude, links, transcripts, turns, send } = world({}, {}, { opens });
    new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')).write({
      slug: 'revisor',
      name: 'Revisor',
      description: '',
      runtime: claudeRuntime,
      systemPrompt: 'Revise.',
    });
    transcripts.save({ id: 'c3', title: '', runtime: claudeRuntime, createdAt: AT });
    links.link('c3', 'claude-casa');
    expect(await send.execute({ id: 'c3', text: 'Chame o revisor', images: [] })).toStrictEqual({
      ok: true,
      value: { id: 'c3', ok: true },
    });
    await vi.waitFor(() => expect(turns.activity().working).toStrictEqual([]));
    expect(claude.calls.map((call) => [call.turn?.prompt, call.turn?.instructions])).toStrictEqual([
      ['Chame o revisor', undefined],
      [
        'Revise o PR',
        'Revise.\n\n# Uma tarefa delegada\n\nVocê é Revisor, chamado por outra conversa do Verbo ADE para fazer uma tarefa do seu papel. Ela não vê esta conversa: quando terminar, responda com um resumo do que fez e do resultado, que é o que volta para quem chamou.',
      ],
    ]);
    const told: unknown[] = readFileSync(join(config, 'chats/c3/messages.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(told).toStrictEqual([
      { type: 'user', at: '2026-11-26T12:00:00.000Z', text: 'Chame o revisor', images: [] },
      {
        type: 'text',
        at: '2026-11-26T12:00:00.000Z',
        text: 'Tarefa passada a Revisor (conversation: 2026-11-26-t1). Ele trabalha num chat próprio, na barra lateral, onde a pessoa acompanha. Não espere por ele: termine o seu turno contando à pessoa o que delegou.',
      },
      { type: 'end', at: '2026-11-26T12:00:00.000Z', ok: true },
    ]);
    expect(transcripts.read('2026-11-26-t1')).toStrictEqual({
      ok: true,
      value: {
        id: '2026-11-26-t1',
        title: 'Revise o PR',
        runtime: claudeRuntime,
        createdAt: AT,
        session: 'session-1',
        subject: { kind: 'agent', slug: 'revisor' },
        parent: 'c3',
        lastAt: AT,
      },
    });
  });

  test('[CHSNDS-BUS-U14] resuming a chat with a session records only the mark and asks the provider to continue', async () => {
    const { config, codex, transcripts, send } = world({
      events: [{ type: 'text', text: 'Continuando.' }],
      outcome: ok({ session: 'th-0', ok: true }),
    });
    transcripts.save({ id: 'c1', title: 'Liste', runtime: CODEX, createdAt: AT, session: 'th-0' });
    expect(await send.execute({ id: 'c1', text: 'Liste', images: [], resume: true })).toStrictEqual(
      { ok: true, value: { id: 'c1', ok: true } },
    );
    expect(codex.calls.map((call) => [call.turn?.prompt, call.turn?.session])).toStrictEqual([
      [CONTINUE, 'th-0'],
    ]);
    expect(lines(config)).toStrictEqual([
      { type: 'resume', at: AT },
      { type: 'text', at: AT, text: 'Continuando.' },
      { type: 'end', at: AT, ok: true },
    ]);
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: { ...LISTED, session: 'th-0' },
    });
  });

  test('[CHSNDS-BUS-U15] resuming without a session sends the text again, and an empty text is allowed', async () => {
    const { config, codex, send } = world();
    expect(await send.execute({ id: 'c1', text: 'Liste', images: [], resume: true })).toStrictEqual(
      { ok: true, value: { id: 'c1', ok: true } },
    );
    const empty = world();
    const resumed = await empty.send.execute({ id: 'c1', text: '', images: [], resume: true });
    expect(resumed).toStrictEqual({ ok: true, value: { id: 'c1', ok: true } });
    expect(codex.calls.map((call) => [call.turn?.prompt, call.turn?.session])).toStrictEqual([
      ['Liste', undefined],
    ]);
    expect(empty.codex.calls.map((call) => call.turn?.prompt)).toStrictEqual(['']);
    expect(lines(config)).toStrictEqual([
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: true },
    ]);
  });

  test('[CHSNDS-BUS-U16] the provider session is saved as soon as the provider knows it, before the turn ends', async () => {
    const release = Promise.withResolvers<void>();
    const { transcripts, send } = world({
      session: 'th-7',
      hold: release.promise,
      outcome: ok({ session: 'th-7', ok: true }),
    });
    const running = send.execute({ id: 'c1', text: 'Liste', images: [] });
    await vi.waitFor(() =>
      expect(transcripts.read('c1')).toStrictEqual({
        ok: true,
        value: { ...LISTED, session: 'th-7' },
      }),
    );
    release.resolve();
    expect(await running).toStrictEqual({ ok: true, value: { id: 'c1', ok: true } });
  });

  test('[CHSNDS-BUS-U17] a session that cannot be saved fails the turn after it ends', async () => {
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { config, send } = world({ session: 'th-7' }, { 'chats/c1/chat.md': broken });
    expect(await send.execute({ id: 'c1', text: 'Liste', images: [], resume: true })).toStrictEqual(
      { ok: false, error: broken },
    );
    expect(lines(config)).toStrictEqual([
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: false },
    ]);
  });
  test('[CHSNDS-BUS-U18] a task with a worktree runs its turn in the copy, not in the root of the project', async () => {
    const { secret, codex, transcripts, send } = world({
      outcome: ok({ session: 'th-1', ok: true }),
    });
    const worktree = {
      path: '/sandboxes/busca-t2',
      branch: 'verbo/busca-t1',
      from: 'main',
    };
    transcripts.save({
      id: 'c1',
      title: '',
      runtime: CODEX,
      createdAt: AT,
      project: '/repos/loja',
      worktree,
    });
    await send.execute({ id: 'c1', text: 'Busque', images: [] });
    const { tools, ...turn } = codex.calls[0]?.turn ?? {};
    expect(codex.calls[0]?.account.home).toBe(join(secret, 'connections/codex-trabalho/home'));
    expect(turn).toStrictEqual({
      prompt: 'Busque',
      images: [],
      cwd: '/sandboxes/busca-t2',
      runtime: CODEX,
      session: undefined,
      mcp: [GITHUB],
      instructions:
        '## Onde você trabalha\n\nEsta conversa trabalha numa worktree do projeto, em `/sandboxes/busca-t2`, na branch `verbo/busca-t1`. Trabalhe nela; não mexa na pasta original do projeto nem em outras branches. Os agentes que você chamar trabalham nesta mesma cópia.\n\nOs arquivos fora do git (as dependências, um `.env`) podem não estar nela: instale ou crie o que precisar.',
    });
    expect(tools?.length).toBe(3);
  });
});
