import { randomBytes } from 'node:crypto';
import { Server } from 'node:http';
import { createRequire } from 'node:module';
import { constants, homedir, hostname, tmpdir, userInfo } from 'node:os';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Connect, Logger, Plugin, PreviewServer } from 'vite';
import { verboContracts } from '../shared/bridge/verbo.bridge';
import { hostContract, hostEvents } from '../shared/contracts/host.contract';
import { cycle } from '../shared/kernel/background';
import type { Handler } from '../shared/kernel/handler';
import { unixSocket, windowsPipe } from '../shared/kernel/socket';
import { CAPABILITIES } from '../shared/schemas/wire.schema';
import { CloseHandler as CloseTabHandler } from './modules/browser/handlers/close.handler';
import { GoHandler } from './modules/browser/handlers/go.handler';
import { OpenHandler } from './modules/browser/handlers/open.handler';
import { PlaceHandler } from './modules/browser/handlers/place.handler';
import { SelectHandler as SelectTabHandler } from './modules/browser/handlers/select.handler';
import { StateHandler as BrowserStateHandler } from './modules/browser/handlers/state.handler';
import { CloseService as CloseTabService } from './modules/browser/services/close.service';
import { GoService } from './modules/browser/services/go.service';
import { OpenService } from './modules/browser/services/open.service';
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
import { TrustService } from './modules/remotes/services/trust.service';
import { VersionsHandler } from './modules/system/handlers/versions.handler';
import { VersionsService } from './modules/system/services/versions.service';
import { InstallHandler } from './modules/updates/handlers/install.handler';
import { StateHandler as UpdateStateHandler } from './modules/updates/handlers/state.handler';
import { InstallService } from './modules/updates/services/install.service';
import { StateService as UpdateStateService } from './modules/updates/services/state.service';
import { CloseHandler } from './modules/window/handlers/close.handler';
import { FolderHandler } from './modules/window/handlers/folder.handler';
import { MaximizeHandler } from './modules/window/handlers/maximize.handler';
import { MinimizeHandler } from './modules/window/handlers/minimize.handler';
import { StateHandler } from './modules/window/handlers/state.handler';
import { ControlService } from './modules/window/services/control.service';
import { FolderService } from './modules/window/services/folder.service';
import { StateService } from './modules/window/services/state.service';
import { launchEnv, readWebEnv, type WebEnv } from './shared/config/env';
import { AbsentAdapter } from './shared/providers/browser/adapters/absent.adapter';
import { LinksAdapter } from './shared/providers/fleet/adapters/links.adapter';
import { WsAdapter } from './shared/providers/ipc/adapters/ws.adapter';
import { SpawnAdapter } from './shared/providers/launcher/adapters/spawn.adapter';
import { WebsocketAdapter } from './shared/providers/link/adapters/websocket.adapter';
import { ProcessAdapter } from './shared/providers/runtime/adapters/process.adapter';
import { TimeoutAdapter } from './shared/providers/timer/adapters/timeout.adapter';
import { AbsentAdapter as AbsentTunnelAdapter } from './shared/providers/tunnel/adapters/absent.adapter';
import { DisabledAdapter } from './shared/providers/updates/adapters/disabled.adapter';
import { PageAdapter } from './shared/providers/window/adapters/page.adapter';

/** Onde a página é servida: só nesta máquina, nunca na rede. */
const HOST = '127.0.0.1';

/** O caminho do socket das páginas (o gateway) no servidor de desenvolvimento. */
const GATEWAY = '/__verbo';

/** De quanto em quanto tempo o login das contas da máquina é conferido de novo (5 minutos). */
const RECHECK_MS = 5 * 60_000;

/** As variáveis do modo web, conferidas; sem elas (ou com as pastas do Verbo instalado), ele não sobe. */
function webEnv(): WebEnv {
  const read = readWebEnv(homedir());
  if (!read.ok) throw new Error(read.error.message);
  return read.value;
}

/** O socket local do servidor desta pasta privada: o mesmo caminho que o servidor e o app calculam. */
function socketOf(secret: string): string {
  return process.platform === 'win32'
    ? windowsPipe(userInfo().username)
    : unixSocket({ secret, tmp: tmpdir(), uid: userInfo().uid });
}

/** O binário do Electron desta cópia: lido pelo Node, o pacote `electron` é o caminho dele. */
function electronBinary(project: string): string {
  const binary: unknown = createRequire(join(project, 'package.json'))('electron');
  if (typeof binary !== 'string')
    throw new Error('O pacote electron não deu o caminho do binário.');
  return binary;
}

/** A versão do código desta cópia (a do `package.json`). */
function codeVersion(project: string): string {
  const manifest: unknown = createRequire(join(project, 'package.json'))('./package.json');
  return typeof manifest === 'object' && manifest !== null && 'version' in manifest
    ? String(manifest.version)
    : '0.0.0';
}

