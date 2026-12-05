import { spawnSync } from 'node:child_process';
import { homedir, userInfo } from 'node:os';
import { join, parse, resolve as absolutePath } from 'node:path';
import { GetHandler as GetAgentHandler } from './modules/agents/handlers/get.handler';
import { ListHandler as ListAgentsHandler } from './modules/agents/handlers/list.handler';
import { RemoveHandler as RemoveAgentHandler } from './modules/agents/handlers/remove.handler';
import { SaveHandler as SaveAgentHandler } from './modules/agents/handlers/save.handler';
import { DefinitionsRepository } from './modules/agents/repositories/definitions.repository';
import { GetService as GetAgentService } from './modules/agents/services/get.service';
import { ListService as ListAgentsService } from './modules/agents/services/list.service';
import { RemoveService as RemoveAgentService } from './modules/agents/services/remove.service';
import { SaveService as SaveAgentService } from './modules/agents/services/save.service';
import { GroundService } from './modules/agents/services/ground.service';
import { GrantsRepository } from './modules/approvals/repositories/grants.repository';
import { ApprovalToolsService } from './modules/approvals/services/approval-tools.service';
import { AuthorityService } from './modules/approvals/services/authority.service';
import { ExposeService } from './modules/approvals/services/expose.service';
import { ScopeService } from './modules/approvals/services/scope.service';
import { CallHandler as CallChatHandler } from './modules/chats/handlers/call.handler';
import { CreateHandler as CreateChatHandler } from './modules/chats/handlers/create.handler';
import { FileHandler as ChatFileHandler } from './modules/chats/handlers/file.handler';
import { HistoryHandler as ChatHistoryHandler } from './modules/chats/handlers/history.handler';
import { ListHandler as ListChatsHandler } from './modules/chats/handlers/list.handler';
import { RemoveHandler as RemoveChatHandler } from './modules/chats/handlers/remove.handler';
import { SendHandler as SendChatHandler } from './modules/chats/handlers/send.handler';
import { StopHandler as StopChatHandler } from './modules/chats/handlers/stop.handler';
import { AnswerHandler as AnswerChatHandler } from './modules/chats/handlers/answer.handler';
import { ActivityHandler } from './modules/chats/handlers/activity.handler';
import { SeenHandler } from './modules/chats/handlers/seen.handler';
import { IgnoreRepository } from './modules/chats/repositories/ignore.repository';
import { LinksRepository } from './modules/chats/repositories/links.repository';
import { TranscriptsRepository } from './modules/chats/repositories/transcripts.repository';
import { SpecsRepository } from './modules/chats/repositories/specs.repository';
import { TurnsRepository } from './modules/chats/repositories/turns.repository';
import { CreateService as CreateChatService } from './modules/chats/services/create.service';
import { FileService as ChatFileService } from './modules/chats/services/file.service';
import { HistoryService as ChatHistoryService } from './modules/chats/services/history.service';
import { ListService as ListChatsService } from './modules/chats/services/list.service';
import { PicturesService } from './modules/chats/services/pictures.service';
import { RecordService } from './modules/chats/services/record.service';
import { RemoveService as RemoveChatService } from './modules/chats/services/remove.service';
import { ResolveService } from './modules/chats/services/resolve.service';
import { RetargetService } from './modules/chats/services/retarget.service';
import { ConverseService } from './modules/chats/services/converse.service';
import { SendService as SendChatService } from './modules/chats/services/send.service';
import { StopService as StopChatService } from './modules/chats/services/stop.service';
import { AnswerService as AnswerChatService } from './modules/chats/services/answer.service';
import { ActivityService } from './modules/chats/services/activity.service';
import { BriefService } from './modules/chats/services/brief.service';
import { MemberService } from './modules/chats/services/member.service';
import { CancelHandler as CancelCodeHostHandler } from './modules/code-host/handlers/cancel.handler';
import { DescribeHandler as DescribeCodeHostHandler } from './modules/code-host/handlers/describe.handler';
import { FinishHandler as FinishCodeHostHandler } from './modules/code-host/handlers/finish.handler';
import { ListHandler as ListCodeHostHandler } from './modules/code-host/handlers/list.handler';
import { LoginHandler as LoginCodeHostHandler } from './modules/code-host/handlers/login.handler';
import { RemoveHandler as RemoveCodeHostHandler } from './modules/code-host/handlers/remove.handler';
import { AccountsRepository as CodeHostAccountsRepository } from './modules/code-host/repositories/accounts.repository';
import { FlowsRepository } from './modules/code-host/repositories/flows.repository';
import { CancelService as CancelCodeHostService } from './modules/code-host/services/cancel.service';
import { DescribeService as DescribeCodeHostService } from './modules/code-host/services/describe.service';
import { FinishService as FinishCodeHostService } from './modules/code-host/services/finish.service';
import { ListService as ListCodeHostService } from './modules/code-host/services/list.service';
import { LoginService as LoginCodeHostService } from './modules/code-host/services/login.service';
import { RemoveService as RemoveCodeHostService } from './modules/code-host/services/remove.service';
import { ToolsService as CodeHostToolsService } from './modules/code-host/services/tools.service';
import { GithubCliAdapter } from './shared/providers/code-host/adapters/github-cli.adapter';
import { ContinueService } from './modules/chats/services/continue.service';
import { DelegateService } from './modules/chats/services/delegate.service';
import { SubagentsService } from './modules/chats/services/subagents.service';
import { RecruitService } from './modules/chats/services/recruit.service';
import { AidesService } from './modules/chats/services/aides.service';
import { DispatchService } from './modules/chats/services/dispatch.service';
import { RoundsService } from './modules/chats/services/rounds.service';
import { ScriptsHandler } from './modules/agents/handlers/scripts.handler';
import { EvalsService } from './modules/agents/services/evals.service';
import { ScriptsService } from './modules/agents/services/scripts.service';
import { CheckService } from './modules/tests/services/check.service';
import { ReachService } from './modules/chats/services/reach.service';
import { HandoffService } from './modules/chats/services/handoff.service';
import { GuardService } from './modules/sandboxes/services/guard.service';
import { LineupService } from './modules/chats/services/lineup.service';
import { SeatService } from './modules/chats/services/seat.service';
import { RecoverService } from './modules/chats/services/recover.service';
import { SeenService } from './modules/chats/services/seen.service';
import { AddHandler } from './modules/connections/handlers/add.handler';
import { AnswerHandler } from './modules/connections/handlers/answer.handler';
import { BindHandler } from './modules/connections/handlers/bind.handler';
import { CancelHandler } from './modules/connections/handlers/cancel.handler';
import { ConfigureHandler } from './modules/connections/handlers/configure.handler';
import { FinishHandler } from './modules/connections/handlers/finish.handler';
import { ListHandler as ListConnectionsHandler } from './modules/connections/handlers/list.handler';
import { HarnessesHandler } from './modules/connections/handlers/harnesses.handler';
import { LoginHandler } from './modules/connections/handlers/login.handler';
import { McpsHandler } from './modules/connections/handlers/mcps.handler';
import { RemoveHandler as RemoveConnectionHandler } from './modules/connections/handlers/remove.handler';
import { StatusHandler } from './modules/connections/handlers/status.handler';
import { TestHandler } from './modules/connections/handlers/test.handler';
import { ToolsHandler } from './modules/connections/handlers/tools.handler';
import { UsageHandler } from './modules/connections/handlers/usage.handler';
import { BindingsRepository } from './modules/connections/repositories/bindings.repository';
import { LoginsRepository } from './modules/connections/repositories/logins.repository';
import { McpsRepository } from './modules/connections/repositories/mcps.repository';
import { RegistryRepository } from './modules/connections/repositories/registry.repository';
import { AccountService } from './modules/connections/services/account.service';
import { AddService } from './modules/connections/services/add.service';
import { AnswerService } from './modules/connections/services/answer.service';
import { BindService } from './modules/connections/services/bind.service';
import { CancelService } from './modules/connections/services/cancel.service';
import { ConfigureService as ConfigureMcpService } from './modules/connections/services/configure.service';
import { FinishService } from './modules/connections/services/finish.service';
import { ListService as ListConnectionsService } from './modules/connections/services/list.service';
import { HarnessesService } from './modules/connections/services/harnesses.service';
import { LoginService } from './modules/connections/services/login.service';
import { McpsService } from './modules/connections/services/mcps.service';
import { RemoveService as RemoveConnectionService } from './modules/connections/services/remove.service';
import { RuntimeService } from './modules/connections/services/runtime.service';
import { StatusService } from './modules/connections/services/status.service';
import { TestService } from './modules/connections/services/test.service';
import { ToolsService } from './modules/connections/services/tools.service';
import { UsageService } from './modules/connections/services/usage.service';
import { RestartHandler } from './modules/host/handlers/restart.handler';
import { StatusHandler as HostStatusHandler } from './modules/host/handlers/status.handler';
import { IdentityRepository } from './modules/host/repositories/identity.repository';
import { IdentityService } from './modules/host/services/identity.service';
import { InstallService } from './modules/host/services/install.service';
import { RestartService } from './modules/host/services/restart.service';
import { ServeService } from './modules/host/services/serve.service';
import { StatusService as HostStatusService } from './modules/host/services/status.service';
import { UsageHandler as MachineUsageHandler } from './modules/machine/handlers/usage.handler';
import { UsageService as MachineUsageService } from './modules/machine/services/usage.service';
import { TreeAdapter } from './shared/providers/meter/adapters/tree.adapter';
import { UninstallService } from './modules/host/services/uninstall.service';
import { AddHandler as AddProjectHandler } from './modules/projects/handlers/add.handler';
import { BaseHandler } from './modules/projects/handlers/base.handler';
import { BranchesHandler } from './modules/projects/handlers/branches.handler';
import { ChooseHandler } from './modules/projects/handlers/choose.handler';
import { ListHandler as ListProjectsHandler } from './modules/projects/handlers/list.handler';
import { MineHandler } from './modules/projects/handlers/mine.handler';
import { PickHandler } from './modules/projects/handlers/pick.handler';
import { RemoveHandler as RemoveProjectHandler } from './modules/projects/handlers/remove.handler';
import { ManifestsRepository } from './modules/projects/repositories/manifests.repository';
import { OpenedRepository } from './modules/projects/repositories/opened.repository';
import { PeopleRepository } from './modules/projects/repositories/people.repository';
import { AddService as AddProjectService } from './modules/projects/services/add.service';
import { BaseService } from './modules/projects/services/base.service';
import { BranchesService } from './modules/projects/services/branches.service';
import { CastService } from './modules/projects/services/cast.service';
import { ChooseService } from './modules/projects/services/choose.service';
import { DescribeService } from './modules/projects/services/describe.service';
import { ListService as ListProjectsService } from './modules/projects/services/list.service';
import { MineService } from './modules/projects/services/mine.service';
import { PersonService } from './modules/projects/services/person.service';
import { PickService } from './modules/projects/services/pick.service';
import { RemoveService as RemoveProjectService } from './modules/projects/services/remove.service';
import { RunsRepository } from './modules/sandboxes/repositories/runs.repository';
import { AssignService } from './modules/sandboxes/services/assign.service';
import { PickService as PickSandboxService } from './modules/sandboxes/services/pick.service';
import { IterateService } from './modules/sandboxes/services/iterate.service';
import { OwnService } from './modules/sandboxes/services/own.service';
import { ToolboxService } from './modules/sandboxes/services/toolbox.service';
import { WorkplaceService } from './modules/sandboxes/services/workplace.service';
import { OpenService as OpenChatService } from './modules/chats/services/open.service';
import { CheckoutService } from './modules/sandboxes/services/checkout.service';
import { PrepareService } from './modules/sandboxes/services/prepare.service';
import { RunService } from './modules/sandboxes/services/run.service';
import { CancelHandler as CancelTestsHandler } from './modules/tests/handlers/cancel.handler';
import { ListHandler as ListTestsHandler } from './modules/tests/handlers/list.handler';
import { LogHandler as TestLogHandler } from './modules/tests/handlers/log.handler';
import { RunHandler as RunTestsHandler } from './modules/tests/handlers/run.handler';
import { QueueRepository } from './modules/tests/repositories/queue.repository';
import { BatteryService } from './modules/tests/services/battery.service';
import { CancelService as CancelTestsService } from './modules/tests/services/cancel.service';
import { EnqueueService } from './modules/tests/services/enqueue.service';
import { ExecuteService } from './modules/tests/services/execute.service';
import { FinishService as FinishTestsService } from './modules/tests/services/finish.service';
import { ListService as ListTestsService } from './modules/tests/services/list.service';
import { HaltService } from './modules/tests/services/halt.service';
import { LocateService } from './modules/tests/services/locate.service';
import { LogService as TestLogService } from './modules/tests/services/log.service';
import { PrimeService } from './modules/tests/services/prime.service';
import { ProvisionService } from './modules/tests/services/provision.service';
import { PumpService } from './modules/tests/services/pump.service';
import { RecoverService as RecoverTestsService } from './modules/tests/services/recover.service';
import { RequestService } from './modules/tests/services/request.service';
import { SlotService } from './modules/tests/services/slot.service';
import { SuiteService } from './modules/tests/services/suite.service';
import { TestToolsService } from './modules/tests/services/test-tools.service';
import { FollowService } from './modules/tests/services/follow.service';
import { WaitService } from './modules/tests/services/wait.service';
import { ToolsService as ChatToolsService } from './modules/chats/services/tools.service';
import { BenchService } from './modules/chats/services/bench.service';
import { AnswerHandler as AnswerBrowserHandler } from './modules/browser/handlers/answer.handler';
import { WaitHandler as WaitBrowserHandler } from './modules/browser/handlers/wait.handler';
import { RelayRepository } from './modules/browser/repositories/relay.repository';
import { AnswerService as AnswerBrowserService } from './modules/browser/services/answer.service';
import { DriveService } from './modules/browser/services/drive.service';
import { ToolsService as BrowserToolsService } from './modules/browser/services/tools.service';
import { RenameService } from './modules/sandboxes/services/rename.service';
import { TaskService } from './modules/chats/services/task.service';
import { RecordsRepository } from './modules/metrics/repositories/records.repository';
import { PullsRepository } from './modules/metrics/repositories/pulls.repository';
import { RunsRepository as MetricsRunsRepository } from './modules/metrics/repositories/runs.repository';
import { PullHandler } from './modules/metrics/handlers/pull.handler';
import { PullsHandler } from './modules/metrics/handlers/pulls.handler';
import { ReportHandler as MetricsReportHandler } from './modules/metrics/handlers/report.handler';
import { LinkService as MetricsLinkService } from './modules/metrics/services/link.service';
import { DetailsService } from './modules/metrics/services/details.service';
import { PullsService } from './modules/metrics/services/pulls.service';
import { SettleService } from './modules/metrics/services/settle.service';
import { ReportService } from './modules/metrics/services/report.service';
import { SyncService } from './modules/metrics/services/sync.service';
import { LineageService } from './modules/tests/services/lineage.service';
import { WaitService as WaitBrowserService } from './modules/browser/services/wait.service';
import { ListHandler as ListRoomsHandler } from './modules/rooms/handlers/list.handler';
import { RemoveHandler as RemoveRoomHandler } from './modules/rooms/handlers/remove.handler';
import { SaveHandler as SaveRoomHandler } from './modules/rooms/handlers/save.handler';
import { PlansRepository } from './modules/rooms/repositories/plans.repository';
import { ListService as ListRoomsService } from './modules/rooms/services/list.service';
import { RemoveService as RemoveRoomService } from './modules/rooms/services/remove.service';
import { SaveService as SaveRoomService } from './modules/rooms/services/save.service';
import { AppearanceHandler } from './modules/settings/handlers/appearance.handler';
import { ComposerHandler } from './modules/settings/handlers/composer.handler';
import { FontHandler } from './modules/settings/handlers/font.handler';
import { LanguageHandler } from './modules/settings/handlers/language.handler';
import { RememberHandler } from './modules/settings/handlers/remember.handler';
import { ThemeHandler } from './modules/settings/handlers/theme.handler';
import { IconsHandler } from './modules/settings/handlers/icons.handler';
import { PacksHandler } from './modules/settings/handlers/packs.handler';
import { IconsService } from './modules/settings/services/icons.service';
import { PacksService } from './modules/settings/services/packs.service';
import { ValidateHandler } from './modules/settings/handlers/validate.handler';
import { ComposerRepository } from './modules/settings/repositories/composer.repository';
import { LayoutRepository } from './modules/settings/repositories/layout.repository';
import { AppearanceService } from './modules/settings/services/appearance.service';
import { ComposerService } from './modules/settings/services/composer.service';
import { FontService } from './modules/settings/services/font.service';
import { LanguageService } from './modules/settings/services/language.service';
import { RememberService } from './modules/settings/services/remember.service';
import { ThemeService } from './modules/settings/services/theme.service';
import { ValidateService } from './modules/settings/services/validate.service';
import { adoptShellEnv, inheritedEnv, readEnv, shellEnvArgs, type Env } from './shared/config/env';
import type { Handler } from '../shared/kernel/handler';
import { ok } from '../shared/kernel/result';
import type { Job } from '../shared/kernel/job';
import { SystemAdapter } from './shared/providers/clock/adapters/system.adapter';
import { FsAdapter } from './shared/providers/documents/adapters/fs.adapter';
import { ExecFileAdapter } from './shared/providers/git/adapters/exec-file.adapter';
import { NodeProcessAdapter } from './shared/providers/lifecycle/adapters/node-process.adapter';
import { ChildProcessAdapter } from './shared/providers/processes/adapters/child-process.adapter';
import { PidFileAdapter } from './shared/providers/lock/adapters/pid-file.adapter';
import { SealedFileAdapter } from './shared/providers/secrets/adapters/sealed-file.adapter';
import { WebsocketAdapter } from './shared/providers/transport/adapters/websocket.adapter';
import {
  containersConfig,
  relayContainers,
  sandboxing,
  sandboxKit,
  staging,
  type Kit,
} from './assembly/sandboxes';
import { dossier, recoveryJob, shelfHandlers, spotting } from './assembly/chats';
import { commandQueue } from './assembly/commands';
import { triggering } from './assembly/triggers';
import { harnesses } from './assembly/harnesses';
import { LeadService } from './modules/chats/services/lead.service';
import { OfferService } from './modules/chats/services/offer.service';
import { processTree, serverSocket, systemService } from './assembly/system';

