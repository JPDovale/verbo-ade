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
import { DelegateService } from './modules/chats/services/delegate.service';
import { LineupService } from './modules/chats/services/lineup.service';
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
import { ChooseHandler } from './modules/projects/handlers/choose.handler';
import { ListHandler as ListProjectsHandler } from './modules/projects/handlers/list.handler';
import { MineHandler } from './modules/projects/handlers/mine.handler';
import { RemoveHandler as RemoveProjectHandler } from './modules/projects/handlers/remove.handler';
import { ManifestsRepository } from './modules/projects/repositories/manifests.repository';
import { OpenedRepository } from './modules/projects/repositories/opened.repository';
import { PeopleRepository } from './modules/projects/repositories/people.repository';
import { AddService as AddProjectService } from './modules/projects/services/add.service';
import { CastService } from './modules/projects/services/cast.service';
import { ChooseService } from './modules/projects/services/choose.service';
import { DescribeService } from './modules/projects/services/describe.service';
import { ListService as ListProjectsService } from './modules/projects/services/list.service';
import { MineService } from './modules/projects/services/mine.service';
import { PersonService } from './modules/projects/services/person.service';
import { RemoveService as RemoveProjectService } from './modules/projects/services/remove.service';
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
import { FsAdapter } from './shared/providers/documents/adapters/fs.adapter';
import { ExecFileAdapter } from './shared/providers/git/adapters/exec-file.adapter';
import { NodeProcessAdapter } from './shared/providers/lifecycle/adapters/node-process.adapter';
import { ChildProcessAdapter } from './shared/providers/processes/adapters/child-process.adapter';
import { SealedFileAdapter } from './shared/providers/secrets/adapters/sealed-file.adapter';
import { OsServiceAdapter } from './shared/providers/services/adapters/os-service.adapter';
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
  const git = new ExecFileAdapter();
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
    plans: new PlansRepository(new FsAdapter(config), disk),
    bindings: new BindingsRepository(documents),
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

function connectionHandlers(base: Foundations): Handler[] {
  const { documents, secrets, definitions, bindings } = base;
  const registry = new RegistryRepository(documents);
  const runner = new ChildProcessAdapter();
  const runtimes = new RuntimeService(
    new AgentSdkAdapter({ baseEnv: inheritedEnv(), runner, query }),
    new OpenaiSdkAdapter({
      baseEnv: inheritedEnv(),
      runner,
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
    ...chatHandlers(base, { accounts, runtimes, registry }),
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
    readonly registry: RegistryRepository;
  },
): Handler[] {
  const { documents, definitions, plans, bindings, turns, clock, cast } = base;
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
    new RetargetService(transcripts, links, connections.registry, clock),
  );
  const create = new CreateChatService(
    transcripts,
    links,
    clock,
    new LineupService(plans, bindings, connections.registry, cast),
  );
  const brief = new BriefService(
    resolve,
    plans,
    new DelegateService(definitions, plans, create, transcripts),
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
      return Promise.resolve(
        ok(
          `${String(resumed.length)} turno(s) retomado(s), ${String(abandoned.length)} encerrado(s)`,
        ),
      );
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
  ];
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
  const handlers: Handler[] = [
    new ListAgentsHandler(new ListAgentsService(base.definitions)),
    new GetAgentHandler(new GetAgentService(base.definitions)),
    new SaveAgentHandler(new SaveAgentService(base.definitions)),
    new RemoveAgentHandler(new RemoveAgentService(base.definitions, base.bindings)),
    new ListRoomsHandler(new ListRoomsService(base.plans)),
    new SaveRoomHandler(new SaveRoomService(base.plans, base.definitions)),
    new RemoveRoomHandler(new RemoveRoomService(base.plans)),
    ...projectHandlers(base),
    ...connectionHandlers(base),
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
