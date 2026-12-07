import { chatsEvents } from '../../../../shared/contracts/chats.contract';
import type { Answer, Arriving, Ask, Pending, Steer } from '../../../../shared/schemas/chat.schema';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Um pedido esperando a pessoa: o id, o pedido e como entregar a resposta ao turno. */
interface Waiting extends Pending {
  readonly reply: (answer: Answer) => void;
}

/**
 * Um turno rodando: qual é ele, como interrompê-lo, quando o provedor já entregou, o texto que está
 * chegando e o pedido que espera a pessoa.
 */
interface Running {
  readonly id: string;
  stop: (() => void) | undefined;
  stopped: boolean;
  /** Como levar uma mensagem da pessoa ao turno (nenhum: o provedor não aceita, ou ainda não disse). */
  steer: Steer | undefined;
  /** Os turnos que param junto com este (os dos subagentes que ele chamou). */
  readonly followers: Set<string>;
  arriving: Arriving | null;
  waiting: Waiting | null;
  /** O prazo (em ms) que passou e interrompeu o turno; `null` enquanto ele está no prazo. */
  overdue: number | null;
}

/** O que os chats estão fazendo agora: respondendo, esperando a pessoa, e os que terminaram sem ela ver. */
export interface Activity {
  readonly working: string[];
  readonly asking: string[];
  /** Entre os que esperam a pessoa, os que pedem uma permissão ou uma aprovação (os outros fazem perguntas). */
  readonly approving: string[];
  readonly unread: string[];
}

/** Um pedido deixado esperando a pessoa: o id dele e a resposta que vai chegar. */
export interface Held {
  readonly id: string;
  readonly answer: Promise<Answer>;
}

/**
 * Os turnos em andamento, por chat, e os chats cujo turno terminou sem a pessoa ver. Só na memória:
 * um turno não sobrevive ao app. O que fazer com eles (parar junto, recusar, os prazos) é dos
 * services dos chats; aqui fica o estado e o aviso de cada mudança aos clientes.
 */
export class TurnsRepository {
  private readonly running = new Map<string, Running>();
  private readonly unread = new Set<string>();
  private turns = 0;
  private asked = 0;

  /** Com o transporte, cada mudança é avisada aos clientes (`chats:changed`, `chats:recorded`). */
  constructor(private readonly transport?: TransportProvider) {}

  /** Marca o chat como ocupado e devolve o id do turno; nenhum quando ele já tem um rodando. */
  start(chat: string): string | undefined {
    if (this.running.has(chat)) return undefined;
    this.turns += 1;
    const id = `turn-${String(this.turns)}`;
    this.running.set(chat, {
      id,
      stop: undefined,
      stopped: false,
      steer: undefined,
      followers: new Set(),
      arriving: null,
      waiting: null,
      overdue: null,
    });
    this.changed(chat);
    return id;
  }

  /** O id do turno rodando no chat (nenhum). */
  turnOf(chat: string): string | undefined {
    return this.running.get(chat)?.id;
  }

  /** O prazo que interrompeu o turno do chat, em ms (`null`: no prazo, ou sem turno rodando). */
  overdue(chat: string): number | null {
    return this.running.get(chat)?.overdue ?? null;
  }

  /** Anota o prazo (em ms) que o turno do chat passou. */
  late(chat: string, ms: number): void {
    const turn = this.running.get(chat);
    if (turn) turn.overdue = ms;
  }

  /** Guarda como interromper o turno; se já pediram para parar, para na hora. */
  bind(chat: string, stop: () => void): void {
    const turn = this.running.get(chat);
    if (!turn) return;
    turn.stop = stop;
    if (turn.stopped) stop();
  }

  /** Guarda como levar uma mensagem da pessoa ao turno do chat. */
  bindSteer(chat: string, steer: Steer): void {
    const turn = this.running.get(chat);
    if (turn) turn.steer = steer;
  }

  /** Como levar uma mensagem ao turno do chat (nenhum sem turno, parado, ou de um provedor que não aceita). */
  steerOf(chat: string): Steer | undefined {
    const turn = this.running.get(chat);
    return turn?.stopped === false ? turn.steer : undefined;
  }

