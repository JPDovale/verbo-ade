import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { QueueRepository } from '../repositories/queue.repository';

/** Uma execução: como está agora, ou (com `wait`) quando terminar. */
export class WaitService {
  constructor(private readonly queue: QueueRepository) {}

  async execute(id: string, wait: boolean): Promise<Result<TestRun, AppError>> {
    const run = wait ? await this.queue.wait(id) : this.queue.get(id);
    return run === undefined
      ? fail({ code: 'not-found', message: `A execução ${id} não existe.` })
      : ok(run);
  }
}
