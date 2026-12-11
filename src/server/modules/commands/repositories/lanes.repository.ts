import { commandsEvents } from '../../../../shared/contracts/commands.contract';
import type { CommandLane, QueuedCommand } from '../../../../shared/schemas/command.schema';
import type { MachineOccupancy, WaitsFor } from '../../../../shared/schemas/machine.schema';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/**
 * Quem espera a vez: o comando, como acordar quem o segura, a ordem de chegada (entre todas as
 * filas) e o último motivo da espera avisado aos clientes.
 */
interface Waiter {
  readonly key: string;
  readonly command: QueuedCommand;
  readonly wake: () => void;
  readonly arrival: number;
  told: WaitsFor | undefined;
}

/**
 * A fila de um projeto: os comandos que rodam (pela chave), os que esperam, na ordem de chegada, e
 * quantos rodam juntos nela (o último `concurrency` conhecido, para dar a vaga da máquina a ela).
 */
interface Lane {
  readonly running: Map<string, QueuedCommand>;
  readonly waiting: Waiter[];
  concurrency: number;
}

/**
 * As filas de comandos, uma por projeto, na memória do servidor (somem com ele, como os comandos).
 * Um comando entra e roda se houver vaga na fila do projeto e no limite da máquina (somando todas as
 * filas; `null`, sem limite); senão espera a vez. Quando um sai, a vaga vai para o mais antigo que
 * espera numa fila com vaga: o do mesmo projeto, sem limite da máquina; o de qualquer projeto, com
 * ele. A chave de um comando é a do turno com o id da chamada: dois turnos não se confundem.
 */
export class LanesRepository {
  private readonly lanes = new Map<string, Lane>();
  private turns = 0;
  private arrivals = 0;
  /** O limite de comandos da máquina conhecido (o do último comando, ou da última mudança). */
  private machine: number | null = null;

  /** Com o transporte, cada mudança de uma fila é avisada aos clientes (`commands:changed`). */
  constructor(private readonly transport?: TransportProvider) {}

  /** Uma chave nova de turno, para as chaves dos comandos dele. */
  open(): string {
    this.turns += 1;
    return String(this.turns);
  }

  /**
   * O limite de comandos da máquina, relido a cada comando. Quando ele muda (outro número, ou sem
   * limite porque o `machine.yaml` sumiu ou não vale), as filas andam como numa mudança pela
   * interface: ninguém fica preso esperando uma vaga da máquina que não existe mais.
   */
  limit(machine: number | null): void {
    if (machine === this.machine) return;
    this.wake(machine);
  }

  /** Entra na fila do projeto: resolve quando o comando pode rodar. */
  enter(project: string, key: string, command: QueuedCommand, concurrency: number): Promise<void> {
    const lane = this.laneOf(project);
    lane.concurrency = concurrency;
    if (lane.waiting.length === 0 && lane.running.size < concurrency && this.roomy()) {
      lane.running.set(key, command);
      this.changed(new Set([project]));
      return Promise.resolve();
    }
    return new Promise((wake) => {
      this.arrivals += 1;
      lane.waiting.push({ key, command, wake, arrival: this.arrivals, told: undefined });
      this.changed(new Set([project]));
    });
  }

  /**
   * Sai da fila (rodando ou esperando) e dá as vagas livres a quem espera. Quem saiu esperando é
   * liberado também: o turno dele acabou, e nada fica preso.
   */
  leave(project: string, key: string, concurrency: number): void {
    const lane = this.lanes.get(project);
    if (lane === undefined) return;
    lane.concurrency = concurrency;
    lane.running.delete(key);
    const at = lane.waiting.findIndex((waiter) => waiter.key === key);
    if (at >= 0) lane.waiting.splice(at, 1).forEach((waiter) => waiter.wake());
    const moved = this.pump(this.machine === null ? project : undefined);
    if (lane.running.size === 0 && lane.waiting.length === 0) this.lanes.delete(project);
    this.changed(moved.add(project));
  }

