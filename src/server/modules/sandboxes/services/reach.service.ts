import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ContextPort, Nearby } from '../../projects/public.port';
import type { RecordsRepository } from '../repositories/records.repository';
import type { CompanionsService } from './companions.service';

/** O último nome de um caminho (`/repos/api` → `api`). */
function baseName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
}

/**
 * As outras pastas do contexto que um turno alcança: na pasta do projeto, as pastas do contexto
 * achadas nesta máquina; numa cópia de trabalho (a de uma tarefa, a worktree de um chat), as
 * worktrees de cada pasta na mesma branch (criadas na primeira vez), para o agente nunca mexer nos
 * clones da pessoa. Uma pasta que não é de sandbox nenhum não alcança nada.
 */
export class ReachService {
  constructor(
    private readonly context: ContextPort,
    private readonly records: RecordsRepository,
    private readonly companions: CompanionsService,
  ) {}

  async execute(project: string, cwd: string): Promise<Result<Nearby[], AppError>> {
    if (cwd === project) return await this.context.execute(project);
    const all = this.records.all();
    if (!all.ok) return all;
    const copy = all.value.find((record) => record.path === cwd && record.kind !== 'slot');
    if (copy === undefined) return ok([]);
    const group = await this.companions.execute(copy.id);
    if (!group.ok) return group;
    return ok(
      group.value.companions.map((companion) => ({
        name: baseName(companion.project),
        path: companion.path,
      })),
    );
  }
}
