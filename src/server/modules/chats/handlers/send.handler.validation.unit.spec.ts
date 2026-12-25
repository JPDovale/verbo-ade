import { AidesService } from '../services/aides.service';
import { ok } from '../../../../shared/kernel/result';
import { mkdtempSync, rmSync } from 'node:fs';
import { FollowService } from '../../tests/services/follow.service';
import { CancelService } from '../../tests/services/cancel.service';
import { LocateService } from '../../tests/services/locate.service';
import { GuardService } from '../../sandboxes/services/guard.service';
import { DispatchService } from '../services/dispatch.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BriefService } from '../services/brief.service';
import { MemberService } from '../services/member.service';
import { DelegateService } from '../services/delegate.service';
import { CreateService } from '../services/create.service';
import { LineupService } from '../services/lineup.service';
import { SeatService } from '../services/seat.service';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { afterEach, describe, expect, test } from 'vitest';
import { CheckService } from '../../tests/services/check.service';
import { RoundsService } from '../services/rounds.service';
import { EvalsService } from '../../tests/services/evals.service';
import { GroundService } from '../../tests/services/ground.service';
import {
  PullToolsService as GithubToolsService,
  type CopiesPort,
} from '../services/pull-tools.service';
import { ToolsService as BrowserToolsService } from '../../browser/services/tools.service';
import { DriveService } from '../../browser/services/drive.service';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from '../../browser/repositories/relay.repository';
import { BenchService } from '../services/bench.service';
import { AccountsRepository as GithubAccountsRepository } from '../../code-host/repositories/accounts.repository';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { ReachService } from '../services/reach.service';
import { ContinueService } from '../services/continue.service';
import { HandoffService } from '../services/handoff.service';
import { BranchesService } from '../../projects/services/branches.service';
import { AssignService } from '../../sandboxes/services/assign.service';
import { OwnService } from '../../sandboxes/services/own.service';
import { WorkplaceService } from '../../sandboxes/services/workplace.service';
import { CheckoutService } from '../../sandboxes/services/checkout.service';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { RuntimeService } from '../../connections/services/runtime.service';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { PicturesService } from '../services/pictures.service';
import { RecordService } from '../services/record.service';
import { ResolveService } from '../services/resolve.service';
import { RetargetService } from '../services/retarget.service';
import { SendService } from '../services/send.service';
import { ConverseService } from '../services/converse.service';
import { SendHandler } from './send.handler';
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
import { ToolsService } from '../services/tools.service';

import { LaunchService } from '../../sandboxes/services/launch.service';
import { StartService as SandboxStartService } from '../../sandboxes/services/start.service';
import { StopService as SandboxStopService } from '../../sandboxes/services/stop.service';
import { ViewService as SandboxViewService } from '../../sandboxes/services/view.service';
import { ToolsService as SandboxToolsService } from '../../sandboxes/services/tools.service';

import { LineageService } from '../../tests/services/lineage.service';
import { LookService } from '../../sandboxes/services/look.service';
import { RenameService } from '../services/rename.service';
import { ReadService } from '../services/read.service';
import { DossierService } from '../services/dossier.service';

import { CreateService as SandboxCreateService } from '../../sandboxes/services/create.service';
import { ChooseService } from '../../sandboxes/services/choose.service';
import { SelectService } from '../../sandboxes/services/select.service';
import { RegisterService } from '../../sandboxes/services/register.service';
import { GlanceService } from '../../sandboxes/services/glance.service';
import { HealthService } from '../../sandboxes/services/health.service';
import { RiseService } from '../../sandboxes/services/rise.service';
import { SwitchService } from '../../sandboxes/services/switch.service';
import { LeadService } from '../services/lead.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from '../../tests/services/recall.service';
import { RememberService } from '../../tests/services/remember.service';
import { OccupyService } from '../services/occupy.service';
import { DeadlineService } from '../services/deadline.service';
import { AskService } from '../services/ask.service';
import { StopService as ChatStopService } from '../services/stop.service';
import { TurnService } from '../services/turn.service';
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

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-send-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CHAT = {
  id: 'c1',
  title: 'Oi',
  runtime: CODEX,
  createdAt: '2026-11-26T12:00:00.000Z',
};

/** Uma pasta de configuração com o chat `c1` e uma privada com a conta `codex-trabalho`, ligada a ele. */
function world(): {
  config: string;
  secret: string;
  registry: RegistryRepository;
  transcripts: TranscriptsRepository;
  links: LinksRepository;
  turns: TurnsRepository;
} {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    auth: 'subscription',
  });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save(CHAT);
  const links = new LinksRepository(new FsAdapter(secret));
  links.link('c1', 'codex-trabalho');
  return { config, secret, registry, transcripts, links, turns: new TurnsRepository() };
}

