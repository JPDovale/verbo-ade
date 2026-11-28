import { query } from '@anthropic-ai/claude-agent-sdk';
import { Codex } from '@openai/codex-sdk';
import { homedir, tmpdir, userInfo } from 'node:os';
import { join, parse } from 'node:path';
import { GetHandler as GetAgentHandler } from './modules/agents/handlers/get.handler';
import { ListHandler as ListAgentsHandler } from './modules/agents/handlers/list.handler';
import { RemoveHandler as RemoveAgentHandler } from './modules/agents/handlers/remove.handler';
import { SaveHandler as SaveAgentHandler } from './modules/agents/handlers/save.handler';
import { DefinitionsRepository } from './modules/agents/repositories/definitions.repository';
import { GetService as GetAgentService } from './modules/agents/services/get.service';
import { ListService as ListAgentsService } from './modules/agents/services/list.service';
import { RemoveService as RemoveAgentService } from './modules/agents/services/remove.service';
import { SaveService as SaveAgentService } from './modules/agents/services/save.service';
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
import { SendService as SendChatService } from './modules/chats/services/send.service';
import { StopService as StopChatService } from './modules/chats/services/stop.service';
import { AnswerService as AnswerChatService } from './modules/chats/services/answer.service';
import { ActivityService } from './modules/chats/services/activity.service';
import { BriefService } from './modules/chats/services/brief.service';
import { CancelHandler as CancelGithubHandler } from './modules/github/handlers/cancel.handler';
import { FinishHandler as FinishGithubHandler } from './modules/github/handlers/finish.handler';
import { ListHandler as ListGithubHandler } from './modules/github/handlers/list.handler';
import { LoginHandler as LoginGithubHandler } from './modules/github/handlers/login.handler';
import { RemoveHandler as RemoveGithubHandler } from './modules/github/handlers/remove.handler';
import { AccountsRepository as GithubAccountsRepository } from './modules/github/repositories/accounts.repository';
import { FlowsRepository } from './modules/github/repositories/flows.repository';
import { CancelService as CancelGithubService } from './modules/github/services/cancel.service';
import { FinishService as FinishGithubService } from './modules/github/services/finish.service';
import { ListService as ListGithubService } from './modules/github/services/list.service';
import { LoginService as LoginGithubService } from './modules/github/services/login.service';
import { RemoveService as RemoveGithubService } from './modules/github/services/remove.service';
import { ToolsService as GithubToolsService } from './modules/github/services/tools.service';
import { CliAdapter as GhAdapter } from './shared/providers/github/adapters/cli.adapter';
import { ContinueService } from './modules/chats/services/continue.service';
import { DelegateService } from './modules/chats/services/delegate.service';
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
import { LoginService } from './modules/connections/services/login.service';
import { McpsService } from './modules/connections/services/mcps.service';
import { RemoveService as RemoveConnectionService } from './modules/connections/services/remove.service';
import { RuntimeService } from './modules/connections/services/runtime.service';
import { StatusService } from './modules/connections/services/status.service';
import { TestService } from './modules/connections/services/test.service';
import { ToolsService } from './modules/connections/services/tools.service';
import { UsageService } from './modules/connections/services/usage.service';
import { ListHandler as ListDevicesHandler } from './modules/devices/handlers/list.handler';
import { PairHandler } from './modules/devices/handlers/pair.handler';
import { RevokeHandler } from './modules/devices/handlers/revoke.handler';
import { CodesRepository } from './modules/devices/repositories/codes.repository';
import { PairedRepository } from './modules/devices/repositories/paired.repository';
import { AuthorizeService } from './modules/devices/services/authorize.service';
import { ClaimService } from './modules/devices/services/claim.service';
import { CodeService } from './modules/devices/services/code.service';
import { ListService as ListDevicesService } from './modules/devices/services/list.service';
import { RevokeService } from './modules/devices/services/revoke.service';
import { NetworkHandler } from './modules/host/handlers/network.handler';
import { RestartHandler } from './modules/host/handlers/restart.handler';
import { StatusHandler as HostStatusHandler } from './modules/host/handlers/status.handler';
import { IdentityRepository } from './modules/host/repositories/identity.repository';
import { ConfigureService as ConfigureHostService } from './modules/host/services/configure.service';
import { IdentityService } from './modules/host/services/identity.service';
import { InstallService } from './modules/host/services/install.service';
import { NetworkService } from './modules/host/services/network.service';
import { RestartService } from './modules/host/services/restart.service';
import { ServeService } from './modules/host/services/serve.service';
import { StatusService as HostStatusService } from './modules/host/services/status.service';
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
import { CreateHandler as CreateSandboxHandler } from './modules/sandboxes/handlers/create.handler';
import { ListHandler as ListSandboxesHandler } from './modules/sandboxes/handlers/list.handler';
import { LogHandler as SandboxLogHandler } from './modules/sandboxes/handlers/log.handler';
import { RecipeHandler } from './modules/sandboxes/handlers/recipe.handler';
import { RemoveHandler as RemoveSandboxHandler } from './modules/sandboxes/handlers/remove.handler';
import { SaveHandler as SaveRecipeHandler } from './modules/sandboxes/handlers/save.handler';
import { StartHandler as StartSandboxHandler } from './modules/sandboxes/handlers/start.handler';
import { StopHandler as StopSandboxHandler } from './modules/sandboxes/handlers/stop.handler';
import { RecipesRepository } from './modules/sandboxes/repositories/recipes.repository';
import { RecordsRepository } from './modules/sandboxes/repositories/records.repository';
import { RunsRepository } from './modules/sandboxes/repositories/runs.repository';
import { AssignService } from './modules/sandboxes/services/assign.service';
import { CheckoutService } from './modules/sandboxes/services/checkout.service';
import { CopyService } from './modules/sandboxes/services/copy.service';
import { CreateService as CreateSandboxService } from './modules/sandboxes/services/create.service';
import { RegisterService } from './modules/sandboxes/services/register.service';
import { DiscardService } from './modules/sandboxes/services/discard.service';
import { LaunchService } from './modules/sandboxes/services/launch.service';
import { LeaseService } from './modules/sandboxes/services/lease.service';
import { ListService as ListSandboxesService } from './modules/sandboxes/services/list.service';
import { LogService as SandboxLogService } from './modules/sandboxes/services/log.service';
import { IsolateService } from './modules/sandboxes/services/isolate.service';
import { PlanService } from './modules/sandboxes/services/plan.service';
import { PrepareService } from './modules/sandboxes/services/prepare.service';
import { RecipeService } from './modules/sandboxes/services/recipe.service';
import { RemoveService as RemoveSandboxService } from './modules/sandboxes/services/remove.service';
import { RunService } from './modules/sandboxes/services/run.service';
import { SaveService as SaveRecipeService } from './modules/sandboxes/services/save.service';
import { ShutdownService } from './modules/sandboxes/services/shutdown.service';
import { StageService } from './modules/sandboxes/services/stage.service';
import { StartService as StartSandboxService } from './modules/sandboxes/services/start.service';
import { StopService as StopSandboxService } from './modules/sandboxes/services/stop.service';
import { SuggestService } from './modules/sandboxes/services/suggest.service';
import { ViewService as SandboxViewService } from './modules/sandboxes/services/view.service';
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
import { ToolsService as SandboxToolsService } from './modules/sandboxes/services/tools.service';
import { LookService } from './modules/sandboxes/services/look.service';
import { RenameService } from './modules/sandboxes/services/rename.service';
import { ReadService } from './modules/chats/services/read.service';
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
import { inheritedEnv, readEnv, type Env } from './shared/config/env';
import type { Handler } from '../shared/kernel/handler';
import { ok } from '../shared/kernel/result';
import type { Job } from '../shared/kernel/job';
import { localSocket } from '../shared/kernel/socket';
import { SystemAdapter } from './shared/providers/clock/adapters/system.adapter';
import { AgentSdkAdapter } from './shared/providers/claude-code/adapters/agent-sdk.adapter';
import { OpenaiSdkAdapter } from './shared/providers/codex/adapters/openai-sdk.adapter';
import { YamlAdapter } from './shared/providers/compose/adapters/yaml.adapter';
import { CliAdapter } from './shared/providers/docker/adapters/cli.adapter';
import { FsAdapter } from './shared/providers/documents/adapters/fs.adapter';
import { ExecFileAdapter } from './shared/providers/git/adapters/exec-file.adapter';
import { NodeProcessAdapter } from './shared/providers/lifecycle/adapters/node-process.adapter';
import { HttpAdapter as McpHttpAdapter } from './shared/providers/mcp-host/adapters/http.adapter';
import { NetAdapter } from './shared/providers/ports/adapters/net.adapter';
import { ChildProcessAdapter } from './shared/providers/processes/adapters/child-process.adapter';
import { SealedFileAdapter } from './shared/providers/secrets/adapters/sealed-file.adapter';
import { OsServiceAdapter } from './shared/providers/services/adapters/os-service.adapter';
import { ChildProcessAdapter as SupervisorAdapter } from './shared/providers/supervisor/adapters/child-process.adapter';
import { WebsocketAdapter } from './shared/providers/transport/adapters/websocket.adapter';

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
    socket: localSocket({
      platform: process.platform,
      secret,
      tmp: tmpdir(),
      user: userInfo().username,
      uid: userInfo().uid,
    }),
  };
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
    cast: new CastService(definitions, mine),
    guard: new GuardService(git),
    plans: new PlansRepository(new FsAdapter(config), disk),
    bindings: new BindingsRepository(documents),
    registry: new RegistryRepository(documents),
    identity: new IdentityRepository(documents, clock, lifecycle),
    devices: new PairedRepository(documents, secrets),
    codes: new CodesRepository(documents),
    turns: new TurnsRepository(),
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
  readonly assign: AssignService;
  readonly bench: BenchService;
  readonly evals: EvalsService;
}

