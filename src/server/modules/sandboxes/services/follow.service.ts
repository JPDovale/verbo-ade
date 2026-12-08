import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { BranchesPort } from '../../projects/public.port';
import type { RecordsRepository } from '../repositories/records.repository';
import type { CheckoutService } from './checkout.service';

/**
 * A worktree de uma pasta do contexto que acompanha a de um sandbox do principal: na mesma branch
 * (a que já existe no repositório da pasta, ou uma nova saída da base dela), registrada como do mesmo
 * tipo e do mesmo chat, e anotada como companheira dele. Um sandbox sem branch (o HEAD solto) não
 * leva companheira (`null`).
 */
export class FollowService {
  constructor(
    private readonly branches: BranchesPort,
    private readonly checkout: CheckoutService,
    private readonly records: RecordsRepository,
  ) {}

  async execute(
    folder: string,
    record: SandboxRecord,
  ): Promise<Result<SandboxRecord | null, AppError>> {
    const { branch } = record;
    if (branch === null) return ok(null);
    const known = await this.branches.execute(folder);
    if (!known.ok) return known;
    const exists = known.value.branches.includes(branch);
    const from = exists ? branch : (known.value.base ?? known.value.current);
    if (from === null) return ok(null);
    const copy = await this.checkout.execute({ project: folder, name: record.name, from, branch });
    if (!copy.ok) return copy;
    return this.records.put({
      ...copy.value,
      kind: record.kind === 'task' ? 'task' : 'sandbox',
      ...(record.chat === undefined ? {} : { chat: record.chat }),
      context: record.id,
    });
  }
}
