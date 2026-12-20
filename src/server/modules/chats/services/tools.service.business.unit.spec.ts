import { AidesService } from './aides.service';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { FollowService } from '../../tests/services/follow.service';
import { CancelService } from '../../tests/services/cancel.service';
import { LocateService } from '../../tests/services/locate.service';
import { GuardService } from '../../sandboxes/services/guard.service';
import { DispatchService } from './dispatch.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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
import { TurnsRepository } from '../repositories/turns.repository';
import { HandoffService } from './handoff.service';
import { BranchesService } from '../../projects/services/branches.service';
import { AssignService } from '../../sandboxes/services/assign.service';
import { OwnService } from '../../sandboxes/services/own.service';
import { WorkplaceService } from '../../sandboxes/services/workplace.service';
import { CheckoutService } from '../../sandboxes/services/checkout.service';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { diskPathIn } from '../../../../shared/kernel/place';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import { ok } from '../../../../shared/kernel/result';
import { z } from 'zod';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { CreateService } from './create.service';
import type { Launch } from '../../../../shared/schemas/chat.schema';
import { DelegateService } from './delegate.service';
import { LineupService } from './lineup.service';
import { SeatService } from './seat.service';
import { ToolsService } from './tools.service';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock as SupervisorMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { BackgroundRepository } from '../../commands/repositories/background.repository';
import { BackgroundService } from '../../commands/services/background.service';
import { BackgroundToolsService } from '../../commands/services/background-tools.service';
import { HaltService as BackgroundHaltService } from '../../commands/services/halt.service';
import { OutputService } from '../../commands/services/output.service';
import { StartService as BackgroundStartService } from '../../commands/services/start.service';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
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
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from '../../tests/services/recall.service';
import { RememberService } from '../../tests/services/remember.service';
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
const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

const AT = '2026-11-27T09:00:00.000Z';

/** A receita de um projeto com uma bateria. */
const RECIPE = [
  'version: 1',
  'run: pnpm dev',
  'ports:',
  '  - env: PORT',
  'tests:',
  '  suites:',
  '    - id: unit',
  '      run: pnpm test',
  '',
].join('\n');

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-tools-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um chat que nunca começa o turno (ninguém chega a delegar nestes casos). */
const refusing: Launch = () =>
  Promise.resolve({
    ok: false,
    error: { code: 'busy', message: 'Este chat já está respondendo.' },
  });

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
/**
 * Um projeto com testes (`tested`) e o agente `revisor` na `.verbo` dele, com as ferramentas
 * montadas como no servidor; o caminho `failing` (dentro do projeto) não se lê.
 */