function connectionHandlers(base: Foundations, workbench: Workbench): Handler[] {
  const { documents, secrets, definitions, bindings, registry } = base;
  const runner = new ChildProcessAdapter();
  // As ferramentas do app chegam ao Codex por um servidor MCP do Verbo, nesta máquina.
  const host = new McpHttpAdapter();
  const runtimes = new RuntimeService(
    new AgentSdkAdapter({ baseEnv: inheritedEnv(), runner, query }),
    new OpenaiSdkAdapter({
      baseEnv: inheritedEnv(),
      runner,
      expose: (tools) => host.expose(tools),
      codex: (options) => new Codex(options),
    }),
  );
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
    new AddHandler(new AddService(registry, secrets, documents)),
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
    new FontHandler(new FontService(layout)),
    new LanguageHandler(new LanguageService(layout)),
    new ComposerHandler(new ComposerService(composer)),
    new RememberHandler(new RememberService(composer)),
  ];
}

/**
 * Os chats (livres, com um agente ou com uma sala): o histórico em `~/.verbo-ade/chats` (só a saída
 * dos comandos fica fora do git) e a conta de cada chat na pasta privada. Todo provedor grava pelo
 * mesmo `RecordService`. Os turnos vivem no servidor: continuam com a interface fechada.
 */
