import { AidesService } from './aides.service';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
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
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { McpsRepository } from '../../connections/repositories/mcps.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { AppError } from '../../../../shared/kernel/error';
import { BriefService } from './brief.service';
import { MemberService } from './member.service';
import type { Launch, Reply } from '../../../../shared/schemas/chat.schema';
import { DelegateService } from './delegate.service';
import { CreateService } from './create.service';
import { LineupService } from './lineup.service';
import { SeatService } from './seat.service';
import { ResolveService } from './resolve.service';
import { RetargetService } from './retarget.service';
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
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';
import { LeadService } from './lead.service';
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
  const empty = new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes'));
  const records = new RecordsRepository(empty);
  const runs = new RunsRepository();
  const view = new SandboxViewService(runs);
  const compose = new YamlAdapter();
  const ports = new TableMock();
  const docker = new RecordedDocker();
  const plans = new PlanService(new RecipesRepository(disk), disk, compose);
  const lease = new LeaseService(records, ports, docker, new MemoryLog());
  const prepare = new PrepareService(records, plans, lease, runs);
  const isolate = new IsolateService(disk, compose, docker);
  const stage = new StageService(new CopyService(disk, runs), isolate);
  const run = new RunService(runs, new SupervisorMock(), ports);
  const launch = new LaunchService(records, runs, stage, run);
  const look = new LookService(records, runs, view, plans);
  const stop = new SandboxStopService(records, runs, view, docker);
  const clock = new FixedMock();
  const register = new RegisterService(records, new GitMock([]), empty, clock);
  const start = new SandboxStartService(prepare, launch, view, new MemoryLog());
  const choose = new ChooseService(register, new SelectService(records, plans));
  const change = new SwitchService(choose, look, stop, clock);
  const health = new HealthService(records, plans, ports, runs);
  const create = new SandboxCreateService(register, start, view);
  const rise = new RiseService(create, look, health, clock);
  return new SandboxToolsService(new GlanceService(look, health), change, rise, stop);
}

/** O revezamento do navegador sem interface nenhuma: os chats não ganham as ferramentas dele. */
const browserRelay = new RelayRepository();

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const GITHUB: McpServer = { name: 'github', transport: 'http', url: 'https://gh.dev', headers: {} };
const FIGMA: McpServer = { name: 'figma', transport: 'http', url: 'https://fg.dev', headers: {} };

const AT = '2026-11-27T09:00:00.000Z';

/**
 * Os chats de tarefas delegadas (o id, o agente e quem delegou): `revisao` (o revisor, pela pessoa
 * no `livre`), `escrita` (o escritor, pelo revisor da `revisao`) e `rascunho` (o escritor, pela
 * pessoa no `livre`).
 */
const DELEGATED = [
  ['revisao', 'revisor', 'livre'],
  ['escrita', 'escritor', 'revisao'],
  ['rascunho', 'escritor', 'livre'],
] as const;

/** O que a ferramenta diz sobre o contexto e sobre continuar uma conversa. */
const CONTEXT =
  'O agente não vê esta conversa: escreva a tarefa completa, com todo o contexto de que ele precisa. Para mandar mais uma mensagem a um agente que você já chamou, passe em `conversation` o id que a chamada deu.';

/** O que a ferramenta diz à pessoa sobre o nome e a cópia de cada tarefa nova. */
const NAMED =
  'Numa tarefa nova num projeto, dê em `name` o nome dela pelo que ela entrega, em poucas palavras (ex.: "revogar chaves de API"): cada delegação nova ganha por ele uma cópia de trabalho e uma branch próprias, mesmo quando esta conversa trabalha numa worktree, e é por ele que a pessoa a encontra depois. A cópia nova sai da base do projeto, não da branch da worktree desta conversa.';

/** O que a ferramenta diz a um agente da linha sobre a cópia de quem ele chama. */
const SHARED =
  'O agente chamado trabalha na mesma cópia de trabalho que você, quando há uma (a mesma pasta e a mesma branch): `name` não cria cópia nem branch.';

