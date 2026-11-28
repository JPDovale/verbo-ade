import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import type { Worktree } from '../../../../shared/schemas/chat.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { Branches, BranchesService } from '../../projects/services/branches.service';
import type { RecordsRepository } from '../repositories/records.repository';
import type { CheckoutService } from './checkout.service';

/** O tanto do nome da tarefa que vai para o nome da branch. */
const BRANCH_WORDS = 40;

/**
 * A branch de uma tarefa: `verbo/<o nome, em kebab-case>`; se ela já existe no repositório,
 * `-2`, `-3`… no fim, até achar uma livre.
 */
function branchOf(name: string, taken: readonly string[]): string {
  const words = slugify(name).slice(0, BRANCH_WORDS).replace(/-+$/, '');
  const wanted = `verbo/${words || 'tarefa'}`;
  let branch = wanted;
  for (let attempt = 2; taken.includes(branch); attempt += 1) branch = `${wanted}-${attempt}`;
  return branch;
}

/** De onde a tarefa sai: a branch base do projeto, senão a branch em que a raiz está. */
function baseOf(known: Branches): Result<string, AppError> {
  const from = known.base ?? known.current;
  if (from !== null) return ok(from);
  return fail({
    code: 'no-base',
    message:
      'O projeto não tem branch base e a raiz não está numa branch: escolha a branch base do projeto.',
  });
}

/**
 * A cópia de trabalho de uma tarefa delegada a um agente: uma worktree limpa do projeto da pasta
 * dada (a raiz, ou a de um sandbox dele), numa branch nova só dela, saída da branch base do projeto
 * (sem base escolhida, da branch em que a raiz está). Fica registrada como um sandbox (da tarefa),
 * parada: aparece na lista, pode subir a aplicação como os outros e sai quando a pessoa a apaga (a
 * branch fica). Nada roda nela ao nascer: nem o `setup` da receita.
 */
export class AssignService {
  constructor(
    private readonly git: GitProvider,
    private readonly branches: BranchesService,
    private readonly checkout: CheckoutService,
    private readonly records: RecordsRepository,
  ) {}

  execute(place: string, name: string): Result<Worktree, AppError> {
    const project = this.git.main(place);
    if (!project.ok) return project;
    const known = this.branches.execute(project.value);
    if (!known.ok) return known;
    const from = baseOf(known.value);
    if (!from.ok) return from;
    const branch = branchOf(name, known.value.branches);
    const copy = this.checkout.execute({ project: project.value, name, from: from.value, branch });
    if (!copy.ok) return copy;
    const record = this.records.put({ ...copy.value, kind: 'task' });
    if (!record.ok) return record;
    return ok({ path: record.value.path, branch, from: from.value });
  }
}
