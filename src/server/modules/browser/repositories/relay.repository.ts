import { browserEvents } from '../../../../shared/contracts/browser.contract';
import type { BrowserCommand, BrowserReply } from '../../../../shared/schemas/browser.schema';
import { CAPABILITIES } from '../../../../shared/schemas/wire.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Os tempos de um pedido: quanto ele espera alguma interface aparecer e quanto espera a resposta. */
export interface Limits {
  readonly grace: number;
  readonly reply: number;
}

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
 * o pedido vai, pelo evento `browser:command`, à interface conectada mais nova que se apresentou
 * como piloto, e a resposta volta pelo id dele (`answer`). Um pedido sem interface fica um pouco na
 * fila (ela pode estar voltando de uma queda) e vai à primeira que entrar; sem nenhuma, ou sem
 * resposta, o motivo volta como resposta, para o agente saber o que houve.
 */
export class RelayRepository {
  private readonly queue: BrowserCommand[] = [];
  private readonly replies = new Map<string, (reply: BrowserReply) => void>();

  constructor(
    private readonly clock: ClockProvider,
    /** Os clientes conectados (sem eles, nenhuma interface atende: todo pedido volta sem ninguém). */
    private readonly transport?: TransportProvider,
  ) {
    transport?.arrivals(CAPABILITIES.pilot, (pilot) => this.flush(pilot));
  }

  /** Há uma interface conectada que atende o navegador. */
  present(): boolean {
    return this.pilot() !== undefined;
  }

  /** Manda um pedido à interface piloto mais nova e espera a resposta. */
  send(command: BrowserCommand, limits: Limits): Promise<BrowserReply> {
    const replied = new Promise<BrowserReply>((resolve) => {
      this.replies.set(command.id, resolve);
    });
    const pilot = this.pilot();
    if (pilot !== undefined) this.deliver(pilot, command);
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

  /** A interface piloto conectada mais nova. */
  private pilot(): string | undefined {
    const pilots = this.transport?.audience(CAPABILITIES.pilot);
    return pilots?.ok ? pilots.value.at(-1) : undefined;
  }

  private deliver(pilot: string, command: BrowserCommand): void {
    this.transport?.publish(browserEvents.command, { pilot, command });
  }

  /** Uma interface piloto entrou: os pedidos que esperavam na fila vão para ela. */
  private flush(pilot: string): void {
    this.queue.splice(0).forEach((command) => this.deliver(pilot, command));
  }

  private settle(id: string, reply: BrowserReply): boolean {
    const resolve = this.replies.get(id);
    if (!resolve) return false;
    this.replies.delete(id);
    resolve(reply);
    return true;
  }
}