function chatHandlers(
  base: Foundations,
  connections: {
    readonly accounts: AccountService;
    readonly runtimes: RuntimeService;
  },
  workbench: Workbench,
): Handler[] {
  const { documents, definitions, plans, bindings, turns, clock, cast, mine, registry } = base;
  const { tests, assign } = workbench;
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
    connections.accounts,
    new RetargetService(transcripts, links, registry, clock),
  );
  const seats = new SeatService(bindings, registry, mine);
  const lineup = new LineupService(plans, registry, cast, seats);
  const create = new CreateChatService(transcripts, links, clock, lineup);
  const reach = new ReachService(definitions, plans, transcripts);
  const rounds = new RoundsService(definitions, workbench.evals, transcripts, clock);
  const brief = new BriefService(
    resolve,
    plans,
    new ChatToolsService(
      new DelegateService(
        reach,
        new HandoffService(create, assign, base.guard, transcripts),
        rounds,
      ),
      tests,
      new ContinueService(reach, transcripts, turns, new DispatchService(base.guard, rounds)),
      workbench.bench,
    ),
    cast,
  );
  const send = new SendChatService(brief, record, connections.runtimes, turns);
  const recover = new RecoverService(transcripts, turns, record, send);
  base.jobs.push({
    name: 'recover',
    start: () => {
      const recovered = recover.execute();
      if (!recovered.ok) return Promise.resolve(recovered);
      const { resumed, abandoned } = recovered.value;
      const said = `${String(resumed.length)} turno(s) retomado(s), ${String(abandoned.length)} encerrado(s)`;
      return Promise.resolve(ok(said));
    },
    stop: () => Promise.resolve(ok('')),
  });
  return [
    new ListChatsHandler(new ListChatsService(transcripts)),
    new CreateChatHandler(create),
    new CallChatHandler(create),
    new ChatHistoryHandler(new ChatHistoryService(transcripts, links, turns)),
    new SendChatHandler(send),
    new StopChatHandler(new StopChatService(turns)),
    new AnswerChatHandler(new AnswerChatService(turns)),
    new ActivityHandler(new ActivityService(turns)),
    new SeenHandler(new SeenService(turns)),
    new RemoveChatHandler(new RemoveChatService(transcripts, links, turns)),
    new ChatFileHandler(new ChatFileService(transcripts)),
  ];
}

