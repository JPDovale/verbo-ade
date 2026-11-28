import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import type { QueueRepository } from '../repositories/queue.repository';
import type { ExecuteService } from './execute.service';

/**
 * Leva a fila de um projeto adiante: enquanto houver vaga livre (o `parallel` dos testes da
 * receita) e execução esperando, a mais antiga ganha a vaga livre de número menor e começa. Quando
 * uma termina, a fila anda de novo. Tudo na mesma volta do servidor, sem espera no meio: duas
 * chamadas ao mesmo tempo nunca dão a mesma vaga a duas execuções.
 */
export class PumpService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly recipes: RecipesRepository,
    private readonly run: ExecuteService,
    private readonly clock: ClockProvider,
  ) {}

  execute(project: string): void {
    const recipe = this.recipes.read(project);
    const parallel = recipe.ok ? (recipe.value?.tests?.parallel ?? 1) : 1;
    const busy = this.queue.busy(project);
    const free = Array.from({ length: parallel }, (_, at) => at + 1).filter(
      (slot) => !busy.includes(slot),
    );
    for (const slot of free) {
      const next = this.queue.next(project);
      if (next === undefined) return;
      const now = this.clock.now();
      const started = this.queue.update(next.id, {
        status: 'running',
        slot,
        started: now.ok ? now.value : null,
      });
      if (started)
        void this.run.execute(started).then(
          () => this.execute(project),
          (error: unknown) => {
            // Uma execução que quebrou não pode prender a vaga: ela termina com o erro, e a fila anda.
            const message = error instanceof Error ? error.message : String(error);
            this.queue.update(started.id, { status: 'error', error: message });
            this.execute(project);
          },
        );
    }
  }
}