/** O nome do app, que o Electron usa na pasta de dados (a privada fica dentro dela). */
const PRODUCT = 'Verbo ADE';

/** A pasta de dados do Electron (`app.getPath('userData')`) para este sistema, sem o Electron. */
function userData(env: Env): string {
  if (process.platform === 'darwin')
    return join(homedir(), 'Library', 'Application Support', PRODUCT);
  if (process.platform === 'win32')
    return join(env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), PRODUCT);
  return join(env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), PRODUCT);
}

/**
 * As pastas do servidor: a de configuração (`~/.verbo-ade`, só o que pode ser versionado), a privada
 * (contas, credenciais, a chave do cofre) e o socket local, onde a interface desta máquina conecta.
 */
function folders(env: Env): { config: string; secret: string; socket: string } {
  const secret = env.VERBO_PRIVATE_DIR ?? join(userData(env), 'private');
  return {
    config: env.VERBO_CONFIG_DIR ?? join(homedir(), '.verbo-ade'),
    secret,
    socket: serverSocket(secret),
  };
}

/**
 * Toma o lock da pasta de configuração (`server.lock`, com o PID do dono) antes de mexer em qualquer
 * arquivo dela: um segundo processo não grava por cima. Sem ele, `needed` encerra; senão só avisa.
 */
