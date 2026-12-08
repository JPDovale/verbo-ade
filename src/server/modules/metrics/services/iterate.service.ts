import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { RunsRepository } from '../repositories/runs.repository';
import type { BeginService } from './begin.service';

/**
 * Começa a execução de iteração da conversa da pessoa (uma por turno dela, ou desde o meio dele,
 * quando o agente cria a worktree): na tarefa de iteração que ela já tem, enquanto a pessoa não a
 * marca como concluída (o PR aberto não a encerra), senão numa nova. Uma tarefa nova não herda as
 * interações da anterior. Na conversa de uma revisão, a pessoa respondendo segue a revisão.
 * `effort`: o esforço do runtime, lido por quem conhece o harness dele.
 */
export class IterateService {
  constructor(
    private readonly begin: BeginService,
    private readonly runs: RunsRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(chat: Chat, effort: string | null = null): void {
    if (chat.project === undefined || chat.parent !== undefined || this.runs.has(chat.id)) return;
    const now = this.clock.now();
    if (!now.ok) return;
    const pending = this.begin.execute(
      { project: chat.project, chat: chat.id, at: now.value },
      { caller: chat.id, inherits: true, mode: 'iteration', review: chat.review },
    );
    if (pending === undefined) return;
    this.runs.mark(chat.id);
    this.runs.open(chat, pending, { parentId: null, effort }, now.value);
  }
}
