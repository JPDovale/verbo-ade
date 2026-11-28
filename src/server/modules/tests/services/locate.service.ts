import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../../sandboxes/repositories/records.repository';

/** O registro da vaga em que uma execução roda (o id dele); `null` fora de uma vaga. */
export class LocateService {
  constructor(private readonly records: RecordsRepository) {}

  execute(run: TestRun): Result<string | null, AppError> {
    if (run.slot === null) return ok(null);
    const all = this.records.all();
    if (!all.ok) return all;
    const name = `tests-${String(run.slot)}`;
    const found = all.value.find(
      (record) => record.kind === 'slot' && record.project === run.project && record.name === name,
    );
    return ok(found?.id ?? null);
  }
}
