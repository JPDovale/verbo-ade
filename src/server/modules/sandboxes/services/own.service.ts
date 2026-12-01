import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Worktree } from '../../../../shared/schemas/chat.schema';
import type { RecordsRepository } from '../repositories/records.repository';

/**
 * A worktree que um chat criou para iterar nela (pela ferramenta `create_worktree`), fora da cópia
 * dele: a mais nova, enquanto ela existe e está numa branch. Nenhuma, `null`.
 */
export class OwnService {
  constructor(private readonly records: RecordsRepository) {}

  execute(chat: string): Result<Worktree | null, AppError> {
    const all = this.records.all();
    if (!all.ok) return all;
    const own = all.value.findLast((record) => record.chat === chat && record.kind === 'task');
    if (own?.branch === undefined || own.branch === null) return ok(null);
    return ok({ path: own.path, branch: own.branch, from: own.from });
  }
}