  /**
   * O limite da máquina mudou: as vagas que ele abriu vão a quem espera, em qualquer fila (diminuir
   * não para nada: as próximas esperam), e o motivo de quem continua esperando é avisado.
   */
  wake(machine: number | null): void {
    this.machine = machine;
    this.changed(this.pump());
  }

  /** O que roda e o que espera no projeto agora (quem espera, com o motivo, com limite da máquina). */
  view(project: string): CommandLane {
    const lane = this.lanes.get(project);
    if (lane === undefined) return { running: [], waiting: [] };
    const reason = this.reasonOf(lane);
    return {
      running: [...lane.running.values()],
      waiting: lane.waiting.map((waiter) =>
        reason === undefined ? waiter.command : { ...waiter.command, waitsFor: reason },
      ),
    };
  }

  /** Quantos comandos rodam e quantos esperam agora, somando as filas de todos os projetos. */
  occupancy(): MachineOccupancy {
    const lanes = [...this.lanes.values()];
    return {
      running: lanes.reduce((sum, lane) => sum + lane.running.size, 0),
      queued: lanes.reduce((sum, lane) => sum + lane.waiting.length, 0),
    };
  }

  /**
   * Dá as vagas livres, uma a uma, ao mais antigo que espera numa fila com vaga (só na do projeto
   * dado, se um), enquanto a máquina tiver vaga. Devolve os projetos que andaram.
   */
  private pump(only?: string): Set<string> {
    const moved = new Set<string>();
    while (this.roomy()) {
      const next = this.oldest(only);
      if (next === undefined) break;
      const [project, lane] = next;
      const waiter = lane.waiting.shift();
      if (waiter === undefined) break;
      lane.running.set(waiter.key, waiter.command);
      waiter.wake();
      moved.add(project);
    }
    return moved;
  }

  /** A fila com vaga cujo primeiro da vez chegou antes (só a do projeto dado, se um). */
  private oldest(only?: string): [string, Lane] | undefined {
    const open = [...this.lanes.entries()].filter(
      ([project, lane]) =>
        (only === undefined || project === only) &&
        lane.waiting.length > 0 &&
        lane.running.size < lane.concurrency,
    );
    return open.toSorted(
      ([, one], [, other]) => (one.waiting[0]?.arrival ?? 0) - (other.waiting[0]?.arrival ?? 0),
    )[0];
  }

  /** Se a máquina tem vaga: sem limite, sempre; com ele, os que rodam em todas as filas não chegaram nele. */
  private roomy(): boolean {
    if (this.machine === null) return true;
    return this.occupancy().running < this.machine;
  }

  /**
   * Por que quem espera na fila espera agora: a fila do projeto cheia (`project`), ou só a máquina
   * (`machine`). Sem limite da máquina, nada a dizer.
   */
  private reasonOf(lane: Lane): WaitsFor | undefined {
    if (this.machine === null) return undefined;
    return lane.running.size >= lane.concurrency ? 'project' : 'machine';
  }

  /**
   * Avisa os clientes da fila de cada projeto que andou e de cada um em que o motivo de alguém que
   * espera mudou desde o último aviso.
   */
  private changed(projects: Set<string>): void {
    for (const [project, lane] of this.lanes) {
      const reason = this.reasonOf(lane);
      for (const waiter of lane.waiting) {
        if (waiter.told === reason) continue;
        waiter.told = reason;
        projects.add(project);
      }
    }
    for (const project of projects)
      this.transport?.publish(commandsEvents.changed, { project }, project);
  }

  private laneOf(project: string): Lane {
    const known = this.lanes.get(project);
    if (known !== undefined) return known;
    const lane: Lane = { running: new Map(), waiting: [], concurrency: 1 };
    this.lanes.set(project, lane);
    return lane;
  }
}
