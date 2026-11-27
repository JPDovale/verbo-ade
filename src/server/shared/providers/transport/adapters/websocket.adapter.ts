import { chmodSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { createServer as createHttp, type Server } from 'node:http';
import { createServer as createHttps } from 'node:https';
import { connect } from 'node:net';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { dispatch } from '../../../../../shared/kernel/dispatch';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Handler } from '../../../../../shared/kernel/handler';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Network, Tls } from '../../../../../shared/schemas/host.schema';
import {
  clientFrameSchema,
  PROTOCOL,
  type ClientFrame,
  type ServerFrame,
  type ServerInfo,
} from '../../../../../shared/schemas/wire.schema';
import { TransportProvider, type Gate } from '../transport.provider';

/** O maior quadro aceito: uma mensagem com algumas imagens em base64. */
const MAX_PAYLOAD = 64 * 1024 * 1024;
/** Quanto tempo um cliente tem para se apresentar antes de ser desligado. */
const HELLO_MS = 10_000;

function isPipe(path: string): boolean {
  return path.startsWith('\\\\.\\pipe\\');
}

/** Se já há um servidor atendendo no socket (outro processo do Verbo rodando). */
function answering(path: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = connect(path);
    probe.once('connect', () => {
      probe.destroy();
      resolve(true);
    });
    probe.once('error', () => resolve(false));
  });
}

/** Escuta no socket (`path`) ou na porta e no endereço; o erro, quando não abre. */
function listening(
  server: Server,
  target: { readonly path: string } | { readonly port: number; readonly host: string },
): Promise<Error | null> {
  return new Promise((resolve) => {
    server.once('error', resolve);
    server.listen(target, () => {
      server.off('error', resolve);
      resolve(null);
    });
  });
}

function closing(server: Server | undefined): Promise<void> {
  if (!server) return Promise.resolve();
  return new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
}

/** Os erros do servidor HTTP (escutar, por exemplo) chegam pelo `listening`: aqui só não derrubam. */
function ignore(): void {
  // Nada a fazer.
}

