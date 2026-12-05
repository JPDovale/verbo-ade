import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { PersonService } from '../../projects/services/person.service';

/** Onde uma aprovação vale e quem a dá: o projeto (a pasta principal), a branch e a pessoa. */
export interface Scope {
  readonly project: string;
  readonly branch: string;
  readonly by: string;
}

/**
 * O lugar de uma aprovação pedida de uma pasta: o projeto dela (a pasta principal do repositório,
 * a mesma para todas as worktrees), a branch (que precisa existir nele) e quem aprova (o `user.name`
 * do git do projeto, em kebab-case). Sem saber quem aprova, não há aprovação.
 */
export class ScopeService {
  constructor(
    private readonly git: GitProvider,
    private readonly person: PersonService,
  ) {}

  async execute(folder: string, branch: string): Promise<Result<Scope, AppError>> {
    const project = await this.git.main(folder);
    if (!project.ok) return project;
    const known = await this.git.branches(project.value);
    if (!known.ok) return known;
    if (!known.value.includes(branch))
      return fail({
        code: 'unknown-branch',
        message: `A branch ${branch} não existe em ${project.value}.`,
      });
    const who = await this.person.execute(project.value);
    if (!who.ok) return who;
    if (who.value === null)
      return fail({
        code: 'unknown-person',
        message: `O git de ${project.value} não tem user.name: sem saber quem aprova, a aprovação não é registrada.`,
      });
    return ok({ project: project.value, branch, by: who.value });
  }
}
