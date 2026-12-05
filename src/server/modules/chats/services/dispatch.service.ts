import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat, Launch, Reply } from '../../../../shared/schemas/chat.schema';
import type { GuardService } from '../../sandboxes/services/guard.service';
import type { RoundsService } from './rounds.service';
import type { TaskService } from './task.service';

/** A tarefa começada: o que o agente responde no fim, com as rodadas dos evals dele. */
export interface Dispatched {
  readonly finished: Promise<Result<Reply, AppError>>;
}

/**
 * Manda uma mensagem (de `caller`) a um agente que já tem o chat dele e segue o turno com as rodadas dos evals.
 * Com uma cópia de trabalho fora da branch da tarefa, nada começa.
 */
export class DispatchService {
  constructor(
    private readonly guard: GuardService,
    private readonly rounds: RoundsService,
    private readonly tasks?: TaskService,
  ) {}

  async execute(
    chat: Chat,
    message: string,
    launch: Launch,
    caller: Chat,
  ): Promise<Result<Dispatched, AppError>> {
    const { worktree } = chat;
    if (worktree !== undefined) {
      const guarded = await this.guard.execute(worktree.path, worktree.branch);
      if (!guarded.ok) return guarded;
    }
    const start = (before?: Parameters<Launch>[2]) => launch(chat.id, message, before);
    // Só quem está num fluxo de agentes passa a tarefa dele; a conversa da pessoa não passa nenhuma.
    const entry = { caller: caller.id, inherits: caller.parent !== undefined };
    const begun = await (this.tasks?.execute(chat.id, start, launch, entry) ?? start());
    if (!begun.ok) return begun;
    return ok({
      finished: this.tasks ? begun.value : this.rounds.execute(chat.id, begun.value, launch),
    });
  }
}
