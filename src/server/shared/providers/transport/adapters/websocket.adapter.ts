import { chmodSync, existsSync, rmSync } from 'node:fs';
import { createServer as createHttp, type Server } from 'node:http';
import { connect } from 'node:net';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { dispatch } from '../../../../../shared/kernel/dispatch';
import type { AppError } from '../../../../../shared/kernel/error';
import type { DataOf, Event } from '../../../../../shared/kernel/events';
import type { Handler } from '../../../../../shared/kernel/handler';
import { describeIssues } from '../../../../../shared/kernel/issues';
import type { Log } from '../../../../../shared/kernel/log';
import { negotiate } from '../../../../../shared/kernel/protocol';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { tolerate } from '../../../../../shared/kernel/tolerant';
import {
  CAPABILITIES,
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
/** O intervalo mínimo entre dois avisos do mesmo evento com a mesma chave (o último sempre vai). */
const COALESCE_MS = 100;

/** Um cliente que entrou: quem ele disse ser e o que sabe fazer. */
interface Client {
  readonly id: string;
  readonly capabilities: readonly string[];
}

/** Um aviso com chave em espera: o último dado que chegou no intervalo, e o relógio do intervalo. */
interface Held {
  data: unknown;
  waiting: boolean;
  readonly timer: ReturnType<typeof setInterval>;
}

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
    const parsed = tolerate(clientFrameSchema, JSON.parse(raw.toString()));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** As versões que um lado fala, por extenso (`2`, ou `1 a 3`). */
function spoken(protocol: number | { readonly min: number; readonly max: number }): string {
  if (typeof protocol === 'number') return String(protocol);
  return protocol.min === protocol.max
    ? String(protocol.min)
    : `${String(protocol.min)} a ${String(protocol.max)}`;
}

/** Por que o cliente não entra: chamou antes do hello, ou não fala nenhuma versão em comum. */
function mismatch(frame: ClientFrame): AppError | undefined {
  if (frame.type === 'call')
    return { code: 'hello-first', message: 'Apresente-se antes de chamar.' };
  if (negotiate(PROTOCOL, frame.protocol) !== undefined) return undefined;
  return {
    code: 'protocol-mismatch',
    message: `O servidor fala o protocolo ${spoken(PROTOCOL)}; o cliente, ${spoken(frame.protocol)}.`,
  };
}

/**
 * O transporte por WebSocket (`ws`) no socket local: o cliente se apresenta (`hello`, com as
 * versões do protocolo que fala e o que sabe fazer), recebe as boas-vindas (a versão escolhida) e
 * então chama operações (`call` → `reply`) e ouve os eventos (`event`). Ninguém precisa de token: o
 * arquivo só abre para o dono.
 */
export class WebsocketAdapter extends TransportProvider {
  /** O registro, onde vão os erros do socket e os handlers que lançam. */
  constructor(private readonly log: Log) {
    super();
  }

  private readonly clients = new Map<WebSocket, Client>();
  private readonly handlers = new Map<string, Handler>();
  private readonly held = new Map<string, Held>();
  private readonly listeners: {
    readonly capability: string;
    readonly listener: (client: string) => void;
  }[] = [];
  private gate: Gate | undefined;
  private local: Server | undefined;
  private arrived = 0;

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

  override publish<E extends Event>(
    event: E,
    data: DataOf<E>,
    key?: string,
  ): Result<number, AppError> {
    const parsed = event.data.safeParse(data);
    if (!parsed.success)
      return fail({
        code: 'invalid-event',
        message: `${event.channel}: ${describeIssues(parsed.error)}`,
      });
    if (key === undefined) return ok(this.spread(event.channel, parsed.data));
    const id = `${event.channel}\n${key}`;
    const held = this.held.get(id);
    if (held) {
      held.data = parsed.data;
      held.waiting = true;
      return ok(0);
    }
    const timer = setInterval(() => this.release(id, event.channel), COALESCE_MS);
    timer.unref();
    this.held.set(id, { data: parsed.data, waiting: false, timer });
    return ok(this.spread(event.channel, parsed.data));
  }

  override audience(capability: string): Result<string[], AppError> {
    return ok(
      [...this.clients.values()]
        .filter((client) => client.capabilities.includes(capability))
        .map((client) => client.id),
    );
  }

  override arrivals(
    capability: string,
    listener: (client: string) => void,
  ): Result<boolean, AppError> {
    this.listeners.push({ capability, listener });
    return ok(true);
  }

  override async close(): Promise<Result<boolean, AppError>> {
    this.held.forEach((held) => clearInterval(held.timer));
    this.held.clear();
    this.clients.forEach((_client, socket) => socket.close(1001, 'O servidor está parando.'));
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

  /** Manda o evento a todos os clientes; quantos receberam. */
  private spread(name: string, data: unknown): number {
    this.clients.forEach((_client, socket) => this.send(socket, { type: 'event', name, data }));
    return this.clients.size;
  }

  /** Fim do intervalo de um aviso com chave: o último que chegou vai; sem nenhum, a chave sai. */
  private release(id: string, channel: string): void {
    const held = this.held.get(id);
    if (!held) return;
    if (!held.waiting) {
      clearInterval(held.timer);
      this.held.delete(id);
      return;
    }
    held.waiting = false;
    this.spread(channel, held.data);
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

  /** O cliente se apresentou: entra (`welcome`, com a versão escolhida) ou é recusado. */
  private admit(socket: WebSocket, frame: ClientFrame): void {
    const entry = this.entry(frame);
    if (!entry.ok || frame.type !== 'hello')
      return this.refuse(
        socket,
        entry.ok ? { code: 'hello-first', message: 'Apresente-se antes de chamar.' } : entry.error,
      );
    this.arrived += 1;
    const client: Client = frame.client ?? {
      id: `client-${String(this.arrived)}`,
      capabilities: [],
    };
    this.clients.set(socket, client);
    this.send(socket, {
      type: 'welcome',
      protocol: negotiate(PROTOCOL, frame.protocol) ?? PROTOCOL.max,
      range: PROTOCOL,
      capabilities: [CAPABILITIES.events],
      server: entry.value,
    });
    this.listeners
      .filter((item) => client.capabilities.includes(item.capability))
      .forEach((item) => item.listener(client.id));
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
      ? await dispatch(handler, frame.input, { log: this.log })
      : fail({ code: 'unknown-channel', message: `O servidor não atende ${frame.channel}.` });
    if (socket.readyState === socket.OPEN)
      this.send(socket, { type: 'reply', id: frame.id, result });
  }
}
