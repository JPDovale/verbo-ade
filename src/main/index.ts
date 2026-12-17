import { app, BrowserWindow, dialog, ipcMain, shell, WebContentsView } from 'electron';
import { hostname, tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { electronApp, is, optimizer } from '@electron-toolkit/utils';
import electronUpdater from 'electron-updater';
import icon from '../../resources/icon.png?asset';
import { verboContracts } from '../shared/bridge/verbo.bridge';
import { browserEvents } from '../shared/contracts/browser.contract';
import { updatesEvents } from '../shared/contracts/updates.contract';
import type { Remote } from '../shared/schemas/remote.schema';
import { CAPABILITIES } from '../shared/schemas/wire.schema';
import type { Handler } from '../shared/kernel/handler';
import { cycle } from '../shared/kernel/background';
import { unixSocket, windowsPipe } from '../shared/kernel/socket';
import { CloseHandler as CloseTabHandler } from './modules/browser/handlers/close.handler';
import { GoHandler } from './modules/browser/handlers/go.handler';
import { OpenHandler } from './modules/browser/handlers/open.handler';
import { PlaceHandler } from './modules/browser/handlers/place.handler';
import { SelectHandler as SelectTabHandler } from './modules/browser/handlers/select.handler';
import { StateHandler as BrowserStateHandler } from './modules/browser/handlers/state.handler';
import { CloseService as CloseTabService } from './modules/browser/services/close.service';
import { GoService } from './modules/browser/services/go.service';
import { OpenService } from './modules/browser/services/open.service';
import { PilotService } from './modules/browser/services/pilot.service';
import { PlaceService } from './modules/browser/services/place.service';
import { SelectService as SelectTabService } from './modules/browser/services/select.service';
import { StateService as BrowserStateService } from './modules/browser/services/state.service';
import { AlignHandler } from './modules/remotes/handlers/align.handler';
import { FocusHandler } from './modules/remotes/handlers/focus.handler';
import { MarksHandler } from './modules/remotes/handlers/marks.handler';
import { OverviewHandler } from './modules/remotes/handlers/overview.handler';
import { ProbeHandler } from './modules/remotes/handlers/probe.handler';
import { ProjectsHandler } from './modules/remotes/handlers/projects.handler';
import { ReconnectHandler } from './modules/remotes/handlers/reconnect.handler';
import { TrustHandler } from './modules/remotes/handlers/trust.handler';
import { AlignService } from './modules/remotes/services/align.service';
import { AnnounceService } from './modules/remotes/services/announce.service';
import { DetailsService } from './modules/remotes/services/details.service';
import { FocusService } from './modules/remotes/services/focus.service';
import { MarksService } from './modules/remotes/services/marks.service';
import { OverviewService } from './modules/remotes/services/overview.service';
import { ProbeService } from './modules/remotes/services/probe.service';
import { ProjectsService } from './modules/remotes/services/projects.service';
import { RecheckService } from './modules/remotes/services/recheck.service';
import { ReconnectService } from './modules/remotes/services/reconnect.service';
import { RelayService } from './modules/remotes/services/relay.service';
import { RouteService } from './modules/remotes/services/route.service';
import { SyncService } from './modules/remotes/services/sync.service';
import { TrustService } from './modules/remotes/services/trust.service';
import { ConnectService } from './modules/server/services/connect.service';
import { VersionsHandler } from './modules/system/handlers/versions.handler';
import { ShortcutService } from './modules/system/services/shortcut.service';
import { VersionsService } from './modules/system/services/versions.service';
import { InstallHandler } from './modules/updates/handlers/install.handler';
import { StateHandler as UpdateStateHandler } from './modules/updates/handlers/state.handler';
import { InstallService } from './modules/updates/services/install.service';
import { StateService as UpdateStateService } from './modules/updates/services/state.service';
import { WatchService } from './modules/updates/services/watch.service';
import { CloseHandler } from './modules/window/handlers/close.handler';
import { FolderHandler } from './modules/window/handlers/folder.handler';
import { MaximizeHandler } from './modules/window/handlers/maximize.handler';
import { MinimizeHandler } from './modules/window/handlers/minimize.handler';
import { StateHandler } from './modules/window/handlers/state.handler';
import { ControlService } from './modules/window/services/control.service';
import { ExternalService } from './modules/window/services/external.service';
import { FolderService } from './modules/window/services/folder.service';
import { StateService } from './modules/window/services/state.service';
import { launchEnv, readEnv } from './shared/config/env';
import {
  WebContentsAdapter,
  type PageSource,
} from './shared/providers/browser/adapters/web-contents.adapter';
import { LinuxXdgAdapter } from './shared/providers/desktop/adapters/linux-xdg.adapter';
import { MacosBundleAdapter } from './shared/providers/desktop/adapters/macos-bundle.adapter';
import { WindowsInstallerAdapter } from './shared/providers/desktop/adapters/windows-installer.adapter';
import type { DesktopProvider } from './shared/providers/desktop/desktop.provider';
import { LinksAdapter, type Line } from './shared/providers/fleet/adapters/links.adapter';
import { ElectronAdapter } from './shared/providers/ipc/adapters/electron.adapter';
import { SpawnAdapter } from './shared/providers/launcher/adapters/spawn.adapter';
import { WebsocketAdapter } from './shared/providers/link/adapters/websocket.adapter';
import { SystemAdapter } from './shared/providers/opener/adapters/system.adapter';
import { ProcessAdapter } from './shared/providers/runtime/adapters/process.adapter';
import { TimeoutAdapter } from './shared/providers/timer/adapters/timeout.adapter';
import type { TimerProvider } from './shared/providers/timer/timer.provider';
import { SshAdapter } from './shared/providers/tunnel/adapters/ssh.adapter';
import {
  ElectronUpdaterAdapter,
  type Feed,
  type Swap,
} from './shared/providers/updates/adapters/electron-updater.adapter';
import { BrowserAdapter } from './shared/providers/window/adapters/browser.adapter';

/**
 * As tentativas de conexão (perto de 20 s: as esperas entre elas crescem até 1 s, e as 20 primeiras
 * somam 18,5 s) antes de a interface subir de novo o servidor do serviço do sistema, que volta
 * sozinho em segundos (`RestartSec` mais a subida).
 */
const SERVICE_REVIVE_AFTER = 21;

/**
 * A pasta privada (contas, credenciais, o cofre e o socket do servidor) e o socket local do
 * servidor desta máquina: os mesmos caminhos que o servidor calcula sozinho.
 */
function folders(): { secret: string; socket: string } {
  const secret = join(app.getPath('userData'), 'private');
  return {
    secret,
    socket:
      process.platform === 'win32'
        ? windowsPipe(userInfo().username)
        : unixSocket({ secret, tmp: tmpdir(), uid: userInfo().uid }),
  };
}

/** A janela em foco, ou a principal. */
function currentWindow(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
}

/** Os botões da barra de título e os diálogos do sistema: a janela em foco, ou a principal. */
function windowHandlers(): Handler[] {
  const window = new BrowserAdapter({
    current: currentWindow,
    openFolder: (title) => {
      const options = { title, properties: ['openDirectory' as const, 'createDirectory' as const] };
      const parent = currentWindow();
      return parent ? dialog.showOpenDialog(parent, options) : dialog.showOpenDialog(options);
    },
  });
  const control = new ControlService(window);
  return [
    new MinimizeHandler(control),
    new MaximizeHandler(control),
    new CloseHandler(control),
    new StateHandler(new StateService(window)),
    new FolderHandler(new FolderService(window)),
  ];
}

/**
 * As páginas do navegador embutido: uma `WebContentsView` por aba, na janela principal, numa sessão
 * só delas (os cookies e o armazenamento ficam fora do app), isolada e sem Node. O protocolo do
 * Chromium (o debugger da página) dá ao adapter o mouse, o teclado, os scripts, o console e a rede.
 */
function pageSource(): PageSource {
  return {
    create: (events) => {
      const view = new WebContentsView({
        webPreferences: {
          partition: 'persist:browser',
          sandbox: true,
          contextIsolation: true,
          backgroundThrottling: false,
        },
      });
      const contents = view.webContents;
      // O que as abas mostram mudou: a janela do navegador é avisada.
      contents.on('did-start-loading', () => events.changed());
      contents.on('did-stop-loading', () => events.changed());
      contents.on('did-navigate', () => events.changed());
      contents.on('did-navigate-in-page', () => events.changed());
      contents.on('page-title-updated', () => events.changed());
      contents.setWindowOpenHandler(({ url }) => {
        events.popup(url);
        return { action: 'deny' };
      });
      contents.debugger.attach('1.3');
      contents.debugger.on('message', (_event, method, params) => events.protocol(method, params));
      const host = BrowserWindow.getAllWindows()[0];
      host?.contentView.addChildView(view);
      view.setVisible(false);
      const history = contents.navigationHistory;
      return {
        load: (url) => contents.loadURL(url),
        back: () => history.goBack(),
        forward: () => history.goForward(),
        reload: () => contents.reload(),
        stop: () => contents.stop(),
        url: () => contents.getURL(),
        title: () => contents.getTitle(),
        loading: () => contents.isLoading(),
        canGoBack: () => history.canGoBack(),
        canGoForward: () => history.canGoForward(),
        show: (bounds, visible) => {
          view.setBounds(bounds);
          view.setVisible(visible);
        },
        send: (method, params) => contents.debugger.sendCommand(method, params),
        capture: async () => {
          const image = await contents.capturePage();
          // Numa tela de alta densidade a captura vem maior: no tamanho da página, os pontos batem com os cliques.
          const { width } = view.getBounds();
          const sized =
            width > 0 && image.getSize().width > width ? image.resize({ width }) : image;
          return { mediaType: 'image/jpeg', data: sized.toJPEG(80).toString('base64') };
        },
        destroy: () => {
          host?.contentView.removeChildView(view);
          contents.close();
        },
      };
    },
  };
}

/** O id desta interface para o servidor: é a ela que vão os pedidos dos agentes ao navegador. */
function pilotId(): string {
  return `ui-${String(process.pid)}`;
}

/**
 * O navegador embutido: as abas (que a pessoa usa na janela do navegador, avisada a cada mudança) e
 * o piloto, que atende os pedidos dos agentes que o servidor manda por evento a esta interface.
 */
function browserHandlers(link: WebsocketAdapter, ipc: ElectronAdapter): Handler[] {
  const browser = new WebContentsAdapter(pageSource());
  const pilot = new PilotService(link, browser);
  browser.watch(() => void ipc.publish(browserEvents.changed, {}));
  link.listen((channel, data) => {
    if (channel === browserEvents.command.channel) void pilot.execute(pilotId(), data);
  });
  return [
    new BrowserStateHandler(new BrowserStateService(browser)),
    new OpenHandler(new OpenService(browser)),
    new SelectTabHandler(new SelectTabService(browser)),
    new CloseTabHandler(new CloseTabService(browser)),
    new GoHandler(new GoService(browser)),
    new PlaceHandler(new PlaceService(browser)),
  ];
}

/**
 * Quanto uma chamada espera pela conexão de uma máquina remota que ainda está chegando: a interface
 * não fica parada por uma máquina que não responde (a local espera mais, porque sobe sozinha).
 */
const REMOTE_WAIT_MS = 2_000;
/**
 * Quanto a conexão com uma remota precisa ficar de pé para as falhas seguidas voltarem a zero: um
 * servidor que dá as boas-vindas e cai em seguida continua com a espera crescendo.
 */
const REMOTE_STEADY_MS = 10_000;

/**
 * A linha de uma máquina remota: o protocolo de sempre, pelo fio que o túnel abre a cada tentativa
 * (o `ssh` até o servidor de lá). A interface se apresenta só para receber eventos: o navegador
 * embutido é desta máquina, e nada de lá é subido nem reiniciado daqui. Uma falha que não se resolve
 * sozinha (a chave de host, a autenticação, o servidor que falta) para as tentativas.
 */
function remoteLine(tunnel: SshAdapter, remote: Remote): Line {
  const link = new WebsocketAdapter({
    dial: () => tunnel.dial(remote),
    retry: (attempts) => {
      const wait = tunnel.backoff(remote, attempts);
      return wait.ok ? wait.value : null;
    },
    waitMs: REMOTE_WAIT_MS,
    steadyMs: REMOTE_STEADY_MS,
    client: { id: pilotId(), capabilities: [CAPABILITIES.events] },
  });
  return {
    link,
    diagnosis: () => {
      const last = tunnel.diagnosis(remote);
      return last.ok ? last.value : null;
    },
    forget: () => {
      tunnel.forget(remote);
    },
  };
}

/** De quanto em quanto tempo o login das contas de cada máquina conectada é conferido de novo. */
const RECHECK_MS = 5 * 60_000;

/**
 * A conferência do login das contas, de 5 em 5 minutos, até `stop` abortar (o app fechando): as
 * esperas não seguram o processo, e uma rodada não pergunta de novo o que ainda não respondeu.
 */
function recheckEvery(timer: TimerProvider, recheck: RecheckService, stop: AbortSignal): void {
  cycle({
    step: () => timer.sleep(RECHECK_MS).then(() => stop.aborted || recheck.execute()),
    rest: () => timer.sleep(RECHECK_MS),
    stop,
    failed: () => {
      // Uma rodada que lançou só perde a vez: a próxima tenta de novo.
    },
  });
}

/** O que a montagem das máquinas devolve: os handlers dela e para onde vai cada chamada repassada. */
interface Machines {
  readonly handlers: Handler[];
  readonly route: RouteService;
  /** Fecha as conexões com as máquinas remotas e para os `ssh` delas (o app está fechando). */
  close(): void;
}

/**
 * As máquinas: a frota (a conexão local e uma por máquina remota, cada uma por um túnel de `ssh`), o
 * foco e os eventos. As janelas recebem os eventos da máquina em foco (e os de transcrição e da lista
 * de máquinas, que são sempre da local), e são avisadas quando o foco ou alguma conexão muda. A lista
 * das remotas é lida no servidor local quando a conexão com ele entra e quando ela muda. O servidor
 * sem interface de cada remota é mantido na versão deste app (em desenvolvimento, nenhum). As marcas
 * das abas de cada máquina conectada (em foco ou não) são relidas nos eventos dela, que chegam todos
 * aqui.
 */
function machineHandlers(link: WebsocketAdapter, ipc: ElectronAdapter, secret: string): Machines {
  const known = join(secret, 'known_hosts');
  const tunnel = new SshAdapter({
    // No Windows o caminho vai com `/`: no valor de uma opção do `ssh`, a barra invertida é escape.
    knownHosts: process.platform === 'win32' ? known.replaceAll('\\', '/') : known,
  });
  const fleet = new LinksAdapter({
    local: link,
    name: hostname(),
    open: (remote) => remoteLine(tunnel, remote),
    release: { version: app.getVersion(), development: is.dev },
  });
  const align = new AlignService(fleet, new TimeoutAdapter());
  const relay = new RelayService(fleet, ipc, new SyncService(fleet), align);
  const announce = new AnnounceService(ipc);
  const timer = new TimeoutAdapter();
  const details = new DetailsService(fleet, timer);
  const marks = new MarksService(fleet, ipc, new TimeoutAdapter());
  fleet.listen((machine, channel, data) => {
    void relay.execute(machine, channel, data);
    details.execute({ machine, cause: channel });
    marks.execute({ kind: 'event', machine, channel });
  });
  fleet.watch((change) => {
    announce.execute(change);
    marks.execute({ kind: 'fleet' });
  });
  const halt = new AbortController();
  recheckEvery(timer, new RecheckService(fleet, details), halt.signal);
  return {
    handlers: [
      new OverviewHandler(new OverviewService(fleet, timer, details)),
      new ProbeHandler(new ProbeService(tunnel)),
      new TrustHandler(new TrustService(tunnel)),
      new FocusHandler(new FocusService(fleet)),
      new ReconnectHandler(new ReconnectService(fleet)),
      new AlignHandler(align),
      new ProjectsHandler(new ProjectsService(fleet)),
      new MarksHandler(marks),
    ],
    route: new RouteService(fleet),
    // A conferência do login para; as conexões primeiro (nenhuma tenta de novo), depois os
    // processos: nenhum `ssh` sobra.
    close: () => {
      halt.abort();
      fleet.close();
      tunnel.stop();
    },
  };
}

/**
 * O nome do atalho do app no Linux, sem o `.desktop`: é o nome que a janela informa ao sistema, e é
 * por ele que a barra de tarefas acha o ícone. Em desenvolvimento o nome é outro, para o atalho do
 * `pnpm dev` nunca se passar pelo do app instalado.
 */
function desktopId(): string {
  return is.dev ? 'verbo-ade-dev' : 'verbo-ade';
}

/** O `autoUpdater` do electron-updater, que só é criado quando alguém o usa. */
function autoUpdater(): typeof electronUpdater.autoUpdater {
  return electronUpdater.autoUpdater;
}

/** O `autoUpdater` como o adapter o enxerga. */
function updateFeed(): Feed {
  return {
    listen: (events, installOnQuit) => {
      const feed = autoUpdater();
      feed.autoDownload = true;
      feed.autoInstallOnAppQuit = installOnQuit;
      feed.on('checking-for-update', () => events.checking());
      feed.on('update-available', (info) => events.available(info.version));
      feed.on('update-not-available', () => events.latest());
      feed.on('download-progress', (progress) => events.progress(progress.percent));
      feed.on('update-downloaded', (info) => events.downloaded(info.version));
      feed.on('error', (error) => events.failed(error.message));
    },
    check: () => autoUpdater().checkForUpdates(),
    install: () => autoUpdater().quitAndInstall(true, true),
  };
}

/**
 * Como uma versão nova entra no app instalado: o AppImage do Linux a troca quando o app fecha, o
 * instalador do Windows quando a pessoa pede; o resto (o macOS, o Linux fora de um AppImage) não se
 * atualiza sozinho.
 */
function versionSwap(appImage: string | undefined): Swap {
  if (process.platform === 'win32') return 'on-request';
  return process.platform === 'linux' && appImage !== undefined ? 'on-quit' : null;
}

/**
 * A atualização do app: a vigia procura uma versão nova assim que o app abre e de tempos em tempos,
 * uma rodada atrás da outra, e a barra de título lê em que pé isso está.
 */
function updateHandlers(ipc: ElectronAdapter): Handler[] {
  const updater = new ElectronUpdaterAdapter(updateFeed(), {
    version: app.getVersion(),
    packaged: app.isPackaged,
    swap: versionSwap(readEnv().APPIMAGE),
  });
  updater.watch(() => void ipc.publish(updatesEvents.changed, {}));
  const watch = new WatchService(updater, new TimeoutAdapter());
  void (async () => {
    for (;;) await watch.execute();
  })();
  return [
    new UpdateStateHandler(new UpdateStateService(updater)),
    new InstallHandler(new InstallService(updater)),
  ];
}

/**
 * O comando que abre este app: o AppImage, o executável instalado ou, em desenvolvimento, o Electron
 * com a pasta do projeto.
 */
function launchCommand(appImage: string | undefined): [string, ...string[]] {
  if (appImage !== undefined) return [appImage];
  return is.dev ? [process.execPath, app.getAppPath()] : [process.execPath];
}

/**
 * O atalho do app no menu do sistema no Linux: é dele que a barra de tarefas tira o ícone da janela,
 * no AppImage e em desenvolvimento (cada um com o seu).
 */
function registerShortcut(): void {
  new ShortcutService(desktopPlace()).execute();
}

/** O lugar do app no sistema: o atalho do XDG no Linux; no macOS e no Windows, o do instalador. */
function desktopPlace(): DesktopProvider {
  if (process.platform === 'darwin') return new MacosBundleAdapter();
  if (process.platform === 'win32') return new WindowsInstallerAdapter();
  const env = readEnv();
  return new LinuxXdgAdapter({
    command: launchCommand(env.APPIMAGE),
    data: env.XDG_DATA_HOME ?? join(app.getPath('home'), '.local', 'share'),
    id: desktopId(),
    name: is.dev ? `${app.getName()} (dev)` : app.getName(),
    comment: 'ADE (Agentic Development Environment)',
    icon,
    hidden: env.DESKTOPINTEGRATION !== undefined,
  });
}

/**
 * A montagem: o único lugar que cria adapters, repositórios, services e handlers (VERBO-S007). Este
 * processo atende só a janela, as versões, o navegador, as atualizações e as conexões com as
 * máquinas; todo o resto (agentes, salas, chats, contas) é repassado ao servidor da máquina em foco:
 * o desta, que roda fora da interface e continua com ela fechada, ou o de uma remota.
 */
function serveIpc(): void {
  const { secret, socket } = folders();
  const launcher = new SpawnAdapter({
    execPath: process.execPath,
    script: join(import.meta.dirname, 'server.js'),
    packageFile: join(import.meta.dirname, '..', '..', 'package.json'),
    env: launchEnv(secret),
    managed: !is.dev,
    // Em desenvolvimento o servidor é o desta cópia: um APPIMAGE herdado (de um terminal aberto pelo
    // app instalado, ou de um sandbox) subiria o servidor da versão instalada no lugar dele.
    appImage: is.dev ? undefined : readEnv().APPIMAGE,
  });
  const link = new WebsocketAdapter({
    socket,
    // Instalado, o serviço sobe o servidor de novo em segundos: só um que não volta é reinstalado.
    revive: () => void launcher.revive(),
    reviveAfter: is.dev ? undefined : SERVICE_REVIVE_AFTER,
    client: { id: pilotId(), capabilities: [CAPABILITIES.events, CAPABILITIES.pilot] },
  });
  const connect = new ConnectService(link, launcher, new TimeoutAdapter());
  const ipc = new ElectronAdapter(ipcMain, () =>
    BrowserWindow.getAllWindows().map((window) => window.webContents),
  );
  // Os eventos dos servidores (e o `host:restored` de cada volta de conexão) vão às janelas pela
  // frota, que sabe qual máquina está em foco.
  const machines = machineHandlers(link, ipc, secret);
  const local: Handler[] = [
    new VersionsHandler(new VersionsService(new ProcessAdapter(process.versions))),
    ...windowHandlers(),
    // O piloto do navegador atende só o servidor desta máquina.
    ...browserHandlers(link, ipc),
    ...updateHandlers(ipc),
    ...machines.handlers,
  ];
  const served = local.map((handler) => handler.contract.channel);
  const operations = Object.values(verboContracts)
    .flatMap((contract) => Object.values(contract))
    .filter((operation) => !served.includes(operation.channel));
  const registered = ipc.serve(local, {
    operations,
    forward: (channel, input) => machines.route.execute(channel, input),
  });
  if (!registered.ok) throw new Error(registered.error.message);
  // Fechar a interface encerra os túneis dela: o servidor de cada máquina segue rodando.
  app.on('will-quit', () => machines.close());
  void connect.execute();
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
  // Um link da interface abre fora do app, e só uma página da web: o service nega o resto.
  const external = new ExternalService(new SystemAdapter((url) => shell.openExternal(url)));
  window.webContents.setWindowOpenHandler((details) => {
    void external.execute(details.url);
    return { action: 'deny' };
  });
  const rendererUrl = readEnv().ELECTRON_RENDERER_URL;
  if (is.dev && rendererUrl) void window.loadURL(rendererUrl);
  else void window.loadFile(join(import.meta.dirname, '../renderer/index.html'));
}

// Uma pasta de dados só deste app (num sandbox): antes de tudo, porque a pasta privada, o socket do
// servidor e o perfil do Chromium saem dela.
const userData = readEnv().VERBO_USER_DATA;
if (userData !== undefined) app.setPath('userData', userData);

// O nome que a janela informa ao sistema tem de estar dito antes de a primeira janela nascer.
if (process.platform === 'linux') app.setDesktopName(`${desktopId()}.desktop`);

void app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.jpdovale.verbo');
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window));
  registerShortcut();
  serveIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Fechar a interface não para os agentes: eles rodam no servidor, que segue sem ela.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
