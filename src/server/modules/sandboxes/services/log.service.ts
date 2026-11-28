import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';

/** O que a aplicação de um sandbox escreveu desde que o servidor subiu (só o fim, se for muito). */
export class LogService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
  ) {}

  execute(id: string): Result<string, AppError> {
    const record = this.records.get(id);
    return record.ok ? ok(this.runs.log(id)) : record;
  }
}
