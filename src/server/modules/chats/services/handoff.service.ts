import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Chat, Worktree } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { CreateService } from './create.service';
import type { GuardPort, WorkplacePort } from '../../sandboxes/public.port';

/** O chat do agente que recebe a tarefa e a cópia de trabalho dela (fora de um projeto, nenhuma). */
export interface Child {
  readonly id: string;
  readonly worktree: Worktree | null;
}

/**
 * O chat que recebe uma tarefa de um agente: um novo, com o chat que delegou anotado, ou (com
 * `conversation`) um que esse chat já abriu com ele, que continua na cópia dele. O chat novo fica na
 * cópia de trabalho que o `WorkplacePort` dá: a tarefa que a pessoa delega num projeto ganha sempre
 * uma nova, só dela, mesmo com o chat da pessoa numa worktree (sem o nome da tarefa, nada é criado e
 * a delegação volta pedindo o nome); a que um agente da linha delega fica na cópia de quem delega.
 * Sem a cópia, ou com ela fora da branch da tarefa, o agente não recebe a tarefa e nenhum chat fica
 * para trás.
 */
export class HandoffService {
  constructor(
    private readonly create: CreateService,
    private readonly workplace: WorkplacePort,
    private readonly guard: GuardPort,
    private readonly transcripts: TranscriptsRepository,
  ) {}

  async execute(
    chat: Chat,
    agent: Agent,
    name?: string,
    conversation?: string,
  ): Promise<Result<Child, AppError>> {
    if (conversation === undefined) return await this.opened(chat, agent, name);
    const child = this.continued(chat, agent, conversation);
    if (!child.ok) return child;
    const guarded = await this.guarded(child.value.worktree, agent);
    return guarded.ok ? child : guarded;
  }

  /** A cópia (se há uma) está na branch da tarefa. */
  private async guarded(worktree: Worktree | null, agent: Agent): Promise<Result<true, AppError>> {
    if (worktree === null) return ok(true);
    const guarded = await this.guard.execute(worktree.path, worktree.branch);
    if (guarded.ok) return guarded;
    return fail({
      code: guarded.error.code,
      message: `${agent.name} não recebeu a tarefa: ${guarded.error.message}`,
    });
  }

  /** O chat a continuar, se é um que este chat abriu com o agente e não está arquivado. */
  private continued(chat: Chat, agent: Agent, conversation: string): Result<Child, AppError> {
    const child = this.transcripts.read(conversation);
    const ours =
      child.ok &&
      child.value.parent === chat.id &&
      child.value.subject?.kind === 'agent' &&
      child.value.subject.slug === agent.slug;
    if (ours && child.value.archivedAt !== undefined)
      return fail({
        code: 'archived',
        message: `A conversa ${conversation} com ${agent.name} está arquivada e não pode ser retomada: chame sem \`conversation\` para abrir uma nova.`,
      });
    if (ours) return ok({ id: conversation, worktree: child.value.worktree ?? null });
    return fail({
      code: 'wrong-conversation',
      message: `A conversa ${conversation} não é uma que você abriu com ${agent.name}: chame sem \`conversation\` para abrir uma nova.`,
    });
  }

  /** Um chat novo do agente, com a cópia de trabalho em que a tarefa fica. */
  private async opened(
    chat: Chat,
    agent: Agent,
    name: string | undefined,
  ): Promise<Result<Child, AppError>> {
    const place = await this.workplace.execute(chat, name);
    if (!place.ok && place.error.code === 'unnamed-task') return place;
    if (!place.ok)
      return fail({
        code: place.error.code,
        message: `${agent.name} não recebeu a tarefa: a cópia de trabalho dela não foi criada (${place.error.message}).`,
      });
    const { worktree, fresh } = place.value;
    // A cópia de quem delega é conferida antes do chat novo, para não sobrar um chat sem tarefa.
    const guarded = fresh ? ok(true) : await this.guarded(worktree, agent);
    if (!guarded.ok) return guarded;
    const created = await this.create.execute({
      subject: { kind: 'agent', slug: agent.slug },
      parent: chat.id,
      project: chat.project,
      ...(worktree === null ? {} : { worktree }),
    });
    if (!created.ok)
      return fail({
        code: created.error.code,
        message: `${agent.name} não recebeu a tarefa: ${created.error.message}`,
      });
    return ok({ id: created.value.id, worktree });
  }
}