function handler(w: ReturnType<typeof world>): SendHandler {
  return new SendHandler(
    new SendService(
      new BriefService(
        new ResolveService(
          w.transcripts,
          w.links,
          new AccountService(
            w.registry,
            new MemoryMock({}),
            new FsAdapter(w.secret),
            new McpsRepository(new MemoryMock()),
          ),
          new RetargetService(w.transcripts, w.links, w.registry, new FixedMock()),
        ),
        new LeadService(
          new PlansRepository(new FsAdapter(w.config), new FsAdapter('/')),
          new MemberService(
            new CastService(
              new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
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
              new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
              new PlansRepository(new FsAdapter(w.config), new FsAdapter('/')),
              w.transcripts,
            ),
            new HandoffService(
              new CreateService(
                w.transcripts,
                w.links,
                new FixedMock(),
                new LineupService(
                  new PlansRepository(new FsAdapter(w.config), new FsAdapter('/')),
                  w.registry,
                  new CastService(
                    new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
                    new MineService(
                      new PersonService(new GitMock([])),
                      new PeopleRepository(new FsAdapter('/')),
                    ),
                  ),
                  new SeatService(
                    new BindingsRepository(new FsAdapter(w.secret)),
                    w.registry,
                    new MineService(
                      new PersonService(new GitMock([])),
                      new PeopleRepository(new FsAdapter('/')),
                    ),
                  ),
                ),
              ),
              assigner(),
              new GuardService(new GitMock([])),
              w.transcripts,
            ),
            new RoundsService(
              new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
              new EvalsService(
                new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
                new SupervisorMock(),
                checks(new GitMock([]), root()),
                new GroundService(new GuardService(new GitMock([]))),
              ),
              w.transcripts,
              new FixedMock(),
            ),
          ),
          { tests: testTools(new GitMock([]), w.secret), background: { execute: () => [] } },
          new AidesService(
            new ContinueService(
              new ReachService(
                new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
                new PlansRepository(new FsAdapter(w.config), new FsAdapter('/')),
                w.transcripts,
              ),
              w.transcripts,
              new TurnsRepository(),
              new DispatchService(
                new GuardService(new GitMock([])),
                new RoundsService(
                  new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
                  new EvalsService(
                    new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
                    new SupervisorMock(),
                    checks(new GitMock([]), root()),
                    new GroundService(new GuardService(new GitMock([]))),
                  ),
                  w.transcripts,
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
            new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
            new MineService(
              new PersonService(new GitMock([])),
              new PeopleRepository(new FsAdapter('/')),
            ),
          ),
        ),
      ),
      { turns: w.turns, transcripts: w.transcripts },
      new OccupyService(w.turns, new DeadlineService(), new ChatStopService(w.turns)),
      new TurnService(
        new RecordService(
          w.transcripts,
          new IgnoreRepository(new FsAdapter(w.config)),
          new FixedMock(),
          new PicturesService(w.transcripts, new FsAdapter(w.config), new FixedMock()),
        ),
        new ConverseService(
          new RuntimeService(
            new HarnessMock(),
            new HarnessMock({ harness: 'codex', events: [{ type: 'text', text: 'Olá!' }] }),
          ),
        ),
        w.turns,
        new AskService(w.turns, new DeadlineService()),
      ),
    ),
  );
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

describe('SendHandler (validation)', () => {
  test('[CHSNDH-VAL-U01] refuses an image of a type the chat does not show', async () => {
    const image = { name: 'a.bmp', mediaType: 'image/bmp', data: 'AA==' };
    expect(
      await dispatch(handler(world()), { id: 'c1', text: 'Oi', images: [image] }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'images.0.mediaType: Invalid option: expected one of "image/png"|"image/jpeg"|"image/gif"|"image/webp"',
      },
    });
  });

  test('[CHSNDH-VAL-U02] refuses image data that is not base64', async () => {
    const image = { name: 'a.png', mediaType: 'image/png', data: 'não!' };
    expect(
      await dispatch(handler(world()), { id: 'c1', text: 'Oi', images: [image] }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'images.0.data: Invalid base64-encoded string' },
    });
  });

  test('[CHSNDH-VAL-U03] refuses an input without the text', async () => {
    expect(await dispatch(handler(world()), { id: 'c1', images: [] })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'text: Invalid input: expected string, received undefined',
      },
    });
  });
});
