import { connect as connectSocket } from 'node:net';
import type { Duplex } from 'node:stream';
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

/**
 * Por onde se chega ao servidor: o socket local (ou o pipe no Windows) do desta máquina, ou `dial`,
 * que abre a cada tentativa um fio já ligado ao de outra máquina (o stdio do túnel).
 */
type Reach =
  | { readonly socket: string; readonly dial?: undefined }
  | { readonly dial: () => Duplex; readonly socket?: undefined };

/** Onde fica o servidor da máquina e como subi-lo de novo. */
export type LinkOptions = Reach & {
  /** Chamado quando o servidor desta máquina não volta: quem monta decide como subi-lo. */
  readonly revive?: () => void;
  /**
   * Depois de quantas tentativas sem o servidor o `revive` é chamado (3). Com o serviço do sistema,
   * que já sobe o servidor de novo sozinho, a espera é maior: um servidor solto subido antes tomaria
   * o lugar do serviço.
   */
  readonly reviveAfter?: number | undefined;
  /**
   * Depois de quantas tentativas sem o servidor as chamadas deixam de esperar por ele e falham com
   * `server-unreachable` (48, perto de 45 s na conexão local). A conexão segue tentando: o servidor
   * que vier depois é achado do mesmo jeito.
   */
  readonly giveUpAfter?: number;
  /** Quanto uma chamada espera a conexão voltar antes de falhar. */
  readonly waitMs?: number;
  /** Quem este cliente é e o que ele sabe fazer (o piloto do navegador), dito no `hello`. */
  readonly client?: { readonly id: string; readonly capabilities: readonly string[] };
  /**
   * Quanto esperar (em ms) antes da tentativa seguinte, dadas as falhas seguidas até aqui; `null`
   * para de tentar até alguém chamar `connect()` (uma falha que não se resolve sozinha). Sem ela,
   * a espera da conexão local, que volta sempre: 250 ms por tentativa, até 1 s.
   *
   * Com ela, uma recusa do servidor que não é de protocolo (ele não ouviu a apresentação a tempo,
   * numa linha lenta) também é uma falha a tentar de novo; sem ela, toda recusa para a conexão, como
   * sempre.
   */
  readonly retry?: (attempts: number) => number | null;
  /**
   * Quanto a conexão precisa ter ficado de pé (em ms) para a queda dela começar a contagem das
   * falhas seguidas do zero. Sem isto, qualquer conexão que chegou às boas-vindas zera a contagem (a
   * conexão local). Com isto, um servidor que dá as boas-vindas e cai em seguida continua contando:
   * a espera entre as tentativas segue crescendo.
   */
  readonly steadyMs?: number;
  /**
   * Como esperar até a próxima tentativa de voltar (por padrão, um timer do Node): quem testa passa
   * um que anota quanto esperaria e segue na hora.
   */
  readonly later?: (run: () => void, ms: number) => void;
};

type Listener = (channel: string, data: unknown) => void;

type Reply = (result: Result<unknown, AppError>) => void;

/** Depois de quantas tentativas sem o servidor local ele é subido de novo. */
const REVIVE_AFTER = 3;
/**
 * A espera entre as tentativas de voltar da conexão local cresce este tanto a cada uma, até
 * `RETRY_MAX_MS`: o servidor que volta (o reinício de uma atualização) é achado em até 1 s depois de
 * subir.
 */
const RETRY_STEP_MS = 250;
const RETRY_MAX_MS = 1000;
/**
 * Depois de quantas tentativas sem o servidor as chamadas desistem dele: na conexão local, as esperas
 * somam perto de 45 s, o teto da espera da interface pelo servidor que sobe (o `revive` do serviço,
 * perto de 20 s, e a subida). Até lá, uma chamada que falha é `server-offline` (ele está voltando, e
 * a tela espera o `host:restored`); depois, `server-unreachable`, um erro que a tela mostra.
 */
const GIVE_UP_AFTER = 48;

function afterTimeout(run: () => void, ms: number): void {
  setTimeout(run, ms);
}

/** O maior quadro aceito do servidor: o mesmo teto que ele aceita dos clientes (64 MiB). */
const MAX_PAYLOAD = 64 * 1024 * 1024;

/** A recusa de quem fala outra versão do protocolo: tentar de novo não muda nada. */
const PROTOCOL_MISMATCH = 'protocol-mismatch';

/**
 * Os avisos que são desta conexão (`host:restored`, quando ela entra), nunca de um servidor: um que
 * os mandasse faria as janelas relerem tudo quando ele quisesse. O `host:upgrading` é do servidor.
 */
