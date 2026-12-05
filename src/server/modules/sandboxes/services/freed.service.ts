import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxStatus } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { WaitlistService } from './waitlist.service';

/** Os estados de quem saiu do ar: a vaga dele no limite do projeto abre. */
const FREED: readonly SandboxStatus[] = ['stopped', 'failed'];

/**
 * Uma troca de estado de um sandbox: se ele saiu do ar (parou ou caiu), a vaga dele abre, e os que
 * esperam na fila do projeto dele sobem. Uma vaga da fila de testes não ocupa o limite: não abre
 * nada. Devolve os que saíram da fila.
 */
export class FreedService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly waitlist: WaitlistService,
  ) {}

  async execute(id: string, status: SandboxStatus): Promise<Result<string[], AppError>> {
    if (!FREED.includes(status)) return ok([]);
    const record = this.records.get(id);
    if (!record.ok) return record;
    if (record.value.kind === 'slot') return ok([]);
    return await this.waitlist.execute(record.value.project);
  }
}