function holdLock(env: Env, needed: boolean): boolean {
  const lock = new PidFileAdapter(join(folders(env).config, 'server.lock'));
  const held = lock.acquire();
  if (!held.ok && needed) fatal(held.error.message);
  if (!held.ok) process.stderr.write(`${held.error.message} Só leitura: nada é gravado.\n`);
  if (held.ok) process.once('exit', () => lock.release());
  return held.ok;
}

/** O que mais de um grupo de handlers usa: os repositórios das pastas e o cofre. */
function foundations(env: Env) {
  const { config, secret } = folders(env);
  const documents = new FsAdapter(secret);
  const secrets = new SealedFileAdapter(join(secret, 'secrets'), join(secret, 'vault.key'));
  const lifecycle = new NodeProcessAdapter({
    execPath: process.execPath,
    script: process.argv[1] ?? join(import.meta.dirname, 'server.js'),
    packageFile: join(import.meta.dirname, '..', '..', 'package.json'),
    electron: env.ELECTRON_RUN_AS_NODE !== undefined,
    appImage: env.APPIMAGE,
    env: { VERBO_PRIVATE_DIR: secret, VERBO_CONFIG_DIR: config },
  });
  const clock = new SystemAdapter();
  /** O disco inteiro, a partir da raiz: as `.verbo` dos projetos (e as imagens que o chat lê). */
  const disk = new FsAdapter(parse(homedir()).root);
  const git = new ExecFileAdapter(inheritedEnv());
  const people = new PeopleRepository(disk);
  const person = new PersonService(git);
  const mine = new MineService(person, people);
  const definitions = new DefinitionsRepository(new FsAdapter(config), disk);
  const turns = new TurnsRepository();
  const grants = new GrantsRepository(documents);
  const [first, second] = harnesses();
  const runtimes = new RuntimeService(first, second);
  return {
    config,
    documents,
    secrets,
    lifecycle,
    clock,
    disk,
    git,
    people,
    person,
    mine,
    definitions,
    runtimes,
    cast: new CastService(definitions, mine),
    guard: new GuardService(git),
    plans: new PlansRepository(new FsAdapter(config), disk),
    bindings: new BindingsRepository(documents),
    registry: new RegistryRepository(documents),
    identity: new IdentityRepository(documents, clock, lifecycle),
    turns,
    runs: new MetricsRunsRepository(documents, disk, new SystemAdapter(16)),
    metrics: new RecordsRepository(disk),
    pulls: new PullsRepository(documents),
    /**
     * As aprovações que as pessoas dão por branch (na pasta privada, fora do git): o pedido no chat,
     * o arquivo que os evals e as baterias da branch leem e o que os agentes nela sabem.
     */
    approvals: {
      tools: new ApprovalToolsService(turns, new ScopeService(git, person), clock, grants),
      expose: new ExposeService(git, grants),
      authority: new AuthorityService(git, grants),
    },
    /**
     * Os trabalhos que sobem com o servidor (no boot, sem interface) e param com ele: a retomada dos
     * turnos interrompidos, e é aqui que as rotinas e os agendamentos vão entrar.
     */
    jobs: [] as Job[],
  };
}

