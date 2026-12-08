import type { Chat } from '../../../../shared/schemas/chat.schema';
import {
  pullUrlSchema,
  type Execution,
  type InteractionIds,
  type PendingExecution,
  type TaskMode,
} from '../../../../shared/schemas/metrics.schema';
import type { RunsRepository } from '../repositories/runs.repository';

/** Onde a execução começa: o projeto, a conversa e a hora. */
export interface Start {
  readonly project: string;
  readonly chat: string;
  readonly at: string;
}

/**
 * Quem começa a execução, se ela herda a tarefa de quem chama e como ela anda. `review`: o PR que a
 * conversa revisa (aberta pelo gatilho da fila dos pull requests); com ele, a execução é uma
 * revisão, seja qual for o modo dado.
 */
export interface Entry {
  readonly caller: string;
  readonly inherits: boolean;
  readonly mode?: TaskMode;
  readonly review?: Chat['review'];
}

/** Duas delegações do mesmo turno podem carregar as mesmas interações. */
function combineInteractions(
  before?: InteractionIds,
  after?: InteractionIds,
): InteractionIds | undefined {
  if (before === undefined || after === undefined) return before ?? after;
  return {
    messages: [...new Set([...before.messages, ...after.messages])],
    answers: [...new Set([...before.answers, ...after.answers])],
  };
}

/**
 * Uma execução nova das métricas, entre as pendentes: a tarefa que ela continua (a aberta da própria
 * conversa e, se herda, a de quem chama; nenhuma aberta, uma nova), a execução de antes da conversa
 * (só dentro da mesma tarefa, numa iteração) e as interações da pessoa que ela carrega.
 */
export class BeginService {
  /** O id da execução vem do registro (`runs.newId`), o mesmo dos ids que os registros validam. */
  constructor(private readonly runs: RunsRepository) {}

  execute(start: Start, entry: Entry): PendingExecution | undefined {
    const id = this.runs.newId();
    if (!id.ok || this.runs.pending(id.value)) return undefined;
    const { caller, inherits, review } = entry;
    const mode = review === undefined ? (entry.mode ?? 'flow') : 'review';
    const taskId = this.taskFor(
      start.project,
      this.candidates(start.chat, caller, inherits, mode),
      id.value,
      mode,
    );
    // A iteração (e a revisão) só continua a anterior da conversa dentro da mesma tarefa.
    const continues = mode === 'flow' || this.runs.taskOf(start.chat) === taskId;
    const previous = continues ? this.runs.previous(start.chat) : undefined;
    const execution: Execution = {
      version: 1,
      executionId: id.value,
      ...(previous === undefined ? {} : { previousExecutionId: previous }),
      taskId,
      ...(mode === 'flow' ? {} : { mode }),
      startedAt: start.at,
      finishedAt: null,
      elapsedMs: null,
      calls: [],
      pullRequests: this.reviewedOf(review),
    };
    const interactions = this.interactionsFor(id.value, previous, caller);
    const pending: PendingExecution = {
      project: start.project,
      execution,
      active: {},
      ...(interactions === undefined ? {} : { interactionIds: structuredClone(interactions) }),
    };
    this.runs.track(pending);
    return pending;
  }

  /**
   * O PR revisado, entre os da execução, pela primeira chamada (a que a abre): ela não o abriu. Sem
   * revisão (ou com um PR que não é do GitHub), nenhum.
   */
  private reviewedOf(review: Chat['review']): Execution['pullRequests'] {
    if (review === undefined) return [];
    const url = `https://github.com/${review.repository}/pull/${String(review.number)}`;
    const parsed = pullUrlSchema.safeParse(url);
    return parsed.success ? [{ url: parsed.data, callId: 1, openedByAgent: false }] : [];
  }

  /**
   * As conversas cuja tarefa aberta a execução continua, na ordem: a própria e, se herda, a de quem
   * chama. A primeira iteração de uma conversa começa uma tarefa sua; a revisão é sempre da conversa
   * dela (a pessoa respondendo nela continua a mesma revisão).
   */
  private candidates(
    chat: string,
    caller: string,
    inherits: boolean,
    mode: TaskMode,
  ): readonly string[] {
    if (mode === 'iteration') return this.runs.marked(chat) ? [chat] : [];
    return inherits && mode === 'flow' ? [chat, caller] : [chat];
  }

  /**
   * A tarefa aberta da primeira conversa que tem uma (a própria conversa antes de quem chama); nenhuma
   * tem, ou a delas já terminou, o fluxo começa uma tarefa nova aqui (`fresh`).
   */
  private taskFor(
    project: string,
    chats: readonly string[],
    fresh: string,
    mode: TaskMode,
  ): string {
    for (const chat of chats) {
      const task = this.runs.taskOf(chat);
      if (task !== undefined && !this.closed(project, chat, task, mode)) return task;
    }
    return fresh;
  }

  /**
   * Se a tarefa da conversa não recebe mais nada. A de iteração (da conversa da pessoa que itera)
   * termina quando a pessoa a marca como concluída, mesmo com o PR aberto; a de um fluxo de agentes
   * termina no PR dela: uma tarefa de fluxo tem um PR só. A revisão, como a iteração, só termina
   * quando a pessoa a conclui.
   */
  private closed(project: string, chat: string, task: string, mode: TaskMode): boolean {
    if (this.runs.concluded(task)) return true;
    if (mode === 'review' || this.runs.marked(chat)) return false;
    return this.runs.pulled(project, task);
  }

  /**
   * As interações da pessoa que a execução nova carrega: as da anterior (quando elas são conhecidas)
   * e as do turno de quem chama, que passa a contar com esta execução.
   */
  private interactionsFor(
    execution: string,
    previous: string | undefined,
    caller: string,
  ): InteractionIds | undefined {
    const turn = this.runs.humanTurn(caller);
    const history = this.runs.humanHistory(previous);
    if (turn !== undefined) {
      turn.executions.push(execution);
      this.runs.saveHumanTurn(caller, turn);
    }
    return previous === undefined || history !== undefined
      ? combineInteractions(history, turn?.interactions)
      : undefined;
  }
}