/**
 * O que no app é do processo principal, respondido aqui do jeito mais honesto: as versões fixas (não
 * há Electron), a janela neutra (os botões não fazem nada), o diálogo de pasta e o navegador embutido
 * recusados (não existem numa página) e a atualização parada.
 */
function localHandlers(project: string): Handler[] {
  const window = new PageAdapter();
  const control = new ControlService(window);
  const browser = new AbsentAdapter();
  const updates = new DisabledAdapter(codeVersion(project));
  const runtime = new ProcessAdapter({
    electron: 'modo web',
    chrome: 'o do navegador',
    node: process.versions.node,
  });
  return [
    new VersionsHandler(new VersionsService(runtime)),
    new MinimizeHandler(control),
    new MaximizeHandler(control),
    new CloseHandler(control),
    new StateHandler(new StateService(window)),
    new FolderHandler(new FolderService(window)),
    new BrowserStateHandler(new BrowserStateService(browser)),
    new OpenHandler(new OpenService(browser)),
    new SelectTabHandler(new SelectTabService(browser)),
    new CloseTabHandler(new CloseTabService(browser)),
    new GoHandler(new GoService(browser)),
    new PlaceHandler(new PlaceService(browser)),
    new UpdateStateHandler(new UpdateStateService(updates)),
    new InstallHandler(new InstallService(updates)),
  ];
}

/**
 * As máquinas no modo web, que não tem `ssh`: a frota é só a conexão local (a única máquina, sempre
 * em foco) e o túnel não existe, então testar um endereço, confiar numa chave e reconectar são
 * recusados; a lista de máquinas mostra só esta. As páginas são avisadas quando a conexão muda, e
 * quando mudam as marcas das abas, relidas nos eventos da máquina. Os limites e as contas da máquina
 * são relidos nos eventos dela, e o login das contas é conferido de novo de 5 em 5 minutos, até
 * `stop` abortar (este modo saindo).
 */
function machineHandlers(
  link: WebsocketAdapter,
  pages: WsAdapter,
  project: string,
  stop: AbortSignal,
): Handler[] {
  const fleet = new LinksAdapter({
    local: link,
    name: hostname(),
    release: { version: codeVersion(project), development: true },
  });
  const tunnel = new AbsentTunnelAdapter();
  const announce = new AnnounceService(pages);
  const timer = new TimeoutAdapter();
  const details = new DetailsService(fleet, timer);
  const recheck = new RecheckService(fleet, details);
  const marks = new MarksService(fleet, pages, new TimeoutAdapter());
  fleet.listen((machine, channel) => {
    details.execute({ machine, cause: channel });
    marks.execute({ kind: 'event', machine, channel });
  });
  fleet.watch((change) => {
    announce.execute(change);
    marks.execute({ kind: 'fleet' });
  });
  cycle({
    step: async () => {
      await timer.sleep(RECHECK_MS);
      if (!stop.aborted) recheck.execute();
    },
    rest: () => timer.sleep(RECHECK_MS),
    stop,
    failed: () => {
      // Uma rodada que lançou só perde a vez: a próxima tenta de novo.
    },
  });
  return [
    new OverviewHandler(new OverviewService(fleet, timer, details)),
    new ProbeHandler(new ProbeService(tunnel)),
    new TrustHandler(new TrustService(tunnel)),
    new FocusHandler(new FocusService(fleet)),
    new ReconnectHandler(new ReconnectService(fleet)),
    new AlignHandler(new AlignService(fleet, new TimeoutAdapter())),
    new ProjectsHandler(new ProjectsService(fleet)),
    new MarksHandler(marks),
  ];
}

/**
 * O servidor que este modo subiu para junto com ele: no fim do servidor HTTP, na saída e nos sinais.
 * Ele roda num grupo de processos só dele, então recebe um só SIGTERM, o daqui, e para por inteiro.
 * Os laços de fundo deste modo (`halt`) param junto.
 */
function stopWith(http: Server, launcher: SpawnAdapter, halt: AbortController): void {
  const stop = (): void => {
    halt.abort();
    void launcher.stop();
  };
  http.once('close', stop);
  process.once('exit', stop);
  (['SIGINT', 'SIGTERM', 'SIGHUP'] as const).forEach((signal) =>
    process.once(signal, () => {
      stop();
      process.exit(128 + constants.signals[signal]);
    }),
  );
}

/** O que a montagem usa do servidor do Vite: o de desenvolvimento ou o do preview. */
interface Host {
  readonly httpServer: unknown;
  readonly config: { readonly logger: Logger };
}

/**
 * A montagem do modo web no servidor de desenvolvimento (ou no preview do build): o servidor do Verbo
 * isolado (o desta pasta privada: o que já está no ar, ou um subido do código desta cópia e parado
 * quando este modo sai), a conexão com ele e o gateway das páginas, que atende o que é do processo
 * principal e repassa o resto.
 */
