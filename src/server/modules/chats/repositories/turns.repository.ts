import { chatsEvents } from '../../../../shared/contracts/chats.contract';
import { background } from '../../../../shared/kernel/background';
import type { Answer, Arriving, Ask, Pending } from '../../../../shared/schemas/chat.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type {
  DeadlinesProvider,
  Limits,
} from '../../../shared/providers/deadlines/deadlines.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Um pedido esperando a pessoa: o id, o pedido e como entregar a resposta ao turno. */
interface Waiting extends Pending {
  readonly reply: (answer: Answer) => void;
}

/**
 * Um turno rodando: como interrompê-lo, quando o provedor já entregou, o texto que está chegando e o
 * pedido que espera a pessoa.
 */
interface Running {
  stop: (() => void) | undefined;
  stopped: boolean;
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

/** A negativa de um pedido, quando o turno para antes da resposta. */
function refusalOf(ask: Ask): Answer {
  if (ask.kind === 'permission') return { kind: 'permission', decision: 'deny' };
  return ask.kind === 'approval'
    ? { kind: 'approval', approved: [] }
    : { kind: 'questions', answers: {} };
}

/**
 * Os turnos em andamento, por chat, e os chats cujo turno terminou sem a pessoa ver. Só na memória:
 * um turno não sobrevive ao app. Com o relógio e os prazos, um turno que passa do prazo é
 * interrompido, e um pedido de um turno sem pessoa olhando é recusado quando o prazo dele passa.
 */
export class TurnsRepository {
  private readonly running = new Map<string, Running>();
  private readonly unread = new Set<string>();
  private asked = 0;

  /** Com o transporte, cada mudança é avisada aos clientes (`chats:changed`, `chats:recorded`). */
  constructor(
    private readonly clock?: ClockProvider,
    private readonly deadlines?: DeadlinesProvider,
    private readonly transport?: TransportProvider,
  ) {}

  /** Marca o chat como ocupado; `false` quando ele já tem um turno rodando. */
  start(chat: string): boolean {
    if (this.running.has(chat)) return false;
    const turn: Running = {
      stop: undefined,
      stopped: false,
      followers: new Set(),
      arriving: null,
      waiting: null,
      overdue: null,
    };
    this.running.set(chat, turn);
    this.after('turn', (ms) => {
      if (this.running.get(chat) !== turn) return;
      turn.overdue = ms;
      this.stop(chat);
    });
    this.changed(chat);
    return true;
  }

  /** O prazo que interrompeu o turno do chat, em ms (`null`: no prazo, ou sem turno rodando). */
  overdue(chat: string): number | null {
    return this.running.get(chat)?.overdue ?? null;
  }

  /** Guarda como interromper o turno; se já pediram para parar, para na hora. */
  bind(chat: string, stop: () => void): void {
    const turn = this.running.get(chat);
    if (!turn) return;
    turn.stop = stop;
    if (turn.stopped) stop();
  }

  /** Pede para o turno parar (negando o pedido que espera); `false` quando nenhum está rodando. */
  stop(chat: string): boolean {
    const turn = this.running.get(chat);
    if (!turn) return false;
    turn.stopped = true;
    if (turn.waiting) this.answer(chat, turn.waiting.id, refusalOf(turn.waiting.ask));
    turn.stop?.();
    for (const follower of turn.followers) this.stop(follower);
    return true;
  }

  /**
   * O turno do `follower` passa a parar junto com o do `leader` (se este já parou, para na hora);
   * `false` quando o `leader` não tem turno rodando.
   */
  follow(leader: string, follower: string): boolean {
    const turn = this.running.get(leader);
    if (!turn) return false;
    turn.followers.add(follower);
    if (turn.stopped) this.stop(follower);
    return true;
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

  /**
   * Deixa o pedido esperando a pessoa e devolve a resposta dela. Sem turno rodando, ou com ele já
   * interrompido, a negativa na hora. Num turno sem pessoa olhando (`unattended`, o de um gatilho),
   * o pedido é recusado quando o prazo dele passa sem resposta, e o turno segue com a negativa.
   */
  ask(chat: string, ask: Ask, unattended = false): Promise<Answer> {
    const turn = this.running.get(chat);
    if (!turn || turn.stopped) return Promise.resolve(refusalOf(ask));
    this.asked += 1;
    const id = `ask-${String(this.asked)}`;
    return new Promise((reply) => {
      turn.waiting = { id, ask, reply };
      this.changed(chat);
      if (unattended) this.after('unattendedAsk', () => this.refuse(chat, id));
    });
  }

  /** Recusa o pedido `id`, se ele ainda espera; `false` quando ele já foi respondido. */
  private refuse(chat: string, id: string): boolean {
    const waiting = this.running.get(chat)?.waiting;
    if (waiting?.id !== id) return false;
    return this.answer(chat, id, refusalOf(waiting.ask));
  }

  /** Chama `passed` com o prazo do tipo quando ele passa (nada, sem prazo para ele). */
  private after(kind: keyof Limits, passed: (ms: number) => void): void {
    const limits = this.deadlines?.limits();
    const ms = limits?.ok ? limits.value[kind] : null;
    const { clock } = this;
    if (ms === null || clock === undefined) return;
    background(
      async () => {
        const slept = await clock.sleep(ms);
        if (slept.ok) passed(ms);
      },
      () => {
        // Um relógio que falha não interrompe nada: o turno segue sem esse prazo.
      },
    );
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
