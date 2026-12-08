import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { PendingExecution } from '../../../../shared/schemas/metrics.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { RunsRepository } from '../repositories/runs.repository';
import type { BeginService, Entry, Start } from './begin.service';

/**
 * Começa a chamada de um agente. `inherits`: quem chama está dentro de um fluxo (um agente com tarefa
 * delegada) e passa a tarefa dele; a conversa da pessoa nunca passa, então cada delegação dela é uma
 * tarefa nova (a não ser que ela esteja iterando numa worktree: aí a delegação é da tarefa da
 * iteração, que passa a ser de fluxo). `effort`: o esforço do runtime, lido por quem conhece o harness
 * dele.
 */
export class StartService {
  constructor(
    private readonly begin: BeginService,
    private readonly runs: RunsRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(chat: Chat, caller: string, inherits = true, effort: string | null = null): void {
    if (chat.project === undefined || chat.subject?.kind !== 'agent' || this.runs.has(chat.id))
      return;
    const now = this.clock.now();
    if (!now.ok) return;
    const pending = this.executionFor(
      { project: chat.project, chat: chat.id, at: now.value },
      { caller, inherits, review: chat.review },
    );
    if (pending === undefined) return;
    this.runs.open(chat, pending, { parentId: pending.active[caller] ?? null, effort }, now.value);
  }

  /** A execução de quem chama, se ela é do mesmo projeto; senão, uma nova. */
  private executionFor(start: Start, entry: Entry): PendingExecution | undefined {
    const { caller } = entry;
    const parent = this.runs.active(caller);
    if (parent?.project !== start.project) return this.begin.execute(start, entry);
    // Quem a pessoa chama enquanto itera trabalha num fluxo da mesma tarefa, numa execução própria:
    // as mensagens da iteração não contam como interações do fluxo.
    return parent.execution.mode === 'iteration'
      ? this.begin.execute(start, { caller, inherits: true })
      : parent;
  }
}