/**
 * As contas do GitHub desta máquina: cada uma numa pasta da pasta privada (`github/<id>`), que o
 * `gh` usa como `GH_CONFIG_DIR`; o login é o fluxo de dispositivo, pelo navegador da pessoa.
 */
function githubKit(base: Foundations) {
  return {
    accounts: new GithubAccountsRepository(base.documents),
    github: new GhAdapter({ runner: new ChildProcessAdapter(), baseEnv: inheritedEnv() }),
  };
}

function githubHandlers(base: Foundations, kit: ReturnType<typeof githubKit>): Handler[] {
  const { accounts, github } = kit;
  const flows = new FlowsRepository();
  return [
    new ListGithubHandler(new ListGithubService(accounts)),
    new LoginGithubHandler(new LoginGithubService(accounts, github, flows, base.clock)),
    new FinishGithubHandler(new FinishGithubService(flows, github, accounts)),
    new CancelGithubHandler(new CancelGithubService(flows, accounts)),
    new RemoveGithubHandler(new RemoveGithubService(accounts)),
  ];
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
    new ChooseHandler(new ChooseService(base.person, base.people, base.definitions)),
    new PickHandler(new PickService(base.person, base.people, base.cast, base.registry)),
    new BranchesHandler(new BranchesService(base.git, manifests)),
    new BaseHandler(new BaseService(base.git, manifests, describe)),
  ];
}

/**
 * O que os sandboxes e a fila de testes dividem: os registros (as portas de um não vão para o
 * outro), a reserva de portas (uma fila só no servidor), as receitas, a pasta das cópias, o compose
 * e o docker.
 */
function sandboxKit(base: Foundations, env: Env) {
  const records = new RecordsRepository(base.documents);
  const recipes = new RecipesRepository(base.disk);
  const ports = new NetAdapter();
  const compose = new YamlAdapter();
  const docker = new CliAdapter();
  return {
    records,
    recipes,
    ports,
    compose,
    docker,
    supervisor: new SupervisorAdapter(inheritedEnv()),
    copies: new FsAdapter(join(folders(env).secret, '..', 'sandboxes')),
    lease: new LeaseService(records, ports, docker),
    plans: new PlanService(recipes, base.disk, compose),
  };
}