function parse(raw: RawData): ClientFrame | undefined {
  try {
    const parsed = clientFrameSchema.safeParse(JSON.parse(raw.toString()));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** Por que o cliente não entra antes de olhar o token: chamou antes do hello, ou outro protocolo. */
function mismatch(frame: ClientFrame): AppError | undefined {
  if (frame.type === 'call')
    return { code: 'hello-first', message: 'Apresente-se antes de chamar.' };
  if (frame.protocol === PROTOCOL) return undefined;
  return {
    code: 'protocol-mismatch',
    message: `O servidor fala o protocolo ${String(PROTOCOL)}; o cliente, o ${String(frame.protocol)}.`,
  };
}

/**
 * O transporte por WebSocket (`ws`), com o mesmo protocolo no socket local e na rede: o cliente se
 * apresenta (`hello`, ou `pair` com um código), recebe as boas-vindas e então chama operações
 * (`call` → `reply`). No socket local ninguém precisa de token: o arquivo só abre para o dono.
 */
export class WebsocketAdapter extends TransportProvider {
  private readonly clients = new Set<WebSocket>();
  /** O token de cada cliente da rede: conferido a cada chamada, para a revogação valer na hora. */
  private readonly tokens = new Map<WebSocket, string>();
  private readonly handlers = new Map<string, Handler>();
  private gate: Gate | undefined;
  private local: Server | undefined;
  private remote: Server | undefined;

  override async listen(
    handlers: readonly Handler[],
    gate: Gate,
    local: string,
  ): Promise<Result<string, AppError>> {
    const channels = handlers.map((handler) => handler.contract.channel);
    const repeated = channels.find((channel, index) => channels.indexOf(channel) !== index);
    if (repeated !== undefined)
      return fail({
        code: 'repeated-channel',
        message: `O canal ${repeated} tem mais de um handler.`,
      });
    if (await answering(local))
      return fail({ code: 'already-running', message: `Já há um servidor atendendo em ${local}.` });
    if (!isPipe(local) && existsSync(local)) rmSync(local);
    handlers.forEach((handler) => this.handlers.set(handler.contract.channel, handler));
    this.gate = gate;
    const server = createHttp();
    this.attach(server, true);
    const error = await listening(server, { path: local });
    if (error) return fail({ code: 'listen-failed', message: error.message });
    if (!isPipe(local)) chmodSync(local, 0o600);
    this.local = server;
    return ok(local);
  }

  override async expose(
    network: Network | null,
    tls: Tls | null,
  ): Promise<Result<string, AppError>> {
    await closing(this.remote);
    this.remote = undefined;
    if (!network?.enabled) return ok('off');
    const server = tls
      ? createHttps({ cert: readFileSync(tls.cert), key: readFileSync(tls.key) })
      : createHttp();
    this.attach(server, false);
    const error = await listening(server, { port: network.port, host: network.host });
    if (error) return fail({ code: 'listen-failed', message: error.message });
    this.remote = server;
    return ok(`${tls ? 'wss' : 'ws'}://${network.host}:${String(network.port)}`);
  }

  override broadcast(name: string, data: unknown): Result<number, AppError> {
    this.clients.forEach((socket) => this.send(socket, { type: 'event', name, data }));
    return ok(this.clients.size);
  }

  override async close(): Promise<Result<boolean, AppError>> {
    this.clients.forEach((socket) => socket.close(1001, 'O servidor está parando.'));
    await Promise.all([closing(this.local), closing(this.remote)]);
    this.local = undefined;
    this.remote = undefined;
    return ok(true);
  }

  private attach(server: Server, trusted: boolean): void {
    const sockets = new WebSocketServer({ server, maxPayload: MAX_PAYLOAD });
    sockets.on('error', ignore);
    sockets.on('connection', (socket) => this.greet(socket, trusted));
  }

  private send(socket: WebSocket, frame: ServerFrame): void {
    socket.send(JSON.stringify(frame));
  }

  private refuse(socket: WebSocket, error: AppError): void {
    this.send(socket, { type: 'refused', error });
    socket.close(1008, error.code);
  }

  /** Espera o cliente se apresentar; depois disso, cada quadro é uma chamada. */
  private greet(socket: WebSocket, trusted: boolean): void {
    const timer = setTimeout(
      () => this.refuse(socket, { code: 'hello-timeout', message: 'O cliente não se apresentou.' }),
      HELLO_MS,
    );
    socket.on('close', () => {
      clearTimeout(timer);
      this.clients.delete(socket);
      this.tokens.delete(socket);
    });
    socket.on('message', (raw) => {
      const frame = parse(raw);
      if (!frame)
        return this.refuse(socket, { code: 'invalid-frame', message: 'Quadro fora do protocolo.' });
      if (this.clients.has(socket)) return void this.call(socket, frame);
      clearTimeout(timer);
      this.admit(socket, frame, trusted);
    });
  }

  /** O cliente se apresentou: entra (`welcome` ou `paired`) ou é recusado. */
  private admit(socket: WebSocket, frame: ClientFrame, trusted: boolean): void {
    const entry = this.entry(frame, trusted);
    if (!entry.ok) return this.refuse(socket, entry.error);
    const { server, token } = entry.value;
    this.clients.add(socket);
    if (!trusted && token !== null) this.tokens.set(socket, token);
    if (frame.type === 'pair' && token !== null)
      return this.send(socket, { type: 'paired', protocol: PROTOCOL, server, token });
    this.send(socket, { type: 'welcome', protocol: PROTOCOL, server });
  }

  /** Quem é o servidor e o token do cliente (o novo, num pareamento), ou por que ele não entra. */
  private entry(
    frame: ClientFrame,
    trusted: boolean,
  ): Result<{ server: ServerInfo; token: string | null }, AppError> {
    const refusal = mismatch(frame);
    if (refusal) return fail(refusal);
    const gate = this.gate;
    if (!gate || frame.type === 'call')
      return fail({ code: 'hello-first', message: 'Apresente-se antes de chamar.' });
    const info = gate.info();
    if (!info.ok) return info;
    const token =
      frame.type === 'pair' ? gate.pair(frame.code, frame.device) : this.check(frame, trusted);
    return token.ok ? ok({ server: info.value, token: token.value }) : token;
  }

  /** O token de quem chega pela rede, conferido (no socket local, nenhum é preciso). */
  private check(
    frame: Extract<ClientFrame, { type: 'hello' }>,
    trusted: boolean,
  ): Result<string | null, AppError> {
    if (trusted) return ok(null);
    const gate = this.gate;
    if (!frame.token || !gate)
      return fail({ code: 'unauthorized', message: 'Esta máquina não está pareada.' });
    const device = gate.authorize(frame.token);
    return device.ok ? ok(frame.token) : device;
  }

  private async call(socket: WebSocket, frame: ClientFrame): Promise<void> {
    if (frame.type !== 'call')
      return this.refuse(socket, {
        code: 'invalid-frame',
        message: 'Só chamadas depois do hello.',
      });
    const token = this.tokens.get(socket);
    const allowed = token === undefined || !this.gate ? undefined : this.gate.authorize(token);
    if (allowed && !allowed.ok) {
      this.send(socket, { type: 'reply', id: frame.id, result: allowed });
      return this.refuse(socket, allowed.error);
    }
    const handler = this.handlers.get(frame.channel);
    const result = handler
      ? await dispatch(handler, frame.input)
      : fail({ code: 'unknown-channel', message: `O servidor não atende ${frame.channel}.` });
    if (socket.readyState === socket.OPEN)
      this.send(socket, { type: 'reply', id: frame.id, result });
  }
}
