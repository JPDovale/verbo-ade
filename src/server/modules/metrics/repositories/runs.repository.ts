import type { AppError } from '../../../../shared/kernel/error';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import {
  humanTurnSchema,
  interactionIdsSchema,
  pendingExecutionSchema,
  type Execution,
  type HumanInteractions,
  type HumanTurn,
  type InteractionIds,
  type PendingExecution,
  type Tokens,
} from '../../../../shared/schemas/metrics.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

const PENDING = 'metrics/pending';
const LAST = 'metrics/last';
const HUMAN_TURNS = 'metrics/human-turns';
const HUMAN_HISTORY = 'metrics/human-history';
const FLOWS = 'metrics/flows';
type Call = Execution['calls'][number];
type Status = NonNullable<Call['status']>;

function combined(before: Tokens | null, after: Tokens): Tokens {
  if (before === null) return after;
  const first = before.input;
  const next = after.input;
  return {
    input: {
      total: first.total + next.total,
      cacheRead: first.cacheRead + next.cacheRead,
      cacheWrite:
        first.cacheWrite === null || next.cacheWrite === null
          ? null
          : first.cacheWrite + next.cacheWrite,
    },
    output: before.output + after.output,
  };
}

function elapsed(from: string, until: string): number {
  return Math.max(0, Date.parse(until) - Date.parse(from));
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

function runtimeOf(runtime: Chat['runtime']): Pick<Call, 'provider' | 'model' | 'effort'> {
  return {
    provider: runtime.provider,
    model: runtime.model ?? null,
    effort: (runtime.provider === 'codex' ? runtime.reasoningEffort : runtime.effort) ?? null,
  };
}

/** Chamadas em andamento na pasta privada. O projeto recebe apenas a execução completa. */
export class RunsRepository {
  private readonly pending = new Map<string, PendingExecution>();
  private readonly active = new Map<string, PendingExecution>();
  private readonly dirty = new Set<string>();

  constructor(
    private readonly privateFiles: DocumentsProvider,
    private readonly disk: DocumentsProvider,
    private readonly clock: ClockProvider,
  ) {}

  restore(): Result<number, AppError> {
    const entries = this.privateFiles.list(PENDING);
    if (!entries.ok) return entries;
    for (const entry of entries.value) {
      if (entry.kind !== 'file' || !/^[a-f0-9]{32}\.json$/.test(entry.name)) continue;
      const data = this.privateFiles.readData(`${PENDING}/${entry.name}`);
      if (!data.ok) return data;
      const parsed = pendingExecutionSchema.safeParse(data.value);
      if (!parsed.success)
        return {
          ok: false,
          error: { code: 'invalid-metrics', message: `Registro pendente inválido: ${entry.name}` },
        };
      const saved = parsed.data;
      this.pending.set(saved.execution.executionId, saved);
      for (const chat of Object.keys(saved.active)) this.active.set(chat, saved);
    }
    return ok(this.pending.size);
  }

  has(chat: string): boolean {
    return this.active.has(chat);
  }

  rounds(chat: string): number {
    const pending = this.active.get(chat);
    const call = pending?.active[chat];
    return call === undefined ? 0 : (pending?.execution.calls[call - 1]?.evals.length ?? 0);
  }

  humanStart(chat: Chat): void {
    if (chat.project === undefined) return;
    const id = this.clock.token();
    if (!id.ok) return;
    this.saveHumanTurn(chat.id, {
      interactions: { messages: [id.value], answers: [] },
      executions: [],
    });
  }

  humanEnd(chat: string): void {
    this.privateFiles.remove(`${HUMAN_TURNS}/${chat}.json`);
  }

  hasHumanTurn(chat: string): boolean {
    return this.humanTurn(chat) !== undefined;
  }

  humanAnswer(chat: string): void {
    const turn = this.humanTurn(chat);
    const own = this.active.get(chat);
    if (turn === undefined && own?.interactionIds === undefined) return;
    const answer = this.clock.token();
    if (!answer.ok) return;
    if (turn !== undefined) {
      turn.interactions.answers.push(answer.value);
      this.saveHumanTurn(chat, turn);
    }
    const executions = new Set(turn?.executions);
    if (own !== undefined) executions.add(own.execution.executionId);
    for (const id of executions) this.addAnswer(id, answer.value);
  }

  start(chat: Chat, caller: string): void {
    if (chat.project === undefined || chat.subject?.kind !== 'agent' || this.has(chat.id)) return;
    const now = this.clock.now();
    if (!now.ok) return;
    const parent = this.active.get(caller);
    const pending =
      parent?.project === chat.project
        ? parent
        : this.create(chat.project, { chat: chat.id, at: now.value }, caller);
    if (pending === undefined) return;
    this.join([chat.id, caller, chat.parent], pending.execution.taskId);
    const id = pending.execution.calls.length + 1;
    pending.execution.calls.push({
      id,
      parentId: pending.active[caller] ?? null,
      agent: chat.subject.slug,
      ...runtimeOf(chat.runtime),
      startedAt: now.value,
      finishedAt: null,
      durationMs: null,
      status: null,
      turns: 0,
      measuredTurns: 0,
      tokens: null,
      evals: [],
    });
    pending.active[chat.id] = id;
    this.active.set(chat.id, pending);
    this.checkpoint(pending);
  }

  turn(chat: string, tokens?: Tokens): void {
    this.update(chat, (_execution, call) => {
      call.turns += 1;
      if (tokens === undefined) return;
      call.measuredTurns += 1;
      call.tokens = combined(call.tokens, tokens);
    });
  }

  evals(chat: string, results: readonly { readonly passed: boolean }[]): void {
    this.update(chat, (_execution, call) => {
      const passed = results.filter((result) => result.passed).length;
      call.evals.push({ passed, failed: results.length - passed });
    });
  }

  pull(chat: string, url: string, openedByAgent: boolean): HumanInteractions | undefined {
    const ids = this.active.get(chat)?.interactionIds;
    let interactions: HumanInteractions | undefined;
    this.update(chat, (execution, call) => {
      const known = execution.pullRequests.find((pull) => pull.url === url);
      if (!openedByAgent && known !== undefined) return;
      if (known?.openedByAgent) {
        interactions = known.humanInteractionsBeforeOpen;
        return;
      }
      if (openedByAgent && ids !== undefined)
        interactions = { messages: ids.messages.length, answers: ids.answers.length };
      const pull = {
        url,
        callId: call.id,
        openedByAgent,
        ...(interactions === undefined ? {} : { humanInteractionsBeforeOpen: interactions }),
      };
      if (known === undefined) execution.pullRequests.push(pull);
      else Object.assign(known, pull);
    });
    return interactions;
  }

  finish(chat: string, status: Status): void {
    const pending = this.active.get(chat);
    const now = this.clock.now();
    if (!pending || !now.ok) return;
    this.update(chat, (execution, call) => {
      call.finishedAt = now.value;
      call.durationMs = elapsed(call.startedAt, now.value);
      call.status = status;
      this.active.delete(chat);
      Reflect.deleteProperty(pending.active, chat);
      if (Object.keys(pending.active).length !== 0) return;
      execution.finishedAt = now.value;
      execution.elapsedMs = elapsed(execution.startedAt, now.value);
    });
    this.privateFiles.publish(
      `${LAST}/${chat}.json`,
      JSON.stringify(pending.execution.executionId),
    );
    if (pending.execution.finishedAt !== null) this.flush();
  }

  interruptExcept(resumed: readonly string[]): void {
    const continuing = new Set(resumed);
    for (const chat of this.active.keys()) {
      if (!continuing.has(chat)) this.finish(chat, 'interrupted');
    }
    const turns = this.privateFiles.list(HUMAN_TURNS);
    if (!turns.ok) return;
    for (const entry of turns.value) {
      if (entry.kind !== 'file' || !entry.name.endsWith('.json')) continue;
      const chat = entry.name.slice(0, -5);
      if (!continuing.has(chat)) this.humanEnd(chat);
    }
  }

  flush(): Result<number, AppError> {
    let published = 0;
    let problem: AppError | undefined;
    for (const [id, pending] of this.pending) {
      const settled = this.deliver(pending);
      if (!settled.ok) {
        problem ??= settled.error;
        continue;
      }
      if (!settled.value) continue;
      this.pending.delete(id);
      published += 1;
    }
    return problem === undefined ? ok(published) : { ok: false, error: problem };
  }

  private deliver(pending: PendingExecution): Result<boolean, AppError> {
    const { project, execution } = pending;
    const id = execution.executionId;
    if (this.dirty.has(id)) {
      const saved = this.checkpoint(pending);
      if (!saved.ok) return saved;
    }
    if (execution.finishedAt === null) return ok(false);
    const folder = verboFolderOf(project);
    const manifest = this.disk.readText(`${folder}/verbo.yaml`);
    if (!manifest.ok) return manifest;
    const date = execution.startedAt.slice(0, 10).replaceAll('-', '/');
    const written = this.disk.publish(
      `${folder}/metrics/runs/${date}/${id}.json`,
      `${JSON.stringify(execution, null, 2)}\n`,
      true,
    );
    if (!written.ok) return written;
    if (pending.interactionIds !== undefined) {
      const history = this.privateFiles.publish(
        `${HUMAN_HISTORY}/${id}.json`,
        JSON.stringify(pending.interactionIds),
      );
      if (!history.ok) return history;
    }
    const removed = this.privateFiles.remove(`${PENDING}/${id}.json`);
    return removed.ok ? ok(true) : removed;
  }

  private create(
    project: string,
    start: { readonly chat: string; readonly at: string },
    caller: string,
  ): PendingExecution | undefined {
    const id = this.clock.token();
    if (!id.ok || this.pending.has(id.value)) return undefined;
    const previous = this.previous(start.chat);
    const execution: Execution = {
      version: 1,
      executionId: id.value,
      ...(previous === undefined ? {} : { previousExecutionId: previous }),
      taskId: this.taskFor([caller, start.chat], id.value),
      startedAt: start.at,
      finishedAt: null,
      elapsedMs: null,
      calls: [],
      pullRequests: [],
    };
    const turn = this.humanTurn(caller);
    const history = this.humanHistory(previous);
    const interactions =
      previous === undefined || history !== undefined
        ? combineInteractions(history, turn?.interactions)
        : undefined;
    const pending: PendingExecution = {
      project,
      execution,
      active: {},
      ...(interactions === undefined ? {} : { interactionIds: structuredClone(interactions) }),
    };
    if (turn !== undefined) {
      turn.executions.push(id.value);
      this.saveHumanTurn(caller, turn);
    }
    this.pending.set(id.value, pending);
    return pending;
  }

  /**
   * A tarefa de uma conversa: o fluxo de agentes em que ela entrou. Quem delega passa a tarefa a quem
   * recebe, e a conversa da pessoa que começou o fluxo fica com ela: tudo o que nasce dela (a sala
   * inteira, mesmo delegado depois de uma pausa) é a mesma tarefa.
   */
  taskOf(chat: string): string | undefined {
    const known = this.privateFiles.readData(`${FLOWS}/${chat}.json`);
    return known.ok && typeof known.value === 'string' && /^[a-f0-9]{32}$/.test(known.value)
      ? known.value
      : undefined;
  }

  /** A tarefa da primeira conversa que já tem uma; nenhuma tem, o fluxo começa aqui (`fresh`). */
  private taskFor(chats: readonly string[], fresh: string): string {
    return chats.map((chat) => this.taskOf(chat)).find((task) => task !== undefined) ?? fresh;
  }

  /** As conversas dadas passam a ser da tarefa (sem tarefa, de um registro antigo, nada muda). */
  private join(chats: readonly (string | undefined)[], task: string | undefined): void {
    if (task === undefined) return;
    for (const chat of new Set(chats)) {
      if (chat !== undefined && this.taskOf(chat) === undefined)
        this.privateFiles.publish(`${FLOWS}/${chat}.json`, JSON.stringify(task));
    }
  }

  private humanHistory(execution?: string): InteractionIds | undefined {
    if (execution === undefined) return undefined;
    const pending = this.pending.get(execution)?.interactionIds;
    if (pending !== undefined) return pending;
    const stored = this.privateFiles.readData(`${HUMAN_HISTORY}/${execution}.json`);
    const parsed = stored.ok ? interactionIdsSchema.safeParse(stored.value) : undefined;
    return parsed?.data;
  }

  private humanTurn(chat: string): HumanTurn | undefined {
    const stored = this.privateFiles.readData(`${HUMAN_TURNS}/${chat}.json`);
    const parsed = stored.ok ? humanTurnSchema.safeParse(stored.value) : undefined;
    return parsed?.data;
  }

  private saveHumanTurn(chat: string, turn: HumanTurn): void {
    this.privateFiles.publish(`${HUMAN_TURNS}/${chat}.json`, JSON.stringify(turn));
  }

  private addAnswer(id: string, answer: string): void {
    const pending = this.pending.get(id);
    if (pending?.interactionIds === undefined || pending.execution.finishedAt !== null) return;
    pending.interactionIds.answers.push(answer);
    this.checkpoint(pending);
  }

  private previous(chat: string): string | undefined {
    const known = this.privateFiles.readData(`${LAST}/${chat}.json`);
    return known.ok && typeof known.value === 'string' && /^[a-f0-9]{32}$/.test(known.value)
      ? known.value
      : undefined;
  }

  private update(chat: string, mutate: (execution: Execution, call: Call) => void): void {
    const pending = this.active.get(chat);
    if (pending === undefined) return;
    const id = pending.active[chat];
    const call = id === undefined ? undefined : pending.execution.calls[id - 1];
    if (call === undefined) return;
    mutate(pending.execution, call);
    this.checkpoint(pending);
  }

  private checkpoint(pending: PendingExecution): Result<string, AppError> {
    const id = pending.execution.executionId;
    const saved = this.privateFiles.publish(`${PENDING}/${id}.json`, JSON.stringify(pending));
    if (saved.ok) this.dirty.delete(id);
    else this.dirty.add(id);
    return saved;
  }
}
