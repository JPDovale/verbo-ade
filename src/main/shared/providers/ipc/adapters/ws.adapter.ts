import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import type { AppError } from '../../../../../shared/kernel/error';
import { eventData, type DataOf, type Event } from '../../../../../shared/kernel/events';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { dispatch } from '../../../../../shared/kernel/dispatch';
import type { Handler } from '../../../../../shared/kernel/handler';
import { clientFrameSchema } from '../../../../../shared/schemas/wire.schema';
import { IpcProvider, type Relay, type Served } from '../ipc.provider';

/**
 * Quem pode abrir o socket das páginas: só a própria página, servida nesta origem e neste host, no
 * caminho do gateway e com o token desta execução (que vai na página e muda a cada subida).
 */
export interface Gate {
  /** A origem da página (`http://127.0.0.1:<porta>`): o `Origin` de outra origem é recusado. */
  readonly origin: string;
  /** O `Host` da página (`127.0.0.1:<porta>`): um nome que aponta para cá (rebinding) é recusado. */
  readonly host: string;
  /** O caminho do socket (`/__verbo`): os outros upgrades (o HMR do Vite) seguem adiante. */
  readonly path: string;
  /** O token desta execução, que a página manda no parâmetro `token`. */
  readonly token: string;
}

/** O servidor HTTP onde as páginas pedem o upgrade (o do servidor de desenvolvimento). */
export interface Upgrades {
  on(
    event: 'upgrade',
    listener: (request: IncomingMessage, socket: Duplex, head: Buffer) => void,
  ): unknown;
}

/** Como uma operação é atendida: o handler e se a resposta vem de outra ponta (o servidor). */
interface Route {
  readonly handler: Handler;
  readonly remote: boolean;
}

/** As operações repassadas (ao servidor): cada uma vira um handler que leva a chamada adiante. */
function relayed(relay: Relay): Route[] {
  return relay.operations.map((operation) => ({
    handler: { contract: operation, handle: (input) => relay.forward(operation.channel, input) },
    remote: true,
  }));
}

/** O mesmo texto, comparado sem vazar pelo tempo quanto dele bate. */
function same(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** O pedido é da própria página: caminho, host, origem e token conferidos. */
function admitted(request: IncomingMessage, gate: Gate): boolean {
  const url = new URL(request.url ?? '/', 'http://gateway.invalid');
  return (
    request.headers.host === gate.host &&
    request.headers.origin === gate.origin &&
    same(url.searchParams.get('token') ?? '', gate.token)
  );
}

/** O caminho de um pedido de upgrade, sem a busca. */
function pathOf(request: IncomingMessage): string {
  return new URL(request.url ?? '/', 'http://gateway.invalid').pathname;
}

function frameOf(raw: RawData): unknown {
  try {
    return JSON.parse(raw.toString());
  } catch {
    return undefined;
  }
}

/**
 * O IPC do modo web do renderer: as páginas (abertas num navegador comum) falam por WebSocket, no
 * servidor HTTP de desenvolvimento, com o protocolo do servidor (`call` → `reply`, e os `event`).
 * Cada canal responde com o `dispatch` do seu handler, como no IPC do Electron; os do servidor, com o
 * de um handler que repassa a chamada. Só a própria página entra (veja `Gate`); o resto recebe 403.
 */
export class WsAdapter extends IpcProvider {
  private readonly sockets = new WebSocketServer({ noServer: true });
  private readonly pages = new Set<WebSocket>();
  private readonly routes = new Map<string, Route>();

  constructor(
    server: Upgrades,
    private readonly gate: Gate,
  ) {
    super();
    server.on('upgrade', (request, socket, head) => this.upgrade(request, socket, head));
  }

  override publish<E extends Event>(event: E, data: DataOf<E>): Result<number, AppError> {
    const checked = eventData(event, data);
    return checked.ok ? this.forward(event.channel, checked.value) : checked;
  }

  override forward(channel: string, data: unknown): Result<number, AppError> {
    const open = [...this.pages].filter((page) => page.readyState === WebSocket.OPEN);
    const text = JSON.stringify({ type: 'event', name: channel, data });
    open.forEach((page) => page.send(text));
    return ok(open.length);
  }

  override serve(local: readonly Handler[], relay?: Relay): Result<Served, AppError> {
    const routes: Route[] = [
      ...local.map((handler) => ({ handler, remote: false })),
      ...(relay ? relayed(relay) : []),
    ];
    const channels = routes.map((route) => route.handler.contract.channel);
    const repeated = channels.find((channel, index) => channels.indexOf(channel) !== index);
    if (repeated !== undefined)
      return fail({
        code: 'repeated-channel',
        message: `O canal ${repeated} tem mais de um handler.`,
      });
    routes.forEach((route) => this.routes.set(route.handler.contract.channel, route));
    return ok({ channels });
  }

  private upgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    if (pathOf(request) !== this.gate.path) return;
    if (!admitted(request, this.gate)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    this.sockets.handleUpgrade(request, socket, head, (page) => this.adopt(page));
  }

  private adopt(page: WebSocket): void {
    this.pages.add(page);
    page.on('message', (raw) => void this.receive(page, raw));
    page.once('close', () => this.pages.delete(page));
  }

  private async receive(page: WebSocket, raw: RawData): Promise<void> {
    const frame = clientFrameSchema.safeParse(frameOf(raw));
    if (!frame.success || frame.data.type !== 'call') return;
    const { id, channel, input } = frame.data;
    const route = this.routes.get(channel);
    const result = route
      ? await dispatch(route.handler, input, { reading: route.remote })
      : fail({
          code: 'unknown-channel',
          message: `O canal ${channel} não é atendido no modo web.`,
        });
    if (page.readyState === WebSocket.OPEN)
      page.send(JSON.stringify({ type: 'reply', id, result }));
  }
}