/** A receita de um projeto com duas baterias, até duas execuções ao mesmo tempo. */
const TESTED = [
  'version: 1',
  'run: pnpm dev',
  'ports:',
  '  - env: PORT',
  'tests:',
  '  parallel: 2',
  '  suites:',
  '    - id: unit',
  '      name: Unitários',
  '      run: pnpm test',
  '    - id: e2e',
  '      run: pnpm e2e',
  '',
].join('\n');

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-brief-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um chat que não começa o turno (já está respondendo). */
const refusing: Launch = () =>
  Promise.resolve(fail({ code: 'busy', message: 'Este chat já está respondendo.' }));

/**
 * Uma conta do Claude Code com dois MCPs; o `revisor` (só com o github), o `escritor` (Claude Code)
 * e o `tradutor` (Codex, sem conta); a sala `entrega`, liderada pelo `revisor`; e os chats `livre`,
 * `solto` (Codex), `agente` (com o revisor) e `sala` (com a entrega), todos na conta.
 */
function world() {
  const config = root();
  const tested = root();
  mkdirSync(join(tested, '.verbo'));
  writeFileSync(join(tested, '.verbo/sandbox.yaml'), TESTED);
  const untested = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  registry.add({ id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' });
  const definitions = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
  definitions.write({
    slug: 'revisor',
    name: 'Revisor',
    description: 'Revisa o código.',
    runtime: CLAUDE,
    mcp: [{ server: 'github' }],
    systemPrompt: 'Revise com cuidado.',
  });
  definitions.write({
    slug: 'escritor',
    name: 'Escritor',
    description: '',
    runtime: CLAUDE,
    systemPrompt: 'Escreva.',
  });
  definitions.write({
    slug: 'tradutor',
    name: 'Tradutor',
    description: 'Traduz.',
    runtime: { ...CODEX },
    systemPrompt: '',
  });
  const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
  plans.write({
    slug: 'entrega',
    name: 'Entrega',
    description: 'Do código ao release.',
    lead: 'revisor',
    members: ['revisor', 'escritor', 'tradutor'],
    links: [
      { from: 'revisor', to: 'escritor', kind: 'call' },
      { from: 'escritor', to: 'revisor', kind: 'report' },
    ],
    brief: 'Entregar a versão.',
  });
  plans.write({
    slug: 'oficina',
    name: 'Oficina',
    description: '',
    lead: 'escritor',
    members: ['escritor', 'revisor'],
    links: [],
    brief: '',
  });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  const links = new LinksRepository(new FsAdapter(secret));
  const base = { title: '', runtime: CLAUDE, createdAt: AT };
  transcripts.save({ ...base, id: 'livre' });
  transcripts.save({ ...base, id: 'solto', runtime: CODEX });
  transcripts.save({ ...base, id: 'agente', subject: { kind: 'agent', slug: 'revisor' } });
  transcripts.save({ ...base, id: 'sala', subject: { kind: 'room', slug: 'entrega' } });
  transcripts.save({ ...base, id: 'ajudante', subagent: { caller: 'livre', label: 'testes' } });
  transcripts.save({ ...base, id: 'testado', project: tested });
  transcripts.save({ ...base, id: 'cru', project: untested });
  ['livre', 'ajudante', 'agente', 'sala', 'testado', 'cru'].forEach((id) =>
    links.link(id, 'claude-casa'),
  );
  links.link('solto', 'codex-casa');
  DELEGATED.map(([id, slug, parent]) =>
    transcripts.save({ ...base, id, subject: { kind: 'agent', slug }, parent }),
  );
  DELEGATED.map(([id]) => links.link(id, 'claude-casa'));
  const accounts = new AccountService(
    registry,
    new MemoryMock(),
    new FsAdapter(secret),
    new McpsRepository(new MemoryMock({ 'mcp-claude-casa': JSON.stringify([GITHUB, FIGMA]) })),
  );
  const mine = new MineService(
    new PersonService(new GitMock([])),
    new PeopleRepository(new FsAdapter('/')),
  );
  const member = new MemberService(new CastService(definitions, mine));
  const runtimes = new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' }));
  const tests = testTools(new GitMock([tested, untested]), secret);
  const brief = new BriefService(
    new ResolveService(
      transcripts,
      links,
      accounts,
      new RetargetService(transcripts, links, registry, new FixedMock(AT)),
    ),
    new LeadService(plans, member, runtimes),
    new ToolsService(
      new DelegateService(
        new ReachService(definitions, plans, transcripts),
        new HandoffService(
          new CreateService(
            transcripts,
            links,
            new FixedMock(AT),
            idleLineup(plans, registry, definitions, secret),
          ),
          assigner(),
          new GuardService(new GitMock([])),
          transcripts,
        ),
        idleRounds(definitions, transcripts),
      ),
      { tests, background: { execute: () => [] } },
      new AidesService(idleResume(definitions, plans, transcripts), { execute: () => ok(null) }),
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
    member,
  );
  const launched: (readonly [string, string])[] = [];
  const replies: Result<Reply, AppError>[] = [];
  const launch: Launch = (id, text) => {
    launched.push([id, text]);
    return Promise.resolve({
      ok: true,
      value: Promise.resolve(replies.shift() ?? { ok: true, value: { ok: true, text: 'Feito.' } }),
    });
  };
  /** Um turno que nunca termina: quem delega sem esperar responde mesmo assim. */
  const hanging: Launch = (id, text) => {
    launched.push([id, text]);
    return Promise.resolve({ ok: true, value: new Promise(() => {}) });
  };
  return { brief, launch, hanging, launched, replies, transcripts, registry, links, definitions };
}

const DELEGATE = [
  'Quem conversa com a pessoa é você. Divida o trabalho como o fluxo prevê: para cada parte, chame o agente responsável com a ferramenta de agentes, pelo slug dele, passando o contexto de que ele precisa.',
  'Quando o fluxo diz que um agente chama outro, você faz a ponte: chame o segundo com o que o primeiro produziu. Os relatos voltam para você; junte-os e responda à pessoa.',
];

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

/** A fila de testes montada como no servidor, com o git dado e as cópias das vagas na pasta dada. */
function requesting(git: GitMock, copies: string) {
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
  const admit = new AdmitService(git, queue, new RecallService(queue));
  const enqueue = new EnqueueService(git, new ScopeService(recipes), admit, clock);
  const pump = new PumpService(queue, recipes, execute, clock);
  const lineage = new LineageService(records, new ManifestsRepository(new FsAdapter('/')), git);
  const request = new RequestService(enqueue, pump, queue, lineage);
  return { request, queue, runs, records, recipes, clock };
}

function testTools(git: GitMock, copies: string): TestToolsService {
  const { request, queue, runs, records, recipes, clock } = requesting(git, copies);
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

/** Como um chat novo roda para quem não tem nada escolhido. */
function idleLineup(
  plans: PlansRepository,
  registry: RegistryRepository,
  definitions: DefinitionsRepository,
  secret: string,
): LineupService {
  const people = new PeopleRepository(new FsAdapter('/'));
  const mine = new MineService(new PersonService(new GitMock([])), people);
  const seats = new SeatService(new BindingsRepository(new FsAdapter(secret)), registry, mine);
  return new LineupService(plans, registry, new CastService(definitions, mine), seats);
}

/** A fila de testes de um projeto que não existe: os evals que pedem baterias recebem o erro dela. */
function checks(git: GitMock, copies: string): CheckService {
  const { request, queue } = requesting(git, copies);
  return new CheckService(request, new WaitService(queue));
}

describe('BriefService', () => {
  test('[BRIEF-BUS-U01] a free chat of Claude Code uses every MCP of the account and delegates to any agent, without waiting', async () => {
    const { brief, launch } = world();
    const briefed = await brief.execute('livre', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.mcp).toStrictEqual([GITHUB, FIGMA]);
    expect(turn && turn.instructions).toBe(undefined);
    expect(turn && turn.crew).toBe(undefined);
    expect(turn && turn.calls?.description).toBe(
      [
        'Passa uma tarefa a um agente do Verbo ADE. O agente trabalha sozinho, num chat próprio que aparece na barra lateral, onde a pessoa acompanha; você não espera por ele. Delegue quando a tarefa (ou uma parte dela) é do papel de um agente, pelo que cada um faz na lista abaixo, ou quando a pessoa pedir. Um agente que coordena outros reparte o trabalho com eles do jeito dele.',
        CONTEXT,
        NAMED,
        [
          'Agentes (agent):',
          '- `escritor`: Escritor',
          '- `revisor`: Revisor — Revisa o código.',
          '- `tradutor`: Tradutor — Traduz.',
        ].join('\n'),
      ].join('\n\n'),
    );
  });

  test('[BRIEF-BUS-U02] delegating from the person opens a chat of the agent, sends the task and answers without waiting', async () => {
    const { brief, hanging, launched, transcripts } = world();
    const briefed = await brief.execute('livre', undefined, hanging);
    const calls = briefed.ok && briefed.value.brief.calls;
    expect(await (calls && calls.start({ agent: 'revisor', task: 'Revise o PR 12' }))).toBe(
      'Tarefa passada a Revisor (conversation: 2026-11-27-t1). Ele trabalha num chat próprio, na barra lateral, onde a pessoa acompanha. Não espere por ele: termine o seu turno contando à pessoa o que delegou.',
    );
    expect(launched).toStrictEqual([['2026-11-27-t1', 'Revise o PR 12']]);
    expect(transcripts.read('2026-11-27-t1')).toStrictEqual({
      ok: true,
      value: {
        id: '2026-11-27-t1',
        title: '',
        runtime: CLAUDE,
        createdAt: AT,
        subject: { kind: 'agent', slug: 'revisor' },
        parent: 'livre',
      },
    });
  });

  test('[BRIEF-BUS-U03] delegating to someone unknown, that cannot run or that refuses the turn says why', async () => {
    const { brief, launch, launched, registry } = world();
    registry.remove('codex-casa');
    const briefed = await brief.execute('livre', undefined, launch);
    const calls = briefed.ok && briefed.value.brief.calls;
    expect(await (calls && calls.start({ agent: 'sumido', task: 'Oi' }))).toBe(
      'Nenhum agente sumido: veja os agentes na descrição.',
    );
    expect(await (calls && calls.start({ agent: 'tradutor', task: 'Oi' }))).toBe(
      'Tradutor não recebeu a tarefa: Nenhuma conta do codex para conversar com Tradutor: conecte uma nas configurações.',
    );
    const refused = await brief.execute('livre', undefined, refusing);
    const busy = refused.ok && refused.value.brief.calls;
    expect(await (busy && busy.start({ agent: 'revisor', task: 'Oi' }))).toBe(
      'Revisor não recebeu a tarefa: Este chat já está respondendo.',
    );
    expect(launched).toStrictEqual([]);
  });

  test('[BRIEF-BUS-U08] a task continues only a conversation this chat opened with that agent', async () => {
    const { brief, launch, launched } = world();
    const briefed = await brief.execute('livre', undefined, launch);
    const calls = briefed.ok && briefed.value.brief.calls;
    const task = { agent: 'revisor', task: 'E agora?' };
    expect(await (calls && calls.start({ ...task, conversation: 'revisao' }))).toBe(
      'Tarefa passada a Revisor (conversation: revisao). Ele trabalha num chat próprio, na barra lateral, onde a pessoa acompanha. Não espere por ele: termine o seu turno contando à pessoa o que delegou.',
    );
    expect(await (calls && calls.start({ ...task, conversation: 'rascunho' }))).toBe(
      'A conversa rascunho não é uma que você abriu com Revisor: chame sem `conversation` para abrir uma nova.',
    );
    expect(await (calls && calls.start({ ...task, conversation: 'agente' }))).toBe(
      'A conversa agente não é uma que você abriu com Revisor: chame sem `conversation` para abrir uma nova.',
    );
    expect(launched).toStrictEqual([['revisao', 'E agora?']]);
  });

  test('[BRIEF-BUS-U09] an agent with a delegated task knows who called, delegates by the rooms and waits for each reply', async () => {
    const { brief, launch, replies } = world();
    const briefed = await brief.execute('revisao', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.instructions).toBe(
      `Revise com cuidado.\n\n# Uma tarefa delegada\n\nVocê é Revisor, chamado por outra conversa do Verbo ADE para fazer uma tarefa do seu papel. Ela não vê esta conversa: quando terminar, responda com um resumo do que fez e do resultado, que é o que volta para quem chamou.`,
    );
    expect(turn && turn.calls?.description).toBe(
      [
        'Passa uma parte do seu trabalho a um agente e espera ele terminar: a resposta dele volta aqui para você continuar com ela. Delegue o que é do papel de outro agente (pelo que cada um faz, na lista abaixo) e junte os resultados na sua resposta.',
        CONTEXT,
        SHARED,
        ['Agentes (agent):', '- `escritor`: Escritor', '- `tradutor`: Tradutor — Traduz.'].join(
          '\n',
        ),
      ].join('\n\n'),
    );
    const calls = turn && turn.calls;
    replies.push(
      { ok: true, value: { ok: true, text: 'Escrevi.' } },
      { ok: true, value: { ok: false, text: 'Sem cota.' } },
      { ok: true, value: { ok: true, text: '  ' } },
      { ok: false, error: { code: 'broken', message: 'O histórico não gravou.' } },
    );
    const task = { agent: 'escritor', task: 'Escreva', conversation: 'escrita' };
    expect(await (calls && calls.start(task))).toBe(
      'Escritor respondeu (conversation: escrita):\n\nEscrevi.',
    );
    expect(await (calls && calls.start(task))).toBe(
      'Escritor terminou com erro (conversation: escrita): Sem cota.',
    );
    expect(await (calls && calls.start(task))).toBe(
      'Escritor terminou sem responder nada (conversation: escrita).',
    );
    expect(await (calls && calls.start(task))).toBe(
      'Escritor não respondeu: O histórico não gravou.',
    );
  });

  test('[BRIEF-BUS-U10] an agent never delegates to one above it in the chain, nor to agents the rooms do not link it to', async () => {
    const { brief, launch } = world();
    const above = await brief.execute('escrita', undefined, launch);
    expect(above.ok && above.value.brief.calls).toBe(undefined);
    const free = await brief.execute('rascunho', undefined, launch);
    expect(
      free.ok &&
        free.value.brief.calls?.description.endsWith('- `revisor`: Revisor — Revisa o código.'),
    ).toBe(true);
  });

  test('[BRIEF-BUS-U04] a free chat of Codex uses every MCP of its account and delegates too', async () => {
    const { brief, launch } = world();
    const briefed = await brief.execute('solto', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.mcp).toStrictEqual([]);
    expect(turn && turn.calls?.description.split('Agentes (agent):\n')[1]).toBe(
      '- `escritor`: Escritor\n- `revisor`: Revisor — Revisa o código.\n- `tradutor`: Tradutor — Traduz.',
    );
  });

  test('[BRIEF-BUS-U05] a chat of the person with an agent carries its prompt, only the MCPs it was given, and delegates to the others', async () => {
    const { brief, launch } = world();
    const briefed = await brief.execute('agente', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.mcp).toStrictEqual([GITHUB]);
    expect(turn && turn.instructions).toBe('Revise com cuidado.');
    expect(turn && turn.calls?.description.split('Agentes (agent):\n')[1]).toBe(
      '- `escritor`: Escritor\n- `tradutor`: Tradutor — Traduz.',
    );
  });

  test('[BRIEF-BUS-U06] a chat with a room carries the lead with the mission, the agents, the flow and who it calls', async () => {
    const { brief, launch } = world();
    const briefed = await brief.execute('sala', undefined, launch);
    expect(briefed.ok && briefed.value.brief).toStrictEqual({
      mcp: [GITHUB],
      instructions: [
        'Revise com cuidado.',
        '# A sala Entrega',
        'Você é Revisor e lidera a sala Entrega. Do código ao release.',
        '## Missão\nEntregar a versão.',
        '## Os agentes da sala\n- Escritor (`escritor`): sem descrição\n- Tradutor (`tradutor`): Traduz.',
        '## O fluxo\n- Revisor chama Escritor para fazer uma parte do trabalho.\n- Escritor manda relatos do que fez a Revisor.',
        `## Como conduzir\n${DELEGATE.join('\n\n')}\n\nTradutor não pode ser chamado daqui: faça essa parte você mesmo, seguindo o papel descrito acima.`,
      ].join('\n\n'),
      crew: [
        {
          name: 'escritor',
          description: 'Escritor, da sala Entrega.',
          prompt:
            'Escreva.\n\nVocê faz parte da sala Entrega, liderada por Revisor, que te chama para uma parte do trabalho. Responda com o que fez, como um relato.',
          model: 'claude-opus-5-5',
        },
      ],
    });
  });

  test('[BRIEF-BUS-U07] a chat that does not resolve, or whose agent is gone, comes back as the error', async () => {
    const { brief, launch, transcripts, links } = world();
    expect((await brief.execute('sumido', undefined, launch)).ok).toBe(false);
    transcripts.save({
      id: 'orfao',
      title: '',
      runtime: CLAUDE,
      createdAt: AT,
      subject: { kind: 'agent', slug: 'sumido' },
    });
    links.link('orfao', 'claude-casa');
    expect(await brief.execute('orfao', undefined, launch)).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'agents/sumido/agent.md não existe.' },
    });
  });

  test('[BRIEF-BUS-U11] a chat in a project with tests carries run_tests and test_run, which know its suites', async () => {
    const { brief, launch } = world();
    const briefed = await brief.execute('testado', undefined, launch);
    const tools = briefed.ok && briefed.value.brief.tools;
    expect(tools && tools.map((tool) => tool.name)).toStrictEqual([
      'run_tests',
      'test_run',
      'cancel_tests',
      'sandbox_start',
      'sandbox_status',
      'sandbox_stop',
    ]);
    expect(tools && tools[0]?.description).toBe(
      'Põe na fila de testes do projeto o código desta pasta (ou de outra worktree do projeto, em path) como está agora, inclusive o que ainda não foi commitado, e espera o resultado. Cada execução roda numa cópia isolada, com portas e containers só dela: nada que outro agente rode atrapalha, e nada aqui o atrapalha. Até 2 execução(ões) roda(m) ao mesmo tempo; as outras esperam a vez na fila, e a espera conta. Baterias: unit (Unitários), e2e. Nenhuma bateria deste projeto aceita caminhos: um pedido com paths é recusado. Uma bateria que já passou com este mesmo código (o mesmo conteúdo, commitado ou não), a mesma base e a mesma receita não roda de novo: o resultado vem do cache, marcado como reaproveitado (com fresh: true, roda tudo). O cache separa as execuções limitadas a caminhos das completas: uma só reaproveita outra do mesmo tipo, e com os mesmos caminhos. Devolve o resultado de cada bateria (com o fim da saída das que falharam) e o caminho do log completo. Com wait: false, só põe na fila e devolve o id, para acompanhar com test_run ou desistir com cancel_tests.',
    );
    expect(tools && tools[1]?.description).toBe(
      'Como está uma execução de testes (pelo id que a run_tests devolveu): na fila (e quantas na frente), rodando, ou o resultado, com o caminho do log completo. Com wait: true, espera ela terminar e devolve o resultado.',
    );
  });

  test('[BRIEF-BUS-U12] a chat outside a project, or in one without tests, carries no test tool; continue_agent only where there are conversations of agents', async () => {
    const { brief, launch } = world();
    const free = await brief.execute('livre', undefined, launch);
    const untested = await brief.execute('cru', undefined, launch);
    expect(free.ok && free.value.brief.tools?.map((tool) => tool.name)).toStrictEqual([
      'continue_agent',
    ]);
    expect(free.ok && free.value.brief.calls?.description.startsWith('Passa uma tarefa')).toBe(
      true,
    );
    expect(untested.ok && untested.value.brief.tools?.map((tool) => tool.name)).toStrictEqual([
      'sandbox_start',
      'sandbox_status',
      'sandbox_stop',
    ]);
    expect(untested.ok).toBe(true);
  });
  test('[BRIEF-BUS-U13] an agent with a task in a worktree knows where it works, on which branch, and that the copy is clean', async () => {
    const { brief, launch, transcripts, links } = world();
    transcripts.save({
      id: 'tarefa',
      title: '',
      runtime: CLAUDE,
      createdAt: AT,
      subject: { kind: 'agent', slug: 'revisor' },
      parent: 'livre',
      worktree: { path: '/sandboxes/busca-t2', branch: 'verbo/busca-t1', from: 'develop' },
    });
    links.link('tarefa', 'claude-casa');
    const briefed = await brief.execute('tarefa', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.instructions).toBe(
      [
        'Revise com cuidado.',
        '# Uma tarefa delegada',
        'Você é Revisor, chamado por outra conversa do Verbo ADE para fazer uma tarefa do seu papel. Ela não vê esta conversa: quando terminar, responda com um resumo do que fez e do resultado, que é o que volta para quem chamou.',
        '## Onde você trabalha',
        'Esta tarefa tem uma cópia de trabalho só dela: uma worktree do projeto em `/sandboxes/busca-t2`, na branch `verbo/busca-t1`, que saiu de `develop`. Trabalhe nela e faça os commits do que mudar nessa branch; não mexa na pasta original do projeto nem em outras branches. Os agentes que você chamar trabalham nesta mesma cópia.',
        'A cópia é limpa: as dependências e os arquivos fora do git (um `.env`, por exemplo) não vêm junto. Instale ou crie o que a tarefa precisar.',
      ].join('\n\n'),
    );
  });

  test('[BRIEF-BUS-U14] an agent with evals knows them, how they run and how many rounds it has', async () => {
    const { brief, launch, transcripts, links, definitions } = world();
    definitions.write({
      slug: 'testador',
      name: 'Testador',
      description: '',
      runtime: CLAUDE,
      systemPrompt: '',
      evals: [
        { name: 'Lint', script: 'evals/lint.sh' },
        { name: 'Unitários', suite: 'unit' },
      ],
      attempts: 1,
    });
    transcripts.save({
      id: 'avaliada',
      title: '',
      runtime: CLAUDE,
      createdAt: AT,
      subject: { kind: 'agent', slug: 'testador' },
      parent: 'livre',
    });
    links.link('avaliada', 'claude-casa');
    const briefed = await brief.execute('avaliada', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.instructions?.split('\n\n').slice(2)).toStrictEqual([
      [
        '## Os evals',
        'Seu trabalho só é aceito quando todas estas verificações saírem com código 0:',
        '- Lint: `evals/lint.sh`, da pasta do agente',
        '- Unitários: a bateria `unit` dos testes do projeto',
      ].join('\n'),
      'Elas rodam quando você termina o turno, na pasta em que você trabalha (as baterias, na fila de testes, com o código como ele está). Se alguma falhar, você recebe a saída para corrigir, até 1 rodada de trabalho.',
    ]);
  });

  test('[BRIEF-BUS-U15] a subagent knows who called it and what to give back, delegates to no one and nobody watches it', async () => {
    const { brief, launch } = world();
    const briefed = await brief.execute('ajudante', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.instructions?.split('\n\n').slice(0, 2)).toStrictEqual([
      '# Um subagente',
      'Você é um subagente, chamado por outra conversa do Verbo ADE para fazer uma parte do trabalho dela: "testes". Ela não vê esta conversa e espera a sua resposta para continuar.',
    ]);
    expect(turn && [turn.delegated, turn.calls]).toStrictEqual([true, undefined]);
  });
});
