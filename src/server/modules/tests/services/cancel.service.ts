import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import type { QueueRepository } from '../repositories/queue.repository';
import type { FinishService } from './finish.service';
import type { LocateService } from './locate.service';

/**
 * Cancela uma execução: na fila, ela sai na hora; rodando, a bateria da vez é parada e as que
 * faltam ficam puladas (o fim é o de sempre: a vaga limpa e a saída guardada). Terminada, nada muda.
 */
export class CancelService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly runs: RunsRepository,
    private readonly locate: LocateService,
    private readonly finish: FinishService,
  ) {}

  async execute(id: string): Promise<Result<TestRun, AppError>> {
    const run = this.queue.get(id);
    if (run === undefined)
      return fail({ code: 'not-found', message: `A execução ${id} não existe.` });
    if (run.status === 'queued') {
      this.queue.cancel(id);
      await this.finish.execute(run, null, { status: 'cancelled' });
    }
    if (run.status === 'running') {
      this.queue.cancel(id);
      const slot = this.locate.execute(run);
      if (slot.ok && slot.value !== null) await this.runs.current(slot.value)?.stop();
    }
    return ok(this.queue.get(id) ?? run);
  }
}
