import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RemoveService } from './remove.service';

/** De onde a cópia saiu, quando é outra coisa que a própria branch dela (o que já está lá não é dela). */
function baseOf({ from, branch }: SandboxRecord): string | null {
  return from === branch || from === 'HEAD' ? null : from;
}

/**
 * Apaga um sandbox a pedido da pessoa. Quando ele leva uma worktree junto (uma cópia que o app
 * criou), nada pode se perder: com mudança sem commit, ou commit que não foi enviado (e não está na
 * base), a exclusão é recusada antes de parar ou tirar qualquer coisa. Numa pasta de quem chamou,
 * que fica, não há o que conferir.
 */
export class RetireService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly git: GitProvider,
    private readonly remove: RemoveService,
  ) {}

  async execute(id: string): Promise<Result<string, AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const safe = await this.safe(record.value);
    return safe.ok ? await this.remove.execute(id) : safe;
  }

  /** A pasta que sairia não tem nada que só exista nela. */
  private async safe(record: SandboxRecord): Promise<Result<true, AppError>> {
    if (record.sidecar !== undefined) return ok(true);
    const unsaved = await this.git.unsaved(record.path, baseOf(record));
    if (!unsaved.ok) return unsaved;
    const { changed, unpushed } = unsaved.value;
    if (changed > 0)
      return fail({
        code: 'uncommitted-work',
        message: `A worktree tem ${String(changed)} arquivo(s) com mudança sem commit: faça o commit ou descarte antes de apagar.`,
      });
    if (unpushed > 0)
      return fail({
        code: 'unpushed-work',
        message: `A worktree tem ${String(unpushed)} commit(s) que não foram enviados: faça o push antes de apagar.`,
      });
    return ok(true);
  }
}
