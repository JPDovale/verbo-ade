import { commandsEvents } from '../../../../shared/contracts/commands.contract';
import type { CommandLane, QueuedCommand } from '../../../../shared/schemas/command.schema';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Quem espera a vez: o comando e como acordar quem o segura. */
interface Waiter {
  readonly key: string;
  readonly command: QueuedCommand;
  readonly wake: () => void;
}

/** A fila de um projeto: os comandos que rodam (pela chave) e os que esperam, na ordem de chegada. */
interface Lane {
  readonly running: Map<string, QueuedCommand>;
  readonly waiting: Waiter[];
}

/**
 * As filas de comandos, uma por projeto, na memória do servidor (somem com ele, como os comandos).
 * Um comando entra e roda se houver vaga; senão espera a vez. Quando um sai, a vaga vai para o mais
 * antigo que espera. A chave de um comando é a do turno com o id da chamada: dois turnos não se
 * confundem.
 */
export class LanesRepository {
  private readonly lanes = new Map<string, Lane>();
  private turns = 0;

  /** Com o transporte, cada mudança de uma fila é avisada aos clientes (`commands:changed`). */
  constructor(private readonly transport?: TransportProvider) {}

  /** Uma chave nova de turno, para as chaves dos comandos dele. */
  open(): string {
    this.turns += 1;
    return String(this.turns);
  }

  /** Entra na fila do projeto: resolve quando o comando pode rodar. */
  enter(project: string, key: string, command: QueuedCommand, concurrency: number): Promise<void> {
    const lane = this.laneOf(project);
    if (lane.waiting.length === 0 && lane.running.size < concurrency) {
      lane.running.set(key, command);
      this.changed(project);
      return Promise.resolve();
    }
    return new Promise((wake) => {
      lane.waiting.push({ key, command, wake });
      this.changed(project);
    });
  }

  /**
   * Sai da fila (rodando ou esperando) e dá as vagas livres a quem espera. Quem saiu esperando é
   * liberado também: o turno dele acabou, e nada fica preso.
   */
  leave(project: string, key: string, concurrency: number): void {
    const lane = this.lanes.get(project);
    if (lane === undefined) return;
    lane.running.delete(key);
    const at = lane.waiting.findIndex((waiter) => waiter.key === key);
    if (at >= 0) lane.waiting.splice(at, 1).forEach((waiter) => waiter.wake());
    while (lane.running.size < concurrency) {
      const next = lane.waiting.shift();
      if (next === undefined) break;
      lane.running.set(next.key, next.command);
      next.wake();
    }
    if (lane.running.size === 0 && lane.waiting.length === 0) this.lanes.delete(project);
    this.changed(project);
  }

  /** O que roda e o que espera no projeto agora. */
  view(project: string): CommandLane {
    const lane = this.lanes.get(project);
    return {
      running: [...(lane?.running.values() ?? [])],
      waiting: (lane?.waiting ?? []).map((waiter) => waiter.command),
    };
  }

  private changed(project: string): void {
    this.transport?.publish(commandsEvents.changed, { project }, project);
  }

  private laneOf(project: string): Lane {
    const known = this.lanes.get(project);
    if (known !== undefined) return known;
    const lane: Lane = { running: new Map(), waiting: [] };
    this.lanes.set(project, lane);
    return lane;
  }
}
