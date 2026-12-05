import { browserEvents } from '../../../../shared/contracts/browser.contract';
import type { BrowserCommand, BrowserReply } from '../../../../shared/schemas/browser.schema';
import { CAPABILITIES } from '../../../../shared/schemas/wire.schema';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/**
 * O revezamento entre os agentes (no servidor) e o navegador embutido (na interface), só na memória:
 * o pedido vai, pelo evento `browser:command`, à interface conectada mais nova que se apresentou
 * como piloto, e a resposta volta pelo id dele (`answer`). Um pedido guardado (sem interface) vai à
 * primeira que entrar. Quanto um pedido espera, e o que volta quando ninguém responde, é do service
 * que pilota (`DriveService`).
 */
export class RelayRepository {
  private readonly queue: BrowserCommand[] = [];
  private readonly replies = new Map<string, (reply: BrowserReply) => void>();

  constructor(
    /** Os clientes conectados (sem eles, nenhuma interface atende: todo pedido fica guardado). */
    private readonly transport?: TransportProvider,
  ) {
    transport?.arrivals(CAPABILITIES.pilot, (pilot) => this.flush(pilot));
  }

  /** Há uma interface conectada que atende o navegador. */
  present(): boolean {
    return this.pilot() !== undefined;
  }

  /** A resposta que vai chegar para o pedido `id` (pelo `answer`). */
  expect(id: string): Promise<BrowserReply> {
    return new Promise<BrowserReply>((resolve) => {
      this.replies.set(id, resolve);
    });
  }

  /** Manda o pedido à interface piloto mais nova; `false` sem nenhuma. */
  dispatch(command: BrowserCommand): boolean {
    const pilot = this.pilot();
    if (pilot === undefined) return false;
    this.deliver(pilot, command);
    return true;
  }

  /** Guarda o pedido para a primeira interface piloto que entrar. */
  hold(command: BrowserCommand): void {
    this.queue.push(command);
  }

  /** Tira da fila o pedido guardado; `false` quando ele já foi a uma interface. */
  drop(id: string): boolean {
    const at = this.queue.findIndex((command) => command.id === id);
    if (at === -1) return false;
    this.queue.splice(at, 1);
    return true;
  }

  /** A resposta de um pedido; `false` quando ninguém espera mais por ela. */
  answer(id: string, reply: BrowserReply): boolean {
    const resolve = this.replies.get(id);
    if (!resolve) return false;
    this.replies.delete(id);
    resolve(reply);
    return true;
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
}
