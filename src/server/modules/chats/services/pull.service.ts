import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat, Worktree } from '../../../../shared/schemas/chat.schema';
import type { ChatPull } from '../../../../shared/schemas/pull.schema';
import type { BranchPullPort } from '../../code-host/public.port';
import type { OwnPort } from '../../sandboxes/public.port';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/**
 * O pull request da branch do chat, lido agora: o da cópia de trabalho dele (a da tarefa, ou a que a
 * conversa criou para iterar). Sem cópia, nenhum.
 */
export class PullService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly own: OwnPort,
    private readonly pulls: BranchPullPort,
  ) {}

  async execute(id: string): Promise<Result<{ pull: ChatPull | null }, AppError>> {
    const chat = this.transcripts.read(id);
    if (!chat.ok) return chat;
    const worktree = this.worktreeOf(chat.value);
    if (worktree === null) return ok({ pull: null });
    const pull = await this.pulls.execute(worktree.path, worktree.branch);
    return pull.ok ? ok({ pull: pull.value }) : pull;
  }

  private worktreeOf(chat: Chat): Worktree | null {
    if (chat.worktree !== undefined) return chat.worktree;
    const own = this.own.execute(chat.id);
    return own.ok ? own.value : null;
  }
}