function world(failing = 'nada', helper: AppTool | null = null) {
  const config = root();
  const secret = root();
  const tested = root();
  mkdirSync(join(tested, '.verbo'));
  writeFileSync(join(tested, '.verbo/sandbox.yaml'), RECIPE);
  const registry = new RegistryRepository(new FsAdapter(secret));
  const failures = { [diskPathIn(tested, failing)]: { code: 'io', message: 'Disco ilegível.' } };
  const definitions = new DefinitionsRepository(
    new FsAdapter(config),
    new FaultyMock(new FsAdapter('/'), failures),
  );
  definitions.write(
    { slug: 'revisor', name: 'Revisor', description: '', runtime: CLAUDE, systemPrompt: '' },
    tested,
  );
  const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  const lineup = new LineupService(
    plans,
    registry,
    new CastService(
      definitions,
      new MineService(new PersonService(new GitMock([])), new PeopleRepository(new FsAdapter('/'))),
    ),
    new SeatService(
      new BindingsRepository(new FsAdapter(secret)),
      registry,
      new MineService(new PersonService(new GitMock([])), new PeopleRepository(new FsAdapter('/'))),
    ),
  );
  const create = new CreateService(
    transcripts,
    new LinksRepository(new FsAdapter(secret)),
    new FixedMock(AT),
    lineup,
  );
  const tools = new ToolsService(
    new DelegateService(
      new ReachService(definitions, plans, transcripts),
      new HandoffService(create, assigner(), new GuardService(new GitMock([])), transcripts),
      new RoundsService(
        definitions,
        new EvalsService(
          definitions,
          new SupervisorMock(),
          checks(new GitMock([]), root()),
          new GroundService(new GuardService(new GitMock([]))),
        ),
        transcripts,
        new FixedMock(),
      ),
    ),
    { tests: testTools(new GitMock([tested]), secret), background: backgroundTools(secret) },
    new AidesService(
      new ContinueService(
        new ReachService(definitions, plans, transcripts),
        transcripts,
        new TurnsRepository(),
        new DispatchService(
          new GuardService(new GitMock([])),
          new RoundsService(
            definitions,
            new EvalsService(
              definitions,
              new SupervisorMock(),
              checks(new GitMock([]), root()),
              new GroundService(new GuardService(new GitMock([]))),
            ),
            transcripts,
            new FixedMock(),
          ),
        ),
      ),
      { execute: () => ok(helper) },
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
  );
  return { tools, tested };
}

/** A `run_subagents` que o serviço de subagentes dá ao chat. */
const HELPER: AppTool = {
  name: 'run_subagents',
  description: 'Passa partes do trabalho a subagentes.',
  input: z.object({}),
  start: () => Promise.resolve('feito'),
};

/** O chat livre da pessoa, sem projeto. */
const FREE: Chat = { id: 'livre', title: '', runtime: CLAUDE, createdAt: AT };

/** As ferramentas de comandos em background, com o supervisor de mentira e o harness do Claude Code. */
function backgroundTools(secret: string): BackgroundToolsService {
  const background = new BackgroundRepository();
  const clock = new FixedMock(AT);
  const start = new BackgroundStartService(background, new SupervisorMock(), new GitMock([]), {
    limits: new LimitsRepository(new FsAdapter(secret)),
    clock,
  });
  return new BackgroundToolsService(
    start,
    new BackgroundHaltService(background, clock),
    { output: new OutputService(background), listing: new BackgroundService(background) },
    { descriptors: [new HarnessMock().descriptor] },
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

describe('ToolsService', () => {
  test('[TOOLS-BUS-U01] a chat in a project with tests takes delegate and the test tools', async () => {
    const { tools, tested } = world();
    const toolbox = await tools.execute({ ...FREE, project: tested }, refusing);
    expect(toolbox.ok && toolbox.value.calls?.description.endsWith('- `revisor`: Revisor')).toBe(
      true,
    );
    expect(toolbox.ok && toolbox.value.tools.map((tool) => tool.name)).toStrictEqual([
      'run_tests',
      'test_run',
      'cancel_tests',
      'sandbox_start',
      'sandbox_status',
      'sandbox_stop',
    ]);
  });

  test('[TOOLS-BUS-U02] a chat outside a project takes no test tool, and no delegate without agents in the configuration folder', async () => {
    const { tools } = world();
    expect(await tools.execute(FREE, refusing)).toStrictEqual({
      ok: true,
      value: { calls: null, tools: [] },
    });
  });

  test('[TOOLS-BUS-U03] the test tools it hands out reach the queue of the project', async () => {
    const { tools, tested } = world();
    const toolbox = await tools.execute({ ...FREE, project: tested }, refusing);
    const run = toolbox.ok && toolbox.value.tools[0];
    // Sem esperar, a resposta é a da execução que acabou de pegar a vaga (o git ainda trabalha).
    expect(await (run && run.start({ wait: false }))).toBe(
      [
        'Execução t-t1: running',
        `Código: main (foto foto-1), em ${tested}`,
        'Vaga: 1',
        'Ainda vão rodar: unit',
      ].join('\n'),
    );
  });

  test('[TOOLS-BUS-U05] a chat takes the run_subagents tool the subagents service gives, before the shared tools', async () => {
    const { tools, tested } = world('nada', HELPER);
    const toolbox = await tools.execute({ ...FREE, project: tested }, refusing);
    expect(toolbox.ok && toolbox.value.tools.map((tool) => tool.name)).toStrictEqual([
      'run_subagents',
      'run_tests',
      'test_run',
      'cancel_tests',
      'sandbox_start',
      'sandbox_status',
      'sandbox_stop',
    ]);
  });

  test('[TOOLS-BUS-U06] a subagent takes only the shared tools: no delegate, no continue_agent and no run_subagents', async () => {
    const { tools, tested } = world('nada', HELPER);
    const helper = { ...FREE, project: tested, subagent: { caller: 'livre', label: 'testes' } };
    const toolbox = await tools.execute(helper, refusing);
    expect(toolbox.ok && toolbox.value.calls).toBe(null);
    expect(toolbox.ok && toolbox.value.tools.map((tool) => tool.name)).toStrictEqual([
      'run_tests',
      'test_run',
      'cancel_tests',
      'sandbox_start',
      'sandbox_status',
      'sandbox_stop',
    ]);
  });

  test('[TOOLS-BUS-U04] when the agents to delegate to cannot be read, that is the error', async () => {
    const { tools, tested } = world('.verbo/agents');
    expect(await tools.execute({ ...FREE, project: tested }, refusing)).toStrictEqual({
      ok: false,
      error: { code: 'io', message: 'Disco ilegível.' },
    });
  });

  test('[TOOLS-BUS-U07] a chat that runs the shell without asking also takes the background tools, after the test tools, and a subagent too', async () => {
    const { tools, tested } = world();
    const free = {
      ...FREE,
      project: tested,
      runtime: { ...CLAUDE, permissionMode: 'bypassPermissions' },
    };
    const helper = { ...free, subagent: { caller: 'livre', label: 'testes' } };
    const names = [
      'run_tests',
      'test_run',
      'cancel_tests',
      'background_start',
      'background_output',
      'background_stop',
      'sandbox_start',
      'sandbox_status',
      'sandbox_stop',
    ];
    const own = await tools.execute(free, refusing);
    const sub = await tools.execute(helper, refusing);
    expect([
      own.ok && own.value.tools.map((tool) => tool.name),
      sub.ok && sub.value.tools.map((tool) => tool.name),
    ]).toStrictEqual([names, names]);
  });
});
