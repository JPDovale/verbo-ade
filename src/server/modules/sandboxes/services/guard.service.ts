import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { GitProvider } from '../../../shared/providers/git/git.provider';

/**
 * Se a cópia de trabalho de uma tarefa está na branch dela. Um `git checkout` de outro commit na
 * cópia (para comparar com a base, por exemplo) faria os commits e os testes seguintes valerem para
 * o código errado sem ninguém notar: nesse caso, a tarefa não segue.
 */
export class GuardService {
  constructor(private readonly git: GitProvider) {}

  async execute(path: string, branch: string): Promise<Result<true, AppError>> {
    const current = await this.git.current(path);
    if (!current.ok) return current;
    if (current.value === branch) return ok(true);
    const where = current.value === null ? 'com o HEAD solto' : `na branch ${current.value}`;
    return fail({
      code: 'off-branch',
      message: `A cópia de trabalho ${path} está ${where}, e a tarefa é na branch ${branch}. Volte com \`git checkout ${branch}\` antes de seguir. Para comparar com outro commit, não mude o HEAD da cópia: use \`git worktree add --detach\` noutra pasta.`,
    });
  }
}
