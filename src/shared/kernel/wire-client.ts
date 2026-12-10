import type { Invoke } from './bridge';
import type { AppError } from './error';
import { fail, type Result } from './result';

/** A conexão aberta, como o cliente a usa: mandar um texto. */
export interface WireSocket {
  send(text: string): void;
}

/** O que a conexão conta ao cliente: abriu, chegou um texto, fechou (ou nem chegou a abrir). */
interface WireSignals {
  opened(): void;
  received(text: string): void;
  closed(): void;
}

/** Como o cliente se conecta e o que ele faz com o que chega. */
export interface WireOptions {
  /** Abre uma conexão nova (o WebSocket do navegador; um dublê na spec), avisando os sinais. */
  readonly dial: (signals: WireSignals) => WireSocket;
  /** Roda `task` daqui a `ms`: o relógio fica com quem monta. */
  readonly later: (task: () => void, ms: number) => void;
  /** Um evento que chegou: o canal e o que ele carrega, ainda sem validar. */
  readonly event: (channel: string, data: unknown) => void;
  /** A conexão voltou depois de cair: o que se perdeu enquanto ela esteve fora quem mostra relê. */
  readonly restored: () => void;
}

/** Quanto esperar a mais a cada tentativa de conexão, e o máximo. */
const STEP_MS = 500;
const MAX_DELAY_MS = 5_000;

function offline(): Result<never, AppError> {
  return fail({
    code: 'server-offline',
    message: 'O servidor de desenvolvimento do modo web não está respondendo.',
  });
}

/** O quadro de um texto, ou `undefined` quando o texto não é JSON de um objeto. */
function frameOf(text: string): object | undefined {
  try {
    const frame: unknown = JSON.parse(text);
    return typeof frame === 'object' && frame !== null ? frame : undefined;
  } catch {
    return undefined;
  }
}

/** A resposta de uma chamada (`reply`): o id dela e o resultado. */
function replyOf(frame: object): { id: number; result: unknown } | undefined {
  if (!('type' in frame) || frame.type !== 'reply' || !('id' in frame) || !('result' in frame))
    return undefined;
  return typeof frame.id === 'number' ? { id: frame.id, result: frame.result } : undefined;
}

/** Um evento (`event`): o canal e o que ele carrega. */
function eventOf(frame: object): { channel: string; data: unknown } | undefined {
  if (!('type' in frame) || frame.type !== 'event' || !('name' in frame)) return undefined;
  if (typeof frame.name !== 'string') return undefined;
  return { channel: frame.name, data: 'data' in frame ? frame.data : undefined };
}

/**
 * O cliente do protocolo do servidor (`call` → `reply`, e os `event`) por um socket que cai e volta:
 * a ponte do modo web, em que a página fala com o gateway do servidor de desenvolvimento. Uma chamada
 * feita sem conexão espera a próxima; a conexão que cai faz as chamadas em voo (e as que esperavam)
 * falharem com `server-offline`, e uma nova tentativa vem logo depois, cada vez mais espaçada.
 */
export class WireClient {
  private socket: WireSocket | undefined;
  private connected = false;
  /** Se alguma conexão já abriu: a próxima que abrir é uma volta. */
  private returning = false;
  private attempts = 0;
  private next = 0;
  private readonly pending = new Map<number, (result: unknown) => void>();
  private queue: string[] = [];

  constructor(private readonly options: WireOptions) {}

  /** Abre a primeira conexão. */
  connect(): void {
    this.open();
  }

  /** Chama uma operação: o que `window.verbo` usa em cada método. */
  readonly invoke: Invoke = (channel, input) =>
    new Promise((resolve) => {
      const id = this.next;
      this.next += 1;
      this.pending.set(id, resolve);
      const text = JSON.stringify({ type: 'call', id, channel, input });
      if (this.connected) this.socket?.send(text);
      else this.queue.push(text);
    });

  private open(): void {
    this.socket = this.options.dial({
      opened: () => this.ready(),
      received: (text) => this.receive(text),
      closed: () => this.lost(),
    });
  }

  private ready(): void {
    this.connected = true;
    this.attempts = 0;
    const queued = this.queue;
    this.queue = [];
    queued.forEach((text) => this.socket?.send(text));
    if (this.returning) this.options.restored();
    this.returning = true;
  }

  private receive(text: string): void {
    const frame = frameOf(text);
    if (!frame) return;
    const reply = replyOf(frame);
    if (reply) {
      const resolve = this.pending.get(reply.id);
      this.pending.delete(reply.id);
      return resolve?.(reply.result);
    }
    const event = eventOf(frame);
    if (event) this.options.event(event.channel, event.data);
  }

  /** A conexão caiu (ou não abriu): o que esperava falha, e outra tentativa vem depois. */
  private lost(): void {
    this.connected = false;
    this.socket = undefined;
    this.queue = [];
    this.pending.forEach((reply) => reply(offline()));
    this.pending.clear();
    this.attempts += 1;
    this.options.later(() => this.open(), Math.min(MAX_DELAY_MS, STEP_MS * this.attempts));
  }
}
