import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { DiscardService } from './discard.service';
import type { StopService } from './stop.service';

/**
 * Apaga um sandbox: para a aplicação, tira os containers e o registro (e a cópia, se ele é uma; a
 * pasta de quem chamou fica), e as portas dele voltam a ficar livres para os outros.
 */
export class RemoveService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly discard: DiscardService,
    private readonly stop: StopService,
  ) {}

  async execute(id: string): Promise<Result<string, AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const stopped = await this.stop.execute(id);
    if (!stopped.ok) return stopped;
    const discarded = await this.discard.execute(record.value);
    if (!discarded.ok) return discarded;
    const forgotten = this.records.remove(id);
    if (!forgotten.ok) return forgotten;
    this.runs.forget(id);
    return ok(id);
  }
}
