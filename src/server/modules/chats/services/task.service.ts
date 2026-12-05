import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Chat, Launch, Reply } from '../../../../shared/schemas/chat.schema';
import { registeredEffortOf } from '../../../../shared/schemas/harness.schema';
import type { RoundsService } from './rounds.service';
import type { RuntimePort } from '../../connections/public.port';
import type { ExecutionsPort } from '../../metrics/public.port';

type Begun = Result<Promise<Result<Reply, AppError>>, AppError>;
type Start = (before?: Parameters<Launch>[2]) => Promise<Begun>;
/** `inherits`: quem chama está num fluxo de agentes e passa a tarefa dele a quem recebe. */
type Entry = { readonly caller: string; readonly inherits: boolean } | 'recover' | 'send';
type EvaluationService = Pick<RoundsService, 'execute'>;

function statusOf(reply: Result<Reply, AppError>): 'succeeded' | 'failed' | 'interrupted' {
  if (!reply.ok) return 'failed';
  if (reply.value.interrupted) return 'interrupted';
  return reply.value.ok ? 'succeeded' : 'failed';
}

/** O limite de uma chamada de agente: do primeiro turno até o resultado dos evals. */
export class TaskService {
  constructor(
    private readonly executions: ExecutionsPort,
    private readonly rounds: EvaluationService,
    private readonly runtimes: RuntimePort,
  ) {}

  async execute(id: string, first: Start, launch: Launch, entry: Entry): Promise<Begun> {
    if (entry === 'recover') return await this.recover(id, first, launch);
    if (this.executions.runs.has(id))
      return fail({ code: 'busy', message: 'A tarefa ainda está em andamento.' });
    if (entry === 'send') return await this.send(id, first);
    const started = await first((chat) =>
      this.executions.start.execute(chat, entry.caller, entry.inherits, this.effortOf(chat)),
    );
    return this.evaluate(id, started, launch);
  }

  /** O esforço do chat na chave do harness dele, para a chamada que começa. */
  private effortOf(chat: Chat): string | null {
    return registeredEffortOf(this.runtimes.descriptors, chat.runtime);
  }

  private async recover(id: string, first: Start, launch: Launch): Promise<Begun> {
    const humanTurn = this.executions.runs.hasHumanTurn(id);
    const started = await first();
    if (!started.ok) {
      if (started.error.code !== 'busy') {
        this.executions.runs.finish(id, 'interrupted');
        if (humanTurn) this.executions.runs.humanEnd(id);
      }
      return started;
    }
    if (humanTurn) return ok(this.finishHumanTurn(id, started.value));
    return this.evaluate(id, started, launch);
  }

  private evaluate(id: string, started: Begun, launch: Launch): Begun {
    return started.ok && this.executions.runs.has(id)
      ? ok(this.finish(id, started.value, launch))
      : started;
  }

  private async send(id: string, first: Start): Promise<Begun> {
    const started = await first((chat) => {
      this.executions.runs.humanStart(chat);
      // Uma mensagem a um agente delegado é mais uma execução da tarefa dele.
      if (chat.parent !== undefined)
        this.executions.start.execute(chat, chat.id, true, this.effortOf(chat));
      // A da pessoa numa worktree, mais uma da iteração.
      if (this.executions.iterating.execute(chat))
        this.executions.iterate.execute(chat, this.effortOf(chat));
    });
    return started.ok ? ok(this.finishHumanTurn(id, started.value)) : started;
  }

  private async finishHumanTurn(
    id: string,
    started: Promise<Result<Reply, AppError>>,
  ): Promise<Result<Reply, AppError>> {
    let status: ReturnType<typeof statusOf> = 'interrupted';
    try {
      // A execução pode começar no meio do turno (o agente criou a worktree): conta no fim.
      const reply = await this.turn(id, started);
      status = statusOf(reply);
      return reply;
    } finally {
      this.executions.runs.finish(id, status);
      this.executions.runs.humanEnd(id);
    }
  }

  private async finish(
    id: string,
    first: Promise<Result<Reply, AppError>>,
    launch: Launch,
  ): Promise<Result<Reply, AppError>> {
    const tracked: Launch = async (chat, text) => {
      const started = await launch(chat, text);
      return started.ok ? ok(this.turn(chat, started.value)) : started;
    };
    let finished = false;
    try {
      const reply = await this.rounds.execute(id, this.turn(id, first), tracked, {
        next: this.executions.runs.rounds(id) + 1,
        evaluated: (results) => this.executions.runs.evals(id, results),
      });
      this.executions.runs.finish(id, statusOf(reply));
      finished = true;
      return reply;
    } finally {
      if (!finished) this.executions.runs.finish(id, 'interrupted');
    }
  }

  private async turn(
    id: string,
    reading: Promise<Result<Reply, AppError>>,
  ): Promise<Result<Reply, AppError>> {
    const reply = await reading;
    this.executions.runs.turn(id, reply.ok ? reply.value.tokens : undefined);
    return reply;
  }
}