const OWN: ReadonlySet<string> = new Set(
  [hostEvents.restored, hostEvents.unreachable].map((event) => event.channel),
);

/** A espera da conexão local antes de cada nova tentativa. */
function localRetry(attempts: number): number {
  return Math.min(RETRY_MAX_MS, RETRY_STEP_MS * attempts);
}

function parse(raw: RawData): ServerFrame | undefined {
  try {
    const parsed = tolerate(serverFrameSchema, JSON.parse(raw.toString()));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

const SILENT = 'O servidor do Verbo não está respondendo.';

function offline(message = SILENT): Result<never, AppError> {
  return fail({ code: 'server-offline', message });
}

/**
 * A conexão por WebSocket (`ws`), pelo socket local ou pelo fio de um túnel, com o protocolo do
 * servidor: `hello` (a faixa de versões e as capacidades), as boas-vindas e então `call` → `reply`,
 * com os eventos (`event`) chegando a quem ouve.
 */
export class WebsocketAdapter extends LinkProvider {
  private socket: WebSocket | undefined;
  /** A tentativa em curso (ainda se apresentando), para largá-la quando a conexão é refeita. */
  private opening: WebSocket | undefined;
  /** Se alguém já pediu a conexão (antes disso, as chamadas não esperam por ela). */
  private wanted = false;
  private state: LinkState = 'offline';
  private server: ServerInfo | null = null;
  private error: string | null = null;
  /** A recusa do servidor (o erro dela), enquanto a conexão está recusada. */
  private refusal: AppError | null = null;
  /** Se as tentativas sem o servidor passaram de `giveUpAfter` (as chamadas não esperam mais). */
  private exhausted = false;
  private generation = 0;
  private attempts = 0;
  private next = 0;
  private readonly pending = new Map<number, Reply>();
  private waiters: (() => void)[] = [];
  private readonly listeners: Listener[] = [];
  private readonly watchers: (() => void)[] = [];
  /** O estado como foi dito por último a quem vigia: só uma mudança de verdade é avisada. */
  private told = '';
  /** Quando a conexão de agora chegou às boas-vindas (`null` sem conexão de pé). */
  private since: number | null = null;

  constructor(private readonly options: LinkOptions) {
    super();
  }

  override connect(): Promise<Result<ServerInfo, AppError>> {
    this.drop('A conexão com o servidor foi refeita.');
    this.socket?.close();
    this.socket = undefined;
    this.wanted = true;
    return this.open(this.generation);
  }

  override close(): Result<boolean, AppError> {
    this.drop('A conexão com o servidor foi fechada.');
    // Sem despedida: quem fecha não espera a outra ponta (o túnel de uma máquina que saiu da lista).
    this.socket?.terminate();
    this.socket = undefined;
    this.wanted = false;
    this.state = 'offline';
    this.wake();
    this.announce();
    return ok(true);
  }

  /**
   * Larga a conexão de antes: ela some sem passar pelo `lost` (outra geração), então as chamadas
   * dela falham aqui, senão quem espera (um `send` de chat, por exemplo) ficaria preso para sempre.
   * A tentativa que ainda se apresentava é cortada, para não sobrar um túnel aberto sem dono.
   */
  private drop(message: string): void {
    this.generation += 1;
    this.since = null;
    this.pending.forEach((reply) => reply(offline(message)));
    this.pending.clear();
    if (this.opening !== this.socket) this.opening?.terminate();
    this.opening = undefined;
    this.attempts = 0;
    this.server = null;
    this.error = null;
    this.refusal = null;
    this.exhausted = false;
  }

  override async call(channel: string, input: unknown): Promise<Result<unknown, AppError>> {
    if (this.state !== 'connected' && !(await this.ready())) return this.unavailable();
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

  override watch(listener: () => void): Result<boolean, AppError> {
    this.watchers.push(listener);
    return ok(true);
  }

  private tell(channel: string, data: unknown): void {
    this.listeners.forEach((listener) => listener(channel, data));
  }

  /** Avisa quem vigia, se o estado (ou o servidor, ou o erro) é outro desde o último aviso. */
  private announce(): void {
    const now = JSON.stringify([this.state, this.server, this.error]);
    if (now === this.told) return;
    this.told = now;
    this.watchers.forEach((watcher) => watcher());
  }

  private socketTo(): WebSocket {
    const options = this.options;
    return new WebSocket('ws://verbo.local/', {
      createConnection: () => (options.dial ? options.dial() : connectSocket(options.socket)),
      maxPayload: MAX_PAYLOAD,
    });
  }

  private send(socket: WebSocket, frame: ClientFrame): void {
    socket.send(JSON.stringify(frame));
  }

  /**
   * Por que a chamada não foi: a recusa do servidor (com o código dela), as tentativas esgotadas
   * (`server-unreachable`) ou, enquanto a conexão ainda tenta voltar, `server-offline`. Só o último
   * é passageiro: quem mostra espera o `host:restored`; os outros são o erro a mostrar.
   */
  private unavailable(): Result<never, AppError> {
    if (this.refusal) return fail(this.refusal);
    if (this.exhausted) return fail({ code: 'server-unreachable', message: this.error ?? SILENT });
    return offline(this.error ?? undefined);
  }

  /** Espera a conexão (até `waitMs`); `false` quando ela não veio, foi recusada ou desistiu. */
  private ready(): Promise<boolean> {
    if (this.state === 'refused' || this.exhausted || !this.wanted) return Promise.resolve(false);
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
    this.announce();
    const socket = this.socketTo();
    this.opening = socket;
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
      this.since = performance.now();
      this.exhausted = false;
      this.wake();
      resolve(ok(frame.server));
      this.announce();
      return this.tell(hostEvents.restored.channel, {});
    }
    if (frame.type === 'refused') return this.refused(socket, frame.error, resolve);
    if (frame.type === 'event') return this.pushed(frame.name, frame.data);
    if (frame.type === 'reply') {
      this.pending.get(frame.id)?.(frame.result);
      this.pending.delete(frame.id);
    }
  }

  /** Um evento que o servidor empurrou: vai a quem ouve, menos os avisos que são só desta conexão. */
  private pushed(channel: string, data: unknown): void {
    if (!OWN.has(channel)) this.tell(channel, data);
  }

  /**
   * A conexão que caiu chegou a ficar de pé pelo tempo que conta (`steadyMs`; sem ele, bastam as
   * boas-vindas)? Então as falhas seguidas recomeçam do zero.
   */
  private stood(): boolean {
    const since = this.since;
    this.since = null;
    return since !== null && performance.now() - since >= (this.options.steadyMs ?? 0);
  }

  /**
   * O servidor recusou a apresentação. Quem fala outro protocolo para aqui (`refused`); outra recusa
   * também para, a não ser que haja uma política de nova tentativa: aí ela é uma falha como as
   * outras (o fim da conexão, logo em seguida, leva à próxima tentativa).
   */
  private refused(
    socket: WebSocket,
    error: AppError,
    resolve: (result: Result<ServerInfo, AppError>) => void,
  ): void {
    this.error = error.message;
    resolve(fail(error));
    if (this.options.retry && error.code !== PROTOCOL_MISMATCH) return void socket.close();
    this.state = 'refused';
    this.refusal = error;
    this.wake();
    this.announce();
  }

  /**
   * O servidor não voltou: quem espera a conexão falha na hora, e quem mostra relê
   * (`host:unreachable`) e mostra o erro. A volta dele, depois, é um `host:restored` como outro.
   */
  private exhaust(): void {
    this.exhausted = true;
    this.wake();
    this.tell(hostEvents.unreachable.channel, {});
  }

  /** A conexão caiu: as chamadas em voo falham e, sem recusa, ela tenta voltar. */
  private lost(socket: WebSocket, generation: number): void {
    if (generation !== this.generation) return;
    if (this.socket === socket) this.socket = undefined;
    this.pending.forEach((reply) => reply(offline('A conexão com o servidor caiu.')));
    this.pending.clear();
    if (this.state === 'refused') return;
    this.count();
    const delay = (this.options.retry ?? localRetry)(this.attempts);
    if (delay === null) return this.rest();
    this.state = 'connecting';
    this.announce();
    (this.options.later ?? afterTimeout)(() => {
      if (generation === this.generation) void this.open(generation);
    }, delay);
  }

  /**
   * Conta mais uma falha seguida (do zero, se a conexão que caiu chegou a ficar de pé): na de
   * `reviveAfter` o servidor é subido de novo, e na de `giveUpAfter` as chamadas desistem dele.
   */
  private count(): void {
    if (this.stood()) this.attempts = 0;
    this.attempts += 1;
    if (this.attempts === (this.options.reviveAfter ?? REVIVE_AFTER)) this.options.revive?.();
    // `>=`: numa remota, a contagem não recomeça com uma volta breve (`steadyMs`), e a desistência
    // vale de novo depois dela.
    if (!this.exhausted && this.attempts >= (this.options.giveUpAfter ?? GIVE_UP_AFTER))
      this.exhaust();
  }

  /** A falha não se resolve sozinha: fora do ar, sem tentar de novo, até um novo `connect()`. */
  private rest(): void {
    this.state = 'offline';
    this.wanted = false;
    this.wake();
    this.announce();
  }
}