type Kit = ReturnType<typeof sandboxKit>;

/** Copiar os arquivos e isolar os composes, com a saída indo para os `runs` dados. */
function staging(base: Foundations, kit: Kit, runs: RunsRepository): StageService {
  const isolate = new IsolateService(base.disk, kit.compose, kit.docker);
  return new StageService(new CopyService(base.disk, runs), isolate);
}

/**
 * Os sandboxes: worktrees limpas dos projetos (na pasta `sandboxes`, ao lado da privada), cada uma
 * com portas só dela, onde a aplicação sobe como a receita do projeto manda. Quando o servidor sai,
 * as aplicações saem com ele. Os agentes sobem a da cópia da tarefa pelas ferramentas `sandbox_*`.
 */
function sandboxing(base: Foundations, kit: Kit) {
  const { records, recipes, docker, copies } = kit;
  const runs = new RunsRepository();
  const view = new SandboxViewService(runs);
  const run = new RunService(runs, kit.supervisor, kit.ports);
  const launch = new LaunchService(records, runs, staging(base, kit, runs), run);
  const prepare = new PrepareService(records, kit.plans, kit.lease, runs);
  const start = new StartSandboxService(prepare, launch, view);
  const stop = new StopSandboxService(records, runs, view, docker);
  const shutdown = new ShutdownService(runs, stop);
  base.jobs.push({
    name: 'sandboxes',
    start: () => Promise.resolve(ok('prontos')),
    stop: async () => {
      const stopped = await shutdown.execute();
      return stopped.ok ? ok(`${String(stopped.value.length)} sandbox(es) parado(s)`) : stopped;
    },
  });
  const discard = new DiscardService(base.git, copies, docker);
  const register = new RegisterService(records, base.git, copies, base.clock);
  const create = new CreateSandboxService(register, start, view);
  const look = new LookService(records, runs, view, kit.plans);
  const tools = new SandboxToolsService(look, create, stop, base.clock);
  const handlers: Handler[] = [
    new ListSandboxesHandler(new ListSandboxesService(records, view)),
    new CreateSandboxHandler(create),
    new StartSandboxHandler(start),
    new StopSandboxHandler(stop),
    new RemoveSandboxHandler(new RemoveSandboxService(records, runs, discard, stop)),
    new SandboxLogHandler(new SandboxLogService(records, runs)),
    new RecipeHandler(new RecipeService(recipes, new SuggestService(base.disk))),
    new SaveRecipeHandler(new SaveRecipeService(recipes)),
  ];
  return { tools, handlers };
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
  const battery = new BatteryService(suite, queue, docker);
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

/** O próprio servidor e as máquinas pareadas com ele. */
function hostHandlers(base: Foundations, transport: WebsocketAdapter, info: IdentityService) {
  const status = new HostStatusService(base.identity, info, base.turns);
  return [
    new HostStatusHandler(status),
    new RestartHandler(new RestartService(base.turns, base.lifecycle)),
    new NetworkHandler(new NetworkService(base.identity, transport, status)),
    new PairHandler(new CodeService(base.codes, base.clock)),
    new ListDevicesHandler(new ListDevicesService(base.devices)),
    new RevokeHandler(new RevokeService(base.devices)),
  ];
}

/** A montagem do servidor: o único lugar que cria adapters, repositórios, services e handlers. */
async function serve(env: Env): Promise<void> {
  const base = foundations(env);
  // A impressão do código fica a de agora: depois de uma atualização, a interface vê a diferença.
  base.lifecycle.identity();
  const transport = new WebsocketAdapter();
  const info = new IdentityService(base.identity, base.lifecycle);
  const kit = sandboxKit(base, env);
  const tests = testing(base, kit);
  const gh = githubKit(base);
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
  const handlers: Handler[] = [
    new ListAgentsHandler(new ListAgentsService(base.definitions)),
    new GetAgentHandler(new GetAgentService(base.definitions)),
    new ScriptsHandler(new ScriptsService(base.definitions)),
    new SaveAgentHandler(new SaveAgentService(base.definitions)),
    new RemoveAgentHandler(new RemoveAgentService(base.definitions, base.bindings)),
    new ListRoomsHandler(new ListRoomsService(base.plans)),
    new SaveRoomHandler(new SaveRoomService(base.plans, base.definitions)),
    new RemoveRoomHandler(new RemoveRoomService(base.plans)),
    ...projectHandlers(base),
    ...githubHandlers(base, gh),
    ...sandboxes.handlers,
    ...tests.handlers,
    ...browser.handlers,
    ...connectionHandlers(base, {
      tests: tests.tools,
      assign,
      bench: new BenchService(
        new GithubToolsService(gh.accounts, gh.github, rename),
        browser.tools,
        sandboxes.tools,
        new ReadService(history),
      ),
      evals: new EvalsService(base.definitions, kit.supervisor, tests.check, base.guard),
    }),
    ...hostHandlers(base, transport, info),
  ];
  const authorize = new AuthorizeService(base.devices, base.clock);
  const claim = new ClaimService(base.codes, base.devices, base.clock, new SystemAdapter(24));
  const served = await new ServeService(transport, base.identity).execute(
    handlers,
    {
      info: () => info.execute(),
      authorize: (token) => authorize.execute(token),
      pair: (code, device) => claim.execute(code, device),
    },
    folders(env).socket,
  );
  if (!served.ok) fatal(served.error.message);
  say(`Verbo ADE server: ${served.value.local} (rede: ${served.value.network})`);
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

/** `network <host> <porta> [--tls <cert> <chave>]` ou `network off`: grava, sem aplicar. */
function network(env: Env, args: readonly string[]): void {
  const base = foundations(env);
  const current = base.identity.current();
  if (!current.ok) fatal(current.error.message);
  const [host, port] = args;
  const tlsAt = args.indexOf('--tls');
  const tls =
    tlsAt === -1 ? undefined : { cert: args[tlsAt + 1] ?? '', key: args[tlsAt + 2] ?? '' };
  const wanted =
    host === 'off'
      ? { ...current.value.network, enabled: false }
      : { enabled: true, host: host ?? '', port: Number(port) };
  const saved = new ConfigureHostService(base.identity).execute(wanted, tls);
  if (!saved.ok) fatal(saved.error.message);
  say(
    `Acesso pela rede gravado (${host === 'off' ? 'desligado' : `${wanted.host}:${String(wanted.port)}`}): reinicie o servidor.`,
  );
}

/** O serviço do sistema desta máquina. */
function services(): OsServiceAdapter {
  return new OsServiceAdapter({
    platform: process.platform,
    home: homedir(),
    user: userInfo().username,
    uid: userInfo().uid,
  });
}

/** A linha de comando: `serve` (o padrão), `install`, `uninstall`, `pair` e `network`. */
function main(): void {
  const env = readEnv();
  const args = process.argv.slice(1).filter((arg) => !arg.endsWith('.js'));
  const [command = 'serve', ...rest] = args;
  const base = (): Foundations => foundations(env);
  if (command === 'serve') return void serve(env);
  if (command === 'install') {
    const installed = new InstallService(services(), base().lifecycle).execute();
    return installed.ok
      ? say(`Serviço instalado: ${installed.value}`)
      : fatal(installed.error.message);
  }
  if (command === 'uninstall') {
    const removed = new UninstallService(services()).execute();
    return removed.ok ? say(`Serviço removido: ${removed.value}`) : fatal(removed.error.message);
  }
  if (command === 'pair') {
    const code = new CodeService(base().codes, base().clock).execute();
    return code.ok
      ? say(
          `Código de pareamento: ${code.value.code} (vale por ${String(code.value.minutes)} minutos)`,
        )
      : fatal(code.error.message);
  }
  if (command === 'network') return network(env, rest);
  fatal(`Comando desconhecido: ${command}. Use serve, install, uninstall, pair ou network.`);
}

main();
