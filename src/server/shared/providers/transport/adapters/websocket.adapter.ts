import { chmodSync, existsSync, rmSync } from 'node:fs';
import { createServer as createHttp, type Server } from 'node:http';
import { connect } from 'node:net';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { dispatch } from '../../../../../shared/kernel/dispatch';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Handler } from '../../../../../shared/kernel/handler';
import type { Log } from '../../../../../shared/kernel/log';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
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

/** Escuta no socket (`path`); o erro, quando não abre. */
function listening(server: Server, target: { readonly path: string }): Promise<Error | null> {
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

function parse(raw: RawData): ClientFrame | undefined {
  try {
    const parsed = clientFrameSchema.safeParse(JSON.parse(raw.toString()));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** Por que o cliente não entra: chamou antes do hello, ou fala outro protocolo. */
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
 * O transporte por WebSocket (`ws`) no socket local: o cliente se apresenta (`hello`), recebe as
 * boas-vindas e então chama operações (`call` → `reply`). Ninguém precisa de token: o arquivo só
 * abre para o dono.
 */
export class WebsocketAdapter extends TransportProvider {
  /** O registro, onde vão os erros do socket e os handlers que lançam. */
  constructor(private readonly log: Log) {
    super();
  }

  private readonly clients = new Set<WebSocket>();
  private readonly handlers = new Map<string, Handler>();
  private gate: Gate | undefined;
  private local: Server | undefined;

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
    this.attach(server);
    const error = await listening(server, { path: local });
    if (error) return fail({ code: 'listen-failed', message: error.message });
    if (!isPipe(local)) chmodSync(local, 0o600);
    this.local = server;
    return ok(local);
  }

  override broadcast(name: string, data: unknown): Result<number, AppError> {
    this.clients.forEach((socket) => this.send(socket, { type: 'event', name, data }));
    return ok(this.clients.size);
  }

  override async close(): Promise<Result<boolean, AppError>> {
    this.clients.forEach((socket) => socket.close(1001, 'O servidor está parando.'));
    await closing(this.local);
    this.local = undefined;
    return ok(true);
  }

  private attach(server: Server): void {
    const sockets = new WebSocketServer({ server, maxPayload: MAX_PAYLOAD });
    // Os erros de escutar chegam pelo `listening`; os outros só vão para o registro, sem derrubar.
    sockets.on('error', (error) => {
      this.log.write({ level: 'error', scope: 'transport', message: 'Erro no socket.', error });
    });
    sockets.on('connection', (socket) => this.greet(socket));
  }

  private send(socket: WebSocket, frame: ServerFrame): void {
    socket.send(JSON.stringify(frame));
  }

  private refuse(socket: WebSocket, error: AppError): void {
    this.send(socket, { type: 'refused', error });
    socket.close(1008, error.code);
  }

  /** Espera o cliente se apresentar; depois disso, cada quadro é uma chamada. */
  private greet(socket: WebSocket): void {
    const timer = setTimeout(
      () => this.refuse(socket, { code: 'hello-timeout', message: 'O cliente não se apresentou.' }),
      HELLO_MS,
    );
    socket.on('close', () => {
      clearTimeout(timer);
      this.clients.delete(socket);
    });
    socket.on('message', (raw) => {
      const frame = parse(raw);
      if (!frame)
        return this.refuse(socket, { code: 'invalid-frame', message: 'Quadro fora do protocolo.' });
      if (this.clients.has(socket))
        return void this.call(socket, frame).catch((error: unknown) => {
          this.log.write({ level: 'error', scope: 'transport', message: 'A chamada caiu.', error });
        });
      clearTimeout(timer);
      this.admit(socket, frame);
    });
  }

  /** O cliente se apresentou: entra (`welcome`) ou é recusado. */
  private admit(socket: WebSocket, frame: ClientFrame): void {
    const entry = this.entry(frame);
    if (!entry.ok) return this.refuse(socket, entry.error);
    this.clients.add(socket);
    this.send(socket, { type: 'welcome', protocol: PROTOCOL, server: entry.value });
  }

  /** Quem é o servidor, ou por que o cliente não entra. */
  private entry(frame: ClientFrame): Result<ServerInfo, AppError> {
    const refusal = mismatch(frame);
    if (refusal) return fail(refusal);
    if (!this.gate) return fail({ code: 'hello-first', message: 'Apresente-se antes de chamar.' });
    return this.gate.info();
  }

  private async call(socket: WebSocket, frame: ClientFrame): Promise<void> {
    if (frame.type !== 'call')
      return this.refuse(socket, {
        code: 'invalid-frame',
        message: 'Só chamadas depois do hello.',
      });
    const handler = this.handlers.get(frame.channel);
    const result = handler
      ? await dispatch(handler, frame.input, this.log)
      : fail({ code: 'unknown-channel', message: `O servidor não atende ${frame.channel}.` });
    if (socket.readyState === socket.OPEN)
      this.send(socket, { type: 'reply', id: frame.id, result });
  }
}