function serve(server: Host, env: WebEnv, project: string, token: string): void {
  const http = server.httpServer;
  if (!(http instanceof Server)) throw new Error('O modo web precisa do servidor HTTP do Vite.');
  const logger = server.config.logger;
  const secret = join(env.userData, 'private');
  const socket = socketOf(secret);
  const launcher = new SpawnAdapter({
    execPath: electronBinary(project),
    script: join(project, 'out', 'main', 'server.js'),
    packageFile: join(project, 'package.json'),
    env: { ...launchEnv(secret), VERBO_CONFIG_DIR: env.config },
    managed: false,
    tethered: true,
  });
  // Sem servidor nesse socket, o desta cópia sobe na primeira falta (e de novo se ele cair). O modo
  // web não se oferece como piloto do navegador e nunca pede o reinício (isso é do app).
  const link = new WebsocketAdapter({
    socket,
    revive: () => {
      logger.info(`Verbo (modo web): subindo o servidor desta cópia em ${socket}`);
      void launcher.revive();
    },
    reviveAfter: 1,
    client: { id: `web-${String(process.pid)}`, capabilities: [CAPABILITIES.events] },
  });
  const pages = new WsAdapter(http, {
    origin: `http://${HOST}:${String(env.port)}`,
    host: `${HOST}:${String(env.port)}`,
    path: GATEWAY,
    token,
  });
  link.listen((channel, data) => {
    if (channel === hostEvents.restored.channel) {
      const status = link.status();
      const name = status.ok ? (status.value.server?.name ?? '?') : '?';
      logger.info(`Verbo (modo web): conectado ao servidor ${name} em ${socket}`);
    }
    void pages.forward(channel, data);
  });
  const halt = new AbortController();
  const local = [...localHandlers(project), ...machineHandlers(link, pages, project, halt.signal)];
  const served = local.map((handler) => handler.contract.channel);
  const operations = Object.values(verboContracts)
    .flatMap((contract) => Object.values(contract))
    .filter(
      (operation) =>
        !served.includes(operation.channel) && operation.channel !== hostContract.restart.channel,
    );
  const registered = pages.serve(local, {
    operations,
    forward: (channel, input) => link.call(channel, input),
  });
  if (!registered.ok) throw new Error(registered.error.message);
  stopWith(http, launcher, halt);
  void link.connect();
}

/** O endereço da página: `/` (e o `index.html` do app, que não tem a ponte) servem a do modo web. */
function pageUrl(url: string | undefined): string | undefined {
  const match = /^\/(?:index\.html)?(\?.*)?$/.exec(url ?? '');
  return match ? `/web.html${match[1] ?? ''}` : url;
}

/** A meta com o token desta execução, que a ponte da página lê para abrir o gateway. */
function tokenMeta(token: string): string {
  return `<meta name="verbo-gateway" content="${token}" />`;
}

/**
 * A página no preview do build (`.verbo/desempenho/producao.sh`): o `web.html` da saída, com o token
 * desta execução posto a cada requisição, porque o `transformIndexHtml` não roda no preview. Responde
 * `/`, `/index.html` e `/web.html` (os endereços da página, como no `pageUrl`); o resto (os assets)
 * segue para o servidor estático do Vite.
 */
function previewPage(server: PreviewServer, token: string): Connect.NextHandleFunction {
  const file = join(resolve(server.config.root, server.config.build.outDir), 'web.html');
  return (request, response, next) => {
    const page = pageUrl(request.url) ?? '';
    if (request.method !== 'GET' || !/^\/web\.html(?:\?.*)?$/.test(page)) return next();
    readFile(file, 'utf8').then(
      (html) => {
        response.statusCode = 200;
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        response.end(html.replace('<head>', `<head>\n    ${tokenMeta(token)}`));
      },
      (error: unknown) => next(error),
    );
  };
}

/**
 * O modo web do renderer (`pnpm dev:web`), como plugin do servidor de desenvolvimento do Vite: a
 * interface num navegador comum, para conferir telas sem a janela do Electron. Também atende o
 * preview do build do modo web (`.verbo/desempenho/producao.sh`, a medição de desempenho), com as
 * mesmas proteções. Só existe em desenvolvimento: este arquivo não entra no build do app. A página é
 * servida em 127.0.0.1, na porta do `WEB_PORT`, com um token aleatório desta execução, que o gateway
 * exige junto com a origem. `project` é a pasta do projeto (a desta cópia).
 */
export function webGateway(project: string): Plugin {
  const token = randomBytes(32).toString('base64url');
  return {
    name: 'verbo-web',
    apply: 'serve',
    config: () => {
      const listen = { host: HOST, port: webEnv().port, strictPort: true, cors: false };
      return { server: listen, preview: listen };
    },
    configureServer: (server) => {
      server.middlewares.use((request, _response, next) => {
        request.url = pageUrl(request.url);
        next();
      });
      serve(server, webEnv(), project, token);
    },
    configurePreviewServer: (server) => {
      server.middlewares.use(previewPage(server, token));
      serve(server, webEnv(), project, token);
    },
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { name: 'verbo-gateway', content: token }, injectTo: 'head-prepend' },
    ],
  };
}
