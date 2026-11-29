import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import type { QueueRepository } from '../repositories/queue.repository';
import type { LocateService } from './locate.service';

/**
 * A saída de uma execução: a da vaga enquanto ela roda, a guardada depois que termina; limpa, ou
 * `colored`, como um terminal a mostra.
 */
export class LogService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly runs: RunsRepository,
    private readonly locate: LocateService,
  ) {}

  execute(id: string, colored = false): Result<string, AppError> {
    const run = this.queue.get(id);
    if (run === undefined)
      return fail({ code: 'not-found', message: `A execução ${id} não existe.` });
    if (run.status !== 'running') return ok(this.queue.log(id, colored));
    const slot = this.locate.execute(run);
    if (!slot.ok || slot.value === null) return ok('');
    return ok(colored ? this.runs.screen(slot.value) : this.runs.log(slot.value));
  }
}
