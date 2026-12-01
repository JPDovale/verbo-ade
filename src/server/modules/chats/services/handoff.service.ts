import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Chat, Worktree } from '../../../../shared/schemas/chat.schema';
import type { AssignService } from '../../sandboxes/services/assign.service';
import type { GuardService } from '../../sandboxes/services/guard.service';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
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
 * O chat que recebe uma tarefa de um agente: um novo, com o chat que delegou anotado, ou (com
 * `conversation`) um que esse chat já abriu com ele. Num projeto, a tarefa que a pessoa delega ganha
 * antes uma cópia de trabalho só dela (uma worktree numa branch nova, com o nome da primeira linha
 * da tarefa); quem já trabalha numa cópia passa a mesma ao agente que chama; fora de um projeto,
 * nenhuma. Sem a cópia, ou com ela fora da branch da tarefa, o agente não recebe a tarefa.
 */
export class HandoffService {
  constructor(
    private readonly create: CreateService,
    private readonly assign: AssignService,
    private readonly guard: GuardService,
    private readonly transcripts: TranscriptsRepository,
  ) {}

  async execute(
    chat: Chat,
    agent: Agent,
    task: string,
    conversation?: string,
  ): Promise<Result<Child, AppError>> {
    if (conversation === undefined) {
      // A cópia de quem delega é conferida antes do chat novo, para não sobrar um chat sem tarefa.
      const guarded = this.guarded(chat.worktree ?? null, agent);
      return guarded.ok ? await this.opened(chat, agent, task) : guarded;
    }
    const child = this.continued(chat, agent, conversation);
    if (!child.ok) return child;
    const guarded = this.guarded(child.value.worktree, agent);
    return guarded.ok ? child : guarded;
  }

  /** A cópia (se há uma) está na branch da tarefa. */
  private guarded(worktree: Worktree | null, agent: Agent): Result<true, AppError> {
    if (worktree === null) return ok(true);
    const guarded = this.guard.execute(worktree.path, worktree.branch);
    if (guarded.ok) return guarded;
    return fail({
      code: guarded.error.code,
      message: `${agent.name} não recebeu a tarefa: ${guarded.error.message}`,
    });
  }

  /** O chat a continuar, se é um que este chat abriu com o agente. */
  private continued(chat: Chat, agent: Agent, conversation: string): Result<Child, AppError> {
    const child = this.transcripts.read(conversation);
    const ours =
      child.ok &&
      child.value.parent === chat.id &&
      child.value.subject?.kind === 'agent' &&
      child.value.subject.slug === agent.slug;
    if (ours) return ok({ id: conversation, worktree: child.value.worktree ?? null });
    return fail({
      code: 'wrong-conversation',
      message: `A conversa ${conversation} não é uma que você abriu com ${agent.name}: chame sem \`conversation\` para abrir uma nova.`,
    });
  }

  /** Um chat novo do agente, com a cópia de trabalho em que a tarefa fica. */
  private async opened(chat: Chat, agent: Agent, task: string): Promise<Result<Child, AppError>> {
    const worktree = await this.worktreeOf(chat, task);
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
  private async worktreeOf(chat: Chat, task: string): Promise<Result<Worktree | null, AppError>> {
    if (chat.worktree !== undefined) return ok(chat.worktree);
    if (chat.parent !== undefined || chat.project === undefined) return ok(null);
    return await this.assign.execute(chat.project, headlineOf(task), 'synchronized');
  }
}
