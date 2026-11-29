import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxChoice, Worktree } from '../../../../shared/schemas/chat.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import type { AssignService } from './assign.service';

/** O tanto da primeira mensagem que vira o nome de um sandbox novo. */
const NAME = 60;

/** O nome de um sandbox novo: a primeira linha com texto da mensagem (sem texto, `Chat`). */
function nameOf(message: string): string {
  const line = message.split('\n').find((candidate) => candidate.trim() !== '') ?? '';
  return line.trim().slice(0, NAME).trim() || 'Chat';
}

/**
 * A cópia em que um chat da pessoa vai trabalhar, pela escolha dela: a de um sandbox do projeto (na
 * branch em que a pasta está agora) ou uma nova, como a de uma tarefa (uma worktree numa branch nova,
 * saída da base). A pasta do próprio projeto não é uma cópia: escolhê-la é não escolher sandbox.
 */
export class PickService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly git: GitProvider,
    private readonly assign: AssignService,
  ) {}

  execute(project: string, choice: SandboxChoice): Result<Worktree, AppError> {
    if (choice.kind === 'new') return this.assign.execute(project, nameOf(choice.name));
    const all = this.records.all();
    if (!all.ok) return all;
    const record = all.value.find(
      ({ id, kind, path, project: own }) =>
        id === choice.id && own === project && path !== project && kind !== 'slot',
    );
    if (record === undefined)
      return fail({ code: 'unknown-sandbox', message: 'Esse sandbox não existe mais no projeto.' });
    const branch = this.git.current(record.path);
    if (!branch.ok) return branch;
    if (branch.value === null)
      return fail({
        code: 'detached-sandbox',
        message:
          'O sandbox está com o HEAD solto: coloque a pasta numa branch para trabalhar nele.',
      });
    return ok({ path: record.path, branch: branch.value, from: record.from });
  }
}
