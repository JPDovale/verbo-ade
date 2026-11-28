import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell, WebContentsView } from 'electron';
import { hostname, tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { electronApp, is, optimizer } from '@electron-toolkit/utils';
import icon from '../../resources/icon.png?asset';
import { verboContracts } from '../shared/bridge/verbo.bridge';
import type { Handler } from '../shared/kernel/handler';
import { localSocket } from '../shared/kernel/socket';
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
import { AddHandler } from './modules/servers/handlers/add.handler';
import { ListHandler } from './modules/servers/handlers/list.handler';
import { RemoveHandler } from './modules/servers/handlers/remove.handler';
import { SelectHandler } from './modules/servers/handlers/select.handler';
import { ProfilesRepository } from './modules/servers/repositories/profiles.repository';
import { AddService } from './modules/servers/services/add.service';
import { ConnectService } from './modules/servers/services/connect.service';
import { ListService } from './modules/servers/services/list.service';
import { RemoveService } from './modules/servers/services/remove.service';
import { SelectService } from './modules/servers/services/select.service';
import { VersionsHandler } from './modules/system/handlers/versions.handler';
import { VersionsService } from './modules/system/services/versions.service';
import { CloseHandler } from './modules/window/handlers/close.handler';
import { FolderHandler } from './modules/window/handlers/folder.handler';
import { MaximizeHandler } from './modules/window/handlers/maximize.handler';
import { MinimizeHandler } from './modules/window/handlers/minimize.handler';
import { StateHandler } from './modules/window/handlers/state.handler';
import { ControlService } from './modules/window/services/control.service';
import { FolderService } from './modules/window/services/folder.service';
import { StateService } from './modules/window/services/state.service';
import { launchEnv, readEnv } from './shared/config/env';
import {
  WebContentsAdapter,
  type PageSource,
} from './shared/providers/browser/adapters/web-contents.adapter';
import { ElectronAdapter } from './shared/providers/ipc/adapters/electron.adapter';
import { SafeStorageAdapter } from './shared/providers/keychain/adapters/safe-storage.adapter';
import { SpawnAdapter } from './shared/providers/launcher/adapters/spawn.adapter';
import { WebsocketAdapter } from './shared/providers/link/adapters/websocket.adapter';
import { ProcessAdapter } from './shared/providers/runtime/adapters/process.adapter';
import { JsonFileAdapter } from './shared/providers/store/adapters/json-file.adapter';
import { TimeoutAdapter } from './shared/providers/timer/adapters/timeout.adapter';
import { BrowserAdapter } from './shared/providers/window/adapters/browser.adapter';

/**
 * A pasta privada (contas, credenciais, o cofre e o socket do servidor) e o socket local do
 * servidor desta máquina: os mesmos caminhos que o servidor calcula sozinho.
 */
function folders(): { data: string; secret: string; socket: string } {
  const data = app.getPath('userData');
  const secret = join(data, 'private');
  return {
    data,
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

/** O chaveiro do sistema; no Linux sem chaveiro, o Electron só ofusca: aí nada é salvo. */
const cipher = {
  isEncryptionAvailable: () =>
    safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'),
  encryptString: (value: string) => safeStorage.encryptString(value),
  decryptString: (encrypted: Buffer) => safeStorage.decryptString(encrypted),
};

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

/**
 * O navegador embutido: as abas (que a pessoa usa na janela do navegador) e o piloto, que atende os
 * pedidos dos agentes do servidor ativo, uma rodada atrás da outra.
 */
function browserHandlers(link: WebsocketAdapter): Handler[] {
  const browser = new WebContentsAdapter(pageSource());
  const pilot = new PilotService(link, browser, new TimeoutAdapter());
  const id = `ui-${String(process.pid)}`;
  void (async () => {
    for (;;) await pilot.execute(id);
  })();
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
 * A montagem: o único lugar que cria adapters, repositórios, services e handlers (VERBO-S007). Este
 * processo atende só a janela, as versões e a lista de servidores; todo o resto (agentes, salas,
 * chats, contas) é repassado ao servidor ativo, que roda fora da interface e continua com ela fechada.
 */
function serveIpc(): void {
  const { data, secret, socket } = folders();
  const launcher = new SpawnAdapter({
    execPath: process.execPath,
    script: join(import.meta.dirname, 'server.js'),
    packageFile: join(import.meta.dirname, '..', '..', 'package.json'),
    env: launchEnv(secret),
    managed: !is.dev,
  });
  const link = new WebsocketAdapter({
    socket,
    device: hostname(),
    revive: () => void launcher.start(),
  });
  const profiles = new ProfilesRepository(
    new JsonFileAdapter(data),
    new SafeStorageAdapter(cipher, join(data, 'tokens')),
  );
  const list = new ListService(profiles, link);
  const connect = new ConnectService(profiles, link, launcher);
  const local: Handler[] = [
    new VersionsHandler(new VersionsService(new ProcessAdapter(process.versions))),
    new ListHandler(list),
    new AddHandler(new AddService(profiles, link, list)),
    new RemoveHandler(new RemoveService(profiles, connect, list)),
    new SelectHandler(new SelectService(profiles, connect, list)),
    ...windowHandlers(),
    ...browserHandlers(link),
  ];
  const served = local.map((handler) => handler.contract.channel);
  const operations = Object.values(verboContracts)
    .flatMap((contract) => Object.values(contract))
    .filter((operation) => !served.includes(operation.channel));
  const ipc = new ElectronAdapter(ipcMain);
  const registered = ipc.serve(local, {
    operations,
    forward: (channel, input) => link.call(channel, input),
  });
  if (!registered.ok) throw new Error(registered.error.message);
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

// Fechar a interface não para os agentes: eles rodam no servidor, que segue sem ela.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
