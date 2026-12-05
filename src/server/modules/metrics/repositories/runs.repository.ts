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
  type TaskMode,
  type Tokens,
} from '../../../../shared/schemas/metrics.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

const PENDING = 'metrics/pending';
const LAST = 'metrics/last';
const HUMAN_TURNS = 'metrics/human-turns';
const HUMAN_HISTORY = 'metrics/human-history';
const FLOWS = 'metrics/flows';
/** As conversas da pessoa que criaram uma worktree para iterar (a cópia não fica no chat). */
const ITERATIONS = 'metrics/iterations';
/** As tarefas de iteração que a pessoa marcou como concluídas: a próxima iteração começa outra. */
const CONCLUDED = 'metrics/concluded';
type Call = Execution['calls'][number];
/** Quem começa a execução, se ela herda a tarefa de quem chama e como ela anda. */
interface Entry {
  readonly caller: string;
  readonly inherits: boolean;
  readonly mode?: TaskMode;
}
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

/** O harness, o modelo e o esforço de uma chamada (o esforço já lido na chave do harness). */
function runtimeOf(
  runtime: Chat['runtime'],
  effort: string | null,
): Pick<Call, 'provider' | 'model' | 'effort'> {
  return { provider: runtime.provider, model: runtime.model, effort };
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

  /**
   * Volta com as execuções pendentes gravadas. Um registro que não vale (cortado, de outra versão)
   * não impede os outros: ele vai para a quarentena da pasta privada, e o resto volta.
   */
  restore(): Result<number, AppError> {
    const entries = this.privateFiles.list(PENDING);
    if (!entries.ok) return entries;
    for (const entry of entries.value) {
      if (entry.kind !== 'file' || !/^[a-f0-9]{32}\.json$/.test(entry.name)) continue;
      const path = `${PENDING}/${entry.name}`;
      const data = this.privateFiles.readData(path);
      const parsed = data.ok ? pendingExecutionSchema.safeParse(data.value) : undefined;
      if (parsed?.success !== true) {
        this.privateFiles.quarantine(path);
        continue;
      }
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

  /**
   * Começa a chamada do agente. `inherits`: quem chama está dentro de um fluxo (um agente com tarefa
   * delegada) e passa a tarefa dele; a conversa da pessoa nunca passa, então cada delegação dela é
   * uma tarefa nova (a não ser que ela esteja iterando numa worktree: aí a delegação é da tarefa da
   * iteração, que passa a ser de fluxo). `effort`: o esforço do runtime, lido por quem conhece o
   * harness dele.
   */
  start(chat: Chat, caller: string, inherits = true, effort: string | null = null): void {
    if (chat.project === undefined || chat.subject?.kind !== 'agent' || this.has(chat.id)) return;
    const now = this.clock.now();
    if (!now.ok) return;
    const pending = this.executionFor(
      chat.project,
      { chat: chat.id, at: now.value },
      caller,
      inherits,
    );
    if (pending === undefined) return;
    this.open(chat, pending, { parentId: pending.active[caller] ?? null, effort }, now.value);
  }

  /**
   * Se a conversa da pessoa itera numa worktree, sem ser um agente com tarefa delegada: a cópia dela
   * (escolhida ao abrir o chat) ou uma que ela criou e que fica marcada desde a primeira iteração.
   */
  iterates(chat: Chat): boolean {
    if (chat.project === undefined || chat.parent !== undefined || chat.subagent !== undefined)
      return false;
    return chat.worktree !== undefined || this.marked(chat.id);
  }

  /** Se a conversa já iterou (a tarefa gravada nela é a da iteração, não uma de um registro antigo). */
  private marked(chat: string): boolean {
    return this.privateFiles.readData(`${ITERATIONS}/${chat}.json`).ok;
  }

  /**
   * As conversas cuja tarefa aberta a execução continua, na ordem: a própria e, se herda, a de quem
   * chama. A primeira iteração de uma conversa começa uma tarefa sua.
   */
  private candidates(
    chat: string,
    caller: string,
    inherits: boolean,
    mode: TaskMode,
  ): readonly string[] {
    if (mode === 'iteration') return this.marked(chat) ? [chat] : [];
    return inherits ? [chat, caller] : [chat];
  }

  /**
   * Começa a execução de iteração da conversa da pessoa (uma por turno dela, ou desde o meio dele,
   * quando o agente cria a worktree): na tarefa de iteração que ela já tem, enquanto a pessoa não a
   * marca como concluída (o PR aberto não a encerra), senão numa nova. Uma tarefa nova não herda as
   * interações da anterior. `effort`: o esforço do runtime, lido por quem conhece o harness dele.
   */
  iterate(chat: Chat, effort: string | null = null): void {
    if (chat.project === undefined || chat.parent !== undefined || this.has(chat.id)) return;
    const now = this.clock.now();
    if (!now.ok) return;
    const pending = this.create(
      chat.project,
      { chat: chat.id, at: now.value },
      { caller: chat.id, inherits: true, mode: 'iteration' },
    );
    if (pending === undefined) return;
    this.privateFiles.publish(`${ITERATIONS}/${chat.id}.json`, JSON.stringify(true));
    this.open(chat, pending, { parentId: null, effort }, now.value);
  }

  /** A chamada do chat na execução: a tarefa passa a ser a dele, e a chamada fica em andamento. */
  private open(
    chat: Chat,
    pending: PendingExecution,
    call: { readonly parentId: number | null; readonly effort: string | null },
    at: string,
  ): void {
    this.join(chat.id, pending.execution.taskId);
    const id = pending.execution.calls.length + 1;
    pending.execution.calls.push({
      id,
      parentId: call.parentId,
      // Um chat livre (sem agente) aparece pelo provedor.
      agent: chat.subject?.slug ?? chat.runtime.provider,
      ...runtimeOf(chat.runtime, call.effort),
      startedAt: at,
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

  /** A execução de quem chama, se ela é do mesmo projeto; senão, uma nova. */
  private executionFor(
    project: string,
    start: { readonly chat: string; readonly at: string },
    caller: string,
    inherits: boolean,
  ): PendingExecution | undefined {
    const parent = this.active.get(caller);
    if (parent?.project !== project) return this.create(project, start, { caller, inherits });
    // Quem a pessoa chama enquanto itera trabalha num fluxo da mesma tarefa, numa execução própria:
    // as mensagens da iteração não contam como interações do fluxo.
    return parent.execution.mode === 'iteration'
      ? this.create(project, start, { caller, inherits: true })
      : parent;
  }

  private create(
    project: string,
    start: { readonly chat: string; readonly at: string },
    entry: Entry,
  ): PendingExecution | undefined {
    const id = this.clock.token();
    if (!id.ok || this.pending.has(id.value)) return undefined;
    const { caller, inherits, mode = 'flow' } = entry;
    const taskId = this.taskFor(
      project,
      this.candidates(start.chat, caller, inherits, mode),
      id.value,
    );
    // A iteração só continua a anterior da conversa dentro da mesma tarefa: depois do PR, recomeça.
    const continues = mode === 'flow' || this.taskOf(start.chat) === taskId;
    const previous = continues ? this.previous(start.chat) : undefined;
    const execution: Execution = {
      version: 1,
      executionId: id.value,
      ...(previous === undefined ? {} : { previousExecutionId: previous }),
      taskId,
      ...(mode === 'iteration' ? { mode } : {}),
      startedAt: start.at,
      finishedAt: null,
      elapsedMs: null,
      calls: [],
      pullRequests: [],
    };
    const interactions = this.interactionsFor(id.value, previous, caller);
    const pending: PendingExecution = {
      project,
      execution,
      active: {},
      ...(interactions === undefined ? {} : { interactionIds: structuredClone(interactions) }),
    };
    this.pending.set(id.value, pending);
    return pending;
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
    const turn = this.humanTurn(caller);
    const history = this.humanHistory(previous);
    if (turn !== undefined) {
      turn.executions.push(execution);
      this.saveHumanTurn(caller, turn);
    }
    return previous === undefined || history !== undefined
      ? combineInteractions(history, turn?.interactions)
      : undefined;
  }

  /**
   * A tarefa de uma conversa de agente: o fluxo em que ela entrou. Quem delega de dentro de um fluxo
   * passa a tarefa a quem recebe, mesmo depois de uma pausa; a conversa de fora de um fluxo que delega
   * (a da pessoa) não fica com nenhuma, então cada delegação dela começa uma tarefa nova (com a cópia
   * de trabalho nova dela).
   */
  taskOf(chat: string): string | undefined {
    const known = this.privateFiles.readData(`${FLOWS}/${chat}.json`);
    return known.ok && typeof known.value === 'string' && /^[a-f0-9]{32}$/.test(known.value)
      ? known.value
      : undefined;
  }

  /**
   * Marca (ou desmarca) como concluída a tarefa de iteração da conversa: daí em diante, a próxima
   * iteração dela (e quem ela delegar) começa uma tarefa nova. Sem tarefa, nada a marcar (`null`).
   */
  conclude(chat: string, concluded: boolean): Result<string | null, AppError> {
    const task = this.taskOf(chat);
    if (task === undefined) return ok(null);
    const path = `${CONCLUDED}/${task}.json`;
    const done = concluded
      ? this.privateFiles.publish(path, JSON.stringify(true))
      : this.privateFiles.remove(path);
    return done.ok ? ok(task) : done;
  }

  private concluded(task: string): boolean {
    return this.privateFiles.readData(`${CONCLUDED}/${task}.json`).ok;
  }

  /**
   * Se a tarefa da conversa não recebe mais nada. A de iteração (da conversa da pessoa que itera)
   * termina quando a pessoa a marca como concluída, mesmo com o PR aberto; a de um fluxo de agentes
   * termina no PR dela: uma tarefa de fluxo tem um PR só.
   */
  private closed(project: string, chat: string, task: string): boolean {
    if (this.concluded(task)) return true;
    if (this.marked(chat)) return false;
    const files = this.disk.list(`${verboFolderOf(project)}/metrics/tasks/${task}`);
    return files.ok && files.value.some((entry) => entry.kind === 'file');
  }

  /**
   * A tarefa aberta da primeira conversa que tem uma (a própria conversa antes de quem chama); nenhuma
   * tem, ou a delas já terminou, o fluxo começa uma tarefa nova aqui (`fresh`).
   */
  private taskFor(project: string, chats: readonly string[], fresh: string): string {
    for (const chat of chats) {
      const task = this.taskOf(chat);
      if (task !== undefined && !this.closed(project, chat, task)) return task;
    }
    return fresh;
  }

  /** A conversa passa a ser da tarefa em que ela trabalha agora (sem tarefa, de um registro antigo, nada muda). */
  private join(chat: string, task: string | undefined): void {
    if (task !== undefined && this.taskOf(chat) !== task)
      this.privateFiles.publish(`${FLOWS}/${chat}.json`, JSON.stringify(task));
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
