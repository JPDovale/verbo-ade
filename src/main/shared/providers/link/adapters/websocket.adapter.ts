import { connect as connectSocket } from 'node:net';
import { WebSocket, type RawData } from 'ws';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { tolerate } from '../../../../../shared/kernel/tolerant';
import type { LinkState } from '../../../../../shared/schemas/host.schema';
import {
  PROTOCOL,
  serverFrameSchema,
  type ClientFrame,
  type ServerFrame,
  type ServerInfo,
} from '../../../../../shared/schemas/wire.schema';
import { LinkProvider, type Link } from '../link.provider';

/** Onde fica o servidor desta máquina e como subi-lo de novo. */
export interface LinkOptions {
  /** O socket local (ou o pipe no Windows) do servidor desta máquina. */
  readonly socket: string;
  /** Chamado quando o servidor desta máquina não volta: quem monta decide como subi-lo. */
  readonly revive?: () => void;
  /**
   * Depois de quantas tentativas sem o servidor o `revive` é chamado (3). Com o serviço do sistema,
   * que já sobe o servidor de novo sozinho, a espera é maior: um servidor solto subido antes tomaria
   * o lugar do serviço.
   */
  readonly reviveAfter?: number | undefined;
  /** Quanto uma chamada espera a conexão voltar antes de falhar. */
  readonly waitMs?: number;
  /** Quem este cliente é e o que ele sabe fazer (o piloto do navegador), dito no `hello`. */
  readonly client?: { readonly id: string; readonly capabilities: readonly string[] };
  /**
   * Como esperar até a próxima tentativa de voltar (por padrão, um timer do Node): quem testa passa
   * um que anota quanto esperaria e segue na hora.
   */
  readonly later?: (run: () => void, ms: number) => void;
}

type Listener = (channel: string, data: unknown) => void;

type Reply = (result: Result<unknown, AppError>) => void;

/** Depois de quantas tentativas sem o servidor local ele é subido de novo. */
const REVIVE_AFTER = 3;
/**
 * A espera entre as tentativas de voltar cresce este tanto a cada uma, até `RETRY_MAX_MS`: o
 * servidor que volta (o reinício de uma atualização) é achado em até 1 s depois de subir.
 */
const RETRY_STEP_MS = 250;
const RETRY_MAX_MS = 1000;

function afterTimeout(run: () => void, ms: number): void {
  setTimeout(run, ms);
}

function parse(raw: RawData): ServerFrame | undefined {
  try {
    const parsed = tolerate(serverFrameSchema, JSON.parse(raw.toString()));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

function offline(message = 'O servidor do Verbo não está respondendo.'): Result<never, AppError> {
  return fail({ code: 'server-offline', message });
}

/**
 * A conexão por WebSocket (`ws`), pelo socket local, com o protocolo do servidor: `hello` (a faixa
 * de versões e as capacidades), as boas-vindas e então `call` → `reply`, com os eventos (`event`)
 * chegando a quem ouve.
 */
export class WebsocketAdapter extends LinkProvider {
  private socket: WebSocket | undefined;
  /** Se alguém já pediu a conexão (antes disso, as chamadas não esperam por ela). */
  private wanted = false;
  private state: LinkState = 'offline';
  private server: ServerInfo | null = null;
  private error: string | null = null;
  private generation = 0;
  private attempts = 0;
  private next = 0;
  private readonly pending = new Map<number, Reply>();
  private waiters: (() => void)[] = [];
  private readonly listeners: Listener[] = [];

  constructor(private readonly options: LinkOptions) {
    super();
  }

  override connect(): Promise<Result<ServerInfo, AppError>> {
    this.generation += 1;
    // A conexão antiga some sem passar pelo `lost` (outra geração): as chamadas dela falham aqui,
    // senão quem espera (um `send` de chat, por exemplo) ficaria preso para sempre.
    this.pending.forEach((reply) => reply(offline('A conexão com o servidor foi refeita.')));
    this.pending.clear();
    this.socket?.close();
    this.socket = undefined;
    this.wanted = true;
    this.attempts = 0;
    this.server = null;
    this.error = null;
    return this.open(this.generation);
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

  override dropped(): Promise<Result<boolean, AppError>> {
    const socket = this.socket;
    if (!socket || this.state !== 'connected') return Promise.resolve(ok(false));
    // Preso ao socket de agora: a conexão que volta depois (ou a de um `connect`) é outra.
    return new Promise((resolve) => {
      socket.once('close', () => resolve(ok(true)));
    });
  }

  override listen(listener: Listener): Result<boolean, AppError> {
    this.listeners.push(listener);
    return ok(true);
  }

  private tell(channel: string, data: unknown): void {
    this.listeners.forEach((listener) => listener(channel, data));
  }

  private socketTo(): WebSocket {
    return new WebSocket('ws://verbo.local/', {
      createConnection: () => connectSocket(this.options.socket),
    });
  }

  private send(socket: WebSocket, frame: ClientFrame): void {
    socket.send(JSON.stringify(frame));
  }

  /** Espera a conexão (até `waitMs`); `false` quando ela não veio ou foi recusada. */
  private ready(): Promise<boolean> {
    if (this.state === 'refused' || !this.wanted) return Promise.resolve(false);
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
    this.state = 'connecting';
    const socket = this.socketTo();
    return new Promise((resolve) => {
      socket.once('open', () =>
        this.send(socket, {
          type: 'hello',
          protocol: PROTOCOL,
          ...(this.options.client
            ? {
                client: {
                  id: this.options.client.id,
                  capabilities: [...this.options.client.capabilities],
                },
              }
            : {}),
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
      resolve(ok(frame.server));
      return this.tell(hostEvents.restored.channel, {});
    }
    if (frame.type === 'refused') {
      this.state = 'refused';
      this.error = frame.error.message;
      this.wake();
      return resolve(fail(frame.error));
    }
    if (frame.type === 'event') return this.tell(frame.name, frame.data);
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
    if (this.attempts === (this.options.reviveAfter ?? REVIVE_AFTER)) this.options.revive?.();
    const delay = Math.min(RETRY_MAX_MS, RETRY_STEP_MS * this.attempts);
    (this.options.later ?? afterTimeout)(() => {
      if (generation === this.generation) void this.open(generation);
    }, delay);
  }
}
