import { query } from '@anthropic-ai/claude-agent-sdk';
import { Codex } from '@openai/codex-sdk';
import { app, BrowserWindow, ipcMain, safeStorage, shell } from 'electron';
import { homedir } from 'node:os';
import { join, parse } from 'node:path';
import { electronApp, is, optimizer } from '@electron-toolkit/utils';
import icon from '../../resources/icon.png?asset';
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
import { LineupService } from './modules/chats/services/lineup.service';
import { SeenService } from './modules/chats/services/seen.service';
import { AddHandler } from './modules/connections/handlers/add.handler';
import { ListHandler as ListRoomsHandler } from './modules/rooms/handlers/list.handler';
import { RemoveHandler as RemoveRoomHandler } from './modules/rooms/handlers/remove.handler';
import { SaveHandler as SaveRoomHandler } from './modules/rooms/handlers/save.handler';
import { PlansRepository } from './modules/rooms/repositories/plans.repository';
import { ListService as ListRoomsService } from './modules/rooms/services/list.service';
import { RemoveService as RemoveRoomService } from './modules/rooms/services/remove.service';
import { SaveService as SaveRoomService } from './modules/rooms/services/save.service';
import { AnswerHandler } from './modules/connections/handlers/answer.handler';
import { BindHandler } from './modules/connections/handlers/bind.handler';
import { CancelHandler } from './modules/connections/handlers/cancel.handler';
import { FinishHandler } from './modules/connections/handlers/finish.handler';
import { ListHandler as ListConnectionsHandler } from './modules/connections/handlers/list.handler';
import { LoginHandler } from './modules/connections/handlers/login.handler';
import { RemoveHandler as RemoveConnectionHandler } from './modules/connections/handlers/remove.handler';
import { StatusHandler } from './modules/connections/handlers/status.handler';
import { TestHandler } from './modules/connections/handlers/test.handler';
import { UsageHandler } from './modules/connections/handlers/usage.handler';
import { BindingsRepository } from './modules/connections/repositories/bindings.repository';
import { LoginsRepository } from './modules/connections/repositories/logins.repository';
import { RegistryRepository } from './modules/connections/repositories/registry.repository';
import { AccountService } from './modules/connections/services/account.service';
import { McpsRepository } from './modules/connections/repositories/mcps.repository';
import { McpsHandler } from './modules/connections/handlers/mcps.handler';
import { ConfigureHandler } from './modules/connections/handlers/configure.handler';
import { ToolsHandler } from './modules/connections/handlers/tools.handler';
import { McpsService } from './modules/connections/services/mcps.service';
import { ConfigureService } from './modules/connections/services/configure.service';
import { ToolsService } from './modules/connections/services/tools.service';
import { AddService } from './modules/connections/services/add.service';
import { AnswerService } from './modules/connections/services/answer.service';
import { BindService } from './modules/connections/services/bind.service';
import { CancelService } from './modules/connections/services/cancel.service';
import { FinishService } from './modules/connections/services/finish.service';
import { ListService as ListConnectionsService } from './modules/connections/services/list.service';
import { LoginService } from './modules/connections/services/login.service';
import { RemoveService as RemoveConnectionService } from './modules/connections/services/remove.service';
import { RuntimeService } from './modules/connections/services/runtime.service';
import { StatusService } from './modules/connections/services/status.service';
import { TestService } from './modules/connections/services/test.service';
import { UsageService } from './modules/connections/services/usage.service';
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
import { VersionsHandler } from './modules/system/handlers/versions.handler';
import { CloseHandler } from './modules/window/handlers/close.handler';
import { MaximizeHandler } from './modules/window/handlers/maximize.handler';
import { MinimizeHandler } from './modules/window/handlers/minimize.handler';
import { StateHandler } from './modules/window/handlers/state.handler';
import { ControlService } from './modules/window/services/control.service';
import { StateService } from './modules/window/services/state.service';
import { VersionsService } from './modules/system/services/versions.service';
import { inheritedEnv, readEnv } from './shared/config/env';
import type { Handler } from './shared/ipc/handler';
import { SystemAdapter } from './shared/providers/clock/adapters/system.adapter';
import { AgentSdkAdapter } from './shared/providers/claude-code/adapters/agent-sdk.adapter';
import { OpenaiSdkAdapter } from './shared/providers/codex/adapters/openai-sdk.adapter';
import { FsAdapter } from './shared/providers/documents/adapters/fs.adapter';
import { ElectronAdapter } from './shared/providers/ipc/adapters/electron.adapter';
import { ChildProcessAdapter } from './shared/providers/processes/adapters/child-process.adapter';
import { ProcessAdapter } from './shared/providers/runtime/adapters/process.adapter';
import { SafeStorageAdapter } from './shared/providers/secrets/adapters/safe-storage.adapter';
import { BrowserAdapter } from './shared/providers/window/adapters/browser.adapter';

/**
 * As duas pastas do usuário: a de configuração (`~/.verbo-ade`, só o que pode ser versionado) e a
 * privada (contas, credenciais e as pastas isoladas de cada conta), fora dela.
 */
function folders(): { config: string; secret: string } {
  return {
    config: join(homedir(), '.verbo-ade'),
    secret: join(app.getPath('userData'), 'private'),
  };
}

