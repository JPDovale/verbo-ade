import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import type { Worktree } from '../../../../shared/schemas/chat.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import type { CheckoutService } from './checkout.service';
import type { Branches, BranchesPort } from '../../projects/public.port';

/** O tanto do nome da tarefa que vai para o nome da branch. */
const BRANCH_WORDS = 40;

/** O que mais uma cópia pode levar: o chat que a criou e a referência do origin de onde ela sai. */
interface Extra {
  readonly chat?: string | undefined;
  readonly ref?: string | undefined;
}

interface Assignment {
  readonly project: string;
  readonly from: string;
  readonly branches: readonly string[];
}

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
 * branch fica). Nada roda nela ao nascer: nem o `setup` da receita. Com `chat`, o registro guarda o
 * chat que a criou para iterar nela (a seção lateral dele a mostra). Com `ref` (uma referência do
 * origin, como a de um pull request), a branch nova sai do commit dela, buscado na hora; a base
 * segue sendo a de onde ela sai (é contra ela que o trabalho se compara).
 */
export class AssignService {
  constructor(
    private readonly git: GitProvider,
    private readonly branches: BranchesPort,
    private readonly checkout: CheckoutService,
    private readonly records: RecordsRepository,
  ) {}

  async execute(
    place: string,
    name: string,
    mode: 'local' | 'synchronized' = 'local',
    { chat, ref }: Extra = {},
  ): Promise<Result<Worktree, AppError>> {
    const target = await this.target(place);
    if (!target.ok) return target;
    if (mode === 'local' && ref === undefined)
      return await this.create(target.value, name, undefined, chat);
    const { project, from } = target.value;
    const start = await this.start(project, from, mode, ref);
    if (!start.ok) return start;
    const branches = await this.git.branches(project);
    if (!branches.ok) return branches;
    const assignment = { project, from, branches: branches.value };
    return await this.create(assignment, name, start.value ?? undefined, chat);
  }

  /**
   * O commit de onde a branch nova sai: o da referência dada (buscada agora), senão o da base
   * sincronizada com o origin (`null`: a própria base, num projeto só local ou sem sincronizar).
   */
  private async start(
    project: string,
    from: string,
    mode: 'local' | 'synchronized',
    ref: string | undefined,
  ): Promise<Result<string | null, AppError>> {
    const ready = mode === 'synchronized' ? await this.git.syncBase(project, from) : ok(null);
    if (!ready.ok || ref === undefined) return ready;
    return await this.git.fetchRef(project, ref);
  }

  private async target(place: string): Promise<Result<Assignment, AppError>> {
    const project = await this.git.main(place);
    if (!project.ok) return project;
    const known = await this.branches.execute(project.value);
    if (!known.ok) return known;
    const from = baseOf(known.value);
    return from.ok
      ? ok({ project: project.value, from: from.value, branches: known.value.branches })
      : from;
  }

  private async create(
    { project, from, branches }: Assignment,
    name: string,
    commit?: string,
    chat?: string,
  ): Promise<Result<Worktree, AppError>> {
    const branch = branchOf(name, branches);
    const copy = await this.checkout.execute({ project, name, from, branch, commit });
    if (!copy.ok) return copy;
    const owner = chat === undefined ? {} : { chat };
    const record = this.records.put({ ...copy.value, kind: 'task', ...owner });
    if (!record.ok) return record;
    return ok({ path: record.value.path, branch, from });
  }
}