type Foundations = ReturnType<typeof foundations>;

/**
 * As ferramentas dos chats que vêm de outros módulos: os testes, a cópia das tarefas e a bancada (o
 * GitHub e o navegador embutido).
 */
interface Workbench {
  readonly tests: TestToolsService;
  readonly pick: PickSandboxService;
  /** A cópia da tarefa delegada: a de quem delega (inclusive a worktree em que a pessoa itera) ou uma nova. */
  readonly workplace: WorkplaceService;
  /** A worktree que o chat criou para iterar (a cópia em que os subagentes dele trabalham). */
  readonly own: OwnService;
  /** Uma cópia de trabalho nova num projeto (a de cada execução de um gatilho). */
  readonly assign: AssignService;
  readonly bench: BenchService;
  readonly evals: EvalsService;
}

function connectionHandlers(base: Foundations, workbench: Workbench): Handler[] {
  const { documents, secrets, definitions, bindings, registry, runtimes } = base;
  const mcps = new McpsRepository(secrets);
  const accounts = new AccountService(registry, secrets, documents, mcps);
  const logins = new LoginsRepository();
  const config = new FsAdapter(base.config);
  const layout = new LayoutRepository(config);
  const composer = new ComposerRepository(config, documents);
  const status = new StatusService(accounts, runtimes, registry);
  return [
    ...chatHandlers(base, { accounts, runtimes }, workbench),
    new ListConnectionsHandler(new ListConnectionsService(registry)),
    new HarnessesHandler(new HarnessesService(runtimes)),
    new AddHandler(new AddService(registry, secrets, documents, runtimes)),
    new RemoveConnectionHandler(
      new RemoveConnectionService(registry, secrets, documents, bindings),
    ),
    new LoginHandler(new LoginService(accounts, runtimes, logins)),
    new AnswerHandler(new AnswerService(logins)),
    new FinishHandler(new FinishService(logins, status)),
    new CancelHandler(new CancelService(logins)),
    new StatusHandler(status),
    new TestHandler(new TestService(accounts, runtimes)),
    new UsageHandler(new UsageService(registry, accounts, runtimes)),
    new McpsHandler(new McpsService(registry, mcps)),
    new ConfigureHandler(new ConfigureMcpService(registry, mcps)),
    new ToolsHandler(new ToolsService(accounts, runtimes)),
    new BindHandler(new BindService(definitions, registry, bindings)),
    new ValidateHandler(new ValidateService(layout, definitions, registry, bindings)),
    new AppearanceHandler(new AppearanceService(layout)),
    new ThemeHandler(new ThemeService(layout)),
    new IconsHandler(new IconsService(layout)),
    new PacksHandler(new PacksService(layout)),
    new FontHandler(new FontService(layout)),
    new LanguageHandler(new LanguageService(layout)),
    new ComposerHandler(new ComposerService(composer)),
    new RememberHandler(new RememberService(composer, runtimes)),
  ];
}