/** O chaveiro do sistema; no Linux sem chaveiro, o Electron só ofusca: aí a chave não é salva. */
const cipher = {
  isEncryptionAvailable: () =>
    safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'),
  encryptString: (value: string) => safeStorage.encryptString(value),
  decryptString: (encrypted: Buffer) => safeStorage.decryptString(encrypted),
};

function connectionHandlers(
  definitions: DefinitionsRepository,
  plans: PlansRepository,
  secret: string,
): Handler[] {
  const documents = new FsAdapter(secret);
  const secrets = new SafeStorageAdapter(cipher, join(secret, 'secrets'));
  const registry = new RegistryRepository(documents);
  const bindings = new BindingsRepository(documents);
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
  const config = new FsAdapter(folders().config);
  const layout = new LayoutRepository(config);
  const composer = new ComposerRepository(config, documents);
  const status = new StatusService(accounts, runtimes, registry);
  return [
    ...chatHandlers({ accounts, runtimes, registry, documents, definitions, plans, bindings }),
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
    new ConfigureHandler(new ConfigureService(registry, mcps)),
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
 * Os chats (livres, com um agente ou com uma sala): o histórico em `~/.verbo-ade/chats` (só a saída dos comandos fica fora do git)
 * e a conta de cada chat na pasta privada. Todo provedor grava pelo mesmo `RecordService`.
 */
function chatHandlers(connections: {
  readonly accounts: AccountService;
  readonly runtimes: RuntimeService;
  readonly registry: RegistryRepository;
  readonly documents: FsAdapter;
  readonly definitions: DefinitionsRepository;
  readonly plans: PlansRepository;
  readonly bindings: BindingsRepository;
}): Handler[] {
  const config = new FsAdapter(folders().config);
  const transcripts = new TranscriptsRepository(config);
  const links = new LinksRepository(connections.documents);
  const turns = new TurnsRepository();
  const clock = new SystemAdapter();
  const record = new RecordService(
    transcripts,
    new IgnoreRepository(config),
    clock,
    new PicturesService(transcripts, new FsAdapter(parse(homedir()).root), clock),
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
    new LineupService(
      connections.definitions,
      connections.plans,
      connections.bindings,
      connections.registry,
    ),
  );
  const brief = new BriefService(resolve, connections.definitions, connections.plans, create);
  return [
    new ListChatsHandler(new ListChatsService(transcripts)),
    new CreateChatHandler(create),
    new CallChatHandler(create),
    new ChatHistoryHandler(new ChatHistoryService(transcripts, links, turns)),
    new SendChatHandler(new SendChatService(brief, record, connections.runtimes, turns)),
    new StopChatHandler(new StopChatService(turns)),
    new AnswerChatHandler(new AnswerChatService(turns)),
    new ActivityHandler(new ActivityService(turns)),
    new SeenHandler(new SeenService(turns)),
    new RemoveChatHandler(new RemoveChatService(transcripts, links, turns)),
    new ChatFileHandler(new ChatFileService(transcripts)),
  ];
}

/** Os botões da barra de título: a janela em foco, ou a principal. */
function windowHandlers(): Handler[] {
  const window = new BrowserAdapter({
    current: () => BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0],
  });
  const control = new ControlService(window);
  return [
    new MinimizeHandler(control),
    new MaximizeHandler(control),
    new CloseHandler(control),
    new StateHandler(new StateService(window)),
  ];
}

/** A montagem: o único lugar que cria adapters, repositórios, services e handlers (VERBO-S007). */
function serveIpc(): void {
  const { config, secret } = folders();
  const definitions = new DefinitionsRepository(new FsAdapter(config));
  const plans = new PlansRepository(new FsAdapter(config));
  const bindings = new BindingsRepository(new FsAdapter(secret));
  const ipc = new ElectronAdapter(ipcMain);
  const served = ipc.serve([
    new VersionsHandler(new VersionsService(new ProcessAdapter(process.versions))),
    new ListAgentsHandler(new ListAgentsService(definitions)),
    new GetAgentHandler(new GetAgentService(definitions)),
    new SaveAgentHandler(new SaveAgentService(definitions)),
    new RemoveAgentHandler(new RemoveAgentService(definitions, bindings)),
    new ListRoomsHandler(new ListRoomsService(plans)),
    new SaveRoomHandler(new SaveRoomService(plans, definitions)),
    new RemoveRoomHandler(new RemoveRoomService(plans)),
    ...connectionHandlers(definitions, plans, secret),
    ...windowHandlers(),
  ]);
  if (!served.ok) throw new Error(served.error.message);
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 720,
    minHeight: 480,
    show: false,
    // A barra de título é do próprio app (o shell do renderer), com os seus botões.
    frame: false,
    backgroundColor: '#070708',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.mjs'),
      sandbox: false,
    },
  });
  window.on('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url);
    return { action: 'deny' };
  });
  const rendererUrl = readEnv().ELECTRON_RENDERER_URL;
  if (is.dev && rendererUrl) void window.loadURL(rendererUrl);
  else void window.loadFile(join(import.meta.dirname, '../renderer/index.html'));
}

void app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.jpdovale.verbo');
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window));
  serveIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
