import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Chat, Worktree } from '../../../../shared/schemas/chat.schema';
import type { AssignService } from '../../sandboxes/services/assign.service';
import type { CreateService } from './create.service';

/** O chat do agente que recebe a tarefa e a cópia de trabalho dela (fora de um projeto, nenhuma). */
export interface Child {
  readonly id: string;
  readonly worktree: Worktree | null;
}

/** O tamanho máximo do nome de uma tarefa (o da cópia de trabalho dela). */
const HEADLINE = 60;

/** O nome de uma tarefa: a primeira linha com texto dela, sem marcas de Markdown, cortada numa palavra. */
function headlineOf(task: string): string {
  const line = task.split('\n').find((candidate) => candidate.trim() !== '') ?? '';
  const clean = line.replace(/^[#>*\-\s]+/, '').trim();
  if (clean.length <= HEADLINE) return clean || 'Tarefa';
  const cut = clean.slice(0, HEADLINE);
  const space = cut.lastIndexOf(' ');
  return `${(space > HEADLINE / 2 ? cut.slice(0, space) : cut).trim()}…`;
}

/**
 * Entrega uma tarefa a um agente num chat novo dele, com o chat que delegou anotado. Num projeto, a
 * tarefa que a pessoa delega ganha antes uma cópia de trabalho só dela (uma worktree numa branch
 * nova, com o nome da primeira linha da tarefa); quem já trabalha numa cópia passa a mesma ao agente
 * que chama; fora de um projeto, nenhuma. Sem a cópia, o agente não recebe a tarefa.
 */
export class HandoffService {
  constructor(
    private readonly create: CreateService,
    private readonly assign: AssignService,
  ) {}

  execute(chat: Chat, agent: Agent, task: string): Result<Child, AppError> {
    const worktree = this.worktreeOf(chat, task);
    if (!worktree.ok)
      return fail({
        code: worktree.error.code,
        message: `${agent.name} não recebeu a tarefa: a cópia de trabalho dela não foi criada (${worktree.error.message}).`,
      });
    const created = this.create.execute({
      subject: { kind: 'agent', slug: agent.slug },
      parent: chat.id,
      project: chat.project,
      ...(worktree.value === null ? {} : { worktree: worktree.value }),
    });
    if (!created.ok)
      return fail({
        code: created.error.code,
        message: `${agent.name} não recebeu a tarefa: ${created.error.message}`,
      });
    return ok({ id: created.value.id, worktree: worktree.value });
  }

  /**
   * Onde a tarefa trabalha: na cópia de quem delega, se ele já trabalha numa; a que a pessoa delega
   * num projeto, numa cópia nova; fora de um projeto, em nenhuma.
   */
  private worktreeOf(chat: Chat, task: string): Result<Worktree | null, AppError> {
    if (chat.worktree !== undefined) return ok(chat.worktree);
    if (chat.parent !== undefined || chat.project === undefined) return ok(null);
    return this.assign.execute(chat.project, headlineOf(task));
  }
}