/**
 * Os chats (livres, com um agente ou com uma sala): o histórico em `~/.verbo-ade/chats` (só a saída
 * dos comandos fica fora do git) e a conta de cada chat na pasta privada. Todo provedor grava pelo
 * mesmo `RecordService`. Os turnos vivem no servidor: continuam com a interface fechada.
 */
function chatHandlers(
  base: Foundations,
  { accounts, runtimes }: { readonly accounts: AccountService; readonly runtimes: RuntimeService },
  workbench: Workbench,
): Handler[] {
  const { documents, definitions, plans, turns, clock, cast, registry, runs } = base;
  const config = new FsAdapter(base.config);
  const transcripts = new TranscriptsRepository(config);
  const links = new LinksRepository(documents);
  const record = new RecordService(
    transcripts,
    new IgnoreRepository(config),
    clock,
    new PicturesService(transcripts, base.disk, clock),
  );
  const resolve = new ResolveService(
    transcripts,
    links,
    accounts,
    new RetargetService(transcripts, links, registry, clock),
  );
  const seats = new SeatService(base.bindings, registry, base.mine);
  const lineup = new LineupService(plans, registry, cast, seats);
  const create = new CreateChatService(transcripts, links, clock, lineup);
  const reach = new ReachService(definitions, plans, transcripts);
  const rounds = new RoundsService(definitions, workbench.evals, transcripts, clock);
  const tasks = new TaskService(runs, rounds, runtimes);
  const member = new MemberService(cast, base.approvals.authority);
  const brief = new BriefService(
    resolve,
    new LeadService(plans, member, runtimes),
    new ChatToolsService(
      new DelegateService(
        reach,
        new HandoffService(create, workbench.workplace, base.guard, transcripts),
        rounds,
        tasks,
      ),
      workbench.tests,
      new AidesService(
        new ContinueService(
          reach,
          transcripts,
          turns,
          new DispatchService(base.guard, rounds, tasks),
        ),
        new SubagentsService(
          new OfferService(registry, runtimes),
          new RecruitService(links, create, workbench.own, runtimes),
          transcripts,
          turns,
        ),
        base.approvals.tools,
      ),
      workbench.bench,
    ),
    member,
  );
  const queue = commandQueue(base.disk, base.clock);
  const converse = new ConverseService(runtimes, queue.gates);
  const send = new SendChatService(brief, spotting(record, transcripts, base), converse, turns);
  base.jobs.push(recoveryJob(new RecoverService(transcripts, turns, record, send), tasks, runs));
  return [
    ...triggering({ ...base, assign: workbench.assign, create, send, tasks, say }),
    new ListChatsHandler(new ListChatsService(transcripts, runs)),
    new CreateChatHandler(new OpenChatService(lineup, workbench.pick, create, runtimes)),
    new CallChatHandler(create),
    new ChatHistoryHandler(new ChatHistoryService(transcripts, links, turns)),
    new SendChatHandler(send, tasks),
    new StopChatHandler(new StopChatService(turns)),
    new AnswerChatHandler(new AnswerChatService(turns, runs)),
    new ActivityHandler(new ActivityService(turns)),
    new SeenHandler(new SeenService(turns)),
    ...shelfHandlers({ ...base, transcripts, specs: new SpecsRepository(config) }),
    new RemoveChatHandler(new RemoveChatService(transcripts, links, turns)),
    new ChatFileHandler(new ChatFileService(transcripts)),
    ...queue.handlers,
  ];
}

