import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Terminal } from '../../../../shared/schemas/terminal.schema';
import type { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import type { SessionsRepository } from '../repositories/sessions.repository';

/**
 * As sessões de um sandbox. De passagem, fecha as dos sandboxes apagados: a pasta deles pode nem
 * existir mais, e ninguém as veria de novo.
 */
export class ListService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly sessions: SessionsRepository,
  ) {}

  execute(sandbox: string): Result<Terminal[], AppError> {
    const records = this.records.all();
    if (!records.ok) return records;
    const known = new Set(records.value.map((record) => record.id));
    for (const terminal of this.sessions.list())
      if (!known.has(terminal.sandbox)) this.sessions.remove(terminal.id)?.kill();
    return ok(this.sessions.list(sandbox));
  }
}
