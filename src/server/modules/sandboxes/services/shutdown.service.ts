import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { StopService } from './stop.service';

/**
 * Para todo sandbox que está rodando: quando o servidor sai, as aplicações saem com ele (ninguém fica
 * órfão segurando uma porta). As vagas da fila de testes ficam com a fila, que as devolve à espera.
 */
export class ShutdownService {
  constructor(
    private readonly runs: RunsRepository,
    private readonly records: RecordsRepository,
    private readonly stop: StopService,
  ) {}

  async execute(): Promise<Result<string[], AppError>> {
    const active = this.runs.active().filter((id) => !this.slot(id));
    await Promise.all(active.map((id) => this.stop.execute(id)));
    return ok(active);
  }

  /** Se é uma vaga da fila de testes (registrada como um sandbox de tipo `slot`). */
  private slot(id: string): boolean {
    const record = this.records.get(id);
    return record.ok && record.value.kind === 'slot';
  }
}