/**
 * A hospedagem do código desta máquina, o GitHub pelo `gh`: as contas, cada uma numa pasta da pasta
 * privada (`github/<id>`), que o `gh` usa como `GH_CONFIG_DIR`; o login é o fluxo de dispositivo,
 * pelo navegador da pessoa.
 */
function codeHostKit(base: Foundations) {
  const host = new GithubCliAdapter({ runner: new ChildProcessAdapter(), baseEnv: inheritedEnv() });
  return {
    accounts: new CodeHostAccountsRepository(base.documents, host),
    host,
    link: new MetricsLinkService(base.pulls, base.runs, base.metrics),
  };
}

function codeHostHandlers(base: Foundations, kit: ReturnType<typeof codeHostKit>): Handler[] {
  const { accounts, host } = kit;
  const flows = new FlowsRepository();
  return [
    new DescribeCodeHostHandler(new DescribeCodeHostService(host)),
    new ListCodeHostHandler(new ListCodeHostService(accounts)),
    new LoginCodeHostHandler(new LoginCodeHostService(accounts, host, flows, base.clock)),
    new FinishCodeHostHandler(new FinishCodeHostService(flows, host, accounts)),
    new CancelCodeHostHandler(new CancelCodeHostService(flows, accounts)),
    new RemoveCodeHostHandler(new RemoveCodeHostService(accounts)),
    new MetricsReportHandler(new ReportService(base.metrics)),
    new PullsHandler(new PullsService(base.pulls, base.metrics)),
    new PullHandler(new DetailsService(host, accounts, base.clock)),
  ];
}

function metricsJob(base: Foundations, gh: ReturnType<typeof codeHostKit>): Job {
  const projects = new OpenedRepository(base.documents);
  const sync = new SyncService(base.metrics, gh.host, gh.accounts, base.clock);
  const settle = new SettleService(base.pulls, base.runs, base.metrics);
  const stop = new AbortController();
  async function watch(): Promise<void> {
    if (stop.signal.aborted) return;
    // As execuções terminadas vão para o projeto; os PRs vinculados entram nas tarefas deles.
    for (const done of [base.runs.flush(), settle.execute()])
      if (!done.ok) say(`metrics: ${done.error.message}`);
    const opened = projects.all();
    for (const project of opened.ok ? opened.value : []) {
      if (stop.signal.aborted) return;
      const refreshed = await sync.execute(project, false, base.pulls.forProject(project));
      if (!refreshed.ok) say(`metrics: ${refreshed.error.message}`);
    }
    await base.clock.sleep(5 * 60_000);
    void watch();
  }
  return {
    name: 'metrics',
    start: () => {
      void watch();
      return Promise.resolve(ok('acompanhando os pull requests dos projetos abertos'));
    },
    stop: () => {
      stop.abort();
      return Promise.resolve(ok(''));
    },
  };
}

/**
 * Os projetos: repositórios git com a `.verbo` (os agentes e as salas deles passam pelos módulos de
 * agentes e salas), a lista dos abertos nesta máquina e o arquivo de cada pessoa em `.verbo/people/`.
 */
function projectHandlers(base: Foundations): Handler[] {
  const opened = new OpenedRepository(base.documents);
  const manifests = new ManifestsRepository(base.disk);
  const describe = new DescribeService(manifests, base.person);
  return [
    new ListProjectsHandler(new ListProjectsService(opened, describe)),
    new AddProjectHandler(new AddProjectService(base.git, manifests, opened, describe)),
    new RemoveProjectHandler(new RemoveProjectService(opened)),
    new MineHandler(base.mine),
    new ChooseHandler(new ChooseService(base.person, base.people, base.definitions, base.runtimes)),
    new PickHandler(new PickService(base.person, base.people, base.cast, base.registry)),
    new BranchesHandler(new BranchesService(base.git, manifests)),
    new BaseHandler(new BaseService(base.git, manifests, describe)),
  ];
}

/**
 * A fila de testes: cada pedido testa a foto do código de uma pasta numa vaga do projeto (uma
 * worktree reaproveitada, registrada como os sandboxes, com o mesmo isolamento), até `parallel` ao
 * mesmo tempo. Os agentes pedem pelas ferramentas `run_tests` e `test_run`.
 */
