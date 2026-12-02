import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecordsRepository } from '../repositories/records.repository';
import type { WaitlistService } from './waitlist.service';

/**
 * Grava quantos sandboxes do projeto podem estar no ar ao mesmo tempo nesta máquina (`null`: sem
 * limite). Com mais vagas, os que esperavam na fila do projeto sobem na hora; com menos, os que já
 * estão no ar continuam, e os próximos esperam.
 */
export class LimitService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly waitlist: WaitlistService,
  ) {}

  async execute(project: string, limit: number | null): Promise<Result<number | null, AppError>> {
    const saved = this.records.setLimit(project, limit);
    if (!saved.ok) return saved;
    const pumped = await this.waitlist.execute(project);
    return pumped.ok ? ok(saved.value) : pumped;
  }
}
