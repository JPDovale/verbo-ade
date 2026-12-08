import type { AppError } from '../../../../shared/kernel/error';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import {
  humanTurnSchema,
  interactionIdsSchema,
  pendingExecutionSchema,
  type Execution,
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
/** As conversas da pessoa que criaram uma worktree para iterar (a cópia não fica no chat). */
const ITERATIONS = 'metrics/iterations';
/** As tarefas de iteração que a pessoa marcou como concluídas: a próxima iteração começa outra. */
const CONCLUDED = 'metrics/concluded';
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

/** O harness, o modelo e o esforço de uma chamada (o esforço já lido na chave do harness). */
function runtimeOf(
  runtime: Chat['runtime'],
  effort: string | null,
): Pick<Call, 'provider' | 'model' | 'effort'> {
  return { provider: runtime.provider, model: runtime.model, effort };
}

/** Chamadas em andamento na pasta privada. O projeto recebe apenas a execução completa. */
export class RunsRepository {
  private readonly pendingById = new Map<string, PendingExecution>();
  private readonly activeByChat = new Map<string, PendingExecution>();
  private readonly dirty = new Set<string>();

  /**
   * O relógio dá a hora e os ids das métricas (das execuções, das tarefas e das interações): um só
   * lugar para eles, com o tamanho que os registros pedem (16 bytes, 32 caracteres hexadecimais).
   */
  constructor(
    private readonly privateFiles: DocumentsProvider,
    private readonly disk: DocumentsProvider,
    private readonly clock: ClockProvider,
  ) {}

  /** Um id novo das métricas: de uma execução (e da tarefa que ela começa) ou de uma interação. */
  newId(): Result<string, AppError> {
    return this.clock.token();
  }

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
      this.pendingById.set(saved.execution.executionId, saved);
      for (const chat of Object.keys(saved.active)) this.activeByChat.set(chat, saved);
    }
    return ok(this.pendingById.size);
  }

  has(chat: string): boolean {
    return this.activeByChat.has(chat);
  }

  rounds(chat: string): number {
    const pending = this.activeByChat.get(chat);
    const call = pending?.active[chat];
    return call === undefined ? 0 : (pending?.execution.calls[call - 1]?.evals.length ?? 0);
  }

  humanStart(chat: Chat): void {
    if (chat.project === undefined) return;
    const id = this.newId();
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
    const own = this.activeByChat.get(chat);
    if (turn === undefined && own?.interactionIds === undefined) return;
    const answer = this.newId();
    if (!answer.ok) return;
    if (turn !== undefined) {
      turn.interactions.answers.push(answer.value);
      this.saveHumanTurn(chat, turn);
    }
    const executions = new Set(turn?.executions);
    if (own !== undefined) executions.add(own.execution.executionId);
    for (const id of executions) this.addAnswer(id, answer.value);
  }

  /** Se a conversa já iterou (a tarefa gravada nela é a da iteração, não uma de um registro antigo). */
  marked(chat: string): boolean {
    return this.privateFiles.readData(`${ITERATIONS}/${chat}.json`).ok;
  }

  /** Marca a conversa como uma que itera (desde a primeira iteração dela). */
  mark(chat: string): void {
    this.privateFiles.publish(`${ITERATIONS}/${chat}.json`, JSON.stringify(true));
  }

  /** A execução em andamento da chamada do chat (nenhuma sem chamada em andamento). */
  active(chat: string): PendingExecution | undefined {
    return this.activeByChat.get(chat);
  }

  /** Se a execução já está entre as pendentes. */
  pending(execution: string): boolean {
    return this.pendingById.has(execution);
  }

  /** Uma execução nova entre as pendentes (gravada quando a primeira chamada abre). */
  track(pending: PendingExecution): void {
    this.pendingById.set(pending.execution.executionId, pending);
  }

  /** Grava a execução mudada (um PR atribuído a uma chamada dela). */
  save(pending: PendingExecution): Result<string, AppError> {
    return this.checkpoint(pending);
  }

  /** A chamada do chat na execução: a tarefa passa a ser a dele, e a chamada fica em andamento. */
  open(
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
    this.activeByChat.set(chat.id, pending);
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

  /**
   * O trabalho de um subagente entra na chamada de quem o chamou: os tokens do turno dele somam nos
   * dela (sem turno a mais nela). Quem chamou sem chamada em andamento não conta nada.
   */
  aid(caller: string, tokens: Tokens): void {
    this.update(caller, (_execution, call) => {
      call.tokens = combined(call.tokens, tokens);
    });
  }

  evals(chat: string, results: readonly { readonly passed: boolean }[]): void {
    this.update(chat, (_execution, call) => {
      const passed = results.filter((result) => result.passed).length;
      call.evals.push({ passed, failed: results.length - passed });
    });
  }

  finish(chat: string, status: Status): void {
    const pending = this.activeByChat.get(chat);
    const now = this.clock.now();
    if (!pending || !now.ok) return;
    this.update(chat, (execution, call) => {
      call.finishedAt = now.value;
      call.durationMs = elapsed(call.startedAt, now.value);
      call.status = status;
      this.activeByChat.delete(chat);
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
    for (const chat of this.activeByChat.keys()) {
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
    for (const [id, pending] of this.pendingById) {
      const settled = this.deliver(pending);
      if (!settled.ok) {
        problem ??= settled.error;
        continue;
      }
      if (!settled.value) continue;
      this.pendingById.delete(id);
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

  /** Se a pessoa marcou a tarefa como concluída. */
  concluded(task: string): boolean {
    return this.privateFiles.readData(`${CONCLUDED}/${task}.json`).ok;
  }

  /** Se a tarefa já tem um PR gravado no projeto (`metrics/tasks/<tarefa>`). */
  pulled(project: string, task: string): boolean {
    const files = this.disk.list(`${verboFolderOf(project)}/metrics/tasks/${task}`);
    return files.ok && files.value.some((entry) => entry.kind === 'file');
  }

  /** A conversa passa a ser da tarefa em que ela trabalha agora (sem tarefa, de um registro antigo, nada muda). */
  private join(chat: string, task: string | undefined): void {
    if (task !== undefined && this.taskOf(chat) !== task)
      this.privateFiles.publish(`${FLOWS}/${chat}.json`, JSON.stringify(task));
  }

  humanHistory(execution?: string): InteractionIds | undefined {
    if (execution === undefined) return undefined;
    const pending = this.pendingById.get(execution)?.interactionIds;
    if (pending !== undefined) return pending;
    const stored = this.privateFiles.readData(`${HUMAN_HISTORY}/${execution}.json`);
    const parsed = stored.ok ? interactionIdsSchema.safeParse(stored.value) : undefined;
    return parsed?.data;
  }

  humanTurn(chat: string): HumanTurn | undefined {
    const stored = this.privateFiles.readData(`${HUMAN_TURNS}/${chat}.json`);
    const parsed = stored.ok ? humanTurnSchema.safeParse(stored.value) : undefined;
    return parsed?.data;
  }

  saveHumanTurn(chat: string, turn: HumanTurn): void {
    this.privateFiles.publish(`${HUMAN_TURNS}/${chat}.json`, JSON.stringify(turn));
  }

  private addAnswer(id: string, answer: string): void {
    const pending = this.pendingById.get(id);
    if (pending?.interactionIds === undefined || pending.execution.finishedAt !== null) return;
    pending.interactionIds.answers.push(answer);
    this.checkpoint(pending);
  }

  previous(chat: string): string | undefined {
    const known = this.privateFiles.readData(`${LAST}/${chat}.json`);
    return known.ok && typeof known.value === 'string' && /^[a-f0-9]{32}$/.test(known.value)
      ? known.value
      : undefined;
  }

  private update(chat: string, mutate: (execution: Execution, call: Call) => void): void {
    const pending = this.activeByChat.get(chat);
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