function testing(base: Foundations, kit: Kit) {
  const { records, recipes, docker } = kit;
  const runs = new RunsRepository();
  // A fila fica na pasta de configuração (`tests/<id>/`), como os chats: ela se recupera ao subir.
  const queue = new QueueRepository(new FsAdapter(base.config));
  const run = new RunService(runs, kit.supervisor, kit.ports);
  const prepare = new PrepareService(records, kit.plans, kit.lease, runs);
  const prime = new PrimeService(base.git, records, run);
  const provision = new ProvisionService(prepare, staging(base, kit, runs), prime, recipes);
  const finish = new FinishTestsService(queue, base.git, base.clock, runs);
  const suite = new SuiteService(runs, kit.supervisor, base.clock);
  const battery = new BatteryService(suite, queue, docker, base.approvals.expose);
  const slots = new SlotService(base.git, kit.copies, records, base.clock);
  const execute = new ExecuteService(slots, provision, battery, finish);
  const pump = new PumpService(queue, recipes, execute, base.clock);
  const request = new RequestService(
    new EnqueueService(base.git, recipes, queue, base.clock),
    pump,
    queue,
    new LineageService(records, new ManifestsRepository(base.disk), base.git),
  );
  const locate = new LocateService(records);
  const cancel = new CancelTestsService(queue, runs, locate, finish);
  const board = new ListTestsService(queue, recipes);
  const recover = new RecoverTestsService(queue, records, docker, pump);
  const halt = new HaltService(queue, runs, locate);
  base.jobs.push({
    name: 'tests',
    start: async () => {
      const recovered = await recover.execute();
      if (!recovered.ok) return recovered;
      const { requeued, cancelled } = recovered.value;
      const said = `${String(requeued.length)} execução(ões) de volta à fila, ${String(cancelled.length)} cancelada(s)`;
      return ok(said);
    },
    stop: async () => {
      // O que roda é parado e volta para a fila quando o servidor subir de novo.
      const halted = await halt.execute();
      return ok(`${String(halted.length)} execução(ões) de testes interrompida(s)`);
    },
  });
  const follow = new FollowService(new WaitService(queue), cancel, queue);
  return {
    tools: new TestToolsService(request, follow, board, base.git),
    check: new CheckService(request, new WaitService(queue)),
    handlers: [
      new ListTestsHandler(board),
      new RunTestsHandler(request),
      new CancelTestsHandler(cancel),
      new TestLogHandler(new TestLogService(queue, runs, locate)),
    ],
  };
}

/**
 * O navegador embutido: ele mora na interface, e os agentes o pilotam pelo revezamento (a interface
 * espera os pedidos e devolve as respostas). As ferramentas dele entram nos chats enquanto uma
 * interface o oferece.
 */
function browsing(base: Foundations) {
  const relay = new RelayRepository(base.clock);
  return {
    tools: new BrowserToolsService(relay, new DriveService(relay, base.clock)),
    handlers: [
      new WaitBrowserHandler(new WaitBrowserService(relay)),
      new AnswerBrowserHandler(new AnswerBrowserService(relay)),
    ],
  };
}

/** O próprio servidor: como ele está, reiniciar e o quanto a máquina dele gasta. */
function hostHandlers(base: Foundations, info: IdentityService) {
  return [
    new HostStatusHandler(new HostStatusService(info, base.turns)),
    new RestartHandler(new RestartService(base.turns, base.lifecycle)),
    new MachineUsageHandler(new MachineUsageService(new TreeAdapter(processTree))),
  ];
}

/** A montagem do servidor: o único lugar que cria adapters, repositórios, services e handlers. */
async function serve(env: Env): Promise<void> {
  holdLock(env, true);
  const base = foundations(env);
  // A impressão do código fica a de agora: depois de uma atualização, a interface vê a diferença.
  base.lifecycle.identity();
  const transport = new WebsocketAdapter();
  const info = new IdentityService(base.identity, base.lifecycle);
  const kit = sandboxKit(base, folders(env).secret, containersConfig());
  const tests = testing(base, kit);
  const gh = codeHostKit(base);
  const browser = browsing(base);
  const sandboxes = sandboxing(base, kit);
  const history = new TranscriptsRepository(new FsAdapter(base.config));
  const rename = new RenameService(kit.records, base.git, history);
  // A cópia de trabalho de cada tarefa que a pessoa delega num projeto: um sandbox da tarefa.
  const assign = new AssignService(
    base.git,
    new BranchesService(base.git, new ManifestsRepository(base.disk)),
    new CheckoutService(base.git, kit.copies, base.clock),
    kit.records,
  );
  const own = new OwnService(kit.records);
  // A worktree que o agente cria para iterar com a pessoa: daí em diante, uma tarefa de iteração.
  const iterate = new IterateService(assign, own, base.runs, base.runtimes);
  const handlers: Handler[] = [
    new ListAgentsHandler(new ListAgentsService(base.definitions)),
    new GetAgentHandler(new GetAgentService(base.definitions)),
    new ScriptsHandler(new ScriptsService(base.definitions)),
    new SaveAgentHandler(new SaveAgentService(base.definitions, base.runtimes)),
    new RemoveAgentHandler(new RemoveAgentService(base.definitions, base.bindings)),
    new ListRoomsHandler(new ListRoomsService(base.plans)),
    new SaveRoomHandler(new SaveRoomService(base.plans, base.definitions)),
    new RemoveRoomHandler(new RemoveRoomService(base.plans)),
    ...projectHandlers(base),
    ...codeHostHandlers(base, gh),
    ...sandboxes.handlers,
    ...tests.handlers,
    ...browser.handlers,
    ...connectionHandlers(base, {
      tests: tests.tools,
      pick: new PickSandboxService(kit.records, base.git, assign),
      workplace: new WorkplaceService(assign, own),
      own,
      assign,
      bench: new BenchService(
        new CodeHostToolsService(gh.accounts, gh.host, rename, gh.link),
        browser.tools,
        new ToolboxService(sandboxes.tools, sandboxes.containers, iterate),
        dossier(history, new SpecsRepository(new FsAdapter(base.config)), base.clock),
      ),
      evals: new EvalsService(
        base.definitions,
        kit.supervisor,
        tests.check,
        new GroundService(base.guard, base.approvals.expose),
      ),
    }),
    ...hostHandlers(base, info),
  ];
  base.jobs.push(metricsJob(base, gh));
  const served = await new ServeService(transport, base.identity).execute(
    handlers,
    { info: () => info.execute() },
    folders(env).socket,
  );
  if (!served.ok) fatal(served.error.message);
  say(`Verbo ADE server: ${served.value}`);
  const started = await Promise.all(base.jobs.map((job) => job.start()));
  started.forEach((result, index) =>
    say(`${base.jobs[index]?.name ?? 'job'}: ${result.ok ? result.value : result.error.message}`),
  );
  const stop = async (): Promise<void> => {
    await Promise.all(base.jobs.map((job) => job.stop()));
    await transport.close();
    process.exit(0);
  };
  process.once('SIGTERM', () => void stop());
  process.once('SIGINT', () => void stop());
}

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