  /** Marca o turno como parado e o interrompe (se o provedor já entregou como); `false` sem turno. */
  halt(chat: string): boolean {
    const turn = this.running.get(chat);
    if (!turn) return false;
    turn.stopped = true;
    turn.stop?.();
    return true;
  }

  /** Se o turno do chat já foi parado (sem turno rodando, não). */
  stopped(chat: string): boolean {
    return this.running.get(chat)?.stopped ?? false;
  }

  /** Anota o `follower` entre os que param com o `leader`; `false` quando este não tem turno rodando. */
  follow(leader: string, follower: string): boolean {
    const turn = this.running.get(leader);
    if (!turn) return false;
    turn.followers.add(follower);
    return true;
  }

  /** Os turnos que param junto com o do chat. */
  followers(chat: string): string[] {
    return [...(this.running.get(chat)?.followers ?? [])];
  }

  /** Guarda o texto que está chegando (`null` quando o bloco foi gravado). */
  arrive(chat: string, arriving: Arriving | null): void {
    const turn = this.running.get(chat);
    if (!turn) return;
    turn.arriving = arriving;
    this.transport?.publish(chatsEvents.recorded, { id: chat }, chat);
  }

  /** O texto que está chegando no turno do chat (nenhum sem turno rodando). */
  arriving(chat: string): Arriving | null {
    return this.running.get(chat)?.arriving ?? null;
  }

  /** Deixa o pedido esperando a pessoa no turno do chat; nenhum sem turno rodando. */
  hold(chat: string, ask: Ask): Held | undefined {
    const turn = this.running.get(chat);
    if (!turn) return undefined;
    this.asked += 1;
    const id = `ask-${String(this.asked)}`;
    const answer = new Promise<Answer>((reply) => {
      turn.waiting = { id, ask, reply };
    });
    this.changed(chat);
    return { id, answer };
  }

  /** O pedido que espera a pessoa no turno do chat (nenhum). */
  pending(chat: string): Pending | null {
    const waiting = this.running.get(chat)?.waiting;
    return waiting ? { id: waiting.id, ask: waiting.ask } : null;
  }

  /** Entrega a resposta ao pedido; `false` quando ele não espera mais ou é de outro tipo. */
  answer(chat: string, id: string, answer: Answer): boolean {
    const turn = this.running.get(chat);
    const waiting = turn?.waiting;
    if (!turn || waiting?.id !== id || waiting.ask.kind !== answer.kind) return false;
    turn.waiting = null;
    waiting.reply(answer);
    this.changed(chat);
    return true;
  }

  isRunning(chat: string): boolean {
    return this.running.has(chat);
  }

  /** Solta o chat de um turno que nem chegou a começar (sem marcá-lo como não lido). */
  release(chat: string): void {
    this.running.delete(chat);
  }

  /** O turno acabou: o chat fica não lido até a pessoa vê-lo. */
  finish(chat: string): void {
    this.running.delete(chat);
    this.unread.add(chat);
    this.changed(chat);
  }

  /** A pessoa viu o chat; `false` quando ele já estava lido. */
  seen(chat: string): boolean {
    const was = this.unread.delete(chat);
    if (was) this.changed(chat);
    return was;
  }

  activity(): Activity {
    const chats = [...this.running.entries()];
    return {
      working: chats.filter(([, turn]) => turn.waiting === null).map(([chat]) => chat),
      asking: chats.filter(([, turn]) => turn.waiting !== null).map(([chat]) => chat),
      approving: chats
        .filter(([, turn]) => turn.waiting !== null && turn.waiting.ask.kind !== 'questions')
        .map(([chat]) => chat),
      unread: [...this.unread],
    };
  }

  /** Avisa os clientes de que o chat mudou (um turno começou ou acabou, um pedido, visto). */
  private changed(chat: string): void {
    this.transport?.publish(chatsEvents.changed, { id: chat }, chat);
  }
}
