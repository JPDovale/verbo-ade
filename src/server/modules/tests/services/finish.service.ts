import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import type { QueueRepository } from '../repositories/queue.repository';
import type { Outcome } from './battery.service';

/**
 * Termina uma execução: guarda a saída da vaga nela (e a vaga fica livre e limpa para a próxima),
 * solta a foto do código e diz como terminou (quem esperava por ela fica sabendo).
 */
export class FinishService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly git: GitProvider,
    private readonly clock: ClockProvider,
    private readonly runs: RunsRepository,
  ) {}

  async execute(run: TestRun, slot: string | null, outcome: Outcome): Promise<void> {
    if (slot !== null) {
      this.queue.keep(run.id, this.runs.log(slot), this.runs.screen(slot));
      this.runs.forget(slot);
    }
    await this.git.release(run.project, `tests/${run.id}`);
    const now = this.clock.now();
    // Cancelada no meio do preparo, a execução cai num erro (o setup foi parado): conta como cancelada.
    const cancelled = outcome.status === 'error' && this.queue.cancelled(run.id);
    this.queue.update(run.id, {
      status: cancelled ? 'cancelled' : outcome.status,
      error: cancelled ? null : (outcome.error ?? null),
      finished: now.ok ? now.value : null,
    });
  }
}
