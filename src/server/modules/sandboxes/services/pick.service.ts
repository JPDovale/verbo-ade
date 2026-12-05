import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Worktree, WorktreeChoice } from '../../../../shared/schemas/chat.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import type { AssignService } from './assign.service';

/** O tanto da primeira mensagem que vira o nome de uma worktree nova. */
const NAME = 60;

/** O nome de uma worktree nova: a primeira linha com texto da mensagem (sem texto, `Chat`). */
function nameOf(message: string): string {
  const line = message.split('\n').find((candidate) => candidate.trim() !== '') ?? '';
  return line.trim().slice(0, NAME).trim() || 'Chat';
}

/**
 * A worktree em que um chat da pessoa vai trabalhar, pela escolha dela: uma que já existe no projeto
 * (na branch em que a pasta está agora) ou uma nova, como a de uma tarefa (numa branch nova, saída da
 * base). A pasta do próprio projeto não é uma worktree à parte: escolhê-la é não escolher nenhuma.
 */
export class PickService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly git: GitProvider,
    private readonly assign: AssignService,
  ) {}

  async execute(project: string, choice: WorktreeChoice): Promise<Result<Worktree, AppError>> {
    if (choice.kind === 'new') return await this.assign.execute(project, nameOf(choice.name));
    const all = this.records.all();
    if (!all.ok) return all;
    const record = all.value.find(
      ({ id, kind, path, project: own }) =>
        id === choice.id && own === project && path !== project && kind !== 'slot',
    );
    if (record === undefined)
      return fail({
        code: 'unknown-worktree',
        message: 'Essa worktree não existe mais no projeto.',
      });
    const branch = await this.git.current(record.path);
    if (!branch.ok) return branch;
    if (branch.value === null)
      return fail({
        code: 'detached-worktree',
        message:
          'A worktree está com o HEAD solto: coloque a pasta numa branch para trabalhar nela.',
      });
    return ok({ path: record.path, branch: branch.value, from: record.from });
  }
}