function fatal(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function manageService(env: Env, command: 'install' | 'uninstall'): void {
  const services = systemService(homedir());
  if (services === null) fatal(`Sem serviço do sistema para ${process.platform}.`);
  const result =
    command === 'install'
      ? new InstallService(services, foundations(env).lifecycle).execute()
      : new UninstallService(services).execute();
  if (!result.ok) fatal(result.error.message);
  say(`Serviço ${command === 'install' ? 'instalado' : 'removido'}: ${result.value}`);
}

/**
 * O relatório de métricas de um projeto. Com o servidor rodando (ele tem o lock), o CLI só lê: a
 * observação nova (`--refresh`) e o acerto das execuções gravam, e ficam com o servidor.
 */
async function metrics(env: Env, args: readonly string[]): Promise<void> {
  const paths = args.filter((arg) => arg !== '--refresh');
  if (paths.length > 1) fatal('Use metrics [pasta-do-projeto] [--refresh].');
  const project = absolutePath(paths[0] ?? '.');
  const held = holdLock(env, args.includes('--refresh'));
  const base = foundations(env);
  if (args.includes('--refresh')) await refreshMetrics(base, project);
  const settled = held ? new SettleService(base.pulls, base.runs, base.metrics).execute() : ok(0);
  if (!settled.ok) fatal(settled.error.message);
  const report = new ReportService(base.metrics).execute(project);
  if (!report.ok) fatal(report.error.message);
  say(JSON.stringify(report.value, null, 2));
}

/** A observação nova dos PRs do projeto, pelo code-host. */
async function refreshMetrics(base: Foundations, project: string): Promise<void> {
  const gh = codeHostKit(base);
  const sync = new SyncService(base.metrics, gh.host, gh.accounts, base.clock);
  const refreshed = await sync.execute(project, true, base.pulls.forProject(project));
  if (!refreshed.ok) fatal(refreshed.error.message);
  if (refreshed.value.unavailable.length > 0)
    process.stderr.write(`Sem observação nova para: ${refreshed.value.unavailable.join(', ')}\n`);
}

/** Um shell da conta que não é shell de verdade: sem ele, o ambiente fica o herdado. */
const NO_SHELL = /(?:nologin|false)$/;

/**
 * O ambiente do shell da pessoa, antes de montar o servidor: aberto pelo atalho da área de trabalho
 * ou como serviço do sistema, ele não herda o PATH que os arquivos do shell montam, e um `pnpm` do
 * asdf num setup de sandbox saía com 127. Um shell que demora ou falha deixa o ambiente herdado.
 */
function adoptLoginShell(): void {
  if (process.platform === 'win32') return;
  const { shell } = userInfo();
  if (!shell || NO_SHELL.test(shell)) return;
  // Um arquivo do shell que falha depois de o ambiente sair não o perde: vale o que foi impresso.
  const run = spawnSync(shell, shellEnvArgs(process.execPath), {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 10_000,
  });
  const changed = adoptShellEnv(run.stdout ?? '');
  if (changed.length > 0) return say(`Ambiente do shell (${shell}): ${changed.join(', ')}`);
  if (run.error) process.stderr.write(`Sem o ambiente do shell (${shell}): ${run.error.message}\n`);
}

/** A linha de comando: `serve` (o padrão), `install`, `uninstall`, `metrics` e `containers`. */
function main(): void {
  // O launcher dos sandboxes: os argumentos vão inteiros ao docker (até os que terminam em .js).
  if (process.argv[2] === 'containers')
    return void relayContainers(process.argv.slice(3), readEnv());
  const env = readEnv();
  const args = process.argv.slice(1).filter((arg) => !arg.endsWith('.js'));
  const [command = 'serve', ...rest] = args;
  if (command === 'serve' || command === 'metrics') adoptLoginShell();
  if (command === 'serve') return void serve(env);
  if (command === 'install' || command === 'uninstall') return manageService(env, command);
  if (command === 'metrics') return void metrics(env, rest);
  fatal(`Comando desconhecido: ${command}. Use serve, install, uninstall ou metrics.`);
}

main();
