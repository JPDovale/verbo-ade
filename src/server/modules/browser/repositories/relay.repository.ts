import type { BrowserCommand, BrowserReply } from '../../../../shared/schemas/browser.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';

/** Uma interface esperando o próximo pedido. */
interface Waiter {
  readonly pilot: string;
  readonly deliver: (command: BrowserCommand | null) => void;
}

/** Os tempos de um pedido: quanto ele espera alguma interface aparecer e quanto espera a resposta. */
export interface Limits {
  readonly grace: number;
  readonly reply: number;
}

/** Até quanto tempo depois de esperar uma interface ainda conta como presente. */
const PRESENCE_MS = 60_000;

/** A resposta quando nenhuma interface pega o pedido. */
const NOBODY: BrowserReply = {
  text: 'Nenhuma janela do Verbo ADE ligada a este servidor está aberta: o navegador embutido mora na interface. Peça à pessoa para abrir o app e tente de novo.',
};

/** A resposta quando a interface pegou o pedido e não respondeu a tempo. */
const SILENT: BrowserReply = {
  text: 'O navegador não respondeu a tempo (a interface pode ter fechado ou perdido a conexão). Tente de novo.',
};

/**
 * O revezamento entre os agentes (no servidor) e o navegador embutido (na interface), só na memória:
 * cada interface aberta espera o próximo pedido (a espera longa), o pedido vai para a que esperou
 * por último, e a resposta volta pelo id dele. Um pedido sem interface esperando fica um pouco na
 * fila (ela pode estar voltando de uma queda); sem nenhuma, ou sem resposta, o motivo volta como
 * resposta, para o agente saber o que houve.
 */
export class RelayRepository {
  private readonly queue: BrowserCommand[] = [];
  private readonly waiters: Waiter[] = [];
  private readonly replies = new Map<string, (reply: BrowserReply) => void>();
  /** Quando uma interface esperou pela última vez (ISO 8601). */
  private seen: string | undefined;

  constructor(private readonly clock: ClockProvider) {}

  /**
   * Há uma interface atendendo: uma esperando agora, ou uma que esperou há pouco (entre uma espera
   * e a seguinte ela pode estar atendendo outro pedido).
   */
  present(): boolean {
    if (this.waiters.length > 0) return true;
    const now = this.clock.now();
    if (!now.ok || this.seen === undefined) return false;
    return Date.parse(now.value) - Date.parse(this.seen) < PRESENCE_MS;
  }

  /** A interface espera o próximo pedido, até `ms`; sem nenhum, `null`. */
  next(pilot: string, ms: number): Promise<BrowserCommand | null> {
    const now = this.clock.now();
    if (now.ok) this.seen = now.value;
    const queued = this.queue.shift();
    if (queued) return Promise.resolve(queued);
    // Uma espera antiga da mesma interface (antes de uma queda) não pega mais pedido nenhum.
    this.waiters
      .filter((waiter) => waiter.pilot === pilot)
      .forEach((waiter) => this.drop(waiter, null));
    return new Promise((resolve) => {
      const waiter: Waiter = { pilot, deliver: resolve };
      this.waiters.push(waiter);
      const drop = (): void => this.drop(waiter, null);
      void this.clock.sleep(ms).then(drop, drop);
    });
  }

  /** Manda um pedido à interface que esperou por último e espera a resposta. */
  send(command: BrowserCommand, limits: Limits): Promise<BrowserReply> {
    const replied = new Promise<BrowserReply>((resolve) => {
      this.replies.set(command.id, resolve);
    });
    const waiter = this.waiters.pop();
    if (waiter) waiter.deliver(command);
    else {
      this.queue.push(command);
      const unclaimed = (): void => {
        const at = this.queue.indexOf(command);
        if (at === -1) return;
        this.queue.splice(at, 1);
        this.settle(command.id, NOBODY);
      };
      void this.clock.sleep(limits.grace).then(unclaimed, unclaimed);
    }
    const silent = (): void => {
      this.settle(command.id, SILENT);
    };
    void this.clock.sleep(limits.reply).then(silent, silent);
    return replied;
  }

  /** A resposta de um pedido; `false` quando ninguém espera mais por ela. */
  answer(id: string, reply: BrowserReply): boolean {
    return this.settle(id, reply);
  }

  private settle(id: string, reply: BrowserReply): boolean {
    const resolve = this.replies.get(id);
    if (!resolve) return false;
    this.replies.delete(id);
    resolve(reply);
    return true;
  }

  private drop(waiter: Waiter, command: BrowserCommand | null): void {
    const at = this.waiters.indexOf(waiter);
    if (at === -1) return;
    this.waiters.splice(at, 1);
    waiter.deliver(command);
  }
}
