import { connect as connectSocket } from 'node:net';
import { WebSocket, type RawData } from 'ws';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { LinkState } from '../../../../../shared/schemas/host.schema';
import {
  PROTOCOL,
  serverFrameSchema,
  type ClientFrame,
  type ServerFrame,
  type ServerInfo,
} from '../../../../../shared/schemas/wire.schema';
import { LinkProvider, type Link, type Target } from '../link.provider';

/** Onde fica o servidor desta máquina e como esta máquina se apresenta aos outros. */
export interface LinkOptions {
  /** O socket local (ou o pipe no Windows) do servidor desta máquina. */
  readonly socket: string;
  /** O nome desta máquina, mostrado no servidor remoto quando ela pareia. */
  readonly device: string;
  /** Chamado quando o servidor desta máquina não volta: quem monta decide como subi-lo. */
  readonly revive?: () => void;
  /** Quanto uma chamada espera a conexão voltar antes de falhar. */
  readonly waitMs?: number;
}

type Reply = (result: Result<unknown, AppError>) => void;

/** Depois de quantas tentativas sem o servidor local ele é subido de novo. */
const REVIVE_AFTER = 3;

function parse(raw: RawData): ServerFrame | undefined {
  try {
    const parsed = serverFrameSchema.safeParse(JSON.parse(raw.toString()));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

function offline(message = 'O servidor do Verbo não está respondendo.'): Result<never, AppError> {
  return fail({ code: 'server-offline', message });
}

/**
 * A conexão por WebSocket (`ws`) com o protocolo do servidor: `hello` (com o token, para um remoto),
 * as boas-vindas e então `call` → `reply`. O servidor desta máquina é alcançado pelo socket local.
 */
export class WebsocketAdapter extends LinkProvider {
  private socket: WebSocket | undefined;
  private target: Target | undefined;
  private state: LinkState = 'offline';
  private server: ServerInfo | null = null;
  private error: string | null = null;
  private generation = 0;
  private attempts = 0;
  private next = 0;
  private readonly pending = new Map<number, Reply>();
  private waiters: (() => void)[] = [];

  constructor(private readonly options: LinkOptions) {
    super();
  }

  override connect(target: Target): Promise<Result<ServerInfo, AppError>> {
    this.generation += 1;
    // A conexão antiga some sem passar pelo `lost` (outra geração): as chamadas dela falham aqui,
    // senão quem espera (um `send` de chat, por exemplo) ficaria preso para sempre.
    this.pending.forEach((reply) => reply(offline('A conexão com o servidor foi refeita.')));
    this.pending.clear();
    this.socket?.close();
    this.socket = undefined;
    this.target = target;
    this.attempts = 0;
    this.server = null;
    this.error = null;
    return this.open(this.generation);
  }

  override async pair(
    address: string,
    code: string,
  ): Promise<Result<{ token: string; server: ServerInfo }, AppError>> {
    const socket = this.socketTo(address);
    const result = await new Promise<Result<{ token: string; server: ServerInfo }, AppError>>(
      (resolve) => {
        socket.once('open', () =>
          this.send(socket, {
            type: 'pair',
            protocol: PROTOCOL,
            code,
            device: this.options.device,
          }),
        );
        socket.on('message', (raw) => {
          const frame = parse(raw);
          if (frame?.type === 'paired') resolve(ok({ token: frame.token, server: frame.server }));
          if (frame?.type === 'refused') resolve(fail(frame.error));
        });
        socket.once('error', (error) => resolve(offline(error.message)));
        socket.once('close', () => resolve(offline()));
      },
    );
    socket.close();
    return result;
  }

  override async call(channel: string, input: unknown): Promise<Result<unknown, AppError>> {
    if (this.state !== 'connected' && !(await this.ready()))
      return offline(this.error ?? undefined);
    const socket = this.socket;
    if (!socket) return offline();
    const id = this.next;
    this.next += 1;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.send(socket, { type: 'call', id, channel, input });
    });
  }

  override status(): Result<Link, AppError> {
    return ok({ state: this.state, server: this.server, error: this.error });
  }

  private socketTo(address: string | null): WebSocket {
    if (address !== null) return new WebSocket(address);
    return new WebSocket('ws://verbo.local/', {
      createConnection: () => connectSocket(this.options.socket),
    });
  }

  private send(socket: WebSocket, frame: ClientFrame): void {
    socket.send(JSON.stringify(frame));
  }

  /** Espera a conexão (até `waitMs`); `false` quando ela não veio ou foi recusada. */
  private ready(): Promise<boolean> {
    if (this.state === 'refused' || !this.target) return Promise.resolve(false);
    return new Promise((resolve) => {
      const done = (): void => resolve(this.state === 'connected');
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((waiter) => waiter !== wake);
        done();
      }, this.options.waitMs ?? 15_000);
      const wake = (): void => {
        clearTimeout(timer);
        done();
      };
      this.waiters.push(wake);
    });
  }

  private wake(): void {
    const waiters = this.waiters;
    this.waiters = [];
    waiters.forEach((waiter) => waiter());
  }

  private open(generation: number): Promise<Result<ServerInfo, AppError>> {
    const target = this.target;
    if (!target) return Promise.resolve(offline());
    this.state = 'connecting';
    const socket = this.socketTo(target.address);
    return new Promise((resolve) => {
      socket.once('open', () =>
        this.send(socket, {
          type: 'hello',
          protocol: PROTOCOL,
          ...(target.token === null ? {} : { token: target.token }),
        }),
      );
      socket.on('message', (raw) => this.receive(socket, generation, raw, resolve));
      socket.on('error', (error) => {
        if (generation === this.generation) this.error = error.message;
      });
      socket.once('close', () => {
        resolve(offline(this.error ?? undefined));
        this.lost(socket, generation);
      });
    });
  }

  private receive(
    socket: WebSocket,
    generation: number,
    raw: RawData,
    resolve: (result: Result<ServerInfo, AppError>) => void,
  ): void {
    const frame = parse(raw);
    if (!frame || generation !== this.generation) return void socket.close();
    if (frame.type === 'welcome') {
      this.socket = socket;
      this.state = 'connected';
      this.server = frame.server;
      this.error = null;
      this.attempts = 0;
      this.wake();
      return resolve(ok(frame.server));
    }
    if (frame.type === 'refused') {
      this.state = 'refused';
      this.error = frame.error.message;
      this.wake();
      return resolve(fail(frame.error));
    }
    if (frame.type === 'reply') {
      this.pending.get(frame.id)?.(frame.result);
      this.pending.delete(frame.id);
    }
  }

  /** A conexão caiu: as chamadas em voo falham e, sem recusa, ela tenta voltar. */
  private lost(socket: WebSocket, generation: number): void {
    if (generation !== this.generation) return;
    if (this.socket === socket) this.socket = undefined;
    this.pending.forEach((reply) => reply(offline('A conexão com o servidor caiu.')));
    this.pending.clear();
    if (this.state === 'refused') return;
    this.state = 'connecting';
    this.attempts += 1;
    if (this.target?.address === null && this.attempts === REVIVE_AFTER) this.options.revive?.();
    const delay = Math.min(5_000, 500 * this.attempts);
    setTimeout(() => {
      if (generation === this.generation) void this.open(generation);
    }, delay);
  }
}
