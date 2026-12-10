import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { QueueRepository } from '../repositories/queue.repository';
import type { ExecuteService } from './execute.service';
import type { RecipesPort } from '../../sandboxes/public.port';

/**
 * Leva a fila adiante. Sem limite de testes da máquina, é a fila de um projeto (sem um, a de cada
 * projeto com alguém esperando): enquanto houver vaga livre (o `parallel` dos testes da receita) e
 * execução esperando, a mais antiga ganha a vaga livre de número menor e começa. Com ele, são as
 * filas de todos os projetos: as que esperam, na ordem de chegada, começam enquanto as que rodam (em
 * todos os projetos) não chegam no limite; a de um projeto sem vaga é pulada. Quando uma termina, a
 * fila anda de novo. Tudo na mesma volta do servidor, sem espera no meio: duas chamadas ao mesmo
 * tempo nunca dão a mesma vaga a duas execuções, nem passam do limite da máquina. No fim, a fila
 * avisa quem mudou de motivo de espera. O limite da máquina é relido a cada vez: mudou desde a última
 * (o `machine.yaml` editado à mão, apagado ou que não vale mais), a fila anda em todos os projetos,
 * e ninguém fica esperando uma vaga da máquina que não existe mais.
 */
export class PumpService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly recipes: RecipesPort,
    private readonly run: ExecuteService,
    private readonly clock: ClockProvider,
  ) {}

  execute(project?: string): void {
    const changed = this.queue.reread();
    const machine = this.queue.machine();
    const only = machine === null && !changed ? project : undefined;
    const projects = only === undefined ? this.queue.waiting() : [only];
    const parallel = new Map(projects.map((one) => [one, this.parallelOf(one)]));
    if (machine === null) for (const [one, slots] of parallel) this.fill(one, slots);
    else this.share(machine, parallel);
    this.queue.moved(parallel);
  }

  /** Quantas execuções do projeto rodam juntas (o `parallel` da receita; sem ele, uma). */
  private parallelOf(project: string): number {
    const recipe = this.recipes.read(project);
    return recipe.ok ? (recipe.value?.tests?.parallel ?? 1) : 1;
  }

  /** As vagas livres do projeto, da de número menor à maior. */
  private free(project: string, parallel: number): number[] {
    const busy = this.queue.busy(project);
    return Array.from({ length: parallel }, (_, at) => at + 1).filter(
      (slot) => !busy.includes(slot),
    );
  }

  /** A fila de um projeto: cada vaga livre vai à mais antiga que espera nele. */
  private fill(project: string, parallel: number): void {
    for (const slot of this.free(project, parallel)) {
      const next = this.queue.next(project);
      if (next === undefined) return;
      this.begin(next, slot);
    }
  }

  /**
   * As filas de todos os projetos, com o limite da máquina: na ordem de chegada, cada uma começa na
   * vaga livre de número menor do projeto dela (sem vaga, é pulada), até a máquina encher.
   */
  private share(machine: number, parallel: ReadonlyMap<string, number>): void {
    for (const next of this.queue.queued()) {
      if (this.queue.running() >= machine) return;
      const [slot] = this.free(next.project, parallel.get(next.project) ?? 1);
      if (slot !== undefined) this.begin(next, slot);
    }
  }

  /** Começa a execução na vaga; quando ela termina (ou quebra), a fila anda de novo. */
  private begin(next: TestRun, slot: number): void {
    const now = this.clock.now();
    const started = this.queue.update(next.id, {
      status: 'running',
      slot,
      started: now.ok ? now.value : null,
    });
    if (started)
      void this.run.execute(started).then(
        () => this.execute(started.project),
        (error: unknown) => {
          // Uma execução que quebrou não pode prender a vaga: ela termina com o erro, e a fila anda.
          const message = error instanceof Error ? error.message : String(error);
          this.queue.update(started.id, { status: 'error', error: message });
          this.execute(started.project);
        },
      );
  }
}
